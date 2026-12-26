import { questionCount, useLanguage } from '../lib/language';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  AnatomyImage,
  AnswerRecord,
  DrillPreset,
  DrillQuestionFormat,
  LearningData,
  Question,
  SelectableChoiceLanguageMode,
  Term,
} from '../types/anatodrill';
import { CHOICE_LANGUAGE_OPTIONS, choiceLanguageModeLabel } from '../lib/choiceLanguage';
import {
  buildChallengeQueue,
  buildDrillQueue,
  CATEGORY_OPTIONS,
  countDrillCandidates,
  DRILL_PRESET_OPTIONS,
  filterDrillQuestions,
  QUESTION_FORMAT_OPTIONS,
  REGION_OPTIONS,
  type DrillCategory,
  type DrillRegion,
} from '../lib/drill';
import { ChallengeShare } from './ChallengeShare';
import { levelLabel, type ChallengeLevel, type Difficulty } from '../lib/levels';
import { LevelPicker } from './LevelPicker';
import { weeklyStore, type Run } from '../lib/weekly';
import { Weekly } from './Weekly';
import { QuestionCard } from './QuestionCard';

interface DrillModeProps {
  questions: Question[];
  termsById: Map<string, Term>;
  imagesById: Map<string, AnatomyImage>;
  data: LearningData;
  challengeMode?: boolean;
  challengeLevel: ChallengeLevel;
  onRecordAnswer: (record: AnswerRecord) => void;
}

function challengeMessage(correct: number, en: boolean): string {
  if (en) {
    if (correct === 10) return 'Perfect score!';
    if (correct >= 8) return 'Great work!';
    if (correct >= 6) return 'Nearly there!';
    return 'Review your answers and try again.';
  }
  if (correct === 10) return '全問正解';
  if (correct >= 8) return 'かなり良い成績';
  if (correct >= 6) return 'もう一歩';
  return '復習して再挑戦';
}

