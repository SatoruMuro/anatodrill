import { expect, test, type Page } from '@playwright/test';

const report = 'この問題について報告する';
const endpoint = 'https://script.google.com/macros/s/**/exec';

async function openQuestion(page: Page, id: string) {
  await page.goto('./');
  await page.getByRole('link', {name:'問題一覧', exact:true}).click();
  await page.getByLabel('検索', {exact: true}).fill(id);
  await page.getByRole('button', {name:'この問題を試す', exact: true}).click();
}

for (const width of [320, 390, 1280]) {
  test('report an answered plate without changing the answer @' + width, async ({page}) => {
    await page.setViewportSize({width, height:width === 320 ? 568 : 844});
    const received: string[] = [];
    await page.route(endpoint, async route => {
      const data = route.request().postData()!;
      received.push(data);
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['content-type']).toMatch(/^text\/plain/);
      expect(route.request().headers()['referer']).toBeUndefined();
      await route.fulfill({json:{ok:true,id:JSON.parse(data).id}, headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await openQuestion(page, 'q_auto_gray525_plate_label_5_basilic_vein');
    const link=page.getByRole('button',{name:report});
    await expect(link).toHaveCount(0);
    const choices=page.locator('.choice-button');
    const texts=await choices.allTextContents();
    await choices.filter({hasText:width===320?'尺側皮静脈':'鎖骨下静脈'}).click();
    const result=page.locator('.answer-result');
    await expect(result).toHaveText(width===320?'正解':'不正解');
    await link.click();
    const dialog=page.getByRole('dialog',{name:report});
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('radio')).toHaveCount(6);
    await expect(dialog.getByRole('button',{name:'報告を送信'})).toBeDisabled();
    expect(await dialog.evaluate(d=>d.scrollWidth <= d.clientWidth)).toBe(true);
    if (process.env.REPORT_SCREENSHOTS) await page.screenshot({path:'../report-ui-'+width+'.png'});
    await dialog.getByRole('radio',{name:'丸の位置がずれている'}).check();
    await dialog.getByRole('textbox').fill('もう少し左に見えます。');
    await dialog.getByText('キャンセル').click();
    expect(received).toHaveLength(0);
    await link.click();
    await dialog.getByRole('button',{name:'報告を送信'}).click();
    await expect(page.getByRole('status').filter({hasText:'ご報告ありがとうございます'})).toBeVisible();
    await expect(link).toHaveCount(0);
    await expect(result).toHaveText(width===320?'正解':'不正解');
    expect(received).toHaveLength(1);
    const data=JSON.parse(received[0]);
    expect(data).toMatchObject({
      reason:'position',comment:'もう少し左に見えます。',imageId:'gray525_plate',
      target:{label:'5',x:0.48164,y:0.56667},answerId:'basilic_vein',
      selectedId:width===320?'basilic_vein':'subclavian_vein',
    });
    expect(data.choices.map((v:{text:string})=>v.text)).toEqual(texts);
    expect(Object.keys(data).sort()).toEqual('answerId,choices,comment,id,imageId,language,prompt,questionId,reason,selectedId,target,version'.split(','));
  });
}

test('wrong receipt and offline retry preserve the submission and drill state',async({page})=>{
  const bodies:string[]=[];
  await page.route(endpoint,async route=>{
    const body=route.request().postData()!;
    bodies.push(body);
    if(bodies.length===1) return route.abort('failed');
    await route.fulfill({json:{ok:true,id:bodies.length===2?'not-this-report':JSON.parse(body).id},
      headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto('./');
  await page.getByRole('navigation').getByRole('button', {name:'カスタムドリル', exact:true}).click();
  await page.getByLabel('問題形式').selectOption('numbered_plate');
  await page.getByLabel('表示言語').selectOption('english');
  await page.getByRole('button',{name:'ドリル開始'}).click();
  await page.locator('.choice-button').first().click();
  const saved=await page.evaluate(()=>localStorage.getItem('anatodrill.learningData.v2'));
  await page.getByRole('button',{name:report}).click();
  const dialog=page.getByRole('dialog',{name:report});
  await expect(dialog.getByRole('radio')).toHaveCount(6);
  await dialog.getByText('その他').click();
  await dialog.getByText('報告を送信').click();
  for(const n of [1,2]) {
    await expect(dialog.getByRole('alert')).toContainText('受付を確認できませんでした');
    await expect.poll(()=>bodies.length).toBe(n);
    await dialog.getByText('再送する').click();
  }
  await expect(page.getByText(/ご報告ありがとうございます/)).toBeVisible();
  expect(bodies).toHaveLength(3);
  expect(new Set(bodies).size).toBe(1);
  expect(JSON.parse(bodies[0])).toMatchObject({imageId:expect.any(String),target:expect.any(Object),language:'english',comment:''});
  expect(await page.evaluate(()=>localStorage.getItem('anatodrill.learningData.v2'))).toBe(saved);
  await page.getByRole('button',{name:'次へ',exact:true}).click();
  await expect(page.getByText('2 / 10')).toBeVisible();
  await expect(page.getByRole('button',{name:report})).toHaveCount(0);
});

test('10-question challenge sends only once on a double click',async({page})=>{
  let calls=0;
  await page.route(endpoint,async route=>{
    calls++;
    const id=route.request().postDataJSON().id;
    await route.fulfill({json:{ok:true,id}, headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto('./?challenge=10');
  await page.locator('.choice-button').first().click();
  await page.getByRole('button',{name:report}).click();
  await page.getByText('正答が間違っている').click();
  await page.getByRole('button',{name:'報告を送信'}).dblclick();
  await expect(page.getByText(/ご報告ありがとうございます/)).toBeVisible();
  expect(calls).toBe(1);
  await expect(page.getByText('1 / 10')).toBeVisible();
});

test('class test offers no report and sends no participant details', async ({page}) => {
  let calls = 0;
  await page.route(endpoint, route => {
    calls++;
    return route.abort();
  });
  await page.goto('./');
  await page.getByRole('button', {name:'授業用テスト', exact:true}).click();
  await page.getByLabel('氏名').fill('テスト受験者');
  await page.getByLabel('学籍番号', {exact:true}).fill('TEST001');
  await page.getByRole('button', {name:'テスト開始'}).click();
  await page.locator('.choice-button').first().click();
  await expect(page.locator('.answer-result')).toBeVisible();
  await expect(page.getByRole('button', {name:report})).toHaveCount(0);
  expect(calls).toBe(0);
});

test('a busy receiver preserves the comment and allows a retry', async ({page}) => {
  const bodies: string[] = [];
  await page.route(endpoint, async route => {
    const body = route.request().postData()!;
    bodies.push(body);
    const json = bodies.length === 1 ? {ok:false,error:'busy'} : {ok:true,id:JSON.parse(body).id};
    await route.fulfill({json, headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto('./?challenge=10');
  await page.locator('.choice-button').first().click();
  await page.getByRole('button', {name:report}).click();
  const dialog = page.getByRole('dialog', {name:report});
  await dialog.getByText('その他').click();
  await dialog.getByRole('textbox').fill('指摘'.repeat(260));
  await expect(dialog.getByRole('textbox')).toHaveValue('指摘'.repeat(250));
  await dialog.getByText('報告を送信').click();
  await expect(dialog.getByRole('alert')).toContainText('報告が集中しています');
  await expect(dialog.getByRole('textbox')).toHaveValue('指摘'.repeat(250));
  await dialog.getByText('再送する').click();
  await expect(page.getByText(/ご報告ありがとうございます/)).toBeVisible();
  expect(bodies).toHaveLength(2);
  expect(bodies[0]).toEqual(bodies[1]);
});
