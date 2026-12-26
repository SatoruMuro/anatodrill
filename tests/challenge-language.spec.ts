import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { englishPrompt, englishExplanation } from '../src/lib/challengeContent';
import type { Question, Term } from '../src/types/anatodrill';

const questions: Question[] = JSON.parse(readFileSync('src/data/questions.json','utf8'));
const terms: Term[] = JSON.parse(readFileSync('src/data/terms.json','utf8'));
const byId = new Map(terms.map(term => [term.id, term]));
const japanese = /[ぁ-んァ-ヶ一-龯]/u;

test('all challenge items have English prompts, unambiguous choices and feedback', () => {
  const missing = questions.filter(q => {
    const choices = q.choices.map(id => byId.get(id)!.english.trim().toLowerCase());
    const prompt = englishPrompt(q);
    const note = englishExplanation(q, byId.get(q.answerTermId));
    return !prompt.endsWith('?') || japanese.test(prompt) || choices.some(c => !c || japanese.test(c)) ||
      new Set(choices).size !== choices.length || (!note && !q.explanation?.includes('解剖学用語です')) ||
      (note && japanese.test(note));
  });
  expect(missing.map(q => q.id)).toEqual([]);
  const nerve = questions.find(q => q.prompt === '丸で示した管を通る神経はどれか。')!;
  expect(englishPrompt(nerve)).toContain('nerve passes through');
});

test.beforeEach(async ({page}) => {
  await page.route('https://script.google.com/**', route => route.abort());
});

test('switch in place, preserve choice order, zoom and grading, and keep English in drills', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.getByRole('button',{name:'English',exact:true}).click();
  await page.getByRole('button',{name:'Advanced',exact:true}).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await page.getByRole('main').getByRole('button',{name:'Start the challenge'}).click();
  await expect(page.locator('.mode-heading .eyebrow')).toHaveText('Advanced');
  const choices = page.locator('.choice-button');
  const image = page.locator('.zoom-layer img');
  await page.getByRole('button',{name:'Zoom in',exact:true}).click();
  const scale = await page.locator('.zoom-tools output').innerText();
  const order = await choices.allTextContents();
  const src = await image.getAttribute('src');
  await expect(page.locator('main')).not.toContainText(japanese);
  await page.getByRole('button',{name:'日本語',exact:true}).click();
  await expect(image).toHaveAttribute('src',src!);
  await expect(page.locator('.progress-pill')).toHaveText('1 / 10');
  expect((await choices.allTextContents()).map(s => s.split(' / ')[1])).toEqual(order);
  await page.getByRole('button',{name:'English',exact:true}).click();
  await expect(page.locator('.zoom-tools output')).toHaveText(scale);
  await choices.first().click();
  const grade = await page.locator('.answer-panel').getAttribute('class');
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('anatodrill.learningData.v2')!).progress);
  const before = await progress();
  expect(Object.keys(before)).toHaveLength(1);
  expect(Object.keys(before)[0]).toContain('english::image::');
  await page.getByRole('button',{name:'日本語',exact:true}).click();
  await expect(choices.first()).toBeDisabled();
  await expect(page.locator('.answer-panel')).toHaveClass(grade!);
  await page.getByRole('button',{name:'次へ',exact:true}).click();
  await page.locator('.choice-language select').selectOption('latin');
  const latin = await choices.allTextContents();
  await page.getByRole('button',{name:'English',exact:true}).click();
  expect(await choices.allTextContents()).toEqual(latin);
  expect(await progress()).toEqual(before);
  await page.getByRole('navigation').getByRole('button',{name:'Custom drills'}).click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.getByRole('heading',{name:'Custom drills'})).toBeVisible();
  await expect(page.locator('.language-switch')).toBeVisible();
  await page.goto('./?challenge=10&lang=ja');
  await expect(page.locator('html')).toHaveAttribute('lang','ja');
});

