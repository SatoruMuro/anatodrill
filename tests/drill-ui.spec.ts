import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Question, Term } from '../src/types/anatodrill';
import { filterDrillQuestions } from '../src/lib/drill';

test('focused drill presets cap the session at 10 and 20 questions', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('navigation').getByRole('button', {name:'カスタムドリル', exact:true}).click();

  await expect(page.getByRole('button', { name: '10問', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('出題 10問', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await expect(page.getByRole('heading', { name: '10問', exact: true })).toBeVisible();
  await expect(page.getByText('1 / 10')).toBeVisible();

  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('navigation').getByRole('button', {name:'カスタムドリル', exact:true}).click();
  await page.getByRole('button', { name: '20問', exact: true }).click();
  await expect(page.getByText('出題 20問', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await expect(page.getByText('1 / 20')).toBeVisible();
});

test('10-question Challenge is prominent on mobile and starts in one tap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');

  const challengeButton = page.getByRole('main').getByRole('button', { name: '10問Challengeを開始' });
  await expect(challengeButton).toBeVisible();
  const box = await challengeButton.boundingBox();
  expect(box?.y).toBeLessThan(844);

  await challengeButton.click();
  await expect(page.getByRole('heading', { name: '解剖学用語10問Challenge' })).toBeVisible();
  await expect(page.getByText('1 / 10')).toBeVisible();
});

test('direct Challenge URL starts immediately and shows a scored result', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.goto('./?challenge=10');
  await expect(page.getByText('1 / 10')).toBeVisible();

  for (let question = 1; question <= 10; question += 1) {
    const choices = page.locator('.choice-button');
    if (await choices.count()) {
      await choices.first().click();
    } else if (await page.locator('.hotspot-target').count()) {
      await page.locator('.hotspot-target').click({ position: { x: 10, y: 10 } });
    } else {
      await page.getByRole('button', { name: '不正解として記録' }).click();
    }
    await page.getByRole('button', { name: question === 10 ? '完了' : '次へ' }).click();
  }

  await expect(page.getByText('10問Challenge complete')).toBeVisible();
  await expect(page.locator('.challenge-score')).toContainText('/ 10');
  await expect(page.getByRole('button', { name: 'もう一度10問Challenge' })).toBeVisible();
  const share = page.getByRole('button', { name: '画像付きでシェア', exact: true });
  const panel = page.locator('.challenge-share-panel');
  await expect(panel.getByRole('button').first()).toHaveAccessibleName('画像付きでシェア');
  await expect(share).toHaveClass(/primary-button/);
  await expect(panel.locator('img')).toHaveJSProperty('naturalWidth', 1080);
  await expect(panel.locator('img')).toHaveJSProperty('naturalHeight', 1080);
  const score = await page.locator('.challenge-score strong').innerText();
  const preview = page.locator('.share-text-preview pre');
  const text = await preview.innerText();
  expect(text).toBe(`解剖学用語10問Challenge（初級）、${score}/10でした。\n\nhttps://satorumuro.github.io/anatodrill/?challenge=10&level=beginner\n#AnatoDrill`);
  await expect(page.locator('.sns-share-button')).toHaveCount(4);
  await expect(page.locator('.challenge-share-panel input')).toHaveCount(0);
  for (const width of [320, 390, 820, 1280]) {
    await page.setViewportSize({width, height: 844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.CERT_QA) await page.screenshot({ path: '../share-' + width + '.png', fullPage: true });
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: '結果画像を保存' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`AnatoDrill-Challenge-${score}-of-10.png`);
  const png = readFileSync(await download.path());
  expect(await panel.locator('img').getAttribute('src') === 'data:image/png;base64,' + png.toString('base64')).toBe(true);
  if (process.env.CERT_QA) await download.saveAs('../challenge.png');

  await page.evaluate(() => {
    window.open = url => { document.body.dataset.url = String(url); return null; };
    Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: async (value: string) => { document.body.dataset.copied = value; }},
    });
    Object.defineProperty(navigator, 'canShare', {
      value: ({ files }: ShareData) => files?.length === 1 && files[0].type === 'image/png',
    });
    Object.defineProperty(navigator, 'share', {
      value: async ({ text, files }: ShareData) => {
        const reader = new FileReader();
        reader.onload = () => {
          document.body.dataset.matchesPreview = String(reader.result === document.querySelector<HTMLImageElement>('.share-card-preview')?.src);
        };
        reader.readAsDataURL(files![0]);
        document.body.dataset.shared = JSON.stringify([text, files?.[0].name, files?.[0].type]);
      },
    });
  });
  await share.click();
  await expect(page.locator('body')).toHaveAttribute('data-shared',
    JSON.stringify([text, download.suggestedFilename(), 'image/png']));
  await expect(page.locator('body')).toHaveAttribute('data-matches-preview', 'true');
  expect(await page.locator('body').getAttribute('data-url')).toBeNull();
  for (const name of ['X 本文のみ', 'Threads 本文のみ']) {
    await page.getByRole('button', { name, exact: true }).click();
    const url = new URL(await page.locator('body').getAttribute('data-url') ?? '');
    expect(url.hostname).toBe(name.startsWith('Threads') ? 'www.threads.com' : 'x.com');
    expect(url.searchParams.get('text')).toBe(text);
  }
  await page.getByRole('button', { name: '本文をコピー' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', text);
  for (const name of ['Instagram', 'Facebook']) {
    await page.evaluate(() => { delete document.body.dataset.shared; });
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('body')).toHaveAttribute('data-shared',
      JSON.stringify([text, download.suggestedFilename(), 'image/png']));
  }
  await page.getByRole('button', { name: 'もう一度10問Challenge' }).click();
  await expect(page.locator('.challenge-share-panel')).toHaveCount(0);
});

test('region, category, format, and language filters are available on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', {name:'カスタムドリル', exact:true}).click();

  await page.getByLabel('表示言語').selectOption('japanese');
  await page.getByLabel('解剖学的部位').selectOption('upper_limb');
  await page.getByLabel('構造カテゴリ').selectOption('bone');
  await page.getByLabel('問題形式').selectOption('numbered_plate');

  await expect(page.getByLabel('表示言語')).toHaveValue('japanese');
  await expect(page.getByLabel('解剖学的部位')).toHaveValue('upper_limb');
  await expect(page.getByLabel('構造カテゴリ')).toHaveValue('bone');
  await expect(page.getByLabel('問題形式')).toHaveValue('numbered_plate');
  await expect(page.getByText(/フィルタ対象 \d+問/)).toBeVisible();

  const documentWidth = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth }));
  expect(documentWidth.scrollWidth).toBeLessThanOrEqual(documentWidth.innerWidth);
});

