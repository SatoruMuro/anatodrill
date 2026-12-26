import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { plateTitle } from '../src/lib/plateContent';
import { englishModification } from '../src/lib/imageCredits.en';
import type { AnatomyImage } from '../src/types/anatodrill';

const images: AnatomyImage[] = JSON.parse(readFileSync('src/data/images.json', 'utf8'));
const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

test.beforeEach(async ({page}) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.setViewportSize({width:390, height:844});
});

// Include hidden dialog copy, choices in select menus, and assistive labels.
// The language switch, bilingual source data and raw editor exports retain Japanese.
async function checkEnglish(page: Page, view: string) {
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('main')).toBeVisible();
  const strings = await page.evaluate(() => {
    const content = [document.title];
    for (const element of document.querySelectorAll('body *')) {
      if (element.closest('script, style, .language-switch, .label-output-grid textarea, [lang=ja]')) continue;
      for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent) content.push(node.textContent);
      }
      for (const attr of ['alt','title','aria-label','aria-description','aria-valuetext','placeholder']) {
        const text = element.getAttribute(attr);
        if (text) content.push(text);
      }
    }
    return content;
  });
  expect(strings.filter(text => japanese.test(text) || /available in Japanese|\(JA\)/i.test(text)).slice(0, 8), view).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), view).toBe(true);
}

test('every credit keeps the source, license, links and full editing history in both languages', async ({page}) => {
  test.setTimeout(60000);
  await page.goto('./?lang=en');
  await page.locator('footer').getByRole('button',{name:'Image credits', exact:true}).click();
  await expect(page).toHaveURL(/view=credits/);
  await expect(page.getByRole('heading',{name:'Image credits', exact:true})).toBeVisible();
  await checkEnglish(page, 'credits');
  const items = page.locator('.credit-item');
  const read = () => items.evaluateAll(cards => cards.map(card => ({
    title: card.querySelector('h3')!.textContent,
    fields: [...card.querySelectorAll('dd')].map(dd => dd.textContent),
    href: card.querySelector('a')?.getAttribute('href'),
  })));
  const english = await read();
  await page.locator('.language-switch [lang=ja]').click();
  await expect(page.getByRole('heading',{name:'画像クレジット',exact:true})).toBeVisible();
  const original = await read();
  expect(english).toHaveLength(images.length);
  expect(original).toHaveLength(images.length);
  const issues: string[] = [];
  images.forEach((image,i) => {
    const en = english[i], ja = original[i];
    const note = englishModification(image.modificationDescription);
    const links = (text:string) => text.match(/https?:\S+/g) ?? [];
    const fields = [image.id,image.file,image.source,image.author,String(image.editionYear),image.license,image.sourceUrl];
    if (en.title !== plateTitle(image,'en') || ja.title !== image.title || en.href !== image.sourceUrl || ja.href !== image.sourceUrl ||
        JSON.stringify(en.fields) !== JSON.stringify([...fields, image.modified ? 'Yes' : 'No', note]) ||
        JSON.stringify(ja.fields) !== JSON.stringify([...fields, image.modified ? 'あり' : 'なし', image.modificationDescription]) ||
        JSON.stringify(links(note)) !== JSON.stringify(links(image.modificationDescription)) ||
        (image.modificationDescription.includes('第14回') && !note.includes('round 14'))) issues.push(image.id);
  });
  expect(issues).toEqual([]);
  await page.locator('.language-switch [lang=en]').click();
  for (const width of [320,390,760,820,1280]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
  }
  await page.reload();
  await expect(items).toHaveCount(images.length);
  await expect(items.last().locator('h3')).toHaveText(english[english.length-1].title!);
  await page.goBack();
  await expect(page.locator('.home')).toBeVisible();
});

test('English navigation, screens, dialogs and accessibility labels have no Japanese UI copy', async ({page}) => {
  test.setTimeout(60000);
  await page.goto('./?lang=en');
  await checkEnglish(page,'Home');
  await page.getByRole('button',{name:'View leaderboard'}).click();
  await checkEnglish(page,'Leaderboard');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Join leaderboard',exact:true}).click();
  await checkEnglish(page,'Join leaderboard');
  await page.keyboard.press('Escape');
  const tabs = page.getByRole('navigation').getByRole('button');
  for (const tab of (await tabs.all()).slice(1)) {
    const name = await tab.innerText();
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current','page');
    await checkEnglish(page,name);
    if (name === 'Start the challenge') {
      await page.locator('.choice-button').first().click();
      await checkEnglish(page,'Answer');
      await page.getByRole('button',{name:'Report this question'}).click();
      await checkEnglish(page,'Report');
      await page.keyboard.press('Escape');
    }
  }
  for (const path of ['view=questions','teacher=1','teacher=collect','test=invalid']) {
    await page.goto('./?' + path + '&lang=en');
    await checkEnglish(page,path);
    if (path === 'view=questions') {
      await page.setViewportSize({width:320,height:844});
      await page.locator('.question-review-card').last().scrollIntoViewIfNeeded();
      await checkEnglish(page, 'Question list on a narrow screen');
      await page.setViewportSize({width:390,height:844});
    }
  }
});

test('editor switches language without changing labels, notes or update formats', async ({page}) => {
  test.setTimeout(60000);
  await page.goto('./?dev=1&lang=en');
  await expect(page.getByRole('heading',{name:'Label editor',exact:true})).toBeVisible({timeout:30000});
  await checkEnglish(page,'Label editor');
  const outputs = page.locator('.label-output-grid textarea');
  const values = () => outputs.evaluateAll(nodes => nodes.map(e => (e as HTMLTextAreaElement).value));
  const before = await values();
  expect(JSON.parse(before[0]).format).toBe('anatodrill-label-update-v1');
  expect(before[1]).toContain('recordType,imageId,label,termId');
  const term = page.locator('.label-editor-form input').nth(1);
  await term.fill('QA pending term');
  await expect(page.locator('.label-editor-controls')).toContainText('pending registration');
  await page.locator('.language-switch [lang=ja]').click();
  await expect(page.getByRole('heading',{name:'ラベル作成',exact:true})).toBeVisible();
  await expect(term).toHaveValue('QA pending term');
  expect(await values()).toEqual(before);
  await page.locator('.language-switch [lang=en]').click();
  await checkEnglish(page,'Editor draft');
  expect(await values()).toEqual(before);
  await page.getByRole('button',{name:'Exit editor'}).click();
  await expect(page.locator('.home')).toBeVisible();
});
