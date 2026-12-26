import { test, expect, type Page } from '@playwright/test';

const url='https://script.google.com/macros/s/**/exec?board=weekly';
const week=()=>{const d=new Date(Date.now()+32400000);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
const top=[{name:'初級・こつこつ',correct:89,runs:12,rank:1},{name:'初級・心臓',correct:81,runs:10,rank:2},{name:'初級・らせん',correct:81,runs:13,rank:2}];
async function mock(page:Page,drop=false){
  const posts:any[]=[];
  const seen=new Set<string>();
  let mine: typeof top[number]|null=null;
  await page.route(url,async route=>{
    const req=route.request();
    expect(req.headers()['referer']).toBeUndefined();
    if(req.method()==='POST'){
      const p=JSON.parse(req.postData()!);
      posts.push(p);
      expect(p.week).toBe(week());
      expect(p.token).toMatch(/^[a-f0-9]{64}$/);
      expect(req.headers()['content-type']).toMatch(/^text\/plain/);
      if(p.op==='leave') mine=null;
      if(p.op==='score'){
        expect(Object.keys(p).sort()).toEqual(['correct','id','name','op','token','total','week']);
        expect(p.total).toEqual(10);
        if(!seen.has(p.id)){
          seen.add(p.id);
          mine={name:p.name,rank:4,correct:(mine?.correct??0)+p.correct,runs:(mine?.runs??0)+1};
        }
        if(drop){drop=false;return route.abort();}
      }
    }
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{
      ok:true,entries:mine?[...top,mine]:top,mine,week:week(),receipt:posts.at(-1)?.id,
    }});
  });
  return posts;
}

