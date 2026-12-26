import { createContext, useContext } from 'react';
import { levelNames, type ChallengeLevel } from './levels';

export type Language = 'ja' | 'en';
export const InterfaceLanguage = createContext<Language>('ja');
const key = 'anatodrill.language';
const legacyKey = 'anatodrill.challenge.language';

export function initialLanguage(link: string | null): Language {
  if (link === 'ja' || link === 'en') return link;
  try {
    return (localStorage.getItem(key) ?? localStorage.getItem(legacyKey)) === 'en' ? 'en' : 'ja';
  } catch {
    return 'ja';
  }
}

// Keep the language selected in this tab when returning to an older history entry.
export function syncLanguageUrl(language: Language, force = false) {
  const url = new URL(window.location.href);
  if (!force && !url.searchParams.has('lang') && url.searchParams.get('challenge') !== '10') return;
  if (url.searchParams.get('lang') === language) return;
  url.searchParams.set('lang', language);
  try { window.history.replaceState(window.history.state, '', url); } catch { /* Embedded preview */ }
}

export function rememberLanguage(language: Language) {
  try {
    localStorage.setItem(key, language);
  } catch {
    syncLanguageUrl(language, true);
    return;
  }
  syncLanguageUrl(language);
}

export const englishLevels: Record<ChallengeLevel, string> = {
  beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', all: 'All levels',
};

export function questionCount(n: number) {
  return n.toLocaleString('en') + (n === 1 ? ' question' : ' questions');
}

export function useLanguage() {
  const language = useContext(InterfaceLanguage);
  const en = language === 'en';
  return { language, en, levels: en ? englishLevels : levelNames,
    t: (ja: string, english: string) => en ? english : ja };
}
