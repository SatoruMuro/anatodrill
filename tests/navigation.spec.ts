import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.goto('./');
});

test('tabs follow the home actions in Japanese and English', async ({ page }) => {
  const nav = page.getByRole('navigation');
  const labels = [
    ['ホーム', '10問Challengeを開始', '今日の復習', 'カスタムドリル', '図版で学ぶ', '授業用テスト', '学習記録', 'バックアップ'],
    ['Home', 'Start the challenge', 'Today’s review', 'Custom drills', 'Study plates', 'Class test', 'History', 'Backup'],
  ];
  for (const items of labels) {
    await expect(nav.getByRole('button')).toHaveText(items);
    const actions = page.locator('.challenge-button, .learn-buttons button');
    await expect(actions).toHaveCount(items.length - 1);
    const titles = await actions.evaluateAll(nodes => nodes.map(node => {
      const copy = node.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('small, .featured-review-count').forEach(element => element.remove());
      return copy.textContent?.trim();
    }));
    expect(titles).toEqual(items.slice(1));
    if (items === labels[0]) await page.getByRole('button', { name: 'English' }).click();
  }
});

test('custom drill presets appear only inside the drill and navigation starts a Challenge', async ({ page }) => {
  const nav = page.getByRole('navigation');
  const tab = (name: string) => nav.getByRole('button', { name, exact: true });
  await expect(page.getByRole('button', { name: /苦手10問|未学習10問/ })).toHaveCount(0);
  await tab('カスタムドリル').click();
  await expect(page.getByRole('heading', { name: 'カスタムドリル' })).toBeVisible();
  await page.getByRole('button', { name: /^苦手10問/ }).click();
  await expect(tab('カスタムドリル')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: /^苦手10問/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(nav).not.toContainText('苦手10問');
  await tab('今日の復習').click();
  await expect(page.getByRole('button', { name: '復習開始' })).toBeVisible();
  await tab('10問Challengeを開始').click();
  await expect(page.getByText('1 / 10')).toBeVisible();
  await expect(tab('10問Challengeを開始')).toHaveAttribute('aria-current', 'page');
});

test('history and backup have distinct URLs, content and navigation history', async ({ page }) => {
  const active = page.getByRole('navigation').locator('[aria-current="page"]');
  await page.getByRole('main').getByRole('button', { name: /^学習記録/ }).click();
  await expect(page).toHaveURL(/\?view=history$/);
  await expect(active).toHaveText('学習記録');
  await expect(page.locator('.study-charts')).toBeVisible();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await page.getByRole('button', { name: 'バックアップ・端末移行へ' }).click();
  await expect(page).toHaveURL(/\?view=backup$/);
  await page.reload();
  await expect(active).toHaveText('バックアップ');
  await expect(page.locator('.study-charts, .study-tests')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'JSONを読み込む' })).toBeVisible();
  await page.goBack();
  await expect(active).toHaveText('学習記録');
  await page.goForward();
  await expect(active).toHaveText('バックアップ');
  await page.getByRole('button', { name: '学習記録を見る' }).click();
  await page.reload();
  await expect(active).toHaveText('学習記録');
});

test('the question list is linked only in the home footer and opens directly', async ({ page }) => {
  await expect(page.getByRole('navigation')).not.toContainText('問題一覧');
  const link = page.locator('footer').getByRole('link', { name: '問題一覧' });
  await expect(link).toHaveAttribute('href', '?view=questions');
  await link.click();
  await expect(page).toHaveURL(/\?view=questions$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: '問題一覧' })).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'ホーム' }).click();
  await expect(page).toHaveURL(/\/anatodrill\/$/);
  await expect(link).toBeVisible();
});

test('Home and the selected tab stay in view on narrow screens and after resizing', async ({ page }) => {
  const nav = page.getByRole('navigation');
  await page.getByRole('main').getByRole('button', { name: /^バックアップ/ }).click();
  for (const width of [1280, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => nav.evaluate(row => {
      const home = row.firstElementChild!.getBoundingClientRect();
      const selected = row.querySelector('[aria-current="page"]')!.getBoundingClientRect();
      return home.left >= 0 && selected.left >= home.right && selected.right <= window.innerWidth + 1 &&
        document.documentElement.scrollWidth <= window.innerWidth;
    })).toBe(true);
  }
  await nav.getByRole('button', { name: 'ホーム' }).click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('ホーム');
  expect(await nav.evaluate(row => row.scrollLeft)).toBe(0);
});
