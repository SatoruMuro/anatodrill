import type { Question, Term } from '../types/anatodrill';
import { prompts } from './challengePrompts.en';
import { notes } from './challengeNotes.en';

// A marked foramen can ask for the nerve passing through it. Never replace
// an unknown authored prompt with a generic structure-identification task.
export function englishPrompt(question: Question): string {
  const prompt = question.prompt.trim();
  if (question.type === 'image_number_mcq' && (!prompt || /^図中の「[0-9]+」で示す構造はどれか。$/.test(prompt))) {
    return 'Which structure is circled?';
  }
  return prompts[prompt] ?? prompt;
}

export function englishExplanation(question: Question, term?: Term) {
  const note = question.explanation?.replace(/^番号\d+は.+?を示しています。/, '') || term?.explanation;
  // The English and Latin names already appear in the answer panel.
  // Japanese glossary entries that merely repeat them need no second paragraph.
  return note ? notes[note] : undefined;
}
