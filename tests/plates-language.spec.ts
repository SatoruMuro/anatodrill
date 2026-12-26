import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { plateTitle, listPrompt, questionSearchText } from '../src/lib/plateContent';
import { englishExplanation } from '../src/lib/challengeContent';
import { REGION_OPTIONS } from '../src/lib/drill';
import type { AnatomyImage, Question, Term } from '../src/types/anatodrill';

const images: AnatomyImage[] = JSON.parse(readFileSync('src/data/images.json', 'utf8'));
const questions: Question[] = JSON.parse(readFileSync('src/data/questions.json', 'utf8'));
const terms: Term[] = JSON.parse(readFileSync('src/data/terms.json', 'utf8'));
const byId = new Map(terms.map(term => [term.id, term]));
const japanese = /[ぁ-んァ-ヶ一-龯]/u;

test('every plate has a distinct translated caption, and every numbered label maps to its own answer', () => {
  const titles = images.map(image => plateTitle(image, 'en'));
  expect(new Set(titles).size).toBe(images.length);
  expect(titles.filter(title => !title || japanese.test(title))).toEqual([]);
  const failures: string[] = [];
  for (const image of images) {
    const ref = (title: string) => title.match(/(Gray|Sobotta|OpenStax)\s*(\d+)/)?.slice(1);
    expect(ref(plateTitle(image, 'en'))).toEqual(ref(image.title));
    if (!REGION_OPTIONS.some(option => option.value === (image.region || 'general'))) failures.push(image.id);
    for (const label of image.labels) {
      const term = byId.get(label.termId);
      const question = questions.find(q => q.imageId === image.id && q.targetLabel === label.label);
      if (!term?.english || !term.latin || question?.answerTermId !== label.termId ||
          japanese.test(term.english + term.latin) || (label.note && label.note !== term.japanese) ||
          (!englishExplanation(question, term) && !question.explanation?.includes('解剖学用語です'))) {
        failures.push(image.id + '#' + label.label);
      }
    }
  }
  expect(failures).toEqual([]);
});

test('question list keeps numbered references and indexes Japanese, English and Latin', () => {
  const allImages = new Map(images.map(image => [image.id, image]));
  const failures = questions.filter(q => {
    const image = allImages.get(q.imageId!);
    const term = byId.get(q.answerTermId)!;
    const index = questionSearchText(q, term, image);
    const prompt = listPrompt(q);
    return !image || !prompt.endsWith('?') || japanese.test(prompt) ||
      (/^図中の「\d+」で示す構造はどれか。$/.test(q.prompt) && !prompt.includes('label ' + q.targetLabel + '?')) ||
      [term.japanese, term.english, term.latin, image.title, plateTitle(image,'en'), prompt].some(
        text => !index.includes(text.normalize('NFKC').toLowerCase()));
  });
  expect(failures.map(q => q.id)).toEqual([]);
});

test.beforeEach(async ({page}) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
});

