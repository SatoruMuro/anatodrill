import { expect, test, type Page } from '@playwright/test';
import { assignmentCode, defaultSettings, parseAssignment, requiredCorrect } from '../src/lib/assignment';
import { reviewSubmissions, type Certificate } from '../src/lib/submissions';

test('assignment conditions round-trip and reject invalid codes', () => {
  for (const mode of ['japanese','english','latin','trilingual'] as const) {
    const config = {...defaultSettings, regions:['upper_limb','lower_limb'], categories:['muscle','artery'], mode};
    const code = assignmentCode(config, '12F4D6AB');
    expect(parseAssignment(code)).toEqual(config);
    expect(parseAssignment(code + '0')).toBeNull();
  }
  expect(requiredCorrect(6,84)).toBe(6);
  expect(requiredCorrect(30,90)).toBe(27);
});

test('compare printed answers across students without relying on filenames', () => {
  const a: Certificate = {
    name:'A', studentId:'0001', score:100, correct:1, total:1, pass:80, id:'ID1', duration:42,
    scope:'全範囲', date:'2026/12/21 10:30', language:'英語のみ', code:'',
    answers:[{question:'図 1', selected:'radius', answer:'radius', correct:true}],
  };
  const rows = reviewSubmissions([a, {...a, name:'B', studentId:'0002'},
    {...a, id:'ID2', answers:[{...a.answers[0], selected:'ulna'}]}].map(c => ({file:'submission.pdf',certificate:c})), '');
  expect(rows[0].duplicateId).toBe('2');
  expect(rows[0].duplicateOrder).toBe('2, 3');
  expect(rows[0].duplicateAnswers).toBe('2');
  expect(rows[2].checks).toContain('解答記録と判定が不一致');
});

const tools = async (page: Page) => {
  await page.route('https://script.google.com/**', r => r.abort());
  await page.goto('./?teacher=1');
  await expect(page.getByRole('heading',{name:'教員用ツール'})).toBeVisible();
};

for (const width of [390, 1280]) {
  test('the home footer is the only teacher entry and the atlas mark loads at ' + width, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.route('https://script.google.com/**', r => r.abort());
    await page.goto('./');
    const header = page.getByRole('banner');
    await expect(header.getByText(/教員用/)).toHaveCount(0);
    await expect(header.getByRole('heading', {name:'AnatoDrill'})).toBeVisible();
    const mark = header.locator('img.brand-mark');
    await expect(mark).toBeVisible();
    await mark.evaluate((img: HTMLImageElement) => img.decode());
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /anatodrill\.svg$/);
    await expect(page.getByText(/教員用/)).toHaveCount(1);
    await page.locator('main > footer:last-child').getByRole('link', {name:'教員用ツール'}).click();
    await expect(page).toHaveURL(/\?teacher=1$/);
    await expect(page.getByRole('heading', {name:'教員用ツール'})).toBeVisible();
    await expect(header.getByText(/教員用/)).toHaveCount(0);
  });
}

test('teacher prevents undersized pools and invalid assignments do not become regular tests', async ({ page }) => {
  await tools(page);
  await page.getByLabel('問題数（問）').fill('99999');
  await expect(page.getByRole('button',{ name:'配布用URLとQRコードを作成' })).toBeDisabled();
  await page.goto('./?test=broken');
  await expect(page.getByRole('alert')).toContainText('課題を開けません');
  await expect(page.getByRole('button',{name:'テスト開始'})).toHaveCount(0);
});

