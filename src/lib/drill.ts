import type {
  DrillPreset,
  DrillQuestionFormat,
  LearningData,
  Question,
  SelectableChoiceLanguageMode,
  Term,
} from '../types/anatodrill';
import { questionSupportsChoiceLanguage } from './choiceLanguage';
import { isWeak, progressKey } from './progress';
import { includesLevel, type Difficulty } from './levels';
import { shuffle } from './random';
import { questionModality } from './modality';

export type DrillRegion = 'all' | 'head_neck' | 'upper_limb' | 'lower_limb' | 'back_spine' | 'thorax' | 'abdomen' | 'pelvis' | 'trunk' | 'general';
export type DrillCategory = 'all' | 'bone' | 'muscle' | 'vessel' | 'nerve' | 'organ' | 'other';

interface PresetCopy {
  label: string;
  description: string;
  hint?: string;
  empty?: string;
}

export const DRILL_PRESET_OPTIONS: Array<{ value: DrillPreset; ja: PresetCopy; en: PresetCopy }> = [
  {
    value: 'today10',
    ja: { label: '10問', description: '選択した範囲からランダムに最大10問' },
    en: { label: '10 questions', description: 'Up to 10 random questions that match your filters.' },
  },
  {
    value: 'twenty',
    ja: { label: '20問', description: '選択した範囲からランダムに最大20問' },
    en: { label: '20 questions', description: 'Up to 20 random questions that match your filters.' },
  },
  {
    value: 'all',
    ja: { label: 'すべて', description: '選択した範囲の全問題' },
    en: { label: 'All questions', description: 'Every question that matches your filters.' },
  },
  {
    value: 'weak10',
    ja: {
      label: '苦手10問', hint: '苦手な用語を復習',
      description: '苦手な用語から最大10問。選択肢の言語を変えずに4回連続正解すると、苦手から外れます。',
      empty: 'この条件で練習する苦手な用語はありません。',
    },
    en: {
      label: '10 weak terms', hint: 'Focus on past mistakes',
      description: 'Practice up to 10 weak terms. Get a term right four times in a row in the same answer language to remove it from this set.',
      empty: 'No weak terms match your filters in this answer language.',
    },
  },
  {
    value: 'unlearned10',
    ja: {
      label: '未学習10問', hint: '未解答の用語に挑戦',
      description: '選んだ言語の選択肢でまだ解いていない用語から最大10問',
      empty: 'この条件の未学習項目はありません。',
    },
    en: {
      label: '10 new terms', hint: 'Try unfamiliar terms',
      description: 'Practice up to 10 terms you haven’t answered in this language yet.',
      empty: 'No new terms match your filters in this answer language.',
    },
  },
];

export const REGION_OPTIONS: Array<{ value: DrillRegion; label: string; englishLabel: string }> = [
  { value: 'all', label: 'すべて', englishLabel: 'All' },
  { value: 'head_neck', label: '頭頸部', englishLabel: 'Head and neck' },
  { value: 'upper_limb', label: '上肢', englishLabel: 'Upper limb' },
  { value: 'lower_limb', label: '下肢', englishLabel: 'Lower limb' },
  { value: 'back_spine', label: '背部・脊柱', englishLabel: 'Back and spine' },
  { value: 'thorax', label: '胸部', englishLabel: 'Thorax' },
  { value: 'abdomen', label: '腹部', englishLabel: 'Abdomen' },
  { value: 'pelvis', label: '骨盤', englishLabel: 'Pelvis' },
  { value: 'trunk', label: '体幹', englishLabel: 'Trunk' },
  { value: 'general', label: '全身・一般', englishLabel: 'General' },
];

export const CATEGORY_OPTIONS: Array<{ value: DrillCategory; label: string; englishLabel: string }> = [
  { value: 'all', label: 'すべて', englishLabel: 'All' },
  { value: 'bone', label: '骨', englishLabel: 'Bones' },
  { value: 'muscle', label: '筋', englishLabel: 'Muscles' },
  { value: 'vessel', label: '血管', englishLabel: 'Blood vessels' },
  { value: 'nerve', label: '神経', englishLabel: 'Nerves' },
  { value: 'organ', label: '内臓・器官', englishLabel: 'Organs' },
  { value: 'other', label: 'その他', englishLabel: 'Other' },
];

export const QUESTION_FORMAT_OPTIONS: Array<{ value: DrillQuestionFormat; label: string; englishLabel: string }> = [
  { value: 'all', label: 'すべて', englishLabel: 'All' },
  { value: 'image', label: '図全体', englishLabel: 'Whole image' },
  { value: 'numbered_plate', label: '図版（丸印）', englishLabel: 'Circled structure' },
];

