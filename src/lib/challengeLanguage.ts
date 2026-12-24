import { createContext, useContext } from 'react';
import { levelNames, type ChallengeLevel } from './levels';

export type Language = 'ja' | 'en';
export const ChallengeLanguage = createContext<Language>('ja');
const key = 'anatodrill.challenge.language';

export function initialLanguage(link: string | null): Language {
  if (link === 'ja' || link === 'en') return link;
  try { return localStorage.getItem(key) === 'en' ? 'en' : 'ja'; }
  catch { return 'ja'; }
}

export function rememberLanguage(language: Language) {
  try { localStorage.setItem(key, language); } catch { /* Keep the in-memory setting. */ }
  const url = new URL(window.location.href);
  if (url.searchParams.has('lang') || url.searchParams.get('challenge') === '10') {
    url.searchParams.set('lang', language);
    try { window.history.replaceState(window.history.state, '', url); } catch { /* Embedded preview. */ }
  }
}

export const englishLevels: Record<ChallengeLevel, string> = {
  beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', all: 'All levels',
};

export function useChallengeLanguage() {
  const language = useContext(ChallengeLanguage);
  const en = language === 'en';
  return { language, en, levels: en ? englishLevels : levelNames,
    t: (ja: string, english: string) => en ? english : ja };
}
