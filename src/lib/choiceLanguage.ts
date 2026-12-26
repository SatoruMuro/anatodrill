import type { Language } from './language';
import type { ChoiceLanguageMode, Question, SelectableChoiceLanguageMode, Term } from '../types/anatodrill';

interface ChoiceLanguageOption {
  value: SelectableChoiceLanguageMode;
  label: string;
  englishLabel: string;
  englishDescription: string;
  drillLabel: string;
  testLabel: string;
  description: string;
}

export const CHOICE_LANGUAGE_OPTIONS: readonly ChoiceLanguageOption[] = [
  {
    value: 'trilingual',
    englishLabel: 'Japanese / English / Latin',
    englishDescription: 'Each choice shows the term in Japanese, English and Latin.',
    label: '日本語・英語・ラテン語併記',
    drillLabel: '3言語併記',
    testLabel: '3言語併記テスト',
    description: '選択肢を「日本語 / 英語 / ラテン語」で表示します。',
  },
  {
    value: 'japanese',
    englishLabel: 'Japanese',
    englishDescription: 'Answer choices appear in Japanese only.',
    label: '日本語のみ',
    drillLabel: '日本語',
    testLabel: '日本語テスト',
    description: '選択肢を日本語だけで表示します。',
  },
  {
    value: 'english',
    englishLabel: 'English',
    englishDescription: 'Answer choices appear in English only.',
    label: '英語のみ',
    drillLabel: '英語',
    testLabel: '英語テスト',
    description: '選択肢を英語だけで表示します。',
  },
  {
    value: 'latin',
    englishLabel: 'Latin',
    englishDescription: 'Answer choices appear in Latin only.',
    label: 'ラテン語のみ',
    drillLabel: 'ラテン語',
    testLabel: 'ラテン語テスト',
    description: '選択肢をラテン語だけで表示します。',
  },
];

export function isChoiceLanguageMode(value: unknown): value is ChoiceLanguageMode {
  return value === 'trilingual' || value === 'japanese' || value === 'english' || value === 'latin' || value === 'bilingual';
}

export function choiceLanguageModeLabel(mode: ChoiceLanguageMode, language: Language = 'ja'): string {
  if (mode === 'bilingual') {
    return language === 'en' ? 'Japanese / English (legacy)' : '日本語・英語併記（旧形式）';
  }

  const option = CHOICE_LANGUAGE_OPTIONS.find(option => option.value === mode);
  return (language === 'en' ? option?.englishLabel : option?.label) ?? mode;
}

export function termChoiceLabel(term: Term, mode: ChoiceLanguageMode): string {
  if (mode === 'japanese') {
    return term.japanese;
  }
  if (mode === 'english') {
    return term.english;
  }
  if (mode === 'latin') {
    return term.latin;
  }
  if (mode === 'bilingual') {
    return `${term.japanese} / ${term.english}`;
  }

  return `${term.japanese} / ${term.english} / ${term.latin}`;
}

function requestedAnswerLanguage(question: Question): SelectableChoiceLanguageMode | null {
  const prompt = question.prompt.trim();
  if (/対応する日本語|日本語(?:名)?はどれ/.test(prompt)) {
    return 'japanese';
  }
  if (/対応する英語|英語(?:名)?はどれ/.test(prompt)) {
    return 'english';
  }
  if (/対応するラテン語|ラテン語(?:名)?はどれ/.test(prompt)) {
    return 'latin';
  }
  return null;
}

function termSupportsMode(term: Term, mode: ChoiceLanguageMode): boolean {
  if (mode === 'japanese') {
    return Boolean(term.japanese.trim());
  }
  if (mode === 'english') {
    return Boolean(term.english.trim());
  }
  if (mode === 'latin') {
    return Boolean(term.latin.trim());
  }
  if (mode === 'bilingual') {
    return Boolean(term.japanese.trim() && term.english.trim());
  }
  return Boolean(term.japanese.trim() && term.english.trim() && term.latin.trim());
}

export function questionSupportsChoiceLanguage(
  question: Question,
  mode: ChoiceLanguageMode,
  termsById: ReadonlyMap<string, Term>,
): boolean {
  const requestedLanguage = requestedAnswerLanguage(question);
  if (requestedLanguage && mode !== 'bilingual' && mode !== requestedLanguage) {
    return false;
  }

  const termIds = new Set([...question.choices, question.answerTermId]);
  return [...termIds].every((termId) => {
    const term = termsById.get(termId);
    return Boolean(term && termSupportsMode(term, mode));
  });
}