test('English deep link, sharing, leaderboard and review count as a single run',async ({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:320,height:640});
  await page.goto('./?challenge=10&level=all&lang=en');
  const choose = page.locator('.choice-button').first();
  const checkWidth = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  let score=0;
  for (let i=1; i<=10; i++) {
    await expect(page.locator('.progress-pill')).toHaveText(i+' / 10');
    await choose.click();
    await expect(page.locator('main')).not.toContainText(japanese);
    if(await page.locator('.answer-panel.correct').count()) score++;
    if(i===1) {
      await page.getByRole('button',{name:'Report this question'}).click();
      await expect(page.getByRole('dialog')).not.toContainText(japanese);
      await page.getByRole('button',{name:'Cancel'}).click();
    }
    await checkWidth();
    await page.getByRole('button',{name:i===10?'Finish':'Next',exact:true}).click();
  }
  const runCount = () => page.evaluate(() => Object.keys(localStorage).filter(k=>k.startsWith('anatodrill.weekly.v1.run.')).length);
  await expect(page.locator('.challenge-score strong')).toHaveText(String(score));
  const preview = page.locator('.share-text-preview pre');
  await expect(preview).toContainText('?challenge=10&level=all&lang=en');
  const image = page.locator('.share-card-preview');
  await expect(image).toHaveJSProperty('naturalWidth', 1080);
  const englishPNG = await image.getAttribute('src');
  const share = page.getByRole('button', { name: 'Share with image', exact: true });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ text, files }: ShareData) => {
        document.body.dataset.caption = text;
        document.body.dataset.file = files?.[0].name;
      },
    });
  });
  await share.click();
  await expect(page.locator('body')).toHaveAttribute('data-caption', await preview.innerText());
  await expect(page.locator('body')).toHaveAttribute('data-file', `AnatoDrill-Challenge-${score}-of-10.png`);
  // A dismissal must never silently download or post the result.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true, value: async () => { throw new DOMException('Dismissed', 'AbortError'); },
    });
    document.addEventListener('click', e => {
      if (e.target instanceof HTMLAnchorElement && e.target.download) document.body.dataset.download = 'yes';
    });
    window.open = () => { document.body.dataset.opened = 'yes'; return null; };
  });
  await share.click();
  await expect(page.locator('.share-status')).toHaveText('Sharing cancelled.');
  expect(await page.locator('body').getAttribute('data-download')).toBeNull();
  await expect(share).toBeEnabled();
  // Browsers with text-only sharing must fall back to a PNG, even if share() exists.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => false });
  });
  const [saved] = await Promise.all([page.waitForEvent('download'), share.click()]);
  expect(saved.suggestedFilename()).toBe(`AnatoDrill-Challenge-${score}-of-10.png`);
  await expect(page.locator('.share-status')).toContainText('Attach the saved image');
  expect(await page.locator('body').getAttribute('data-opened')).toBeNull();
  await expect(page.locator('main')).not.toContainText(japanese);
  await checkWidth();
  await page.getByRole('button',{name:'Join leaderboard'}).click();
  await expect(page.getByRole('dialog')).not.toContainText(japanese);
  await expect(page.getByRole('button',{name:'Agree and join'})).toBeDisabled();
  await page.getByRole('button',{name:'Close'}).click();
  await page.getByRole('button',{name:'日本語',exact:true}).click();
  await expect(page.locator('.challenge-score strong')).toHaveText(String(score));
  await expect(preview).not.toContainText('lang=en');
  await expect(page.getByRole('button',{name:'画像付きでシェア'})).toBeVisible();
  expect(await image.getAttribute('src')).not.toEqual(englishPNG);
  await expect(page.locator('.share-status')).toBeEmpty();
  await page.getByRole('button',{name:'English',exact:true}).click();
  if(score < 10){
    await page.getByRole('button',{name:'Review missed questions'}).click();
    for(let i=1;i<=10-score;i++){
      await choose.click();
      await page.getByRole('button',{name:i===10-score?'Finish':'Next',exact:true}).click();
    }
    await expect(page.getByText('Review complete')).toBeVisible();
    await page.getByRole('button',{name:'Start a new challenge'}).click();
  } else await page.getByRole('button',{name:'Try another 10'}).click();
  await expect(page.locator('.progress-pill')).toHaveText('1 / 10');
  expect(await runCount()).toBe(1);
});

test('the English home and public leaderboard fit narrow displays without opting in', async ({page}) => {
  const entries = [{ name:'初級・Anatomy99', correct:268, runs:32, rank:1 }];
  const d = new Date(Date.now()+32400000);
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  const week=d.toISOString().slice(0,10);
  await page.route('https://script.google.com/macros/s/**/exec?board=weekly', async route => {
    expect(route.request().method()).toBe('GET');
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{ok:true,entries,mine:null,week}});
  });
  await page.goto('./?lang=en');
  await expect(page.locator('.podium')).toContainText('Anatomy99');
  for (const width of [320,390,768,900,1280]) {
    await page.setViewportSize({width,height:700});
    await expect(page.getByRole('main').getByRole('button',{name:'Start the challenge'})).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'View leaderboard'}).click();
    const modal=page.getByRole('dialog');
    await expect(modal.locator('tbody tr')).toHaveCount(1);
    expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await modal.getByRole('button',{name:'Close'}).click();
  }
});
