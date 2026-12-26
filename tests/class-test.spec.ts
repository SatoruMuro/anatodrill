import { expect, test, type Page } from '@playwright/test';
import type { TestAttempt } from '../src/types/anatodrill';

const key = 'anatodrill.learningData.v2';

async function savedAttempt(page: Page): Promise<TestAttempt> {
  return page.evaluate(k => JSON.parse(localStorage.getItem(k)!).attempts[0], key);
}

async function start(page: Page) {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', { name: '授業用テスト' }).click();
  await page.getByLabel('氏名').fill('試験 太郎');
  await page.getByLabel('学籍番号', { exact: true }).fill('AD-001234');
  // Keep the fixture's original choice order. The first choice is correct.
  await page.evaluate(() => {
    const random = Math.random;
    Math.random = () => 0.99999 + random() * 0.00001;
  });
  await page.getByRole('button', { name: 'テスト開始' }).click();
}

test('class test records the selected choices, survives backup and reissues an unshared certificate', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const responses = [];
  for (let i = 1; i <= 30; i++) {
    const choices = page.locator('.choice-button');
    const button = choices.nth(i % 5 === 0 ? 1 : 0);
    const selected = await button.innerText();
    await button.click();
    const answer = await page.locator('.choice-button.correct').innerText();
    responses.push({ selected, answer, correct: i % 5 !== 0 });
    await page.locator('.answer-panel button').click();
  }
  await expect(page.getByRole('heading', { name: '合格', exact: true })).toBeVisible();
  await expect(page.locator('.score-display')).toHaveText('80%');
  await expect(page.locator('.challenge-share-panel, .sns-share-button, .share-image-button')).toHaveCount(0);
  const attempt = await savedAttempt(page);
  expect(attempt.answers).toHaveLength(30);
  expect(attempt.answers).toMatchObject(responses);
  expect(new Set(attempt.answers!.map(r => r.questionId)).size).toEqual(30);

  const pdf = page.getByRole('button', { name: '合格証PDFを保存' });
  const [original] = await Promise.all([page.waitForEvent('download'), pdf.click()]);
  expect(original.suggestedFilename()).toBe('AnatoDrill-certificate-' + attempt.certificateId + '.pdf');
  expect(await original.failure()).toBeNull();

  await page.reload();
  await page.getByRole('button', { name: 'バックアップ', exact: true }).click();
  expect(await savedAttempt(page)).toEqual(attempt);
  const [backup] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'JSONを書き出す' }).click(),
  ]);
  await page.evaluate(k => localStorage.removeItem(k), key);
  await page.reload();
  await page.getByRole('button', { name: 'バックアップ', exact: true }).click();
  await page.locator('input[type=file]').setInputFiles(await backup.path());
  await expect(page.getByText('バックアップから学習履歴を復元しました。')).toBeVisible();
  await page.getByRole('button', {name:'学習記録を見る'}).click();
  await expect(page.getByText('解答記録付き（30問）')).toBeVisible();
  expect(await savedAttempt(page)).toEqual(attempt);
  const reissue = page.getByRole('button', { name: '合格証PDFを再発行' });
  const [second] = await Promise.all([page.waitForEvent('download'), reissue.click()]);
  expect(second.suggestedFilename()).toBe(original.suggestedFilename());
  expect(await second.failure()).toBeNull();

  const {answers: _, ...old} = attempt;
  await page.getByRole('navigation').getByRole('button', {name:'バックアップ',exact:true}).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'previous.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 2, progress: {}, attempts: [old] })),
  });
  await expect(page.getByText('バックアップから学習履歴を復元しました。')).toBeVisible();
  await page.getByRole('navigation').getByRole('button', {name:'学習記録',exact:true}).click();
  await expect(page.getByText(/個別の解答記録がない/)).toBeVisible();
  const [legacy] = await Promise.all([page.waitForEvent('download'), reissue.click()]);
  expect(await legacy.failure()).toBeNull();
  if (process.env.CERT_QA) {
    await original.saveAs('../original.pdf');
    await second.saveAs('../reissued.pdf');
    await legacy.saveAs('../old.pdf');
  }
});

test('a failed class test offers neither a certificate nor social sharing', async ({ page }) => {
  test.setTimeout(60000);
  await start(page);
  for (let i = 1; i <= 30; i++) {
    await page.locator('.choice-button').nth(i <= 23 ? 0 : 1).click();
    await page.locator('.answer-panel button').click();
  }
  await expect(page.getByRole('heading', { name: '未合格' })).toBeVisible();
  await expect(page.getByRole('button', { name: /PDF|シェア/ })).toHaveCount(0);
  await expect(page.locator('.challenge-share-panel, .sns-share-button, .share-image-button')).toHaveCount(0);
  expect((await savedAttempt(page)).answers).toHaveLength(30);
});
