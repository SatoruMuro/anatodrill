import type { ChoiceLanguageMode } from '../types/anatodrill';
import { APP_VERSION } from './constants';

// This is a public write-only web app URL. Never put Sheet IDs or credentials here.
export const reportUrl = import.meta.env.VITE_REPORT_URL || '';
export const reportReasons = [
  ['answer', '正答が間違っている'],
  ['position', '丸の位置がずれている'],
  ['image', '画像が分かりにくい'],
  ['multiple', '正解が複数ある'],
  ['term', '用語や表記に誤りがある'],
  ['other', 'その他'],
] as const;

export interface ReportContext {
  questionId: string;
  prompt: string;
  imageId: string | null;
  target: { label: string; x: number; y: number } | null;
  language: ChoiceLanguageMode;
  choices: { id: string; text: string }[];
  answerId: string;
  selectedId: string;
}

export async function sendReport(context: ReportContext, id: string, reason: string, comment: string) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20000);
  try {
    // text/plain avoids a preflight. Require a readable receipt after Google's redirect.
    const response = await fetch(reportUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      body: JSON.stringify({
        ...context, id, reason, comment: comment.trim(),
        version: APP_VERSION + '-' + (import.meta.env.VITE_DATA_VERSION || 'local'),
      }),
    });
    if (!response.ok) return 'unknown';
    const receipt = await response.json();
    if (receipt?.ok === true && receipt.id === id) return 'sent';
    if (receipt?.error === 'busy') return 'busy';
    if (receipt?.error === 'invalid') return 'invalid';
    return 'unknown';
  } catch {
    return 'unknown';
  } finally {
    window.clearTimeout(timeout);
  }
}
