import { expect, test } from '@playwright/test';

// Run on a dedicated QA branch only. Never submit live reports in ordinary CI.
test('record one test report from the published build without a Google session', async ({page, request}) => {
  test.skip(process.env.GITHUB_REF !== 'refs/heads/qa/reports-20261223');
  test.setTimeout(75000);
  await page.setViewportSize({width:390,height:844});
  await page.goto('./');
  await page.getByRole('button', {name:'問題一覧',exact:true}).click();
  await page.getByLabel('検索',{exact:true}).fill('q_auto_gray525_plate_label_5_basilic_vein');
  await page.getByRole('button', {name:'この問題を試す',exact:true}).click();
  const report = page.getByRole('button', {name:'この問題について報告する'});
  await expect(report).toHaveCount(0);
  await page.locator('.choice-button').filter({hasText:'尺側皮静脈'}).click();
  await expect(page.locator('.answer-result')).toHaveText('正解');
  await report.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio',{name:'その他'}).check();
  await dialog.getByRole('textbox').fill('【送信テスト】AnatoDrill 初回の動作確認（対応不要）');
  const firstPost = page.waitForRequest(req => req.method()==='POST' && req.url().startsWith('https://script.google.com/macros/s/'));
  await dialog.getByRole('button',{name:'報告を送信'}).click();
  const submission = await firstPost;
  const body = submission.postData()!;
  const data = JSON.parse(body);
  expect(data).toMatchObject({answerId:'basilic_vein',selectedId:'basilic_vein',
    reason:'other',imageId:'gray525_plate',target:{label:'5',x:0.48164,y:0.56667}});
  console.log('Test receipt ID',data.id);
  await expect(page.getByText(/ご報告ありがとうございます/)).toBeVisible({timeout:25000});
  console.log('AnatoDrill accepted the matching receipt.');
  const again = await request.post(submission.url(), {
    data:body, headers:{'Content-Type':'text/plain;charset=UTF-8'},timeout:22000,
  });
  expect(again.ok()).toBeTruthy();
  expect(await again.json()).toEqual({ok:true,id:data.id});
  console.log('Same receipt ID returned on retry.');
});
