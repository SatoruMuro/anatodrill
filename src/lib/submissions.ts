import { parseAssignment, assignmentTitle, requiredCorrect } from './assignment';
import { choiceLanguageModeLabel } from './choiceLanguage';

export interface ResponseRow {
  question: string;
  selected: string;
  answer: string;
  correct: boolean;
}
export interface Certificate {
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
  error?: string;
}

export type ReviewRow = Submission & {
  no: number;
  checks: string[];
  duplicateId: string;
  duplicateOrder: string;
  duplicateAnswers: string;
};

export const compact = (s: string) => s.normalize('NFKC').replace(/\s/g, '');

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

export function reviewSubmissions(rows: Submission[], expected: string): ReviewRow[] {
  const ids = groups(rows, c => c.id);
  const order = groups(rows, c => c.answers.length ? JSON.stringify(c.answers.map(a => compact(a.question))) : '');
  const responses = groups(rows, c => c.answers.length ? JSON.stringify(c.answers.map(a =>
    [compact(a.question), compact(a.selected), compact(a.answer), a.correct])) : '');
  return rows.map((row, i) => {
    const checks: string[] = [];
    const c = row.certificate;
    const duplicateId = ids(i), duplicateOrder = order(i), duplicateAnswers = responses(i);
    if (row.error) checks.push(row.error);
    if (c) {
      if (expected && c.code !== expected) checks.push('配布した課題と異なります');
      if (c.code) {
        const config = parseAssignment(c.code);
        if (!config || config.count !== c.total || config.pass !== c.pass ||
            compact(assignmentTitle(config)) !== compact(c.scope) ||
            compact(choiceLanguageModeLabel(config.mode)) !== compact(c.language)) checks.push('課題条件が不一致');
      }
      if (!c.answers.length) checks.push('解答記録なし');
      if (c.answers.length && (c.answers.length !== c.total ||
          c.answers.filter(r => r.correct).length !== c.correct ||
          c.answers.some(r => (compact(r.selected) === compact(r.answer)) !== r.correct))) {
        checks.push('解答記録と判定が不一致');
      }
      if (c.correct < requiredCorrect(c.total, c.pass) ||
          (Math.round(10000 * c.correct / c.total) / 100 !== c.score &&
           (c.code || Math.round(100 * c.correct / c.total) !== c.score))) checks.push('得点・合格基準を確認');
      if (duplicateId) checks.push('証明書ID重複');
      if (duplicateOrder) checks.push('出題順一致');
      if (duplicateAnswers) checks.push('解答記録一致');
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
