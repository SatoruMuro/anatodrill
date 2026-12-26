import { questionCount, useLanguage } from '../lib/language';
import { LevelPicker } from './LevelPicker';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  AnatomyImage,
  AnswerRecord,
  Question,
  SelectableChoiceLanguageMode,
  Term,
  TestAnswer,
  TestAttempt,
  TestParticipant,
} from '../types/anatodrill';
import { includesLevel, levelLabel, type Difficulty } from '../lib/levels';
import { assignmentPool, assignmentTitle, parseAssignment, requiredCorrect } from '../lib/assignment';
import { APP_VERSION } from '../lib/constants';
import {
  CHOICE_LANGUAGE_OPTIONS,
  choiceLanguageModeLabel,
  questionSupportsChoiceLanguage,
} from '../lib/choiceLanguage';
import { formatDateTime, formatDuration } from '../lib/dates';
import { generateCertificatePdf } from '../lib/pdf';
import { takeRandom } from '../lib/random';
import { buildCertificatePayload, downloadTestResultCsv, downloadTestResultJson, snapshotTestAnswer } from '../lib/testResults';
import { QuestionCard } from './QuestionCard';

interface TestModeProps {
  code: string | null;
  questions: Question[];
  termsById: Map<string, Term>;
  imagesById: Map<string, AnatomyImage>;
  onRecordAnswer: (record: AnswerRecord) => void;
  onSaveAttempt: (attempt: TestAttempt) => void;
}

type Phase = 'setup' | 'running' | 'finished';

const ALL_RANGE_TEST_ID = 'all_range';
const ALL_RANGE_TEST_TITLE = '全範囲テスト';
const ALL_RANGE_TEST_VERSION = '2026.4';
const PASSING_SCORE = 80;
const DEFAULT_QUESTION_COUNT = 30;

function makeCertificateId(): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `AD-${stamp}-${random}`;
}

