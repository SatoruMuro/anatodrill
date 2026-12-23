// Standalone Apps Script. Run setup once as owner. This project never opens the report sheet.
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('BOOK')) return;
  const book = SpreadsheetApp.create('AnatoDrill 週間ランキング（管理用）');
  book.setSpreadsheetTimeZone('Asia/Tokyo');
  const sheet = book.getSheets()[0];
  sheet.setName('週間記録');
  sheet.getRange(1, 1, 1, 6).setValues([['週の開始日（日本）','参加キー（ハッシュ）','表示名','完走ID','正解数','受付時刻（日本）']])
    .setBackground('#10594e').setFontColor('#ffffff').setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, 6, 165);
  sheet.setColumnWidth(2, 240);
  sheet.getRange('F2:F').setNumberFormat('yyyy-mm-dd hh:mm:ss');
  props.setProperty('BOOK', book.getId());
}

function week_(ms) {
  const d = new Date(ms + 9 * 3600000);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function valid_(p) {
  if (!p || !['status', 'join', 'score', 'leave'].includes(p.op)) return false;
  if (typeof p.token !== 'string' || !/^[0-9a-f]{64}$/.test(p.token)) return false;
  if (p.op === 'leave' || p.op === 'status') return true;
  if (typeof p.name !== 'string' || !/^[A-Za-z0-9ぁ-ゖァ-ヶー一-鿿々][A-Za-z0-9ぁ-ゖァ-ヶー一-鿿々_・]{0,11}$/.test(p.name)) return false;
  return p.op === 'join' || (typeof p.id === 'string' && /^[0-9a-f]{32}$/.test(p.id) &&
    Number.isInteger(p.correct) && p.correct >= 0 && p.correct <= 10 && p.total === 10);
}

// Only public aggregates leave this function. No submission ids, times or hashes.
function board_(rows, who, week) {
  const totals = new Map();
  for (const [, key, name, id, correct] of rows) {
    if (!key || !id || id === 'left' || id === 'joined') continue;
    if (!totals.has(key)) totals.set(key, {name: name.slice(2), correct: 0, runs: 0});
    const t = totals.get(key);
    t.correct += correct;
    t.runs++;
  }
  const entries = Array.from(totals.values()).sort((a, b) => b.correct - a.correct || a.name.localeCompare(b.name, 'ja'));
  entries.forEach((e, i) => {
    e.rank = i && entries[i-1].correct === e.correct ? entries[i-1].rank : i+1;
  });
  return {ok: true, week, entries, mine: totals.get(who) || null};
}

function main_(p) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return {error:'busy'};
  try {
    const now = new Date(), week = week_(now.getTime()), tag = 'W:' + week;
    if (p && p.week !== week) return {error:'week',week};
    const sheet = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('BOOK')).getSheetByName('週間記録');
    const n = sheet.getLastRow() - 1;
    let rows = n > 0 ? sheet.getRange(2, 1, n, 6).getValues() : [];
    if (rows.length && rows[0][0] !== tag) {
      sheet.getRange(2, 1, n, 6).clearContent();
      rows = [];
    }
    if (!p) {
      const publicBoard = board_(rows, '', week);
      try { CacheService.getScriptCache().put(tag, JSON.stringify(publicBoard), 20); } catch (_) {}
      return publicBoard;
    }
    if (p.op === 'score' || p.op === 'leave') {
      try { CacheService.getScriptCache().remove(tag); } catch (_) {}
    }
    const key = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, week + ':' + p.token));
    const own = rows.filter(r => r[1] === key);
    const left = own.some(r => r[3] === 'left');
    if (p.op === 'leave') {
      if (!left) {
        // Keep a revocation marker until the week changes, including if a score is still in flight.
        const kept = rows.filter(r => r[1] !== key);
        kept.push([tag, key, '', 'left', '', now]);
        const updated = kept.slice();
        while (updated.length < rows.length) updated.push(['','','','','','']);
        sheet.getRange(2, 1, updated.length, 6).setValues(updated);
        rows = kept;
      }
      return board_(rows, '', week);
    }
    if (left) return {error:'left'};
    if (p.op === 'status') return board_(rows, key, week);
    const name = 'n:' + p.name;
    if (own.length && own[0][2] !== name) return {error:'name'};
    if (rows.some(r => r[1] !== key && r[2].toLowerCase() === name.toLowerCase())) return {error:'name'};
    const scoring = p.op === 'score';
    const run = scoring ? 's:' + p.id : 'joined';
    const duplicate = scoring ? rows.find(r => r[3] === run) : own[0];
    if (duplicate && scoring && (duplicate[1] !== key || duplicate[4] !== p.correct)) return {error:'conflict'};
    if (!duplicate) {
      const row = [tag, key, name, run, scoring ? p.correct : '', now];
      sheet.appendRow(row);
      rows.push(row);
    }
    const out = board_(rows, key, week);
    if (scoring) out.receipt = p.id;
    return out;
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function doGet() {
  try {
    const hit = CacheService.getScriptCache().get('W:' + week_(Date.now()));
    if (hit) return json_(JSON.parse(hit));
  } catch (_) {}
  try { return json_(main_(null)); } catch (_) { return json_({error:'busy'}); }
}

function doPost(e) {
  if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > 640) return json_({error:'invalid'});
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (_) { return json_({error:'invalid'}); }
  if (!valid_(p)) return json_({error:'invalid'});
  try { return json_(main_(p)); } catch (_) { return json_({error:'busy'}); }
}
