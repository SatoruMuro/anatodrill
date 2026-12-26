import type { DailyStudy, LearningData, LearningModality, TermProgress, TestAnswer, TestAttempt } from '../types/anatodrill';
import { isChoiceLanguageMode } from './choiceLanguage';
import { APP_NAME, APP_VERSION } from './constants';
import { createEmptyLearningData, progressKey } from './progress';

const STORAGE_KEY = 'anatodrill.learningData.v2';
const LEGACY_STORAGE_KEY = 'anatodrill.learningData.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLearningModality(value: unknown): value is LearningModality {
  return value === 'text' || value === 'image';
}

function normalizeProgress(value: unknown, knownTermIds: Set<string>, fallbackModality?: LearningModality): TermProgress | null {
  if (!isRecord(value)) return null;

  const termId = value.termId;
  const level = value.level;
  const modality = isLearningModality(value.modality) ? value.modality : fallbackModality;
  const choiceLanguageMode = isChoiceLanguageMode(value.choiceLanguageMode) ? value.choiceLanguageMode : 'bilingual';
  if (
    typeof termId !== 'string' || !knownTermIds.has(termId) || !modality ||
    typeof value.correctCount !== 'number' || !Number.isFinite(value.correctCount) || value.correctCount < 0 ||
    typeof value.wrongCount !== 'number' || !Number.isFinite(value.wrongCount) || value.wrongCount < 0 ||
    (typeof value.lastAnsweredAt !== 'string' && value.lastAnsweredAt !== null) ||
    (typeof value.lastWrongAt !== 'string' && value.lastWrongAt !== null && value.lastWrongAt !== undefined) ||
    (typeof value.nextReviewAt !== 'string' && value.nextReviewAt !== null) ||
    typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 5
  ) return null;

  return {
    termId,
    choiceLanguageMode,
    modality,
    correctCount: value.correctCount,
    wrongCount: value.wrongCount,
    lastAnsweredAt: value.lastAnsweredAt,
    ...(modality === 'image' && typeof value.lastImageId === 'string' && value.lastImageId.trim()
      ? { lastImageId: value.lastImageId.trim() } : {}),
    lastWrongAt: typeof value.lastWrongAt === 'string' ? value.lastWrongAt : null,
    nextReviewAt: value.nextReviewAt,
    level,
  };
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeAnswers(value: unknown, total: number, correct: number): TestAnswer[] | undefined {
  // Older attempts have totals only. Never invent or print a partial answer sheet.
  if (!Array.isArray(value) || !value.length || value.length !== total) return undefined;
  const answers: TestAnswer[] = [];
  for (const item of value) {
    if (!isRecord(item)) return undefined;
    const { questionId, question, selected, answer, correct } = item;
    if (typeof questionId !== 'string' || !questionId || typeof question !== 'string' || !question ||
        typeof selected !== 'string' || !selected || typeof answer !== 'string' || !answer ||
        typeof correct !== 'boolean') return undefined;
    answers.push({ questionId, question, selected, answer, correct });
  }
  return answers.filter(item => item.correct).length === correct ? answers : undefined;
}

function normalizeAttempt(value: unknown): TestAttempt | null {
  if (!isRecord(value)) return null;
  const id = stringValue(value.id);
  const name = stringValue(value.name);
  const studentId = stringValue(value.studentId);
  const testSetId = stringValue(value.testSetId) ?? stringValue(value.testSet);
  const testSetTitleJa = stringValue(value.testSetTitleJa) ?? testSetId;
  const testSetVersion = stringValue(value.testSetVersion) ?? 'unknown';
  const choiceLanguageMode = isChoiceLanguageMode(value.choiceLanguageMode) ? value.choiceLanguageMode : 'bilingual';
  const completedAt = stringValue(value.completedAt);
  const total = finiteNumber(value.total);
  const correct = finiteNumber(value.correct);
  const score = finiteNumber(value.score);
  const passingScore = finiteNumber(value.passingScore) ?? 80;
  const durationSeconds = finiteNumber(value.durationSeconds);
  const certificateId = stringValue(value.certificateId) ?? id;
  const appVersion = stringValue(value.appVersion);
  if (
    !id || !name || studentId === null || !testSetId || !testSetTitleJa || !testSetVersion || !completedAt ||
    total === null || total < 0 || correct === null || correct < 0 || score === null || score < 0 || score > 100 ||
    passingScore < 0 || passingScore > 100 || typeof value.passed !== 'boolean' || durationSeconds === null ||
    durationSeconds < 0 || !certificateId || !appVersion
  ) return null;
  return {
    answers: normalizeAnswers(value.answers, total, correct),
    id, name, studentId, testSetId, testSetTitleJa, testSetVersion, choiceLanguageMode, completedAt,
    total, correct, score, passingScore, passed: value.passed, durationSeconds, certificateId, appVersion,
  };
}

function normalizeAttempts(value: unknown): TestAttempt[] | null {
  if (!Array.isArray(value)) return null;
  const attempts = value.map(normalizeAttempt);
  return attempts.every((attempt): attempt is TestAttempt => Boolean(attempt)) ? attempts : null;
}

function readDaily(value: unknown): Record<string, DailyStudy> | null {
  if (!isRecord(value)) return null;
  const daily: Record<string, DailyStudy> = {};
  for (const [key, day] of Object.entries(value)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    const date = new Date(key);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== key || !isRecord(day)) return null;
    const { answers, mastered } = day;
    if (typeof answers !== 'number' || !Number.isSafeInteger(answers) || answers < 0 ||
        typeof mastered !== 'number' || !Number.isSafeInteger(mastered) || mastered < 0) return null;
    daily[key] = { answers, mastered };
  }
  return daily;
}

