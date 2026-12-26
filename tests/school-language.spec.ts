import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { assignmentCode, defaultSettings, parseAssignment } from '../src/lib/assignment';
import { englishCertificateQuestion, snapshotTestAnswer } from '../src/lib/testResults';
import { questionKey } from '../src/lib/submissions';
import type { AnatomyImage, Question, Term } from '../src/types/anatodrill';

const japanese = /[ぁ-んァ-ヶ一-龯]/u;
const button = (page: Page, name: string) => page.getByRole('button', {name, exact:true});
const change = (page: Page, name: string) => page.locator('.language-switch').getByText(name, {exact:true}).click();
const fixedOrder = (page: Page) => page.evaluate(() => {
  const random = Math.random;
  Math.random = () => 0.99999 + random() * 0.00001;
});

async function fits(page: Page) {
  for (const width of [320,390,820,850,960,1280]) {
    await page.setViewportSize({width, height:844});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
    expect(await page.locator('.level-options button:visible').evaluateAll(items =>
      items.filter(item => item.scrollWidth > item.clientWidth + 1).map(item => item.textContent)), String(width)).toEqual([]);
  }
  await page.setViewportSize({width:390, height:844});
}

test('certificate translations cover the whole bank and match the Japanese printed questions', () => {
  const images: AnatomyImage[] = JSON.parse(readFileSync('src/data/images.json','utf8'));
  const terms: Term[] = JSON.parse(readFileSync('src/data/terms.json','utf8'));
  const questions: Question[] = JSON.parse(readFileSync('src/data/questions.json','utf8'));
  const plates = new Map(images.map(i => [i.id,i]));
  const bank = new Map(terms.map(t => [t.id,t]));
  const failures = [];
  for (const q of questions) {
    const record = snapshotTestAnswer(q, { questionId:q.id, termId:q.answerTermId, selectedTermId:q.answerTermId,
      correct:true, modality:'image', choiceLanguageMode:'english' }, bank, plates);
    const english = englishCertificateQuestion(record.question);
    if (japanese.test(english + record.answer) || questionKey(english) !== questionKey(record.question) ||
        (q.targetLabel && !english.endsWith('Label ' + q.targetLabel))) failures.push(q.id);
  }
  expect(failures).toEqual([]);
  expect(englishCertificateQuestion('旧版の独自設問')).toBe('旧版の独自設問');
});

test('the class form preserves student input and fixed Latin choices, including on a failed attempt', async ({page}) => {
  await page.goto('./?view=test&lang=en');
  await expect(page.locator('main')).not.toContainText(japanese);
  await expect(page.getByLabel('Answer language')).toHaveValue('english');
  await fits(page);
  await page.getByLabel('Answer language').selectOption('latin');
  await page.getByLabel('Name', {exact:true}).fill('Study Test');
  await button(page,'Intermediate').click();
  await change(page,'日本語');
  await expect(page.getByLabel('テスト形式')).toHaveValue('latin');
  await expect(page.getByLabel('氏名')).toHaveValue('Study Test');
  await expect(button(page,'中級')).toHaveAttribute('aria-pressed','true');
  await page.goto('./?test=invalid&lang=en');
  await expect(page.getByRole('alert')).toContainText('Cannot open assignment');
  const code = assignmentCode({...defaultSettings,mode:'latin',count:1}, '1234ABCD');
  await page.goto('./?test=' + code + '&lang=en');
  await page.getByLabel('Name',{exact:true}).fill('Study Test');
  await page.getByRole('checkbox').check();
  await fixedOrder(page);
  await button(page,'Start test').click();
  await expect(page.locator('.choice-button').first()).toHaveAttribute('lang','la');
  await page.locator('.choice-button').nth(1).click();
  await button(page,'View results').click();
  await expect(page.locator('main')).toContainText('Not passed');
  await expect(page.locator('main')).not.toContainText(/PDF|Share|[一-龯]/);
  await button(page,'Retake test').click();
  await expect(page.getByRole('checkbox')).toBeChecked();
});

