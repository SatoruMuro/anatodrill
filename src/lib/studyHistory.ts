import type { DailyStudy, LearningData, Question, Term } from '../types/anatodrill';
import { addDays, dateKey } from './dates';
import { questionModality } from './modality';
import { isMastered } from './progress';

// Only terms that can be answers count towards the goal. Multiple plates
// and translations of a single structure share one place in the total.
export function studyTerms(questions: readonly Question[], terms: readonly Term[]) {
  const ids = new Set(questions.filter(q => questionModality(q) === 'image').map(q => q.answerTermId));
  return new Map(terms.filter(t => ids.has(t.id)).map(t => [t.id, t]));
}

export function studySummary(data: LearningData, bank: ReadonlyMap<string, Term>) {
  const answered = new Set<string>();
  const mastered = new Set<string>();
  for (const record of Object.values(data.progress)) {
    if (record.modality !== 'image' || !bank.has(record.termId) || !(record.correctCount + record.wrongCount)) continue;
    answered.add(record.termId);
    if (isMastered(record)) mastered.add(record.termId);
  }
  return { answered: answered.size, mastered: mastered.size, masteredIds: mastered, total: bank.size };
}

// One snapshot per local day. Opening an old backup establishes a baseline
// without attributing any of the old answers to the day of import.
export function recordDay(data: LearningData, bank: ReadonlyMap<string, Term>, now: Date, answered = false): LearningData {
  const key = dateKey(now);
  const answers = (data.daily?.[key]?.answers ?? 0) + Number(answered);
  const { mastered } = studySummary(data, bank);
  return { ...data, daily: { ...data.daily, [key]: { answers, mastered } } };
}

export function recentDays(daily: Record<string, DailyStudy>, today: Date) {
  const start = addDays(today, -29);
  const firstKey = dateKey(start);
  let previous: DailyStudy | undefined;
  for (const key of Object.keys(daily).sort()) {
    if (key >= firstKey) break;
    previous = daily[key];
  }
  return Array.from({ length: 30 }, (_, index) => {
    const date = addDays(start, index);
    const key = dateKey(date);
    const entry = daily[key];
    if (entry) previous = entry;
    // A rest day has zero answers and unchanged mastery. Dates before the
    // first snapshot have unknown values, not zeros.
    return { date, key, answers: previous ? entry?.answers ?? 0 : null, mastered: previous?.mastered ?? null };
  });
}
