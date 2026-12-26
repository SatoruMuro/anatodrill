import { expect, test } from '@playwright/test';

test('focused drill presets cap the session at 10 and 20 questions', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();

  await expect(page.getByLabel('問題数・出題方式')).toHaveValue('today10');
  await expect(page.getByText('出題 10問', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await expect(page.getByText('1 / 10')).toBeVisible();

  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();
  await page.getByLabel('問題数・出題方式').selectOption('twenty');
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
  await expect(page.getByRole('button', { name: 'Xで結果をシェア' })).toBeVisible();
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
  if (process.env.CERT_QA) await download.saveAs('../challenge.png');

  await page.evaluate(() => {
    window.open = url => { document.body.dataset.url = String(url); return null; };
    Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: async (value: string) => { document.body.dataset.copied = value; }},
    });
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', {
      value: async ({ text, files }: ShareData) => {
        document.body.dataset.shared = JSON.stringify([text, files?.[0].name, files?.[0].type]);
      },
    });
  });
  for (const name of ['Xで結果をシェア', 'Threads']) {
    await page.getByRole('button', { name, exact: true }).click();
    const url = new URL(await page.locator('body').getAttribute('data-url') ?? '');
    expect(url.hostname).toBe(name === 'Threads' ? 'www.threads.com' : 'x.com');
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
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();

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
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();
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
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();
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
