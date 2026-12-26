import type { Question, SelectableChoiceLanguageMode, Term } from '../types/anatodrill';
import { englishLevels, type Language } from './language';
import { difficulties, includesLevel, levelLabel, type Difficulty } from './levels';
import { questionSupportsChoiceLanguage } from './choiceLanguage';
import { CATEGORY_OPTIONS, REGION_OPTIONS, categoryGroup, matchesRegion, type DrillScope } from './drill';

// Keep the bit order stable. Published links must survive UI reordering.
const regions = ['head_neck', 'upper_limb', 'lower_limb', 'back_spine', 'thorax', 'abdomen', 'pelvis', 'trunk', 'general'] as const;
const categories = ['bone', 'muscle', 'vessel', 'nerve', 'organ', 'other', 'artery', 'vein'] as const;
const languages = ['trilingual', 'japanese', 'english', 'latin'] as const;
export const regionChoices = REGION_OPTIONS.slice(1);
export const categoryChoices = [
  ...CATEGORY_OPTIONS.slice(1).map(o => o.value === 'vessel' ? { ...o, label: '血管全体' } : o),
  { value: 'artery', label: '動脈', englishLabel: 'Arteries' }, { value: 'vein', label: '静脈', englishLabel: 'Veins' },
];

export interface Assignment {
  scope: DrillScope;
  levels?: Difficulty[]; // absent only on pre-level C/F links
  regions: string[];
  categories: string[];
  mode: SelectableChoiceLanguageMode;
  count: number;
  pass: number;
}

export const defaultSettings: Assignment = {
  scope: 'all', levels: [], regions: [], categories: [], mode: 'trilingual', count: 30, pass: 80,
};

export function assignmentPool(questions: Question[], terms: Map<string, Term>, config: Assignment) {
  const { scope, regions: areas, categories: groups, mode } = config;
  return questions.filter(q => {
    const term = terms.get(q.answerTermId);
    if (!term || (scope === 'core' && !term.core) || !q.imageId) return false;
    if (!includesLevel(config.levels ?? [], term.difficulty)) return false;
    if (areas.length && !regions.some(r => areas.includes(r) && matchesRegion(term, r, q.plateRegion))) return false;
    if (groups.length && !groups.includes(categoryGroup(term)) && !groups.includes(term.category)) return false;
    return questionSupportsChoiceLanguage(q, mode, terms);
  });
}

// The default title is also stored in certificates and checked on submission.
export function assignmentTitle(config: Assignment, language: Language = 'ja') {
  const en = language === 'en';
  const label = (list: {value: string; label: string; englishLabel: string}[], selected: string[], fallback: string) =>
    selected.length ? list.filter(o => selected.includes(o.value))
      .map(o => en ? o.englishLabel : o.label).join(en ? ', ' : '・') : fallback;
  const area = label(regionChoices, config.regions, en ? 'All regions' : '全部位');
  const group = label(categoryChoices, config.categories, en ? 'All structures' : '全カテゴリ');
  const level = config.levels
    ? (en ? levelLabel(config.levels, englishLevels, ', ') : levelLabel(config.levels))
    : config.scope === 'core' ? (en ? 'Core' : '基本編') : (en ? 'Extended' : '発展編');
  return [level, area, group].join(en ? ' · ' : ' ／ ');
}

function mask(options: readonly string[], selected: string[]) {
  return options.reduce((n, v, i) => selected.includes(v) ? n + (1 << i) : n, 0).toString(36);
}

export function assignmentCode(config: Assignment, id: string) {
  const scope = config.levels ? 'L' + mask(difficulties, config.levels) : config.scope === 'core' ? 'C' : 'F';
  return ['A1', id, scope, mask(regions, config.regions),
    mask(categories, config.categories), languages.indexOf(config.mode), config.count, config.pass].join('-').toUpperCase();
}

export function parseAssignment(code: string): Assignment | null {
  const match = /^A1-([A-F0-9]{8})-([CF]|L[0-6])-([A-Z0-9]{1,2})-([A-Z0-9]{1,2})-([0-3])-([1-9]\d{0,5})-([1-9]\d?|100)$/.exec(code);
  if (!match) return null;
  const [, id, scope, area, group, mode, count, pass] = match;
  const config: Assignment = {
    scope: scope === 'C' ? 'core' : 'all',
    ...(scope.startsWith('L') ? {levels: difficulties.filter((_, i) => Number(scope[1]) & (1 << i))} : {}),
    regions: regions.filter((_, i) => parseInt(area, 36) & (1 << i)),
    categories: categories.filter((_, i) => parseInt(group, 36) & (1 << i)),
    mode: languages[Number(mode)], count: Number(count), pass: Number(pass),
  };
  return assignmentCode(config, id) === code ? config : null;
}

export function assignmentUrl(code: string, language: Language = 'ja') {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set('test', code);
  if (language === 'en') url.searchParams.set('lang', language);
  return url.href;
}

export function requiredCorrect(count: number, pass: number) {
  return Math.ceil(count * pass / 100);
}
