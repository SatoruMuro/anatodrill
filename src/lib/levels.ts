// This order also defines the bits in published assignment URLs.
export const difficulties = ['beginner', 'intermediate', 'advanced'] as const;
export type Difficulty = typeof difficulties[number];
export type ChallengeLevel = Difficulty | 'all';
export const levelNames: Record<ChallengeLevel, string> = {
  beginner: '初級', intermediate: '中級', advanced: '上級', all: '全レベル',
};

export function levelLabel(selection: readonly Difficulty[], names = levelNames, separator = '・') {
  return selection.length ? difficulties.filter(d => selection.includes(d)).map(d => names[d]).join(separator) : names.all;
}

export function includesLevel(selection: readonly Difficulty[], difficulty?: Difficulty) {
  return !selection.length || (!!difficulty && selection.includes(difficulty));
}

const key = 'anatodrill.challenge.level';
export function initialLevel(link: string | null): ChallengeLevel {
  let level = link;
  try { level ??= localStorage.getItem(key); } catch { /* session only */ }
  return level === 'all' ? 'all' : difficulties.find(d => d === level) ?? 'beginner';
}

export function rememberLevel(level: ChallengeLevel) {
  try { localStorage.setItem(key, level); } catch { /* session only */ }
}
