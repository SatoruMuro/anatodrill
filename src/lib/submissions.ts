import { parseAssignment, assignmentTitle, requiredCorrect } from './assignment';
import { choiceLanguageModeLabel } from './choiceLanguage';
import { certificateText } from './certificateText';
import type { Language } from './language';
import { plateTitles } from './plateTitles.en';
import { prompts } from './challengePrompts.en';

const readErrors = {
  invalid: ['AnatoDrillの合格証を読み取れません', 'Could not read an AnatoDrill certificate'],
  unreadable: ['読取不可（形式・破損・パスワード等）', 'Unreadable PDF. Check the file format, damage or password protection.'],
  pages: ['ページの欠落・順序・証明書IDを確認してください', 'Check for missing pages, incorrect page order or a missing certificate ID'],
  idMismatch: ['ページ間で証明書IDが不一致', 'Certificate IDs differ across pages'],
  answerPage: ['解答ページを確認してください', 'Check the answer pages'],
  answerRows: ['解答欄を読み取れません', 'Could not read the answers'],
  order: ['解答記録の順序・内容を確認してください', 'Check the order and content of the answers'],
};

export type ReadError = keyof typeof readErrors | keyof typeof certificateText.ja.fields;

function readErrorMessage(error: ReadError, language: Language) {
  if (error in readErrors) return readErrors[error as keyof typeof readErrors][language === 'en' ? 1 : 0];
  const label = certificateText[language].fields[error as keyof typeof certificateText.ja.fields];
  return language === 'en' ? 'Could not read the ' + label.toLowerCase() + ' field' : label + 'を読み取れません';
}

export interface ResponseRow {
  question: string;
  selected: string;
  answer: string;
  correct: boolean;
}
export interface Certificate {
  interfaceLanguage?: Language;
  name: string;
  studentId: string;
  date: string;
  duration: number;
  scope: string;
  language: string;
  code: string;
  score: number;
  pass: number;
  correct: number;
  total: number;
  id: string;
  answers: ResponseRow[];
}

export interface Submission {
  file: string;
  certificate?: Certificate;
  error?: ReadError;
}

export type ReviewRow = Submission & {
  no: number;
  checks: string[];
  duplicateId: string;
  duplicateOrder: string;
  duplicateAnswers: string;
};

export const compact = (s: string) => s.normalize('NFKC').replace(/\s/g, '');

// PDF text extraction loses line breaks. Match translated reissues by caption
// and prompt, without changing the printed values shown to the teacher.
const captions = Object.entries(plateTitles).map(([ja, en]) => [compact(ja), compact(en)])
  .sort(([a], [b]) => b.length - a.length);
const questions = new Map(Object.entries(prompts).map(([ja, en]) => [compact(ja), compact(en)]));

export function questionKey(question: string) {
  const value = compact(question);
  const match = captions.find(([ja]) => value.startsWith(ja));
  if (!match) return value;
  const prompt = value.slice(match[0].length);
  return match[1] + (questions.get(prompt) ?? prompt.replace(/^図中の番号(\d+)$/, 'Label$1'));
}

// Group by the visible content. Different issue dates and names do not affect matching.
function groups(rows: Submission[], key: (c: Certificate) => string) {
  const numbers = new Map<string, number[]>();
  const keys = rows.map(({certificate}, i) => {
    const k = certificate && key(certificate);
    if (k) {
      if (!numbers.has(k)) numbers.set(k, []);
      numbers.get(k)!.push(i + 1);
    }
    return k;
  });
  return (i: number) => (numbers.get(keys[i] ?? '') ?? []).filter(n => n !== i + 1).join(', ');
}

export function reviewSubmissions(rows: Submission[], expected: string, language: Language = 'ja'): ReviewRow[] {
  const t = (ja: string, en: string) => language === 'en' ? en : ja;
  const ids = groups(rows, c => c.id);
  const order = groups(rows, c => c.answers.length ? JSON.stringify(c.answers.map(a => questionKey(a.question))) : '');
  const responses = groups(rows, c => c.answers.length ? JSON.stringify(c.answers.map(a =>
    [questionKey(a.question), compact(a.selected), compact(a.answer), a.correct])) : '');
  return rows.map((row, i) => {
    const checks: string[] = [];
    const c = row.certificate;
    const duplicateId = ids(i), duplicateOrder = order(i), duplicateAnswers = responses(i);
    if (row.error) checks.push(readErrorMessage(row.error, language));
    if (c) {
      if (expected && c.code !== expected) checks.push(t('配布した課題と異なります', 'Different assignment'));
      if (c.code) {
        const config = parseAssignment(c.code);
        if (!config || config.count !== c.total || config.pass !== c.pass ||
            compact(assignmentTitle(config, c.interfaceLanguage)) !== compact(c.scope) ||
            compact(choiceLanguageModeLabel(config.mode, c.interfaceLanguage)) !== compact(c.language)) {
          checks.push(t('課題条件が不一致', 'Assignment settings do not match'));
        }
      }
      if (!c.answers.length) checks.push(t('解答記録なし', 'No individual answers'));
      if (c.answers.length && (c.answers.length !== c.total ||
          c.answers.filter(r => r.correct).length !== c.correct ||
          c.answers.some(r => (compact(r.selected) === compact(r.answer)) !== r.correct))) {
        checks.push(t('解答記録と判定が不一致', 'Answers do not match the results'));
      }
      if (c.correct < requiredCorrect(c.total, c.pass) ||
          (Math.round(10000 * c.correct / c.total) / 100 !== c.score &&
           (c.code || Math.round(100 * c.correct / c.total) !== c.score))) {
        checks.push(t('得点・合格基準を確認', 'Check the score and pass mark'));
      }
      if (duplicateId) checks.push(t('証明書ID重複', 'Duplicate certificate ID'));
      if (duplicateOrder) checks.push(t('出題順一致', 'Same question order'));
      if (duplicateAnswers) checks.push(t('解答記録一致', 'Identical answers'));
    }
    return { ...row, no: i + 1, checks, duplicateId, duplicateOrder, duplicateAnswers };
  });
}

export function expectedCode(value: string) {
  if (!value.trim()) return '';
  let code = value.trim();
  if (code.includes('?')) {
    try {
      const values = new URL(code).searchParams.getAll('test');
      if (values.length !== 1) return null;
      code = values[0];
    } catch { return null; }
  }
  return parseAssignment(code) ? code : null;
}
