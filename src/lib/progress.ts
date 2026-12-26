import type {
  ChoiceLanguageMode,
  LearningData,
  LearningModality,
  Question,
  Term,
  TermProgress,
} from '../types/anatodrill';
import { addDays, isTodayOrEarlier } from './dates';
import { questionSupportsChoiceLanguage } from './choiceLanguage';
import { shuffle } from './random';
import { questionModality } from './modality';

const MASTERY_LEVEL = 4;

const REVIEW_INTERVAL_DAYS: Record<number, number> = {
  0: 0,
  1: 1,
  2: 3,
  3: 7,
  4: 14,
  5: 30,
};

export function createEmptyLearningData(): LearningData {
  return {
    schemaVersion: 2,
    progress: {},
    attempts: [],
  };
}

export function progressKey(
  termId: string,
  choiceLanguageMode: ChoiceLanguageMode,
  modality: LearningModality,
): string {
  return `${choiceLanguageMode}::${modality}::${termId}`;
}

export function createInitialProgress(
  termId: string,
  choiceLanguageMode: ChoiceLanguageMode,
  modality: LearningModality,
): TermProgress {
  return {
    termId,
    choiceLanguageMode,
    modality,
    correctCount: 0,
    wrongCount: 0,
    lastAnsweredAt: null,
    lastWrongAt: null,
    nextReviewAt: null,
    level: 0,
  };
}

export function updateProgressRecord(
  existing: TermProgress | undefined,
  termId: string,
  choiceLanguageMode: ChoiceLanguageMode,
  modality: LearningModality,
  correct: boolean,
  answeredAt = new Date(),
  imageId?: string,
): TermProgress {
  const base = existing ?? createInitialProgress(termId, choiceLanguageMode, modality);
  const nextLevel = correct ? Math.min(5, base.level + 1) : 0;
  const intervalDays = correct ? REVIEW_INTERVAL_DAYS[nextLevel] : REVIEW_INTERVAL_DAYS[0];

  return {
    termId,
    choiceLanguageMode,
    modality,
    correctCount: base.correctCount + (correct ? 1 : 0),
    wrongCount: base.wrongCount + (correct ? 0 : 1),
    lastAnsweredAt: answeredAt.toISOString(),
    ...(modality === 'image' && imageId ? { lastImageId: imageId } : {}),
    lastWrongAt: correct ? base.lastWrongAt : answeredAt.toISOString(),
    nextReviewAt: addDays(answeredAt, intervalDays).toISOString(),
    level: nextLevel,
  };
}

function hasAnswered(record: TermProgress): boolean {
  return record.correctCount + record.wrongCount > 0;
}

export function isMastered(record: TermProgress): boolean {
  return record.level >= MASTERY_LEVEL;
}

export function isWeak(record: TermProgress | undefined): boolean {
  return !!record && hasAnswered(record) && !isMastered(record) && (record.wrongCount > 0 || record.level < 2);
}

function isDue(record: TermProgress, today: Date): boolean {
  return hasAnswered(record) && isTodayOrEarlier(record.nextReviewAt, today);
}

export interface ReviewItem {
  question: Question;
  choiceLanguageMode: ChoiceLanguageMode;
}

export function dueQuestions(
  questions: readonly Question[],
  data: LearningData,
  termsById: ReadonlyMap<string, Term>,
  today = new Date(),
): ReviewItem[] {
  const due = Object.values(data.progress)
    .filter(record => record.modality === 'image' && record.choiceLanguageMode !== 'bilingual' && isDue(record, today));
  if (!due.length) return [];

  // Several plates can test the same progress record. Pick one so a single
  // review cannot advance the interval multiple times for the same skill.
  const byTerm = new Map<string, Question[]>();
  for (const question of shuffle(questions)) {
    if (questionModality(question) !== 'image') continue;
    const group = byTerm.get(question.answerTermId) ?? [];
    group.push(question);
    byTerm.set(question.answerTermId, group);
  }
  const queue: ReviewItem[] = [];
  for (const record of shuffle(due).sort((a, b) => b.wrongCount - a.wrongCount || a.level - b.level)) {
    const { termId, choiceLanguageMode } = record;
    const eligible = byTerm.get(termId)?.filter(q => questionSupportsChoiceLanguage(q, choiceLanguageMode, termsById));
    if (!eligible?.length) continue;
    // Different questions can point to the same illustration.
    const question = eligible.find(q => q.imageId && q.imageId !== record.lastImageId) ?? eligible[0];
    queue.push({ question, choiceLanguageMode });
  }
  return queue;
}

export function progressSummary(
  terms: readonly Term[],
  data: LearningData,
  choiceLanguageMode?: ChoiceLanguageMode,
  modality?: LearningModality,
) {
  const records = Object.values(data.progress).filter(
    (record) =>
      hasAnswered(record) &&
      (!choiceLanguageMode || record.choiceLanguageMode === choiceLanguageMode) &&
      (!modality || record.modality === modality),
  );
  const answered = new Set(records.map((record) => record.termId)).size;
  const mastered = new Set(records.filter(isMastered).map((record) => record.termId)).size;
  const today = new Date();
  const due = records.filter(record => isDue(record, today)).length;
  const weak = records.filter(isWeak).length;
  const wrong = records.reduce((sum, record) => sum + record.wrongCount, 0);
  const correct = records.reduce((sum, record) => sum + record.correctCount, 0);

  return {
    answered,
    mastered,
    due,
    weak,
    correct,
    wrong,
    total: terms.length,
  };
}
