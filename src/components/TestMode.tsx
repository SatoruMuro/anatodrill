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
  const config = useMemo(() => code ? parseAssignment(code) : null, [code]);
  const pass = config?.pass ?? PASSING_SCORE;
  const [levels, setLevels] = useState<Difficulty[]>([]);
  const title = config ? assignmentTitle(config) : levels.length ? levelLabel(levels) + 'テスト' : ALL_RANGE_TEST_TITLE;
  const [phase, setPhase] = useState<Phase>('setup');
  const [participant, setParticipant] = useState<TestParticipant>({ name: '', studentId: '' });
  const [hasNoStudentId, setHasNoStudentId] = useState(false);
  const [choiceLanguageMode, setChoiceLanguageMode] = useState<SelectableChoiceLanguageMode>(config?.mode ?? 'trilingual');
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
          <h2>課題を開けません</h2>
          <p>{!config ? '課題URLが正しくありません。' : '指定条件の問題数が不足しています。'}担当教員に配布用URLを確認してください。</p>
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
      await generateCertificatePdf(buildCertificatePayload(result));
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
            <p className="eyebrow">Class test</p>
            <h2>授業用テスト</h2>
            {config && <p className="muted">{title}　全{effectiveQuestionCount}問</p>}
          </div>
          <span className="progress-pill">合格 {pass}%</span>
        </section>

        <form className="setup-form" onSubmit={startTest}>
          <label>
            氏名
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
              学籍番号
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
              <span>学籍番号なし</span>
            </label>
          </div>
          {!config && <LevelPicker value={levels} onChange={setLevels} />}
          {config ? (
            <p className="status-line">教員指定の課題　{code}</p>
          ) : (
            <label>
              テスト形式
              <select
                value={choiceLanguageMode}
                onChange={(event) => setChoiceLanguageMode(event.target.value as SelectableChoiceLanguageMode)}
                required
              >
                {CHOICE_LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.testLabel}
                  </option>
                ))}
              </select>
            </label>
          )}

          <section className="test-set-detail" aria-label="テスト内容">
            <h3>{title}</h3>
            <p>指定範囲の図からランダムに出題します。合格すると、氏名・学籍番号と全問の解答記録を含む提出用の合格証PDFを保存できます。</p>
            <dl className="compact-list">
              <div>
                <dt>出題範囲</dt>
                <dd>{config ? '教員指定' : levels.length ? levelLabel(levels) : '全範囲'}</dd>
              </div>
              <div>
                <dt>出題候補</dt>
                <dd>{availableQuestionCount}問</dd>
              </div>
              <div>
                <dt>今回の出題数</dt>
                <dd>{effectiveQuestionCount}問</dd>
              </div>
              <div>
                <dt>合格基準</dt>
                <dd>{pass}%（{requiredCorrect(effectiveQuestionCount, pass)}問正解で合格）</dd>
              </div>
              <div>
                <dt>選択肢</dt>
                <dd>{choiceLanguageModeLabel(choiceLanguageMode)}</dd>
              </div>
            </dl>
            {usesAllAvailableQuestions ? (
              <p className="status-line">登録問題が30問未満のため、利用可能な問題をすべて出題します。</p>
            ) : null}
          </section>

          {languageEligibleQuestions.length === 0 ? <p className="error-text">選択できる問題がありません。</p> : null}

          <button type="submit" className="primary-button" disabled={languageEligibleQuestions.length === 0}>
            テスト開始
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
          <h2>{result.passed ? '合格' : '未合格'}</h2>
          <div className="score-display">{result.score}%</div>
          <dl className="result-grid">
            <div>
              <dt>正答数</dt>
              <dd>
                {result.correct} / {result.total}
              </dd>
            </div>
            <div>
              <dt>完了日時</dt>
              <dd>{formatDateTime(result.completedAt)}</dd>
            </div>
            <div>
              <dt>所要時間</dt>
              <dd>{formatDuration(result.durationSeconds)}</dd>
            </div>
            <div>
              <dt>出題範囲</dt>
              <dd>{result.testSetTitleJa}</dd>
            </div>
            <div>
              <dt>合格基準</dt>
              <dd>{result.passingScore}%</dd>
            </div>
            <div>
              <dt>選択肢</dt>
              <dd>{choiceLanguageModeLabel(result.choiceLanguageMode)}</dd>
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
                {isGeneratingCertificate ? 'PDF生成中' : '合格証PDFを保存'}
              </button>
            ) : null}
            <button type="button" className="secondary-button" onClick={() => { setPhase('setup'); window.scrollTo(0, 0); }}>
              再受験
            </button>
            <button type="button" className="secondary-button" onClick={() => downloadTestResultJson(result)}>
              JSON結果
            </button>
            <button type="button" className="secondary-button" onClick={() => downloadTestResultCsv(result)}>
              CSV結果
            </button>
          </div>
          {result.passed && <p className="muted">合格証PDFには{result.total}問の解答記録が付きます。保存した履歴から再発行できます。</p>}
          {pdfError && <p role="alert" className="error-text">合格証を作成できませんでした。通信状況を確認し、もう一度お試しください。</p>}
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
          <h2>{title}</h2>
          <p className="muted">選択肢: {choiceLanguageModeLabel(choiceLanguageMode)}</p>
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
        sequenceLabel={`テスト ${index + 1}`}
        choiceLanguageMode={choiceLanguageMode}
        continueLabel={index + 1 === queue.length ? '結果を見る' : '次へ'}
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