function validateV2LearningData(value: unknown, knownTermIds: Set<string>): LearningData | null {
  if (!isRecord(value) || value.schemaVersion !== 2 || !isRecord(value.progress)) return null;
  const attempts = normalizeAttempts(value.attempts);
  if (!attempts) return null;
  const progress: Record<string, TermProgress> = {};
  for (const [key, record] of Object.entries(value.progress)) {
    const normalized = normalizeProgress(record, knownTermIds);
    if (!normalized) return null;
    const normalizedKey = progressKey(normalized.termId, normalized.choiceLanguageMode, normalized.modality);
    if (key !== normalizedKey) return null;
    progress[normalizedKey] = normalized;
  }
  const daily = readDaily(value.daily ?? {});
  if (!daily) return null;
  return { schemaVersion: 2, progress, attempts, daily };
}

function migrateLegacyLearningData(value: unknown, knownTermIds: Set<string>): LearningData | null {
  if (!isRecord(value) || !isRecord(value.progress)) return null;
  if ('schemaVersion' in value && value.schemaVersion !== 1) return null;
  const attempts = normalizeAttempts(value.attempts);
  if (!attempts) return null;
  const progress: Record<string, TermProgress> = {};
  for (const record of Object.values(value.progress)) {
    const embeddedModality = isRecord(record) && isLearningModality(record.modality) ? record.modality : null;
    // The v1 schema did not retain question modality. Preserve its full counters in
    // text and leave image unlearned instead of falsely claiming image mastery.
    const targetModalities: LearningModality[] = [embeddedModality ?? 'text'];
    for (const modality of targetModalities) {
      const normalized = normalizeProgress(record, knownTermIds, modality);
      if (!normalized) return null;
      progress[progressKey(normalized.termId, normalized.choiceLanguageMode, modality)] = { ...normalized, modality };
    }
  }
  return { schemaVersion: 2, progress, attempts };
}

export function validateLearningData(value: unknown, knownTermIds: Set<string>): LearningData | null {
  return validateV2LearningData(value, knownTermIds) ?? migrateLegacyLearningData(value, knownTermIds);
}

function parseStored(key: string, knownTermIds: Set<string>): LearningData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return validateLearningData(JSON.parse(raw) as unknown, knownTermIds);
  } catch {
    return null;
  }
}

export function loadLearningData(knownTermIds: Set<string>): LearningData {
  return parseStored(STORAGE_KEY, knownTermIds) ?? parseStored(LEGACY_STORAGE_KEY, knownTermIds) ?? createEmptyLearningData();
}

export function saveLearningData(data: LearningData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function buildBackup(data: LearningData) {
  return { appName: APP_NAME, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), data };
}

export function parseBackupFile(value: unknown, knownTermIds: Set<string>): LearningData | null {
  const candidate = isRecord(value) && 'data' in value ? value.data : value;
  return validateLearningData(candidate, knownTermIds);
}