test('English assignment, test, bilingual PDF reissue, mixed collection and Excel', async ({page}, info) => {
  test.setTimeout(100000);
  const btn = (name: string) => button(page,name);
  const outside: string[] = [];
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:')) outside.push(r.url());
  });
  await page.goto('./?teacher=1&lang=en');
  await expect(page.getByRole('heading',{name:'Teacher tools'})).toBeVisible();
  await expect(page.locator('main')).not.toContainText(japanese);
  await expect(page.getByLabel('Answer language')).toHaveValue('english');
  await btn('Beginner').click();
  await btn('Intermediate').click();
  await btn('Upper limb').click();
  await page.getByLabel('Questions',{exact:true}).fill('99999');
  await expect(btn('Create link and QR code')).toBeDisabled();
  await page.getByLabel('Questions',{exact:true}).fill('30');
  await btn('Create link and QR code').click();
  const link = await page.getByLabel('Assignment link',{exact:true}).inputValue();
  const code = new URL(link).searchParams.get('test')!;
  expect(new URL(link).searchParams.get('lang')).toBe('en');
  expect(parseAssignment(code)).toMatchObject({count:30, pass:80, mode:'english',regions:['upper_limb'],levels:['beginner','intermediate']});
  await expect(page.getByRole('link',{name:/Preview student/})).toHaveAttribute('href',link);
  const qr = page.getByRole('img',{name:'Assignment QR code'});
  const src = await qr.getAttribute('src');
  await change(page,'日本語');
  await expect(page.getByLabel('配布用URL')).toHaveValue(new RegExp(code + '$'));
  await change(page,'English');
  await expect(qr).toHaveAttribute('src',src!);
  await fits(page);
  if (process.env.SCHOOL_QA) {
    const [png] = await Promise.all([page.waitForEvent('download'),page.getByText('Download QR code (PNG)').click()]);
    await png.saveAs('../school-qr.png');
    console.log('Link',link);
    await page.screenshot({path:'../teacher-en.png',fullPage:true});
  }
  await page.goto(link);
  await expect(page.locator('main')).toContainText('24 correct to pass');
  await expect(page.locator('main select')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(japanese);
  await fits(page);
  if (process.env.SCHOOL_QA) await page.screenshot({path:'../student-en.png',fullPage:true});
  await page.getByLabel('Name',{exact:true}).fill('Alex 山田');
  await page.getByLabel('Student ID',{exact:true}).fill('00123');
  await fixedOrder(page);
  await btn('Start test').click();
  for (let i=1; i<=30; i++) {
    const choices = page.locator('.choice-button');
    await choices.nth(i % 5 ? 0 : 1).click();
    if (i === 1) {
      const original = await choices.allTextContents();
      await change(page,'日本語');
      await expect(page.locator('.answer-result')).toHaveText('正解');
      expect(await choices.allTextContents()).toEqual(original);
      await change(page,'English');
      await expect(page.locator('.answer-result')).toHaveText('Correct');
    }
    await btn(i===30 ? 'View results' : 'Next').click();
  }
  await expect(page.locator('.score-display')).toHaveText('80%');
  await expect(page.locator('main')).not.toContainText(japanese);
  await fits(page);
  const download = async (name:string, file:string) => {
    const [result] = await Promise.all([page.waitForEvent('download'), btn(name).click()]);
    await result.saveAs(info.outputPath(file));
    if (process.env.SCHOOL_QA) await result.saveAs('../' + file);
    return result.suggestedFilename();
  };
  const original = await download('Download certificate PDF', 'en-class.pdf');
  await btn('History').click();
  await change(page,'日本語');
  expect(await download('合格証PDFを再発行', 'ja-class.pdf')).toBe(original);
  await page.goto('./?teacher=collect&lang=en');
  const input = page.locator('input[type=file]');
  const expected = page.getByLabel(/Assignment link or code/);
  await expected.fill(link);
  await input.setInputFiles([info.outputPath('en-class.pdf'),info.outputPath('ja-class.pdf')]);
  const rows = page.locator('.teacher-table tbody tr');
  await expect(rows).toHaveCount(2,{timeout:25000});
  for (const row of await rows.all()) {
    await expect(row).toContainText('Alex 山田');
    await expect(row).toContainText('00123');
    await expect(row).toContainText('24 / 30');
    await expect(row.locator('.flag')).toHaveText('Duplicate certificate ID / Same question order / Identical answers');
  }
  await change(page,'日本語');
  await expect(rows.first().locator('.flag')).toHaveText('証明書ID重複 ／ 出題順一致 ／ 解答記録一致');
  await change(page,'English');
  await expected.fill('invalid');
  await expect(btn('Export all to Excel')).toBeDisabled();
  await expected.fill(code.replace(/-80$/, '-90'));
  await expect(rows.first()).toContainText('Different assignment');
  await expected.fill(code);
  await input.setInputFiles({name:'broken.pdf',mimeType:'application/pdf',buffer:Buffer.from('broken')});
  await expect(rows.last()).toContainText('Unreadable PDF');
  await fits(page);
  expect(await download('Export all to Excel','en-results.xlsx')).toBe('AnatoDrill_Submissions.xlsx');
  await btn('Clear list').click();
  await expect(rows).toHaveCount(0);
  expect(outside).toEqual([]);
});
