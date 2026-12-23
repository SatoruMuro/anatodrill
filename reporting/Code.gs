// Deploy this as an Apps Script web app, executing as the owner.
// The destination is fixed by the owner, never by a request.
const SHEET_ID = 'REPLACE_WITH_PRIVATE_SPREADSHEET_ID';
const HEADINGS = ["受付日時（日本時間）","報告の種類","正答","選んだ回答","コメント","対応メモ","図版ID","番号","丸のX座標","丸のY座標","表示言語","選択肢（表示順）","問題文","問題ID","正答ID","選んだ回答ID","選択肢ID（表示順）","データ版","受付ID"];
const REASONS = {
  answer: '正答が間違っている',
  position: '丸の位置がずれている',
  image: '画像が分かりにくい',
  multiple: '正解が複数ある',
  term: '用語や表記に誤りがある',
  other: 'その他',
};
const LANGUAGES = {
  japanese: '日本語', english: '英語', latin: 'ラテン語', bilingual: '日英併記', trilingual: '3言語併記',
};

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function valid_(r) {
  const keys = (v, fields) => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).sort().join(',') === fields;
  const token = v => typeof v === 'string' && /^[a-z0-9_-]{1,160}$/i.test(v);
  const text = (v, n) => typeof v === 'string' && v.length <= n && v.trim().length > 0 &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
  const coordinate = n => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!keys(r, 'answerId,choices,comment,id,imageId,language,prompt,questionId,reason,selectedId,target,version') ||
      typeof r.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(r.id) ||
      !token(r.questionId) || !text(r.prompt, 300) || !text(r.version, 80) || !/^[0-9a-z.-]+$/i.test(r.version) ||
      !token(r.reason) || !Object.prototype.hasOwnProperty.call(REASONS, r.reason) ||
      !token(r.language) || !Object.prototype.hasOwnProperty.call(LANGUAGES, r.language) ||
      (r.comment !== '' && !text(r.comment, 500)) ||
      (r.imageId !== null && !token(r.imageId)) || (r.reason === 'image' && !r.imageId)) return false;

  const p = r.target;
  if (p !== null && !(r.imageId && keys(p, 'label,x,y') && typeof p.label === 'string' &&
      /^[0-9]{1,4}$/.test(p.label) && coordinate(p.x) && coordinate(p.y))) return false;
  if (r.reason === 'position' && !p) return false;
  if (!Array.isArray(r.choices) || r.choices.length !== 4 ||
      !r.choices.every(c => keys(c, 'id,text') && token(c.id) && text(c.text, 300))) return false;
  const ids = new Set(r.choices.map(c => c.id));
  return ids.size === 4 && ids.has(r.answerId) && ids.has(r.selectedId);
}

// Preserve user input as text in Sheets, including formula-like comments.
function literal_(value) {
  if (typeof value !== 'string') return value;
  const clean = value.replace(/[\r\n\t]+/g, ' ').trim();
  return /^[=+\-@'＝＋－＠]/.test(clean) ? "'" + clean : clean;
}

function row_(r) {
  const label = id => r.choices.find(c => c.id === id).text;
  const p = r.target;
  return [
    new Date(), REASONS[r.reason], label(r.answerId), label(r.selectedId), r.comment, '',
    r.imageId || '', p ? p.label : '', p ? p.x : '', p ? p.y : '', LANGUAGES[r.language],
    r.choices.map((c, i) => (i + 1) + '. ' + c.text).join('   '), r.prompt, r.questionId,
    r.answerId, r.selectedId, r.choices.map(c => c.id).join(' | '), r.version, r.id,
  ].map(literal_);
}

function doPost(e) {
  let r;
  try {
    if (!e || !e.postData || e.postData.length > 16384 || e.postData.contents.length > 8192) {
      return json_({ok:false, error:'invalid'});
    }
    r = JSON.parse(e.postData.contents);
    if (!valid_(r)) return json_({ok:false, error:'invalid'});
  } catch (_) {
    return json_({ok:false, error:'invalid'});
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return json_({ok:false, error:'busy'});
  try {
    const cache = CacheService.getScriptCache();
    const bucket = 'reports:' + Math.floor(Date.now() / 60000);
    const count = Number(cache.get(bucket) || 0);
    if (count >= 30) return json_({ok:false, error:'busy'});
    cache.put(bucket, String(count + 1), 120);

    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName('報告一覧');
    if (!sheet || sheet.getRange(1, 1, 1, HEADINGS.length).getValues()[0].some((v, i) => v !== HEADINGS[i])) {
      return json_({ok:false, error:'unavailable'});
    }
    const last = sheet.getLastRow();
    // Check the durable ID column under the lock, including after a lost response.
    const exists = last > 1 && sheet.getRange(2, HEADINGS.length, last - 1, 1)
      .createTextFinder(r.id).matchEntireCell(true).matchCase(true).findNext();
    if (!exists) {
      if (last >= sheet.getMaxRows()) sheet.insertRowsAfter(last, 100);
      const row = last + 1;
      sheet.getRange(row, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
      sheet.getRange(row, 9, 1, 2).setNumberFormat('0.00000');
      sheet.getRange(row, 1, 1, HEADINGS.length).setValues([row_(r)]);
      SpreadsheetApp.flush();
    }
    return json_({ok:true, id:r.id});
  } catch (_) {
    return json_({ok:false, error:'unavailable'});
  } finally {
    lock.releaseLock();
  }
}
