import type {
  AnatomyImage, AnswerRecord, CertificatePayload, Question, Term, TestAnswer, TestAttempt, TestResultRecord, TestSet,
} from '../types/anatodrill';
import { choiceLanguageModeLabel, termChoiceLabel } from './choiceLanguage';
import { assignmentTitle, parseAssignment } from './assignment';
import { englishLevels, type Language } from './language';
import { difficulties } from './levels';
import { prompts } from './challengePrompts.en';
import { plateTitles } from './plateTitles.en';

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

export function englishTestTitle(attempt: TestAttempt, set?: TestSet) {
  const id = attempt.testSetId;
  if (id === 'all_range') return 'All levels';
  if (id.startsWith('levels-')) {
    const selected = id.split('-').slice(1);
    const names = difficulties.filter(d => selected.includes(d)).map(d => englishLevels[d]);
    if (names.length && names.length === selected.length) return names.join(', ');
  }
  const assignment = parseAssignment(id);
  if (assignment) return assignmentTitle(assignment, 'en');
  return set?.titleEn || attempt.testSetTitleJa;
}

// Use the saved caption and prompt, even if the live question has since changed.
export function englishCertificateQuestion(question: string) {
  return question.split('\n').map(line => plateTitles[line] ?? prompts[line] ??
    line.replace(/^図中の番号 (\d+)$/, 'Label $1')).join('\n');
}

export function buildCertificatePayload(attempt: TestAttempt, language: Language = 'ja', set?: TestSet): CertificatePayload {
  return {
    certificateId: attempt.certificateId,
    language,
    answers: language === 'en' ? attempt.answers?.map(a => ({
      ...a, question: englishCertificateQuestion(a.question),
    })) : attempt.answers,
    durationSeconds: attempt.durationSeconds,
    participant: {
      name: attempt.name,
      studentId: attempt.studentId,
    },
    testSetId: attempt.testSetId,
    testSetTitle: language === 'en' ? englishTestTitle(attempt, set) : attempt.testSetTitleJa,
    testSetVersion: attempt.testSetVersion,
    choiceLanguageLabel: choiceLanguageModeLabel(attempt.choiceLanguageMode, language),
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
