import { expect, test, type Page } from '@playwright/test';

async function startPlate(page: Page, format = 'numbered_plate') {
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();
  await page.getByLabel('問題形式').selectOption(format);
  await page.getByRole('button', { name: 'ドリル開始' }).click();
  await expect(page.locator('.zoom-layer img')).toHaveJSProperty('complete', true);
  await expect.poll(() => page.locator('.zoom-layer img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('credits are reachable only from the bottom of the home page', async ({ page }) => {
  await page.goto('./');
  const credits = page.getByRole('button', { name: '画像クレジット', exact: true });
  await expect(credits).toHaveCount(1);
  await expect(page.locator('main > footer:last-child button')).toHaveText('画像クレジット');
  await credits.click();
  await expect(page.getByRole('heading', { name: '画像クレジット', exact: true })).toBeInViewport();
  await expect(credits).toHaveCount(0);
});

test('one unnumbered ring stays aligned across zoom, answers and question changes', async ({ page }) => {
  await startPlate(page);
  const card = page.locator('.question-card');
  const target = card.locator('.plate-marker.active');
  await expect(card.locator('.plate-marker')).toHaveCount(1);
  await expect(target).toHaveText('');
  await expect(target).toHaveAccessibleName('出題位置を示す丸');
  await expect(target.locator('.target-ring')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(card.getByRole('button', { name: '対象のみ' })).toHaveCount(0);
  const zoom = card.getByRole('button', { name: '拡大', exact: true });
  const size = (await target.locator('.plate-marker-visual').boundingBox())!.width;
  for (let i = 0; i < 7; i++) await zoom.click();
  await expect(zoom).toBeDisabled();
  await expect(card.locator('output')).toHaveText('12倍');
  await expect(target).toBeInViewport();
  expect((await target.locator('.plate-marker-visual').boundingBox())!.width).toBeCloseTo(size, 1);
  const offset = await target.evaluate((marker: HTMLElement) => {
    const pin = marker.getBoundingClientRect();
    const img = marker.closest('.plate-viewer')!.querySelector('img')!.getBoundingClientRect();
    return Math.hypot(pin.left + pin.width / 2 - img.left - Number(marker.dataset.normalizedX) * img.width,
      pin.top + pin.height / 2 - img.top - Number(marker.dataset.normalizedY) * img.height);
  });
  expect(offset).toBeLessThan(1);
  await expect(card.locator('.plate-marker:visible')).toHaveCount(1);
  await card.getByRole('button', { name: '縮小', exact: true }).click();
  await expect(card.locator('output')).toHaveText('8倍');
  await card.locator('.choice-button').first().click();
  await expect(target).toHaveClass(/answer-highlight/);
  await expect(card.locator('.plate-marker')).toHaveCount(1);
  await expect(target).toHaveText('');
  await expect(card).not.toContainText('番号');
  await expect(card.locator('output')).toHaveText('8倍');
  await card.locator('.answer-panel button').click();
  await expect(card.locator('output')).toHaveText('1倍');
  await expect(card.locator('.plate-marker')).toHaveCount(1);
  await expect(target).toHaveText('');
  await expect(target).not.toHaveClass(/answer-highlight/);
});

test('study mode keeps selectable numbered labels and the reviewed scapular spine', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '図版で学ぶ', exact: true }).click();
  await page.locator('main select').selectOption('gray409_heb_plate');
  const markers = page.locator('button.plate-marker');
  expect(await markers.count()).toBeGreaterThan(1);
  const pin = page.getByRole('button', { name: 'ラベル 18', exact: true });
  await expect(pin).toHaveText('18');
  await pin.click();
  await expect(page.locator('.term-detail h4')).toHaveText('肩甲棘 | spine of scapula | spina scapulae');
});

test('pinch, drag and reset on a single image keep the answer hidden', async ({ page }) => {
  await startPlate(page, 'image');
  const frame = page.locator('.zoom-frame');
  await frame.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const rect = (await frame.boundingBox())!;
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', xs: number[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y, id })) });
  await touch('touchStart', [x - 24, x + 24]);
  await touch('touchMove', [x - 60, x + 60]);
  await touch('touchMove', [x - 96, x + 96]);
  await touch('touchEnd', []);
  await expect(page.locator('.zoom-tools output')).toHaveText('4倍');
  const before = (await frame.locator('img').boundingBox())!;
  await touch('touchStart', [x]);
  await touch('touchMove', [x + 25]);
  await touch('touchEnd', []);
  const after = (await frame.locator('img').boundingBox())!;
  expect(after.x).toBeGreaterThan(before.x);
  await page.getByRole('button', { name: '全体', exact: true }).click();
  await expect(page.locator('.zoom-tools output')).toHaveText('1倍');
  await expect(page.locator('.answer-panel, .answer-location-marker')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the mobile question list loads incrementally and searches all plate titles', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 712 });
  await page.goto('./');
  await page.getByRole('link', {name:'問題一覧', exact:true}).click();
  const rows = page.locator('.question-review-card');
  await expect(rows).toHaveCount(30);
  await page.getByRole('button', { name: /次の30問を表示/ }).click();
  await expect(rows).toHaveCount(60);
  const search = page.getByLabel('検索', { exact: true });
  await search.fill('足底・第3層');
  await expect(rows.first()).toContainText('gray445_plate');
  await search.clear();
  await expect(rows).toHaveCount(30);
});

test('Gray544 uses patient orientation for both superior genicular branches', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', {name:'問題一覧', exact:true}).click();
  for (const [label, side, name, x] of [
    ['7', 'medial', '上内側膝動脈', '0.26464'],
    ['8', 'lateral', '上外側膝動脈', '0.41649'],
  ]) {
    await page.getByLabel('検索', { exact: true }).fill(`gray544_plate_label_${label}_`);
    await page.getByRole('button', { name: 'この問題を試す', exact: true }).click();
    const card = page.locator('.question-card');
    await expect(card.locator('.plate-marker')).toHaveAttribute('data-normalized-x', x);
    await expect(card.locator('.choice-button').filter({ hasText: /上[内外]側膝動脈/ })).toHaveCount(2);
    await card.getByRole('button', { name: `${name} / superior ${side} genicular artery` }).click();
    await expect(card.locator('.answer-result')).toHaveText('正解');
    await card.locator('.answer-panel button').click();
  }
});
