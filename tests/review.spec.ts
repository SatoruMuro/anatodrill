import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { buildDrillQueue } from '../src/lib/drill';
import { addDays } from '../src/lib/dates';
import {
  createEmptyLearningData, createInitialProgress, dueQuestions, progressKey, progressSummary, updateProgressRecord,
} from '../src/lib/progress';
import type { LearningData, Question, Term, TermProgress } from '../src/types/anatodrill';

const bank: Question[] = JSON.parse(readFileSync('src/data/questions.json', 'utf8'));
const terms: Term[] = JSON.parse(readFileSync('src/data/terms.json', 'utf8'));
const byId = new Map(terms.map(t => [t.id, t]));
const today = new Date(2026, 5, 1, 12);
const missed = updateProgressRecord(undefined, 'scapula', 'trilingual', 'image', false, today);

function history(...records: TermProgress[]): LearningData {
  const data = createEmptyLearningData();
  for (const record of records) {
    data.progress[progressKey(record.termId, record.choiceLanguageMode, record.modality)] = record;
  }
  return data;
}

test('review requires an answered, due, playable image record and picks one plate per language', () => {
  const data = history(
    createInitialProgress('humerus', 'trilingual', 'image'),
    { ...missed, termId: 'femur', nextReviewAt: null },
    { ...missed, termId: 'radius', nextReviewAt: 'invalid' },
    { ...missed, termId: 'no-plate' },
    { ...missed, modality: 'text' },
    { ...missed, choiceLanguageMode: 'bilingual' },
    { ...missed, choiceLanguageMode: 'latin', nextReviewAt: addDays(today, 1).toISOString() },
  );
  expect(dueQuestions(bank, data, byId, today)).toHaveLength(0);
  const due = dueQuestions(bank, history(missed,
    { ...missed, choiceLanguageMode: 'english', nextReviewAt: addDays(today, -1).toISOString() },
  ), byId, today);
  expect(due.map(item => item.choiceLanguageMode).sort()).toEqual(['english', 'trilingual']);
  expect(due.every(item => item.question.answerTermId === 'scapula')).toBe(true);
});

test('mastery clears past mistakes from weak practice but keeps scheduled reviews', () => {
  let record = missed;
  for (const level of [0, 1, 2, 3, 4, 5]) {
    const data = history(record);
    const count = level < 4 ? 1 : 0;
    expect(buildDrillQueue(bank, 'weak10', data, 'trilingual')).toHaveLength(count);
    expect(progressSummary(terms, data).weak).toBe(count);
    expect(progressSummary(terms, data).mastered).toBe(1 - count);
    const days = [0, 1, 3, 7, 14, 30][level];
    expect(dueQuestions(bank, data, byId, addDays(today, days - 1))).toHaveLength(0);
    expect(dueQuestions(bank, data, byId, addDays(today, days))).toHaveLength(1);
    record = updateProgressRecord(record, 'scapula', 'trilingual', 'image', true, today);
  }
  const reset = history(updateProgressRecord(record, 'scapula', 'trilingual', 'image', false, today));
  expect(buildDrillQueue(bank, 'weak10', reset, 'trilingual')).toHaveLength(1);
  expect(dueQuestions(bank, reset, byId, today)).toHaveLength(1);
});

test('first visit has no review and no weak questions', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.goto('./');
  await expect(page.locator('.featured-review')).toContainText('今日の復習 0問');
  await page.locator('.featured-review').click();
  await expect(page.getByRole('button', { name: '復習開始' })).toBeDisabled();
  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('main').getByRole('button', { name: /^カスタムドリル/ }).click();
  await page.getByRole('button', { name: /^苦手10問/ }).click();
  await expect(page.getByRole('button', { name: 'ドリル開始' })).toBeDisabled();
});

test('home, review and weak practice stay in sync after the fourth correct answer', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.setViewportSize({width: 375, height: 812});
  await page.clock.setFixedTime(today);
  const data = history({ ...missed, level: 3, correctCount: 3 }, { ...missed, choiceLanguageMode: 'english' });
  await page.addInitScript(seed => localStorage.setItem('anatodrill.learningData.v2', JSON.stringify(seed)), data);
  await page.goto('./');
  await expect(page.locator('.featured-review')).toContainText('今日の復習 2問');
  await page.locator('.featured-review').click();
  await expect(page.locator('.progress-pill')).toHaveText('対象 2問');
  await page.getByRole('combobox', { name: '復習形式' }).selectOption('trilingual');
  await expect(page.locator('.progress-pill')).toHaveText('対象 1問');
  await page.getByRole('button', { name: '復習開始' }).click();
  await page.locator('.choice-button').filter({ hasText: /^肩甲骨 \// }).click();
  await page.getByRole('button', { name: '完了' }).click();
  await page.getByRole('button', { name: 'ホーム' }).click();
  await expect(page.locator('.featured-review')).toContainText('今日の復習 1問');
  await page.getByRole('main').getByRole('button', { name: /^カスタムドリル/ }).click();
  await page.getByRole('button', { name: /^苦手10問/ }).click();
  await page.getByLabel('表示言語').selectOption('trilingual');
  await expect(page.getByRole('button', { name: 'ドリル開始' })).toBeDisabled();
  await page.getByLabel('表示言語').selectOption('english');
  await expect(page.locator('.progress-pill')).toHaveText('出題 1問');
});

test('unlearned excludes every illustration for answered terms in the selected language', () => {
  const images = bank.filter(q => ['scapula', 'humerus'].includes(q.answerTermId));
  const data = history(missed);
  expect(images.filter(q => q.answerTermId === 'scapula').length).toBeGreaterThan(1);
  const unseen = (language: 'english' | 'trilingual') =>
    buildDrillQueue(images, 'unlearned10', data, language).map(q => q.answerTermId).sort();
  expect(unseen('trilingual')).toEqual(['humerus']);
  expect(unseen('english')).toEqual(['humerus', 'scapula']);
});

test('practice opens only eligible weak terms, then returns to the same preset', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.addInitScript(seed => localStorage.setItem('anatodrill.learningData.v2', JSON.stringify(seed)),
    history(missed, { ...missed, termId: 'humerus', level: 4, correctCount: 4 }));
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: 'カスタムドリル' }).click();
  await page.getByRole('button', { name: /^苦手10問/ }).click();
  await expect(page.locator('.progress-pill')).toHaveText('出題 1問');
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await expect(page.getByRole('heading', { name: '苦手10問' })).toBeVisible();
  await expect(page.locator('.progress-pill')).toHaveText('1 / 1');
  await page.locator('.choice-button').filter({ hasText: /^肩甲骨 \// }).click();
  await page.getByRole('button', { name: '完了' }).click();
  await page.getByRole('button', { name: '条件を選び直す' }).click();
  await expect(page.getByRole('button', { name: /^苦手10問/ })).toHaveAttribute('aria-pressed', 'true');
});
