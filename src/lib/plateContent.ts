import type { AnatomyImage, Question, Term } from '../types/anatodrill';
import { englishExplanation, englishPrompt } from './challengeContent';
import type { Language } from './language';
import { plateTitles } from './plateTitles.en';

export function plateTitle(image: AnatomyImage, language: Language): string {
  return language === 'en' ? plateTitles[image.title] ?? image.title : image.title;
}

// The list keeps the plate's original numbers, while practice hides them.
export function listPrompt(question: Question): string {
  if (question.targetLabel && /^図中の「[0-9]+」で示す構造はどれか。$/.test(question.prompt.trim())) {
    return `Which structure is indicated by label ${question.targetLabel}?`;
  }
  return englishPrompt(question);
}

// Index both languages regardless of the current interface language.
export function questionSearchText(question: Question, term?: Term, image?: AnatomyImage): string {
  return [
    question.id, question.prompt, question.explanation, question.answerTermId, question.imageId,
    term?.japanese, term?.english, term?.latin, image?.title, image && plateTitle(image, 'en'),
    listPrompt(question), englishExplanation(question, term),
  ].join('\n').normalize('NFKC').toLowerCase();
}