test('distribute, sit, collect and export an illustrated classroom test', async ({page}, info) => {
  test.setTimeout(90000);
  const outgoing: string[] = [];
  page.on('request', r => {if(!r.url().startsWith('http://127.0.0.1:') && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) outgoing.push(r.url());});
  await page.setViewportSize({width:390,height:844});
  await tools(page);
  const btn = (name:string) => page.getByRole('button',{name,exact:true});
  await btn('初級').click();
  await btn('中級').click();
  await btn('上肢').click();
  await btn('筋').click();
  await page.getByLabel('選択肢の言語').selectOption('english');
  await page.getByLabel('問題数（問）').fill('10');
  await page.getByLabel('合格基準（%）').fill('90');
  await btn('配布用URLとQRコードを作成').click();
  const url = await page.getByLabel('配布用URL').inputValue();
  const code = new URL(url).searchParams.get('test')!;
  expect(parseAssignment(code)).toMatchObject({levels:['beginner','intermediate'],count:10, pass:90, mode:'english', categories:['muscle'],regions:['upper_limb']});
  const qr = page.getByRole('img',{name:'課題URLのQRコード'});
  await expect(qr).toBeVisible();
  if (process.env.TEACHER_QA) {
    const [png] = await Promise.all([page.waitForEvent('download'),page.getByText('QRコードを保存（PNG）').click()]);
    await png.saveAs('../testqr.png');
    console.log('distribution URL',url);
    for (const width of [320,390,1250]) {
      await page.setViewportSize({width,height:850});
      await page.screenshot({path:'../make'+width+'.png',fullPage:true});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
  await page.goto(url);
  await expect(page.locator('.level-picker')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('初級・中級');
  await expect(page.getByText('9問正解で合格',{exact:false})).toBeVisible();
  await expect(page.locator('main select')).toHaveCount(0);
  await page.getByLabel('氏名').fill('テスト 花子');
  await page.getByLabel('学籍番号',{exact:true}).fill('001234');
  await page.evaluate(() => {
    const rng = Math.random;
    Math.random = () => 0.99999 + rng() * 0.00001;
  });
  await btn('テスト開始').click();
  for (let i = 0; i < 10; i++) {
    await expect(page.locator('.question-card img').first()).toBeVisible();
    await page.locator('.choice-button').nth(i === 1 ? 1 : 0).click();
    await page.locator('.answer-panel button').click();
  }
  const [pdf] = await Promise.all([page.waitForEvent('download'),btn('合格証PDFを保存').click()]);
  const file = info.outputPath('class.pdf');
  await pdf.saveAs(file);
  if (process.env.TEACHER_QA) await pdf.saveAs('../class.pdf');
  await page.goto('./?teacher=collect');
  await page.getByLabel(/照合する課題URL/).fill(url);
  const input = page.locator('input[type=file]');
  await input.setInputFiles([file,file]);
  const rows = page.locator('.teacher-table tbody tr');
  await expect(rows).toHaveCount(2,{timeout:20000});
  await expect(rows.first()).toContainText('テスト 花子');
  await expect(rows.first()).toContainText('001234');
  await expect(rows.first()).toContainText('90%');
  await expect(rows.first()).toContainText('証明書ID重複');
  await expect(rows.first()).toContainText('解答記録一致');
  await expect(rows.first()).not.toContainText('不一致');
  await expect(rows.first()).not.toContainText('異なります');
  await input.setInputFiles({name:'broken.pdf',mimeType:'application/pdf',buffer:Buffer.from('broken')});
  await expect(rows).toHaveCount(3);
  await expect(rows.last()).toContainText('読取不可');
  if (process.env.TEACHER_QA) {
    for (const width of [320,390,1250]) {
      await page.setViewportSize({width,height:850});
      await page.screenshot({path:'../collect'+width+'.png',fullPage:true});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
  const [excel] = await Promise.all([page.waitForEvent('download'),btn('全件をExcelに保存').click()]);
  expect(excel.suggestedFilename()).toContain('.xlsx');
  expect(await excel.failure()).toBeNull();
  if (process.env.TEACHER_QA) await excel.saveAs('../class.xlsx');
  await page.getByLabel(/照合する課題URL/).fill(url.replace(/-90$/, '-95'));
  await expect(rows.first()).toContainText('配布した課題と異なります');
  await btn('一覧をクリア').click();
  await expect(rows).toHaveCount(0);
  expect(outgoing).toEqual([]);
});
