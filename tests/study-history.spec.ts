import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Question, Term } from '../src/types/anatodrill';
import { createEmptyLearningData, progressKey, updateProgressRecord } from '../src/lib/progress';
import { buildBackup, parseBackupFile } from '../src/lib/storage';
import { recentDays, recordDay, studySummary, studyTerms } from '../src/lib/studyHistory';

const terms: Term[] = JSON.parse(readFileSync('src/data/terms.json', 'utf8'));
const questions: Question[] = JSON.parse(readFileSync('src/data/questions.json', 'utf8'));
const bank = studyTerms(questions, terms);
const knownIds = new Set(terms.map(t => t.id));
const day = new Date(2027, 0, 2, 12);
const seed = updateProgressRecord(undefined, 'scapula', 'trilingual', 'image', false, new Date('2026-12-20'));
const key = 'anatodrill.learningData.v2';

test('only illustrated answers count and a term mastered in two languages counts once', () => {
  const ids = new Set(questions.map(q => q.answerTermId));
  expect(bank.size).toBe(ids.size);
  expect(bank.size).toBeLessThan(terms.length);
  const data = createEmptyLearningData();
  const mastered = { ...seed, correctCount: 4, level: 4 };
  for (const record of [mastered, { ...mastered, choiceLanguageMode: 'english' as const },
    { ...mastered, termId: 'clavicle', modality: 'text' as const }, { ...mastered, termId: 'retired' }]) {
    data.progress[progressKey(record.termId, record.choiceLanguageMode, record.modality)] = record;
  }
  expect(studySummary(data, bank).mastered).toBe(1);
  expect(recordDay(data, bank, day).daily?.['2027-01-02']).toEqual({ answers: 0, mastered: 1 });
  data.progress['english::image::scapula'] = { ...seed, choiceLanguageMode: 'english' };
  expect(studySummary(data, bank).mastered).toBe(1);
  data.progress['trilingual::image::scapula'] = seed;
  expect(studySummary(data, bank).mastered).toBe(0);
});

test('30 local dates distinguish unknown days, rest days, historic mastery and decreases', () => {
  const days = recentDays({
    '2026-12-31': { answers: 25, mastered: 8 },
    '2027-01-02': { answers: 11, mastered: 7 },
  }, day);
  expect(days.length).toBe(30);
  expect(days[0]).toMatchObject({ key: '2026-12-04', answers: null, mastered: null });
  expect(days[27]).toMatchObject({ answers: 25, mastered: 8 });
  expect(days[28]).toMatchObject({ key: '2027-01-01', answers: 0, mastered: 8 });
  expect(days[29]).toMatchObject({ answers: 11, mastered: 7 });
  expect(recentDays({'2026-11-01': {answers: 40, mastered: 33}}, day)
    .every(d => d.answers === 0 && d.mastered === 33)).toBe(true);
});

test('daily totals survive backup, older data starts today and invalid snapshots are rejected', () => {
  const data = createEmptyLearningData();
  const counted = recordDay(recordDay(data, bank, day, true), bank, day, true);
  const restored = parseBackupFile(buildBackup(counted), knownIds)!;
  expect(recordDay(restored, bank, day).daily).toEqual({'2027-01-02': {answers: 2, mastered: 0}});
  for (const schemaVersion of [1, 2]) {
    const previous = parseBackupFile({...data, schemaVersion}, knownIds)!;
    const daily = recordDay(previous, bank, day).daily;
    expect(daily).toEqual({'2027-01-02': {answers: 0, mastered: 0}});
  }
  for (const daily of [{'2027-02-31': {answers: 1, mastered: 0}}, {'2027-02-03': {answers: -1, mastered: 0}}]) {
    expect(parseBackupFile({...data, daily}, knownIds)).toBeNull();
  }
});

test.use({timezoneId:'Asia/Tokyo'});

test('a review updates all three charts and transfers between separate browsers', async ({ page, browser }) => {
  const now = new Date('2026-12-26T09:00:00+09:00');
  await page.clock.setFixedTime(now);
  await page.route('https://script.google.com/**', r => r.abort());
  await page.setViewportSize({width: 375, height: 812});
  await page.goto('./');
  const data = createEmptyLearningData();
  data.progress['trilingual::image::scapula'] = {...seed, correctCount: 3, level: 3};
  await page.evaluate(({key, data}) => localStorage.setItem(key, JSON.stringify(data)), {key, data});
  await page.reload();
  await page.locator('.featured-review').click();
  await page.getByRole('button', {name:'復習開始'}).click();
  await page.locator('.choice-button').filter({hasText:/^肩甲骨 \//}).click();
  await page.reload();
  await page.getByRole('button', {name:'学習記録 学習量と成長を確認'}).click();
  await expect(page.locator('.answers output')).toContainText('1問');
  await expect(page.locator('.mastered output')).toContainText('1語');
  await expect(page.getByRole('progressbar', {name:'初級'})).toHaveAttribute('aria-valuenow','1');
  await expect(page.getByRole('progressbar', {name:'初級'})).toHaveAttribute('aria-valuemax',
    String([...bank.values()].filter(t => t.difficulty === 'beginner').length));
  await page.getByRole('button',{name:'日別の解答数の前日'}).click();
  await expect(page.locator('.answers output')).toContainText('記録開始前');
  await page.getByRole('slider',{name:'日別の解答数の日付'}).press('End');
  await expect(page.locator('.answers output')).toContainText('1問');
  await page.getByRole('button', {name:/^バックアップ・端末移行/}).click();
  await expect(page.getByRole('button', {name:'JSONを書き出す'})).toBeInViewport();
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button',{name:'JSONを書き出す'}).click(),
  ]);

  const target = await browser.newPage({timezoneId:'Asia/Tokyo', viewport:{width: 375,height:812}});
  try {
    await target.route('https://script.google.com/**', r => r.abort());
    await target.clock.setFixedTime(new Date('2026-12-28T08:00:00+09:00'));
    await target.goto(new URL('./', page.url()).href);
    await target.getByRole('button',{name:/^バックアップ 端末の移行・復元/}).click();
    await expect(target.getByRole('button',{name:'JSONを読み込む'})).toBeInViewport();
    const [chooser] = await Promise.all([
      target.waitForEvent('filechooser'), target.getByRole('button',{name:'JSONを読み込む'}).click(),
    ]);
    await chooser.setFiles(await download.path());
    await expect(target.getByText('バックアップから学習履歴を復元しました。')).toBeVisible();
    await target.reload();
    await target.getByRole('button',{name:'学習記録を見る'}).click();
    await expect(target.locator('.answers output')).toContainText('0問');
    await expect(target.locator('.mastered output')).toContainText('1語');
    await expect(target.locator('.mastered polyline')).toHaveCount(1);
    await expect(target.locator('.answers rect')).toHaveCount(1);
    for (let i = 0; i < 2; i++) await target.getByRole('button',{name:'日別の解答数の前日'}).click();
    await expect(target.locator('.answers output')).toContainText('12/26 1問');
  } finally { await target.close(); }
});

test('charts fit mobile and desktop, backup is reachable in both interface languages', async ({page}) => {
  await page.route('https://script.google.com/**', r => r.abort());
  await page.goto('./?lang=en');
  await page.getByRole('button',{name:/^Backup Transfer or restore/}).click();
  await expect(page.locator('.transfer')).toBeInViewport();
  await page.getByRole('button',{name:'View history'}).click();
  await expect(page.getByRole('heading',{name:'History',exact:true})).toBeInViewport();
  await page.locator('.study-details summary').click();
  for (const width of [320, 390, 820, 1280]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
