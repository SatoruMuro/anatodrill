import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { assignmentCode, assignmentTitle, defaultSettings, type Assignment } from '../src/lib/assignment';
import { createEmptyLearningData, progressKey, updateProgressRecord } from '../src/lib/progress';
import type { TestAttempt } from '../src/types/anatodrill';

const japanese = /[ぁ-んァ-ヶ一-龯]/u;
const key = 'anatodrill.learningData.v2';
const now = new Date('2026-12-26T03:00:00Z');
const config: Assignment = {
  ...defaultSettings, levels: ['beginner', 'intermediate'], regions: ['upper_limb'], categories: ['artery','vein'],
};
const code = assignmentCode(config, 'ABCD1234');
const attempt: TestAttempt = {
  id:'a1', studentId:'0001', name:'Test Student', testSetId:code, testSetTitleJa:assignmentTitle(config),
  completedAt:now.toISOString(), testSetVersion:'2026.4', choiceLanguageMode:'english', total:30,
  correct:30, score:100, passingScore:80, passed:true, durationSeconds:95, certificateId:'AD-TEST-01', appVersion:'0.5.0',
};

function fixture() {
  const data = createEmptyLearningData();
  const first = updateProgressRecord(undefined, 'scapula', 'english', 'image', true, now);
  data.progress[progressKey('scapula','english','image')] = {...first, level:4, correctCount:4};
  data.progress[progressKey('scapula','latin','image')] = updateProgressRecord(undefined, 'scapula', 'latin', 'image', false, now);
  data.progress[progressKey('femur','english','text')] = updateProgressRecord(undefined, 'femur', 'english', 'text', false, now);
  data.daily = {
    '2026-12-23':{answers:3,mastered:0}, '2026-12-25':{answers:1,mastered:1},
    '2026-12-26':{answers:1,mastered:1},
  };
  data.attempts = [
    attempt, {...attempt, id:'a2', testSetId:'levels-intermediate-advanced', testSetTitleJa:'中級・上級テスト',
      choiceLanguageMode:'latin', score:60, correct:18, passed:false},
    {...attempt, id:'a3', testSetId:'all_range', testSetTitleJa:'全範囲テスト', choiceLanguageMode:'trilingual'},
    {...attempt, id:'a4', testSetId:'basic_upper', testSetTitleJa:'上肢ベーシック', choiceLanguageMode:'bilingual', testSetVersion:'old'},
  ];
  return data;
}

async function seed(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(({key,data}) => localStorage.setItem(key,JSON.stringify(data)), {key,data:fixture()});
  await page.reload();
}

const progress = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!),key);
const switchTo = (page: Page, name: string) => page.locator('.language-switch').getByRole('button',{name}).click();

test.use({ timezoneId:'Asia/Tokyo', viewport:{width:320,height:740} });
test.beforeEach(async ({page}) => {
  await page.clock.setFixedTime(now);
  await page.route('https://script.google.com/**', route => route.abort());
});