export function matchesRegion(term: Term, region: DrillRegion, plateRegion?: string): boolean {
  if (region === 'all') return true;
  const value = term.region.trim().toLowerCase();
  // A spinal illustration of the dura belongs with the spine. General terms
  // remain available in the general filter as well as their plate region.
  if (plateRegion && !(value === 'general' && region === 'general')) return plateRegion === region;
  const regions: Record<Exclude<DrillRegion, 'all'>, string[]> = {
    head_neck: ['head and neck', 'neck'],
    upper_limb: ['upper limb', 'shoulder'],
    lower_limb: ['lower limb', 'knee'],
    back_spine: ['back', 'spine'],
    thorax: ['thorax'],
    abdomen: ['abdomen'],
    pelvis: ['pelvis'],
    trunk: ['trunk'],
    general: ['general'],
  };
  return regions[region].includes(value);
}

export function categoryGroup(term: Term): Exclude<DrillCategory, 'all'> {
  const value = term.category.trim().toLowerCase();
  if (value === 'bone') return 'bone';
  if (value === 'muscle') return 'muscle';
  if (['artery', 'vein', 'vessel', 'vascular'].includes(value)) return 'vessel';
  if (['nerve', 'nervous system', 'brain', 'meninges'].includes(value)) return 'nerve';
  if (['organ', 'viscera', 'gland', 'heart', 'sensory organ'].includes(value)) return 'organ';
  return 'other';
}

function matchesQuestionFormat(question: Question, format: DrillQuestionFormat): boolean {
  if (format === 'all') return true;
  if (format === 'numbered_plate') return question.type === 'image_number_mcq';
  if (format === 'hotspot') return question.type === 'image_hotspot';
  return question.type === 'image_label_mcq' || question.type === 'single_image_mcq';
}

export type DrillScope = 'core' | 'all';

export interface DrillFilters {
  levels?: Difficulty[];
  choiceLanguageMode: SelectableChoiceLanguageMode;
  region: DrillRegion;
  category: DrillCategory;
  questionFormat: DrillQuestionFormat;
}

// Give each term the same chance even when several plates cover one structure.
export function buildChallengeQueue(eligible: readonly Question[]): Question[] {
  const byTerm = new Map<string, Question>();
  for (const question of shuffle(eligible)) byTerm.set(question.answerTermId, question);
  return shuffle([...byTerm.values()]).slice(0, 10);
}

export function filterDrillQuestions(
  questions: readonly Question[],
  termsById: ReadonlyMap<string, Term>,
  filters: DrillFilters,
): Question[] {
  return questions.filter((question) => {
    const term = termsById.get(question.answerTermId);
    return Boolean(
      term &&
        includesLevel(filters.levels ?? [], term.difficulty) &&
        questionSupportsChoiceLanguage(question, filters.choiceLanguageMode, termsById) &&
        matchesRegion(term, filters.region, question.plateRegion) &&
        (filters.category === 'all' || categoryGroup(term) === filters.category) &&
        matchesQuestionFormat(question, filters.questionFormat),
    );
  });
}

function progressFor(question: Question, data: LearningData, mode: SelectableChoiceLanguageMode) {
  return data.progress[progressKey(question.answerTermId, mode, questionModality(question))];
}

function uniqueQuestionPerSkill(questions: Question[]): Question[] {
  const seen = new Set<string>();
  return questions.filter((question) => {
    const key = `${question.answerTermId}::${questionModality(question)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildDrillQueue(
  eligibleQuestions: readonly Question[],
  preset: DrillPreset,
  data: LearningData,
  choiceLanguageMode: SelectableChoiceLanguageMode,
): Question[] {
  if (preset === 'all') return shuffle(eligibleQuestions);
  if (preset === 'today10') return shuffle(eligibleQuestions).slice(0, 10);
  if (preset === 'twenty') return shuffle(eligibleQuestions).slice(0, 20);

  if (preset === 'unlearned10') {
    return uniqueQuestionPerSkill(
      shuffle(eligibleQuestions).filter((question) => !progressFor(question, data, choiceLanguageMode)),
    ).slice(0, 10);
  }

  const weakQuestions = shuffle(eligibleQuestions)
    .filter((question) => isWeak(progressFor(question, data, choiceLanguageMode)))
    .sort((a, b) => {
      const aProgress = progressFor(a, data, choiceLanguageMode)!;
      const bProgress = progressFor(b, data, choiceLanguageMode)!;
      if (aProgress.wrongCount !== bProgress.wrongCount) return bProgress.wrongCount - aProgress.wrongCount;
      if (aProgress.level !== bProgress.level) return aProgress.level - bProgress.level;
      return (Date.parse(bProgress.lastWrongAt ?? '') || 0) - (Date.parse(aProgress.lastWrongAt ?? '') || 0);
    });
  return uniqueQuestionPerSkill(weakQuestions).slice(0, 10);
}

export function countDrillCandidates(
  eligibleQuestions: readonly Question[],
  preset: DrillPreset,
  data: LearningData,
  choiceLanguageMode: SelectableChoiceLanguageMode,
): number {
  return buildDrillQueue(eligibleQuestions, preset, data, choiceLanguageMode).length;
}
