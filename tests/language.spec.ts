import { expect, test, type Page } from '@playwright/test';
import { createEmptyLearningData, progressKey, updateProgressRecord } from '../src/lib/progress';

const japanese = /[ぁ-んァ-ヶ一-龯]/u;
const language = (page: Page, name: 'English' | '日本語') =>
  page.locator('.language-switch').getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true });
const progress = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('anatodrill.learningData.v2')!).progress);

async function seedMistakes(page: Page, ...modes: ('latin' | 'english')[]) {
  const data = createEmptyLearningData();
  for (const mode of modes) {
    data.progress[progressKey('scapula', mode, 'image')] =
      updateProgressRecord(undefined, 'scapula', mode, 'image', false, new Date(2020, 0, 1));
  }
  await page.addInitScript(seed => localStorage.setItem('anatodrill.learningData.v2', JSON.stringify(seed)), data);
}

test.beforeEach(async ({page}) => {
  await page.route('https://script.google.com/**', route => route.abort());
});

test('shared switch honors existing settings, explicit links and browser history', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('anatodrill.challenge.language', 'en'));
  await page.goto('./');
  await expect(language(page, 'English')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('main')).not.toContainText(japanese);
  await language(page, '日本語').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await page.goto('./?view=history&lang=en');
  await expect(tab(page, 'History')).toHaveAttribute('aria-current', 'page');
  await tab(page, 'Backup').click();
  await language(page, '日本語').click();
  await page.goBack();
  await expect(tab(page, '学習記録')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/lang=ja/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','ja');
  await language(page, 'English').click();
  await page.goto('./');
  await expect(language(page, 'English')).toHaveAttribute('aria-pressed', 'true');
});

test('Japanese content keeps the English header and the switch on every page', async ({page}) => {
  await page.goto('./?lang=en');
  for (const name of ['Study plates', 'Class test', 'History', 'Backup']) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.language-notice')).toBeVisible();
    await expect(language(page, 'English')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.japanese-content main')).toBeVisible();
  }
  for (const name of ['Image credits', 'Question list', 'Teacher tools']) {
    await tab(page, 'Home').click();
    await page.locator('footer').getByText(name, {exact:false}).click();
    await expect(page).toHaveTitle('AnatoDrill | ' + name);
    await expect(page.locator('.language-notice')).toBeVisible();
    await expect(language(page, 'English')).toHaveAttribute('aria-pressed','true');
  }
  await tab(page, 'Today’s review').click();
  await expect(page.locator('.language-notice')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Nothing is due today');
  await expect(page.getByRole('button', {name:'Start review'})).toBeDisabled();
});

test('mobile drill keeps filters, Latin choices, zoom and progress through switches', async ({page}) => {
  await page.setViewportSize({width:320,height:720});
  await page.goto('./?view=drill&lang=en');
  await expect(page.getByLabel('Answer language')).toHaveValue('english');
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.getByRole('button',{name:'10 new terms'}).click();
  for (const name of ['Beginner', 'Intermediate']) {
    await page.getByRole('button',{name,exact:true}).click();
  }
  await page.getByLabel('Body region').selectOption('upper_limb');
  await page.getByLabel('Structure type').selectOption('bone');
  await page.getByLabel('Question format').selectOption('numbered_plate');
  await page.getByLabel('Answer language').selectOption('latin');
  await expect(page.locator('.progress-pill')).toHaveText('10 questions');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await language(page, '日本語').click();
  await expect(page.getByLabel('選択肢の表示言語')).toHaveValue('latin');
  await expect(page.getByLabel('解剖学的部位')).toHaveValue('upper_limb');
  await expect(page.getByRole('button',{name:/未学習10問/})).toHaveAttribute('aria-pressed','true');
  await language(page, 'English').click();
  await page.getByRole('button',{name:'Start drill'}).click();
  await expect(page.locator('.mode-heading .eyebrow')).toContainText('Beginner, Intermediate');
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();
  const choices = page.locator('.choice-button');
  const scale = await page.locator('.zoom-tools output').innerText();
  const order = await choices.allTextContents();
  await language(page, '日本語').click();
  expect(await choices.allTextContents()).toEqual(order);
  await expect(page.locator('.zoom-tools output')).toHaveText(scale.replace('×', '倍'));
  await choices.first().click();
  const record = await progress(page);
  expect(Object.keys(record)).toHaveLength(1);
  expect(Object.keys(record)[0]).toContain('latin::image::');
  await language(page, 'English').click();
  await expect(choices.first()).toBeDisabled();
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.locator('.progress-pill')).toHaveText('2 / 10');
  expect(await progress(page)).toEqual(record);
});

test('weak terms follow answer language, with translated empty state, result and settings', async ({page}) => {
  await seedMistakes(page, 'latin');
  await page.goto('./?view=drill&lang=en');
  await page.getByRole('button',{name:'10 weak terms'}).click();
  const start = page.getByRole('button',{name:'Start drill'});
  await expect(start).toBeDisabled();
  await expect(page.locator('.preset-note')).toContainText('No weak terms');
  await page.getByLabel('Answer language').selectOption('latin');
  await expect(page.locator('.progress-pill')).toHaveText('1 question');
  await start.click();
  await page.locator('.choice-button').filter({hasText:/^scapula$/i}).click();
  await page.getByRole('button',{name:'Finish'}).click();
  await expect(page.locator('main')).toContainText('1 of 1 correct');
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.getByRole('button',{name:'Change settings'}).click();
  await expect(page.getByLabel('Answer language')).toHaveValue('latin');
});

test('review separately tracks each answer language across UI changes and completion', async ({page}) => {
  await seedMistakes(page, 'english', 'latin');
  await page.goto('./?lang=en');
  await expect(page.locator('.featured-review-count')).toHaveText('2 due');
  await page.locator('.featured-review').click();
  await expect(page.locator('main')).not.toContainText(japanese);
  const format = page.getByLabel('Answer language');
  await expect(format).toHaveValue('all');
  await format.selectOption('japanese');
  const start = page.getByRole('button',{name:'Start review'});
  await expect(start).toBeDisabled();
  await format.selectOption('latin');
  await expect(page.locator('.progress-pill')).toHaveText('1 due');
  await start.click();
  await expect(page.locator('.mode-heading')).toContainText('Answer choices · Latin');
  await page.locator('.choice-button').filter({hasText:/^scapula$/i}).click();
  await expect(page.locator('.answer-result')).toHaveText('Correct');
  const record = await progress(page);
  await language(page, '日本語').click();
  await expect(page.locator('.answer-result')).toHaveText('正解');
  await language(page, 'English').click();
  expect(await progress(page)).toEqual(record);
  await page.getByRole('button',{name:'Finish'}).click();
  await expect(page.locator('main')).toContainText('1 question still due today');
  await page.getByRole('button',{name:'Back to review'}).click();
  await format.selectOption('all');
  await start.click();
  await expect(page.locator('.mode-heading')).toContainText('Answer choices · English');
  await page.locator('.choice-button').filter({hasText:/^scapula$/i}).click();
  await page.getByRole('button',{name:'Finish'}).click();
  await expect(page.locator('main')).toContainText('Today’s review is complete');
  await tab(page, 'Home').click();
  await expect(page.locator('.featured-review-count')).toHaveText('0 due');
});
