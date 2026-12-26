import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('narrow plates keep each nearby label selectable with its own explanation', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '図版で学ぶ', exact: true }).click();
  const select = page.locator('main select');
  const group = page.getByRole('group', { name: '近い番号を選ぶ' });
  const detail = page.locator('.term-detail');
  for (const [plate, labels] of [
    ['gray350_plate', [['1', '膝関節', '関節裂隙'], ['3', '関節軟骨', '黒い隙間']]],
    ['gray968_plate', [['2', '壁側胸膜', '肋骨の内面'], ['3', '臓側胸膜', '肺の輪郭']]],
  ] as const) {
    await select.selectOption(plate);
    for (const [number, name, clue] of labels) {
      const shortcut = group.getByRole('button', { name: number, exact: true });
      await shortcut.click();
      await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.plate-marker.selected')).toHaveText(number);
      await expect(detail.locator('h4')).toContainText(name);
      await expect(detail.locator('p').first()).toContainText(clue);
    }
  }
  await select.selectOption('gray1177_plate');
  await expect(group).toHaveCount(0);
  await expect(detail).toHaveCount(0);
  await page.getByRole('button', { name: 'ラベル 1', exact: true }).click();
  await expect(detail.locator('h4')).toContainText('上皮小体（副甲状腺）');
});
