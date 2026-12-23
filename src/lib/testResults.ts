import type {
  AnatomyImage, AnswerRecord, CertificatePayload, Question, Term, TestAnswer, TestAttempt, TestResultRecord,
} from '../types/anatodrill';
import { choiceLanguageModeLabel, termChoiceLabel } from './choiceLanguage';

const RESULT_FIELDS: Array<keyof TestResultRecord> = [
  'appVersion',
  'certificateId',
  'name',
  'studentId',
  'testSetId',
  'testSetTitleJa',
  'testSetVersion',
  'choiceLanguageMode',
  'choiceLanguageLabel',
  'dateTime',
  'totalQuestions',
  'correctAnswers',
  'scorePercentage',
  'passingScore',
  'pass',
  'durationSeconds',
];

function downloadText(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value: unknown): string {
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildTestResultRecord(attempt: TestAttempt): TestResultRecord {
  return {
    appVersion: attempt.appVersion,
    certificateId: attempt.certificateId,
    name: attempt.name,
    studentId: attempt.studentId,
    testSetId: attempt.testSetId,
    testSetTitleJa: attempt.testSetTitleJa,
    testSetVersion: attempt.testSetVersion,
    choiceLanguageMode: attempt.choiceLanguageMode,
    choiceLanguageLabel: choiceLanguageModeLabel(attempt.choiceLanguageMode),
    dateTime: attempt.completedAt,
    totalQuestions: attempt.total,
    correctAnswers: attempt.correct,
    scorePercentage: attempt.score,
    passingScore: attempt.passingScore,
    pass: attempt.passed,
    durationSeconds: attempt.durationSeconds,
  };
}

export function snapshotTestAnswer(
  question: Question,
  record: AnswerRecord,
  terms: ReadonlyMap<string, Term>,
  images: ReadonlyMap<string, AnatomyImage>,
): TestAnswer {
  const label = (id: string) => {
    const term = terms.get(id);
    return term ? termChoiceLabel(term, record.choiceLanguageMode) : id;
  };
  const image = question.imageId && images.get(question.imageId);
  const reference = image ? image.title : question.imageId;
  const prompt = question.type === 'image_number_mcq' && question.targetLabel
    ? `図中の番号 ${question.targetLabel}`
    : question.prompt;
  const { point, selectedTermId } = record;
  const selected = selectedTermId ? label(selectedTermId)
    : point ? `画像上の位置 (x ${point.x.toFixed(1)}%, y ${point.y.toFixed(1)}%)`
    : '自己採点';
  return {
    questionId: record.questionId,
    question: [reference, prompt].filter(Boolean).join('\n') || question.id,
    selected,
    answer: label(record.termId),
    correct: record.correct,
  };
}

export function buildCertificatePayload(attempt: TestAttempt): CertificatePayload {
  return {
    certificateId: attempt.certificateId,
    answers: attempt.answers,
    durationSeconds: attempt.durationSeconds,
    participant: {
      name: attempt.name,
      studentId: attempt.studentId,
    },
    testSetId: attempt.testSetId,
    testSetTitleJa: attempt.testSetTitleJa,
    testSetVersion: attempt.testSetVersion,
    choiceLanguageLabel: choiceLanguageModeLabel(attempt.choiceLanguageMode),
    completedAt: attempt.completedAt,
    total: attempt.total,
    correct: attempt.correct,
    score: attempt.score,
    passingScore: attempt.passingScore,
    passed: attempt.passed,
    appVersion: attempt.appVersion,
  };
}

export function testResultFileStem(attempt: TestAttempt): string {
  const datePart = attempt.completedAt.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `anatodrill-result-${attempt.testSetId}-${attempt.choiceLanguageMode}-${datePart}`;
}

export function downloadTestResultJson(attempt: TestAttempt): void {
  const record = buildTestResultRecord(attempt);
  downloadText(`${testResultFileStem(attempt)}.json`, JSON.stringify(record, null, 2), 'application/json');
}

export function downloadTestResultCsv(attempt: TestAttempt): void {
  const record = buildTestResultRecord(attempt);
  const header = RESULT_FIELDS.join(',');
  const row = RESULT_FIELDS.map((field) => csvEscape(record[field])).join(',');
  downloadText(`${testResultFileStem(attempt)}.csv`, `${header}\n${row}\n`, 'text/csv;charset=utf-8');
}