async function finish(page:Page){
  for(let i=1;i<=10;i++){
    await page.locator('.choice-button').first().click();
    await page.getByRole('button',{name:i===10?'完了':'次へ',exact:true}).click();
  }
  await expect(page.locator('.challenge-score')).toBeVisible();
  return Number(await page.locator('.challenge-score strong').innerText());
}
async function join(page:Page){
  await page.getByRole('button',{name:'ランキングに参加する'}).click();
  const modal=page.getByRole('dialog');
  const submit=modal.getByRole('button',{name:'同意して参加する'});
  await modal.getByLabel('ニックネーム').fill('海馬');
  await expect(submit).toBeDisabled();
  await modal.getByRole('checkbox').check();
  await submit.click();
  await expect(modal.getByText('更新する',{exact:true})).toBeVisible();
  await modal.getByRole('button',{name:'閉じる'}).click();
}
for(const width of [320,390,820,1280]){
  test('responsive weekly dashboard and public board do not opt in '+width,async({page})=>{
    await page.setViewportSize({width,height:width===320?568:850});
    const posts=await mock(page);
    await page.goto('./');
    await expect(page.locator('.podium li')).toHaveCount(3);
    if(process.env.WEEKLY_QA)await page.screenshot({path:'../weekly/home'+width+'.png',fullPage:true});
    await expect(page.getByRole('main').getByRole('button',{name:'10問Challengeを開始'})).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'ランキングを見る'}).click();
    const modal=page.getByRole('dialog');
    await expect(modal.locator('tbody tr')).toHaveCount(3);
    expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    await modal.getByRole('button',{name:'ランキングに参加する'}).click();
    await modal.getByLabel('ニックネーム').fill('=bad');
    await modal.getByRole('checkbox').check();
    await expect(modal.getByRole('button',{name:'同意して参加する'})).toBeDisabled();
    expect(posts).toHaveLength(0);
  });
}
test('save locally then explicitly include this run, retry once, add fresh runs, remove participation',async({page})=>{
  test.setTimeout(75000);
  await page.setViewportSize({width:390,height:844});
  const posts=await mock(page,true);
  await page.goto('./?challenge=10');
  const score=await finish(page);
  await expect(page.locator('.week-stats')).toContainText(score+'問');
  expect(posts).toHaveLength(0);
  await join(page);
  await expect(page.getByRole('button',{name:'再試行'})).toBeVisible();
  await page.getByRole('button',{name:'再試行'}).click();
  await expect(page.locator('.my-rank').first()).toContainText(score+'問正解');
  expect(posts.length).toBe(2);
  expect(posts[0]).toEqual(posts[1]);
  if(process.env.WEEKLY_QA)await page.screenshot({path:'../weekly/result.png',fullPage:true});
  await page.getByRole('button',{name:'もう一度10問Challenge'}).click();
  const second=await finish(page);
  await expect(page.locator('.my-rank').first()).toContainText((score+second)+'問正解');
  expect(posts[2].id).not.toEqual(posts[0].id);
  await page.getByRole('button',{name:'ホーム'}).click();
  await page.getByRole('button',{name:'参加設定'}).click();
  const modal=page.getByRole('dialog');
  await modal.getByRole('button',{name:'参加をやめる'}).click();
  await modal.getByRole('button',{name:'参加をやめて記録を削除'}).click();
  await expect(modal.getByRole('button',{name:'ランキングに参加する'})).toBeVisible();
  await modal.getByRole('button',{name:'閉じる'}).click();
  expect(posts.at(-1)?.op).toBe('leave');
  await expect(page.locator('.week-stats')).toContainText('2回');
  await page.reload();
  await expect(page.getByText('1 / 10')).toBeVisible();
  await page.getByRole('button',{name:'ホーム'}).click();
  await expect(page.locator('.week-stats')).toContainText('2回');
  await expect(page.locator('.podium li')).toHaveCount(3);
  expect(posts.at(-1)?.op).toBe('leave');
});
test('normal drill, partial run and corrections never post a score',async({page})=>{
  test.setTimeout(60000);
  const posts=await mock(page);
  await page.goto('./');
  await join(page);
  await page.getByRole('main').getByRole('button',{name:'10問Challengeを開始'}).click();
  await page.locator('.choice-button').first().click();
  await page.getByRole('button',{name:'ホーム'}).click();
  await page.getByRole('navigation').getByRole('button', {name:'テーマ別に解く', exact:true}).click();
  await page.getByRole('button',{name:'ドリル開始'}).click();
  for(let i=0;i<10;i++){
    await page.locator('.choice-button').first().click();
    await page.getByRole('button',{name:i===9?'完了':'次へ',exact:true}).click();
  }
  expect(posts.filter(p=>p.op==='score')).toHaveLength(0);
  await page.goto('./?challenge=10');
  const correct=await finish(page);
  if(correct<10){
    await page.getByRole('button',{name:'今回の間違いを復習'}).click();
    for(let i=correct;i<10;i++){
      await page.locator('.choice-button').first().click();
      await page.getByRole('button',{name:i===9?'完了':'次へ',exact:true}).click();
    }
  }
  await page.getByRole('button',{name:'ホーム'}).click();
  await expect(page.locator('.week-stats')).toContainText('1回');
  expect(posts.filter(p=>p.op==='score')).toHaveLength(1);
});

test('a new week in Japan discards stale local runs and does not submit private runs',async({page})=>{
  const posts=await mock(page);
  await page.addInitScript(w=>{
    const saved = {level:'beginner',week:w,id:'1'.repeat(32),correct:9};
    localStorage.setItem('anatodrill.weekly.v1.run.'+saved.id, JSON.stringify(saved));
    const old = {week:'2000-01-03',id:'2'.repeat(32),correct:10,participant:'stale'};
    localStorage.setItem('anatodrill.weekly.v1.run.'+old.id,JSON.stringify(old));
  },week());
  await page.goto('./');
  await expect(page.locator('.week-stats')).toContainText('9問');
  await join(page);
  await expect(page.locator('.week-stats')).toContainText('1回');
  expect(posts.map(p=>p.op)).toEqual(['join']);
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('weekly.v1.run.')).length)).toBe(1);
});

test('a nickname collision does not merge two people',async({page})=>{
  await page.route(url, async route=>{
    const body=route.request().postData();
    const collision=body && JSON.parse(body).name==='初級・こつこつ';
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:collision?{error:'name'}:{ok:true,week:week(),mine:null,entries:top}});
  });
  await page.goto('./');
  await page.getByRole('button',{name:'ランキングに参加する'}).click();
  const modal=page.getByRole('dialog');
  await modal.getByLabel('ニックネーム').fill('こつこつ');
  await modal.getByRole('checkbox').check();
  await modal.getByRole('button',{name:'同意して参加する'}).click();
  await expect(modal).toContainText('この名前は使用中です');
  await modal.getByRole('button',{name:'名前を変更する'}).click();
  await modal.getByLabel('ニックネーム').fill('こつこつ2');
  await modal.getByRole('checkbox').check();
  await modal.getByRole('button',{name:'同意して参加する'}).click();
  await expect(modal.locator('.my-rank')).toContainText('こつこつ2');
  await expect(modal.getByRole('button',{name:'更新する'})).toBeVisible();
  await expect(modal.locator('tbody tr')).toHaveCount(3);
});

