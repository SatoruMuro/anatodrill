import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { CHOICE_LANGUAGE_OPTIONS, questionSupportsChoiceLanguage } from '../src/lib/choiceLanguage';
import { buildBackup, parseBackupFile } from '../src/lib/storage';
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

test('review avoids the last illustration whenever a playable alternative exists in the bank', () => {
  for (const { value: choiceLanguageMode } of CHOICE_LANGUAGE_OPTIONS) {
    const images = new Map<string, Set<string>>();
    for (const q of bank) {
      if (!q.imageId || !questionSupportsChoiceLanguage(q, choiceLanguageMode, byId)) continue;
      const group = images.get(q.answerTermId) ?? new Set<string>();
      group.add(q.imageId);
      images.set(q.answerTermId, group);
    }
    // Try each plate as the last answer, batching one record per term.
    const groups = [...images].map(([termId, ids]) => ({ termId, plates: [...ids] }));
    expect(groups.length).toBeGreaterThan(0);
    const maxPlates = Math.max(...groups.map(g => g.plates.length));
    for (let i = 0; i < maxPlates; i++) {
      const records = groups.filter(g => g.plates.length > i).map(({ termId, plates }) =>
        ({ ...missed, termId, choiceLanguageMode, lastImageId: plates[i] }));
      const data = history(...records);
      const due = dueQuestions(bank, data, byId, today);
      expect(due).toHaveLength(records.length);
      expect(new Set(due.map(item => item.question.answerTermId)).size).toBe(records.length);
      expect(due.filter(({ question: q }) => {
        const previous = data.progress[progressKey(q.answerTermId, choiceLanguageMode, 'image')];
        const ids = images.get(q.answerTermId)!;
        return !previous || !q.imageId || !ids.has(q.imageId) || (ids.size > 1 && previous.lastImageId === q.imageId);
      })).toEqual([]);
    }
  }
});

test('review keeps separate last plates by answer language and skips unusable alternatives', () => {
  const [a, b] = bank.filter(q => q.answerTermId === 'atlas');
  const data = history(
    updateProgressRecord(undefined, 'atlas', 'english', 'image', false, today, a.imageId),
    updateProgressRecord(undefined, 'atlas', 'latin', 'image', false, today, b.imageId),
  );
  const due = dueQuestions([a, b], data, byId, today);
  expect(due.find(item => item.choiceLanguageMode === 'english')?.question).toBe(b);
  expect(due.find(item => item.choiceLanguageMode === 'latin')?.question).toBe(a);
  const limited = dueQuestions([a, { ...b, choices: ['missing-term'] }], data, byId, today);
  expect(limited.map(item => item.question)).toEqual([a, a]);
});

test('backups retain the last illustration and accept earlier progress without one', () => {
  const known = new Set(byId.keys());
  const restore = (data: LearningData) => parseBackupFile(JSON.parse(JSON.stringify(buildBackup(data))), known);
  const old = history(missed);
  expect(restore(old)?.progress).toEqual(old.progress);
  const recent = history({ ...missed, lastImageId: 'previous-plate' });
  expect(restore(recent)?.progress).toEqual(recent.progress);
  const record = Object.values(recent.progress)[0];
  expect(dueQuestions(bank, recent, byId, today)).toHaveLength(1);
  Object.assign(record, { lastImageId: 123 });
  expect(restore(recent)?.progress).toEqual(old.progress);
});

test('review remembers answered illustrations across reloads and switches again after a mistake', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.clock.setFixedTime(today);
  await page.goto('./?view=review&lang=en');
  const key = progressKey('atlas', 'english', 'image');
  const prior = updateProgressRecord(undefined, 'atlas', 'english', 'image', false, today, 'gray86_atlas_superior');
  await page.evaluate(seed => localStorage.setItem('anatodrill.learningData.v2', JSON.stringify(seed)), history(prior));
  const progress = () => page.evaluate(k => JSON.parse(localStorage.getItem('anatodrill.learningData.v2')!).progress[k], key);
  const start = page.getByRole('button', { name: 'Start review' });
  const image = page.locator('.question-card img').first();
  await page.reload();
  await start.click();
  await expect(image).toHaveAttribute('src', /gray994_plate\.svg$/);
  expect(await progress()).toEqual(prior);
  await page.locator('.choice-button').filter({ hasNotText: /^atlas$/i }).first().click();
  await expect(page.locator('.answer-result')).toHaveText('Incorrect');
  await expect.poll(progress).toMatchObject({ lastImageId: 'gray994_plate', wrongCount: 2, level: 0 });
  await page.reload();
  await start.click();
  await expect(image).toHaveAttribute('src', /gray86_atlas_superior\.png$/);
  await page.locator('.choice-button').filter({ hasText: /^atlas$/i }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.locator('main')).toContainText('Today’s review is complete');
  expect(await progress()).toMatchObject({ lastImageId: 'gray86_atlas_superior', wrongCount: 2,
    correctCount: 1, level: 1, nextReviewAt: addDays(today, 1).toISOString() });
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