export function DrillMode({
  questions,
  termsById,
  imagesById,
  data,
  challengeMode = false,
  challengeLevel,
  onRecordAnswer,
}: DrillModeProps) {
  const { language, en, t, levels: names } = useLanguage();
  const [levels, setLevels] = useState<Difficulty[]>(challengeMode && challengeLevel !== 'all' ? [challengeLevel] : []);
  const levelText = levelLabel(levels, names, en ? ', ' : '・');
  const [sessionId, setSessionId] = useState(1);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(challengeMode);
  const [completed, setCompleted] = useState(false);
  const finished = useRef<Run | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectQuestionIds, setIncorrectQuestionIds] = useState<string[]>([]);
  const [reviewingIncorrect, setReviewingIncorrect] = useState(false);
  // Only Challenge's Auto option follows a language switch. A drill keeps its
  // answer format, since weak and unseen terms use that format's progress.
  const defaultChoices = en ? 'english' : 'trilingual';
  const [preferredChoices, setChoiceLanguageMode] = useState<SelectableChoiceLanguageMode | undefined>(
    () => challengeMode ? undefined : defaultChoices,
  );
  const choiceLanguageMode = preferredChoices ?? defaultChoices;
  const answerLanguage = choiceLanguageModeLabel(choiceLanguageMode, language);
  const [preset, setPreset] = useState<DrillPreset>('today10');
  const [region, setRegion] = useState<DrillRegion>('all');
  const [category, setCategory] = useState<DrillCategory>('all');
  const [questionFormat, setQuestionFormat] = useState<DrillQuestionFormat>('all');

  const eligibleQuestions = useMemo(
    () => filterDrillQuestions(questions, termsById, { levels, choiceLanguageMode, region, category, questionFormat }),
    [category, choiceLanguageMode, questionFormat, questions, region, levels, termsById],
  );
  const candidateCount = useMemo(
    () => countDrillCandidates(eligibleQuestions, preset, data, choiceLanguageMode),
    [choiceLanguageMode, data, eligibleQuestions, preset],
  );
  const selectedPreset = DRILL_PRESET_OPTIONS.find(option => option.value === preset)![language];

  const createQueue = () => challengeMode
    ? buildChallengeQueue(eligibleQuestions)
    : buildDrillQueue(eligibleQuestions, preset, data, choiceLanguageMode);
  const [queue, setQueue] = useState<Question[]>(() => challengeMode ? createQueue() : []);

  const start = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    window.scrollTo(0, 0);
    const nextQueue = createQueue();
    setQueue(nextQueue);
    setSessionId((value) => value + 1);
    setIndex(0);
    setCompleted(nextQueue.length === 0);
    setCorrectCount(0);
    setIncorrectQuestionIds([]);
    setReviewingIncorrect(false);
    setStarted(true);
  };

  const restart = () => {
    finished.current = null;
    window.scrollTo(0, 0);
    const nextQueue = createQueue();
    setQueue(nextQueue);
    setSessionId((value) => value + 1);
    setIndex(0);
    setCompleted(nextQueue.length === 0);
    setCorrectCount(0);
    setIncorrectQuestionIds([]);
    setReviewingIncorrect(false);
    setStarted(true);
  };

  const reviewIncorrect = () => {
    const incorrectIds = new Set(incorrectQuestionIds);
    const nextQueue = queue.filter((question) => incorrectIds.has(question.id));
    setQueue(nextQueue);
    setSessionId((value) => value + 1);
    setIndex(0);
    setCompleted(nextQueue.length === 0);
    setCorrectCount(0);
    setIncorrectQuestionIds([]);
    setReviewingIncorrect(true);
    setStarted(true);
  };

  const recordSessionAnswer = (record: AnswerRecord) => {
    if (record.correct) {
      setCorrectCount((value) => value + 1);
    } else {
      setIncorrectQuestionIds((current) => [...current, record.questionId]);
    }
    // The last answer completes the run even if the result page is never opened.
    if (challengeMode && !reviewingIncorrect && queue.length === 10 && index === 9 && !finished.current) {
      finished.current = weeklyStore(challengeLevel).finishChallenge(correctCount + Number(record.correct));
    }
    onRecordAnswer(record);
  };

  if (questions.length === 0) {
    return (
      <main className="page-shell"><section className="empty-state"><h2>{t('ドリル問題がありません', 'No questions available.')}</h2></section></main>
    );
  }

  if (!started) {
    return (
      <main className="page-shell narrow drill-settings">
        <section className="mode-heading">
          <div><p className="eyebrow">{t('Custom drills', 'Practice settings')}</p><h2>{t('カスタムドリル', 'Custom drills')}</h2></div>
          <span className="progress-pill" role="status">{t('出題 ' + candidateCount + '問', questionCount(candidateCount))}</span>
        </section>

        <form className="setup-form" onSubmit={start}>
          <fieldset className="drill-presets">
            <legend>{t('問題数・出題方式', 'Number of questions and focus')}</legend>
            <div className="preset-options">
              {DRILL_PRESET_OPTIONS.map(option => {
                const { value } = option;
                const { label, hint } = option[language];
                return (
                  <button type="button" key={value} aria-pressed={preset === value}
                    className={hint ? 'focused-preset' : undefined}
                    onClick={() => setPreset(value)}>
                    {label}
                    {hint && <small>{hint}</small>}
                  </button>
                );
              })}
            </div>
            <p className="preset-note" aria-live="polite">
              {candidateCount ? selectedPreset.description : selectedPreset.empty ?? t('この条件に合う問題はありません。', 'No questions match your filters.')}
            </p>
          </fieldset>
          <LevelPicker value={levels} onChange={setLevels} />
          <div className="drill-setup-grid">
            <label>
              {t('選択肢の表示言語', 'Answer language')}
              <select value={choiceLanguageMode} onChange={(event) => setChoiceLanguageMode(event.target.value as SelectableChoiceLanguageMode)}>
                {CHOICE_LANGUAGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.drillLabel, option.englishLabel)}</option>)}
              </select>
            </label>
            <label>
              {t('解剖学的部位', 'Body region')}
              <select value={region} onChange={(event) => setRegion(event.target.value as DrillRegion)}>
                {REGION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label, option.englishLabel)}</option>)}
              </select>
            </label>
            <label>
              {t('構造カテゴリ', 'Structure type')}
              <select value={category} onChange={(event) => setCategory(event.target.value as DrillCategory)}>
                {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label, option.englishLabel)}</option>)}
              </select>
            </label>
            <label>
              {t('問題形式', 'Question format')}
              <select value={questionFormat} onChange={(event) => setQuestionFormat(event.target.value as DrillQuestionFormat)}>
                {QUESTION_FORMAT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label, option.englishLabel)}</option>)}
              </select>
            </label>
          </div>

          <div className="drill-submit">
            <p>{en ? `${eligibleQuestions.length.toLocaleString('en')} matching · ${candidateCount.toLocaleString('en')} in this drill` :
              `フィルタ対象 ${eligibleQuestions.length}問 / 今回の出題 ${candidateCount}問`}</p>
            <button type="submit" className="primary-button" disabled={candidateCount === 0}>{t('ドリル開始', 'Start drill')}</button>
          </div>
        </form>
      </main>
    );
  }

  if (completed || queue.length === 0) {
    if (challengeMode && queue.length && !reviewingIncorrect) {
      return (
        <main className="page-shell narrow">
          <section className="result-hero challenge-result">
            <p className="eyebrow">{t('10問Challenge complete', 'Challenge complete')} · {names[challengeLevel]}</p>
            <h2>{t('解剖学用語10問Challenge', '10-Question Anatomy Challenge')}</h2>
            <p className="challenge-score" aria-label={`${correctCount} / 10 ${t('正解','correct')}`}>
              <strong>{correctCount}</strong><span>/ 10</span>
            </p>
            <p className="challenge-result-message">{challengeMessage(correctCount, en)}</p>
            {finished.current && <Weekly level={challengeLevel} current={finished.current} />}
            <div className="button-row challenge-actions">
              {incorrectQuestionIds.length ? (
                <button type="button" className="primary-button" onClick={reviewIncorrect}>
                  {t('今回の間違いを復習', 'Review missed questions')}
                </button>
              ) : null}
              <button type="button" className={incorrectQuestionIds.length ? 'secondary-button' : 'primary-button'} onClick={restart}>
                {t('もう一度10問Challenge', 'Try another 10')}
              </button>
            </div>
          </section>
          {finished.current && <ChallengeShare level={challengeLevel} correct={finished.current.correct} />}
        </main>
      );
    }

    if (challengeMode && queue.length && reviewingIncorrect) {
      return (
        <main className="page-shell narrow">
          <section className="result-hero challenge-result">
            <p className="eyebrow">Review complete</p>
            <h2>{t('今回の間違いを復習しました', 'You reviewed all missed questions.')}</h2>
            <p>{en ? `${correctCount} of ${queue.length} correct` : `${queue.length}問中 ${correctCount}問正解`}</p>
            <div className="button-row challenge-actions">
              <button type="button" className="primary-button" onClick={restart}>
                {t('10問Challengeに再挑戦', 'Start a new challenge')}
              </button>
            </div>
          </section>
        </main>
      );
    }

    return (
      <main className="page-shell">
        <section className="result-hero">
          <p className="eyebrow">{en ? 'Custom drills' : 'Drill complete'} · {levelText}</p>
          <h2>{queue.length ? t('このセットのドリルが終わりました。', 'Drill complete') : t('出題できる問題がありません。', 'No questions available.')}</h2>
          <p>{en ? `${correctCount} of ${queue.length} correct` : `${queue.length}問を解答しました。`}</p>
          <p>{t('選択肢', 'Answer choices')} · {answerLanguage}</p>
          <div className="button-row">
            {queue.length && candidateCount > 0 ? <button type="button" className="primary-button" onClick={restart}>{t('同じ条件でもう一度', 'Repeat with these settings')}</button> : null}
            <button type="button" className="secondary-button" onClick={() => setStarted(false)}>{t('条件を選び直す', 'Change settings')}</button>
          </div>
        </section>
      </main>
    );
  }

  const current = queue[index];
  return (
    <main className="page-shell narrow">
      <section className={challengeMode ? "mode-heading challenge-heading" : "mode-heading"}>
        <div>
          <p className="eyebrow">
            {levelText}
            {levels.length !== 1 && t(' ／ この問題は', ' · ') + names[termsById.get(current.answerTermId)!.difficulty!]}
          </p>
          <h2>{challengeMode ? t('解剖学用語10問Challenge', '10-Question Challenge') : selectedPreset.label}</h2>
          {challengeMode ? (
            <label className="choice-language">
              {t('選択肢', 'Answer choices')}
              <select value={preferredChoices ?? 'auto'} onChange={event =>
                setChoiceLanguageMode(event.target.value === 'auto' ? undefined : event.target.value as SelectableChoiceLanguageMode)}>
                <option value="auto">{t('自動（3言語併記）', 'Auto (English)')}</option>
                {CHOICE_LANGUAGE_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>{t(option.label, option.englishLabel)}</option>
                ))}
              </select>
            </label>
          ) : <p className="muted">{t('選択肢', 'Answer choices')} · {answerLanguage}</p>}
        </div>
        <span className="progress-pill">{index + 1} / {queue.length}</span>
      </section>
      <QuestionCard
        key={`${current.id}-${sessionId}-${index}`}
        question={current}
        termsById={termsById}
        imagesById={imagesById}
        sequenceLabel={`${t('問題', 'Question')} ${index + 1}`}
        choiceLanguageMode={choiceLanguageMode}
        continueLabel={index + 1 === queue.length ? t('完了', 'Finish') : t('次へ', 'Next')}
        onAnswer={recordSessionAnswer}
        onContinue={() => {
          window.scrollTo(0, 0);
          if (index + 1 >= queue.length) setCompleted(true);
          else setIndex((value) => value + 1);
        }}
      />
    </main>
  );
}