test('new answers are stored in the question modality', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', {name:'カスタムドリル', exact:true}).click();
  await expect(page.getByLabel('問題形式').locator('option[value=text]')).toHaveCount(0);
  await page.getByLabel('問題形式').selectOption('numbered_plate');
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await page.locator('.choice-button').first().click();

  await expect.poll(async () => page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('anatodrill.learningData.v2') ?? 'null');
    return Object.values<{ modality: string }>(data.progress).map((record) => record.modality);
  })).toContain('image');
  const modalities = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('anatodrill.learningData.v2') ?? 'null');
    return Object.values<{ modality: string }>(data.progress).map((record) => record.modality);
  });
  expect(modalities).not.toContain('text');
});

test('multi-level drill filters combine disjoint sets and reset', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', {name:'カスタムドリル', exact:true}).click();
  const count = async () => Number((await page.getByText(/フィルタ対象/).innerText()).match(/\d+/)?.[0]);
  const select = (name: string) => page.getByRole('button', {name, exact: true}).click();
  const all = await count();
  await select('初級');
  const basic = await count();
  await select('中級');
  const both = await count();
  await select('初級');
  expect(await count()).toBe(both - basic);
  expect(basic).toBeGreaterThan(10);
  expect(both).toBeLessThan(all);
  await select('全レベル');
  expect(await count()).toBe(all);
});

test('focused presets are one tap away and keep the selected filters on mobile', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await page.getByRole('main').getByRole('button', { name: /^カスタムドリル/ }).click();
  const group = page.getByRole('group', { name: '問題数・出題方式' });
  const weak = group.getByRole('button', { name: /^苦手10問/ });
  const unseen = group.getByRole('button', { name: /^未学習10問/ });
  const start = page.getByRole('button', { name: 'ドリル開始' });
  await expect(weak).toBeInViewport({ ratio: 1 });
  await expect(unseen).toBeInViewport({ ratio: 1 });
  await expect(group.getByRole('button')).toHaveCount(5);
  await page.getByRole('button', { name: '初級', exact: true }).click();
  await page.getByLabel('表示言語').selectOption('japanese');
  await page.getByLabel('解剖学的部位').selectOption('upper_limb');
  await page.getByLabel('構造カテゴリ').selectOption('bone');
  await page.getByLabel('問題形式').selectOption('numbered_plate');
  await weak.click();
  await expect(weak).toHaveAttribute('aria-pressed', 'true');
  await expect(group).toContainText('苦手な用語はありません');
  await expect(start).toBeDisabled();
  await unseen.click();
  await expect(weak).toHaveAttribute('aria-pressed', 'false');
  await expect(unseen).toHaveAttribute('aria-pressed', 'true');
  await expect(group.locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '初級', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('表示言語')).toHaveValue('japanese');
  await expect(page.getByLabel('解剖学的部位')).toHaveValue('upper_limb');
  await expect(page.getByLabel('構造カテゴリ')).toHaveValue('bone');
  await expect(page.getByLabel('問題形式')).toHaveValue('numbered_plate');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  // A narrow filter can match multiple plates for fewer than ten terms.
  const terms: Term[] = JSON.parse(readFileSync('src/data/terms.json', 'utf8'));
  const bank: Question[] = JSON.parse(readFileSync('src/data/questions.json', 'utf8'));
  const eligible = filterDrillQuestions(bank, new Map(terms.map(t => [t.id, t])), {
    levels: ['beginner'], choiceLanguageMode: 'japanese', region: 'upper_limb',
    category: 'bone', questionFormat: 'numbered_plate',
  });
  const count = Math.min(10, new Set(eligible.map(q => q.answerTermId)).size);
  expect(count).toBeGreaterThan(0);
  await expect(page.locator('.progress-pill')).toHaveText('出題 ' + count + '問');
  await expect(start).toBeEnabled();
  await start.click();
  await expect(page.getByRole('heading', { name: '未学習10問' })).toBeInViewport();
  await expect(page.locator('.progress-pill')).toHaveText('1 / ' + count);
});

test('all questions stays selectable alongside the focused presets', async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: 'カスタムドリル' }).click();
  await page.getByRole('button', { name: 'すべて', exact: true }).click();
  const count = (await page.getByText(/フィルタ対象/).innerText()).match(/\d+/g)!.map(Number);
  expect(count[0]).toBeGreaterThan(20);
  expect(count[0]).toBe(count[1]);
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await expect(page.locator('.progress-pill')).toHaveText('1 / ' + count[0]);
});