export function TestMode({ code, questions, termsById, imagesById, onRecordAnswer, onSaveAttempt }: TestModeProps) {
  const { language, en, t, levels: levelNames } = useLanguage();
  const config = useMemo(() => code ? parseAssignment(code) : null, [code]);
  const pass = config?.pass ?? PASSING_SCORE;
  const [levels, setLevels] = useState<Difficulty[]>([]);
  const title = config ? assignmentTitle(config) : levels.length ? levelLabel(levels) + 'テスト' : ALL_RANGE_TEST_TITLE;
  const displayTitle = !en ? title : config ? assignmentTitle(config, language) : levelLabel(levels, levelNames, ', ');
  const [phase, setPhase] = useState<Phase>('setup');
  const [participant, setParticipant] = useState<TestParticipant>({ name: '', studentId: '' });
  const [hasNoStudentId, setHasNoStudentId] = useState(false);
  const [choiceLanguageMode, setChoiceLanguageMode] = useState<SelectableChoiceLanguageMode>(config?.mode ?? (en ? 'english' : 'trilingual'));
  const [queue, setQueue] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<TestAnswer[]>([]);
  const [pdfError, setPdfError] = useState(false);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [result, setResult] = useState<TestAttempt | null>(null);
  const [isGeneratingCertificate, setIsGeneratingCertificate] = useState(false);
  const languageEligibleQuestions = useMemo(
    () => config ? assignmentPool(questions, termsById, config) : questions.filter((question) =>
      includesLevel(levels, termsById.get(question.answerTermId)?.difficulty) &&
      questionSupportsChoiceLanguage(question, choiceLanguageMode, termsById)),
    [choiceLanguageMode, questions, termsById, config, levels],
  );
  const availableQuestionCount = languageEligibleQuestions.length;
  const effectiveQuestionCount = config?.count ?? Math.min(DEFAULT_QUESTION_COUNT, availableQuestionCount);
  const usesAllAvailableQuestions =
    !config && availableQuestionCount > 0 && availableQuestionCount < DEFAULT_QUESTION_COUNT;

  if (code !== null && (!config || availableQuestionCount < config.count)) {
    return (
      <main className="page-shell narrow">
        <section className="empty-state" role="alert">
          <h2>{t('課題を開けません', 'Cannot open assignment')}</h2>
          <p>{!config ? t('課題URLが正しくありません。', 'This assignment link is invalid. ')
            : t('指定条件の問題数が不足しています。', 'Too few questions match the assignment settings. ')}
            {t('担当教員に配布用URLを確認してください。', 'Ask your instructor to check the link.')}</p>
        </section>
      </main>
    );
  }

  const updateParticipant = (event: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setParticipant((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const startTest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !participant.name.trim() ||
      (!hasNoStudentId && !participant.studentId.trim()) ||
      languageEligibleQuestions.length === 0
    ) {
      return;
    }

    setQueue(takeRandom(languageEligibleQuestions, effectiveQuestionCount));
    setAnswers([]);
    setPdfError(false);
    setIndex(0);
    setStartedAt(new Date());
    setResult(null);
    setPhase('running');
    window.scrollTo(0, 0);
  };

  const recordAnswer = (record: AnswerRecord) => {
    onRecordAnswer(record);
    const snapshot = snapshotTestAnswer(queue[index], record, termsById, imagesById);
    setAnswers((current) => [...current, snapshot]);
  };

  const finishTest = () => {
    const completedAt = new Date();
    const correct = answers.filter((answer) => answer.correct).length;
    const total = queue.length;
    const score = Math.round(correct * 10000 / total) / 100;
    const passed = correct >= requiredCorrect(total, pass);
    const attempt: TestAttempt = {
      id: `attempt-${completedAt.getTime()}`,
      name: participant.name.trim(),
      studentId: hasNoStudentId ? '' : participant.studentId.trim(),
      answers,
      testSetId: code ?? (levels.length ? 'levels-' + levels.join('-') : ALL_RANGE_TEST_ID),
      testSetTitleJa: title,
      testSetVersion: ALL_RANGE_TEST_VERSION,
      choiceLanguageMode,
      completedAt: completedAt.toISOString(),
      total,
      correct,
      score,
      passingScore: pass,
      passed,
      durationSeconds: startedAt ? Math.max(0, Math.round((completedAt.getTime() - startedAt.getTime()) / 1000)) : 0,
      certificateId: makeCertificateId(),
      appVersion: APP_VERSION,
    };

    onSaveAttempt(attempt);
    setResult(attempt);
    setPhase('finished');
  };

  const createCertificate = async () => {
    if (!result?.passed || !result.certificateId) {
      return;
    }

    setPdfError(false);
    setIsGeneratingCertificate(true);
    try {
      await generateCertificatePdf(buildCertificatePayload(result, language));
    } catch (error) {
      setPdfError(true);
      console.warn('AnatoDrill PDF: certificate generation failed.', error);
    } finally {
      setIsGeneratingCertificate(false);
    }
  };

  if (phase === 'setup') {
    return (
      <main className="page-shell narrow">
        <section className="mode-heading">
          <div>
            {!en && <p className="eyebrow">Class test</p>}
            <h2>{t('授業用テスト', 'Class test')}</h2>
            {config && <p className="muted">{displayTitle}{en ? ' · ' + questionCount(effectiveQuestionCount) : `　全${effectiveQuestionCount}問`}</p>}
          </div>
          <span className="progress-pill">{t('合格', 'Pass mark')} {pass}%</span>
        </section>

        <form className="setup-form test-setup" onSubmit={startTest}>
          <label>
            {t('氏名', 'Name')}
            <input
              name="name"
              value={participant.name}
              onChange={updateParticipant}
              autoComplete="name"
              required
            />
          </label>
          <div className="student-id-field">
            <label>
              {t('学籍番号', 'Student ID')}
              <input
                name="studentId"
                value={participant.studentId}
                onChange={updateParticipant}
                autoComplete="off"
                disabled={hasNoStudentId}
                required={!hasNoStudentId}
              />
            </label>
            <label className="student-id-none-toggle">
              <input
                type="checkbox"
                checked={hasNoStudentId}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setHasNoStudentId(checked);
                  if (checked) {
                    setParticipant((current) => ({ ...current, studentId: '' }));
                  }
                }}
              />
              <span>{t('学籍番号なし', 'I don’t have a student ID')}</span>
            </label>
          </div>
          {!config && <LevelPicker value={levels} onChange={setLevels} />}
          {config ? (
            <p className="status-line">{t('教員指定の課題　', 'Assignment code ')}<bdi>{code}</bdi></p>
          ) : (
            <label>
              {t('テスト形式', 'Answer language')}
              <select
                value={choiceLanguageMode}
                onChange={(event) => setChoiceLanguageMode(event.target.value as SelectableChoiceLanguageMode)}
                required
              >
                {CHOICE_LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {en ? option.englishLabel : option.testLabel}
                  </option>
                ))}
              </select>
            </label>
          )}

          <section className="test-set-detail" aria-label={t('テスト内容', 'Test details')}>
            <h3>{displayTitle}</h3>
            <p>{t('指定範囲の図からランダムに出題します。合格すると、氏名・学籍番号と全問の解答記録を含む提出用の合格証PDFを保存できます。',
              'Questions are drawn at random from the selected plates. If you pass, you can download a PDF certificate with your name, student ID and answers to submit to your instructor.')}</p>
            <dl className="compact-list">
              <div>
                <dt>{t('出題範囲', 'Test scope')}</dt>
                <dd>{config ? t('教員指定', 'Set by your instructor') : levels.length ? levelLabel(levels, levelNames, en ? ', ' : '・') : t('全範囲', 'All levels')}</dd>
              </div>
              <div>
                <dt>{t('出題候補', 'Available')}</dt>
                <dd>{en ? questionCount(availableQuestionCount) : `${availableQuestionCount}問`}</dd>
              </div>
              <div>
                <dt>{t('今回の出題数', 'This test')}</dt>
                <dd>{en ? questionCount(effectiveQuestionCount) : `${effectiveQuestionCount}問`}</dd>
              </div>
              <div>
                <dt>{t('合格基準', 'Pass mark')}</dt>
                <dd>{pass}%{en ? ` (${requiredCorrect(effectiveQuestionCount, pass)} correct to pass)`
                  : `（${requiredCorrect(effectiveQuestionCount, pass)}問正解で合格）`}</dd>
              </div>
              <div>
                <dt>{t('選択肢', 'Answer language')}</dt>
                <dd>{choiceLanguageModeLabel(choiceLanguageMode, language)}</dd>
              </div>
            </dl>
            {usesAllAvailableQuestions ? (
              <p className="status-line">{t('登録問題が30問未満のため、利用可能な問題をすべて出題します。', 'Fewer than 30 questions are available, so this test includes them all.')}</p>
            ) : null}
          </section>

          {languageEligibleQuestions.length === 0 ? <p className="error-text">{t('選択できる問題がありません。', 'No questions match these settings.')}</p> : null}

          <button type="submit" className="primary-button" disabled={languageEligibleQuestions.length === 0}>
            {t('テスト開始', 'Start test')}
          </button>
        </form>
      </main>
    );
  }

  if (phase === 'finished' && result) {
    return (
      <main className="page-shell narrow">
        <section className={result.passed ? 'result-hero passed' : 'result-hero failed'}>
          <p className="eyebrow">Test result</p>
          <h2>{result.passed ? t('合格', 'Passed') : t('未合格', 'Not passed')}</h2>
          <div className="score-display">{result.score}%</div>
          <dl className="result-grid">
            <div>
              <dt>{t('正答数', 'Correct answers')}</dt>
              <dd>
                {result.correct} / {result.total}
              </dd>
            </div>
            <div>
              <dt>{t('完了日時', 'Completed')}</dt>
              <dd>{formatDateTime(result.completedAt, language)}</dd>
            </div>
            <div>
              <dt>{t('所要時間', 'Duration')}</dt>
              <dd>{formatDuration(result.durationSeconds, language)}</dd>
            </div>
            <div>
              <dt>{t('出題範囲', 'Test scope')}</dt>
              <dd>{displayTitle}</dd>
            </div>
            <div>
              <dt>{t('合格基準', 'Pass mark')}</dt>
              <dd>{result.passingScore}%</dd>
            </div>
            <div>
              <dt>{t('選択肢', 'Answer language')}</dt>
              <dd>{choiceLanguageModeLabel(result.choiceLanguageMode, language)}</dd>
            </div>
          </dl>
          <div className="button-row">
            {result.passed && result.certificateId ? (
              <button
                type="button"
                className="primary-button"
                disabled={isGeneratingCertificate}
                onClick={createCertificate}
              >
                {isGeneratingCertificate ? t('PDF生成中', 'Creating PDF…') : t('合格証PDFを保存', 'Download certificate PDF')}
              </button>
            ) : null}
            <button type="button" className="secondary-button" onClick={() => { setPhase('setup'); window.scrollTo(0, 0); }}>
              {t('再受験', 'Retake test')}
            </button>
            <button type="button" className="secondary-button" onClick={() => downloadTestResultJson(result)}>
              {t('JSON結果', 'Results (JSON)')}
            </button>
            <button type="button" className="secondary-button" onClick={() => downloadTestResultCsv(result)}>
              {t('CSV結果', 'Results (CSV)')}
            </button>
          </div>
          {result.passed && <p className="muted">{en ? 'Your PDF includes your answers. You can reissue it in either language from History.'
            : `合格証PDFには${result.total}問の解答記録が付きます。学習記録から日本語・英語で再発行できます。`}</p>}
          {pdfError && <p role="alert" className="error-text">{t('合格証を作成できませんでした。通信状況を確認し、もう一度お試しください。', 'Could not create your certificate. Check your connection and try again.')}</p>}
        </section>
      </main>
    );
  }

  const current = queue[index];

  return (
    <main className="page-shell narrow">
      <section className="mode-heading">
        <div>
          <p className="eyebrow">Class test</p>
          <h2>{displayTitle}</h2>
          <p className="muted">{t('選択肢: ', 'Answer language: ')}{choiceLanguageModeLabel(choiceLanguageMode, language)}</p>
        </div>
        <span className="progress-pill">
          {index + 1} / {queue.length}
        </span>
      </section>

      <QuestionCard
        allowReport={false}
        key={`${current.id}-test-${choiceLanguageMode}-${index}`}
        question={current}
        termsById={termsById}
        imagesById={imagesById}
        sequenceLabel={`${t('テスト', 'Question')} ${index + 1}`}
        choiceLanguageMode={choiceLanguageMode}
        continueLabel={index + 1 === queue.length ? t('結果を見る', 'View results') : t('次へ', 'Next')}
        onAnswer={recordAnswer}
        onContinue={() => {
          window.scrollTo(0, 0);
          if (index + 1 >= queue.length) {
            finishTest();
          } else {
            setIndex((value) => value + 1);
          }
        }}
      />
    </main>
  );
}