test('history keeps the chart cursor, totals and open language breakdown across switches', async ({page}) => {
  await seed(page,'./?lang=en');
  await expect(page.locator('.menu-history, .menu-backup').filter({hasText:'(JA)'})).toHaveCount(0);
  await page.locator('.menu-history').click();
  await expect(page.locator('.language-notice')).toHaveCount(0);
  await expect(page).toHaveTitle('AnatoDrill | History');
  await expect(page.getByRole('progressbar',{name:'Beginner'})).toHaveAttribute('aria-valuenow','1');
  await expect(page.locator('.study-levels .study-top')).toContainText('1 of');
  await expect(page.locator('.answers .study-total strong')).toHaveText('5');
  await expect(page.locator('.mastered output')).toContainText('1 term');
  await expect(page.locator('.answers output')).toContainText('Dec 26 (today) 1 question');
  const previous = page.locator('.answers').getByRole('button',{name:/Previous day/});
  await previous.click();
  await expect(page.locator('.answers output')).toHaveText('Dec 25 1 question');
  await page.locator('.study-details summary').click();
  await expect(page.locator('main')).not.toContainText(japanese);
  const table = page.getByRole('table',{name:'English',exact:true});
  await expect(table.locator('tbody tr').first().locator('td')).toHaveText(['2','1','1']);
  await expect(table.locator('tbody tr').last().locator('td')).toHaveText(['1','0','1']);
  await switchTo(page,'日本語');
  await expect(page.locator('.answers output')).toHaveText('12/25 1問');
  await expect(page.locator('.study-languages')).toBeVisible();
  await switchTo(page,'English');
  await previous.click();
  await expect(page.locator('.answers output')).toHaveText('Dec 24 0 questions');
  await page.locator('.answers input').press('Home');
  await expect(page.locator('.answers input')).toHaveAttribute('aria-valuetext',/Before tracking/);
  await expect(page.locator('.mastered output')).toContainText('Dec 26');
  expect(await progress(page)).toEqual(fixture());
  for (const width of [320,390,761,820,1280]) {
    await page.setViewportSize({width,height:840});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('English test scope labels and downloads preserve the original submission', async ({page}) => {
  await seed(page,'./?view=history&lang=en');
  const items = page.locator('.attempt-item');
  await expect(items.first()).toContainText('Beginner, Intermediate · Upper limb · Arteries, Veins');
  await expect(items.first()).toContainText('Dec 26, 2026');
  await expect(items.nth(1)).toContainText('Intermediate, Advanced');
  await expect(items.nth(1)).toContainText('Not passed');
  await expect(items.nth(1).getByRole('button',{name:/PDF/})).toHaveCount(0);
  await expect(items.nth(2)).toContainText('All levels');
  await expect(items.nth(3)).toContainText('Upper Limb Basics');
  await expect(items.nth(3)).toContainText('Japanese / English (legacy)');
  await expect(items.nth(3)).toContainText('Different from the current version');
  const download = async (name:string) => {
    const [file] = await Promise.all([page.waitForEvent('download'), items.first().getByRole('button',{name}).click()]);
    expect(await file.failure()).toBeNull();
    return file;
  };
  const exported = JSON.parse(readFileSync(await (await download('JSON')).path(), 'utf8'));
  expect(exported).toMatchObject({studentId:attempt.studentId,testSetId:code,testSetTitleJa:attempt.testSetTitleJa,certificateId:attempt.certificateId});
  expect(readFileSync(await (await download('CSV')).path(),'utf8')).toContain(attempt.testSetTitleJa);
  expect((await download('Reissue certificate PDF')).suggestedFilename()).toContain(attempt.certificateId);
  await switchTo(page,'日本語');
  await expect(items.first()).toContainText('初級・中級 ／ 上肢 ／ 動脈・静脈');
  expect(await progress(page)).toEqual(fixture());
});

test('a Japanese backup transfers to an English browser and back without changing the data or preferences', async ({page,browser}) => {
  const other = await browser.newPage({timezoneId:'Asia/Tokyo',viewport:{width:320,height:740}});
  await other.clock.setFixedTime(now);
  await other.route('https://script.google.com/**', route => route.abort());
  const save = async (target:Page,name:string) => {
    const [file] = await Promise.all([target.waitForEvent('download'),target.getByRole('button',{name}).click()]);
    return file.path();
  };
  try {
    await seed(page,'./?view=backup&lang=ja');
    const original = await save(page,'JSONを書き出す');
    await other.goto('./?view=backup&lang=en');
    await expect(other.locator('.language-notice')).toHaveCount(0);
    await expect(other.locator('main')).not.toContainText(japanese);
    await expect(other.locator('#restore-notice')).toContainText('replaces all study history');
    const [chooser] = await Promise.all([other.waitForEvent('filechooser'),other.getByRole('button',{name:'Restore from JSON'}).click()]);
    await chooser.setFiles(original);
    const status = other.getByRole('status');
    await expect(status).toContainText('has been restored');
    await switchTo(other,'日本語');
    await expect(status).toHaveText('バックアップから学習履歴を復元しました。');
    await switchTo(other,'English');
    await other.reload();
    expect(await progress(other)).toEqual(fixture());
    await other.getByRole('button',{name:'View history'}).click();
    await expect(other.locator('.answers .study-total strong')).toHaveText('5');
    await other.getByRole('button',{name:'Backup & transfer'}).click();
    const exported = await save(other,'Download JSON backup');
    await expect(status).toContainText('Backup download started');
    await page.evaluate(k=>localStorage.removeItem(k),key);
    await page.reload();
    await page.locator('input[type=file]').setInputFiles(exported);
    await expect(page.getByRole('status')).toContainText('復元しました');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang','ja');
    expect(await progress(page)).toEqual(fixture());
  } finally { await other.close(); }
});

test('malformed and incompatible backups leave history intact and errors follow the interface', async ({page}) => {
  await seed(page,'./?view=backup&lang=en');
  const input = page.locator('input[type=file]');
  const load = (value:string) => input.setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(value)});
  const status = page.getByRole('status');
  await load('{bad');
  await expect(status).toContainText('Could not read this file');
  await load(JSON.stringify({...fixture(), daily:{'2026-02-30':{answers:0,mastered:0}}}));
  await expect(status).toContainText('invalid format');
  await switchTo(page,'日本語');
  await expect(status).toContainText('用語ID');
  expect(await progress(page)).toEqual(fixture());
  await page.reload();
  expect(await progress(page)).toEqual(fixture());
});