test('plate selection, nearby labels and term details survive switching both ways', async ({page}) => {
  await page.goto('./?lang=en');
  await expect(page.locator('.menu-plates')).not.toContainText('(JA)');
  await page.locator('.menu-plates').click();
  await expect(page.locator('.language-notice')).toHaveCount(0);
  const selector = page.getByRole('combobox', {name:'Plate', exact:true});
  await expect(selector.locator('option')).toHaveCount(images.filter(image => image.labels.length).length);
  await selector.selectOption('gray350_plate');
  await expect(page.locator('.plate-viewer img')).toHaveAttribute('alt','Right knee, sagittal section (Gray 350)');
  const group = page.getByRole('group',{name:'Select a nearby label'});
  await group.getByRole('button',{name:'3', exact:true}).click();
  const detail = page.locator('.term-detail');
  await expect(detail.locator('h4')).toHaveText('articular cartilage');
  await expect(detail.locator('[lang="la"]')).toHaveText('cartilago articularis');
  await expect(detail).toContainText('two white layers');
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.locator('.language-switch').getByText('日本語').click();
  await expect(page.locator('main select')).toHaveValue('gray350_plate');
  await expect(page.locator('.plate-marker.selected')).toHaveText('3');
  await expect(detail).toContainText('黒い隙間');
  await page.locator('.language-switch').getByText('English').click();
  await expect(page.locator('.plate-marker.selected')).toHaveText('3');
  await group.getByRole('button',{name:'1', exact:true}).click();
  await expect(detail).toContainText('patellofemoral');
  await selector.selectOption('gray409_heb_plate');
  await expect(detail).toHaveCount(0);
  await page.getByRole('button',{name:'Label 18',exact:true}).click();
  await expect(detail).toContainText('spine of scapula');
  for (const width of [320, 820, 1280]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('question search and filters persist, image and quiz previews stay in English and never grade progress', async ({page}) => {
  await page.setViewportSize({ width:320, height:720 });
  await page.goto('./?lang=en');
  const link = page.getByRole('link',{name:'Question list', exact:true});
  await expect(link).toHaveAttribute('href','?view=questions&lang=en');
  await link.click();
  await expect(page.locator('.language-notice')).toHaveCount(0);
  const rows = page.locator('.question-review-card');
  await expect(rows).toHaveCount(30);
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.getByRole('button',{name:/Show next 30 questions/}).click();
  await expect(rows).toHaveCount(60);
  const search = page.getByLabel('Search', {exact:true});
  await search.fill('Sole of the foot, third layer');
  await expect(rows.first()).toContainText('gray445_plate');
  await search.fill('足底・第3層');
  await expect(rows.first()).toContainText('gray445_plate');
  await search.fill('cartilago articularis');
  const filter = (name:string) => page.getByRole('combobox',{name,exact:true});
  await filter('Plate').selectOption('gray350_plate');
  await filter('Test set').selectOption('basic_lower');
  await filter('Question type').selectOption('image_number_mcq');
  await filter('Difficulty').selectOption('beginner');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('articular cartilage');
  await page.locator('.language-switch').getByText('日本語').click();
  await expect(rows).toContainText('関節軟骨');
  await page.locator('.language-switch').getByText('English').click();
  await expect(rows).toHaveCount(1);
  await expect(search).toHaveValue('cartilago articularis');
  await expect(filter('Plate')).toHaveValue('gray350_plate');
  await expect(filter('Test set')).toHaveValue('basic_lower');
  await expect(filter('Question type')).toHaveValue('image_number_mcq');
  await expect(filter('Difficulty')).toHaveValue('beginner');
  await rows.getByRole('button',{name:/Enlarge Right knee/}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('Image preview');
  await expect(dialog.locator('.plate-marker.active')).toHaveText('3');
  await expect(dialog).not.toContainText(japanese);
  await dialog.getByRole('button',{name:'Close'}).click();
  await rows.getByRole('button',{name:'Try this question'}).click();
  await expect(dialog).toHaveAccessibleName('Question preview');
  await expect(dialog.locator('.plate-marker')).toHaveText('');
  await dialog.getByRole('button',{name:'articular cartilage',exact:true}).click();
  await expect(dialog.locator('.answer-result')).toHaveText('Correct');
  await expect(dialog).not.toContainText(japanese);
  await dialog.locator('.answer-panel button').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('anatodrill.learningData.v2')!).progress)).toEqual({});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await search.fill('xyz_no_match_xyz');
  await expect(page.getByRole('heading',{name:'No matching questions'})).toBeVisible();
});

test('English direct links show the right page and whole-image questions', async ({page}) => {
  await page.goto('./?view=plates&lang=en');
  await expect(page.getByRole('heading',{name:'Study plates'})).toBeVisible();
  await page.goto('./?view=questions&lang=en');
  await page.getByRole('combobox',{name:'Question type',exact:true}).selectOption('single_image_mcq');
  const row = page.locator('.question-review-card').first();
  await row.getByRole('button',{name:/Enlarge/}).click();
  const modal = page.getByRole('dialog');
  await expect(modal.locator('.large-preview-image')).toBeVisible();
  await modal.getByRole('button',{name:'Close'}).click();
  await row.getByRole('button',{name:'Try this question'}).click();
  await modal.locator('.choice-button').first().click();
  await expect(modal).not.toContainText(japanese);
});