test('withdrawal stops further score uploads even while removal is offline',async({page})=>{
  const posts:string[]=[];
  await page.route(url, async route=>{
    const body=route.request().postData();
    if(body){
      const op=JSON.parse(body).op;
      posts.push(op);
      if(op==='leave')return route.abort();
    }
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{ok:true,week:week(),mine:null,entries:[]}});
  });
  await page.goto('./'); await join(page);
  await page.getByRole('button',{name:'参加設定'}).click();
  const modal=page.getByRole('dialog');
  await modal.getByRole('button',{name:'参加をやめる'}).click();
  await modal.getByRole('button',{name:'参加をやめて記録を削除'}).click();
  await expect(modal).toContainText('削除を再試行');
  await modal.getByRole('button',{name:'閉じる'}).click();
  await page.getByRole('main').getByRole('button',{name:'10問Challengeを開始'}).click();
  await finish(page);
  expect(posts.includes('score')).toBe(false);
  await expect(page.locator('.week-stats')).toContainText('1回');
});

test('keep level rankings separate and hide the previous board even for returning participants',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const posted:any[]=[];
  await page.route(url,async route=>{
    const data = route.request().postData();
    if(data) posted.push(JSON.parse(data));
    const entries = [
      {name:'元の参加者',correct:100,runs:13,rank:1},
      {name:'上級・海馬',correct:92,runs:11,rank:2}, ...top,
      {name:'混合・海馬',correct:61,runs:8,rank:6},
    ];
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{ok:true,week:week(),entries,mine:null}});
  });
  await page.addInitScript(week=>{
    const member = {name:'元の参加者',tag:'a'.repeat(32),token:'b'.repeat(64),phase:'active'};
    localStorage.setItem('anatodrill.weekly.v1.member',JSON.stringify(member));
    const old = {week,id:'1'.repeat(32),correct:8,participant:member.tag};
    localStorage.setItem('anatodrill.weekly.v1.run.'+old.id, JSON.stringify(old));
  },week());
  await page.goto('./');
  await expect(page.locator('.podium .place')).toHaveText(['1位','2位','2位']);
  await expect(page.locator('.weekly')).not.toContainText(/旧基本編|成績に戻る|元の参加者/);
  await expect(page.locator('.week-stats')).toContainText('0回');
  await join(page);
  expect(posted[0].name).toBe('初級・海馬');
  await page.getByRole('button',{name:'中級',exact:true}).click();
  await expect(page.locator('.weekly > .rank-note')).toHaveText('今週の完走者はまだいません。');
  await expect(page.locator('.weekly')).not.toContainText(/旧基本編|元の参加者/);
  await page.getByRole('button',{name:'上級',exact:true}).click();
  await expect(page.locator('.podium li')).toHaveCount(1);
  await expect(page.locator('.podium li')).toContainText('92');
  await expect(page.locator('.week-stats')).toContainText('0回');
  await expect(page.getByRole('button',{name:'ランキングに参加する'})).toBeVisible();
  await page.getByRole('button',{name:'全レベル',exact:true}).click();
  await expect(page.locator('.podium li')).toContainText('61');
  await expect(page.locator('.weekly')).not.toContainText(/旧基本編|成績に戻る|元の参加者/);
  await expect(page.locator('.week-stats')).toContainText('0回');
  await page.getByRole('button',{name:'ランキングを見る'}).click();
  await expect(page.getByRole('dialog').locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('dialog')).not.toContainText(/旧基本編|元の参加者/);
  expect(await page.evaluate(()=>localStorage.getItem('anatodrill.weekly.v1.run.'+'1'.repeat(32)))).not.toBeNull();
  expect(posted.length).toBe(1);
});
