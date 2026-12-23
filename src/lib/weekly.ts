import { useEffect, useSyncExternalStore } from 'react';

export const rankingUrl = import.meta.env.VITE_RANKING_URL || '';
export const validName = /^[A-Za-z0-9ぁ-ゖァ-ヶー一-鿿々][A-Za-z0-9ぁ-ゖァ-ヶー一-鿿々_・]{0,11}$/;
const prefix = 'anatodrill.weekly.v1.';
const memberKey = prefix + 'member';
const runKey = prefix + 'run.';
const day = 86400000;

export function weekKey(now = Date.now()) {
  const d = new Date(now + 9 * 3600000);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

export function weekLabel(week: string) {
  const fmt = (d: Date) => (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
  return fmt(new Date(week)) + ' – ' + fmt(new Date(Date.parse(week) + 6 * day));
}

export type Entry = {name: string; correct: number; runs: number; rank: number};
type Board = {week: string; entries: Entry[]; mine: Entry | null};
type Member = {name: string; token: string; tag: string; phase: 'joining' | 'active' | 'leaving' | 'name'};
export type Run = {week: string; id: string; correct: number; participant?: string; sent?: boolean};
type Local = {member: Member | null; week: string; runs: Run[]; storage: boolean};
type State = Local & {board?: Board; busy: boolean; error: string};

const randomId = (size: number) => Array.from(crypto.getRandomValues(new Uint8Array(size)),
  b => b.toString(16).padStart(2, '0')).join('');

function load(): Local {
  const week = weekKey();
  const runs: Run[] = [];
  try {
    const member: Member | null = JSON.parse(localStorage.getItem(memberKey) || 'null');
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(runKey)) continue;
      const run: Run | null = JSON.parse(localStorage.getItem(key) || 'null');
      if (run && run.week === week) runs.push(run);
      else if (run && run.week < week) localStorage.removeItem(key);
    }
    return {week, member, runs, storage: true};
  } catch {
    return {week, member: null, runs, storage: false};
  }
}

// Separate from study backups. One key per completion prevents simultaneous tabs overwriting each other.
let snapshot: State = {...load(), busy: false, error: ''};
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function update(patch: Partial<State>) {
  snapshot = {...snapshot, ...patch};
  for (const fn of listeners) fn();
}
function reload() {
  const local = load();
  const reset = local.week !== snapshot.week || local.member?.tag !== snapshot.member?.tag;
  update({...local, ...(reset ? {board: undefined, error: ''} : {})});
  return local;
}
function save(key: string, data: Member | Run | null) {
  try {
    if (data) localStorage.setItem(key, JSON.stringify(data));
    else localStorage.removeItem(key);
    return true;
  } catch {
    update({storage: false, error: 'この端末に記録できません。ブラウザの保存設定と空き容量をご確認ください。'});
    return false;
  }
}

export function finishChallenge(correct: number): Run {
  const {member, week} = reload();
  const run: Run = {week, id: randomId(16), correct};
  if (member && member.phase !== 'leaving') run.participant = member.tag;
  if (save(runKey + run.id, run)) {
    reload();
    if (run.participant) refresh();
  }
  return run;
}

export function join(name: string, current?: Run) {
  const {member, runs, week} = reload();
  if (!rankingUrl || !validName.test(name) || (member && member.phase !== 'name')) return;
  const next: Member = {name, tag: member?.tag ?? randomId(16), token: member?.token ?? randomId(32), phase: 'joining'};
  if (!save(memberKey, next)) return;
  const run = runs.find(r => r.id === current?.id && r.week === week && !r.participant);
  if (run) save(runKey + run.id, {...run, participant: next.tag});
  reload();
  refresh();
}

export function leave() {
  const {member} = reload();
  if (!member || !save(memberKey, {...member, phase:'leaving'})) return;
  reload();
  refresh();
}

export function pending({member, runs}: Local) {
  return member && member.phase !== 'leaving' ? runs.filter(r => r.participant === member.tag && !r.sent) : [];
}

async function request(week: string, member: Member | null, run?: Run) {
  const op = member?.phase === 'leaving' ? 'leave' : run ? 'score' : member?.phase === 'joining' ? 'join' : 'status';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(rankingUrl + '?board=weekly', {
      method: member ? 'POST' : 'GET', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store',
      signal: controller.signal,
      ...(member ? {
        headers: {'Content-Type':'text/plain;charset=UTF-8'},
        body: JSON.stringify({op, week, token:member.token,
          ...(op === 'score' || op === 'join' ? {name:member.name} : {}),
          ...(run ? {id:run.id, total:10, correct:run.correct} : {})}),
      } : {}),
    });
    if (!res.ok) throw Error('offline');
    const reply = await res.json();
    if (reply.error) throw Error(reply.error);
    if (reply.ok !== true || reply.week !== week || !Array.isArray(reply.entries)
      || (run && (reply.receipt !== run.id || !reply.mine))) throw Error('offline');
    return {week, entries:reply.entries, mine:reply.mine} as Board;
  } finally {
    clearTimeout(timer);
  }
}

let again = false;
export async function refresh() {
  if (!rankingUrl) return;
  if (snapshot.busy) { again = true; return; }
  update({busy:true, error:''});
  try {
    do {
      again = false;
      const local = reload(), {member, week} = local;
      if (member?.phase === 'name') { update({error:'この名前は使用中です。別の名前を選んでください。'}); break; }
      const run = pending(local)[0];
      try {
        const board = await request(week, member, run);
        const latest = load();
        if (week !== latest.week || latest.member?.tag !== member?.tag || latest.member?.phase !== member?.phase) {
          again = true;
          continue;
        }
        if (member?.phase === 'leaving') {
          if (!save(memberKey, null)) break;
        } else if (member) {
          if (run && !save(runKey + run.id, {...run, sent:true})) break;
          if (member.phase === 'joining' && !save(memberKey, {...member, phase:'active'})) break;
        }
        const next = reload();
        update({board, error:''});
        if (pending(next).length) again = true;
      } catch (err) {
        const latest = reload();
        if (week !== latest.week || latest.member?.phase !== member?.phase || latest.member?.tag !== member?.tag) {
          again = true;
          continue;
        }
        const reason = err instanceof Error ? err.message : '';
        if (reason === 'name' && member) {
          save(memberKey, {...member, phase:'name'});
          reload();
          update({error:'この名前は使用中です。別の名前を選んでください。'});
        } else if (reason === 'left') {
          save(memberKey, null);
          reload();
          again = true;
          continue;
        } else {
          update({error:reason === 'week' ? '端末の日時をご確認ください。' :
            member?.phase === 'leaving' ? '送信を停止しました。公開記録の削除を再試行してください。' :
            run ? '端末に保存済みです。今週中に送信を再試行してください。' :
            'ランキングに接続できません。学習は続けられます。'});
        }
        break;
      }
    } while (again);
  } finally {
    update({busy:false});
  }
}

export function useWeekly() {
  const state = useSyncExternalStore(subscribe, () => snapshot);
  useEffect(() => {
    const reset = () => {
      if (weekKey() !== snapshot.week) { reload(); refresh(); }
    };
    const wake = () => {
      if (document.hidden) return;
      const current = reload();
      if (pending(current).length || current.member?.phase === 'leaving' || !snapshot.board || snapshot.error) refresh();
    };
    const change = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith(prefix)) {
        reload();
        if (!snapshot.busy) refresh();
      }
    };
    const timer = setInterval(reset, 15000);
    window.addEventListener('online', wake);
    window.addEventListener('storage', change);
    document.addEventListener('visibilitychange', wake);
    if (!snapshot.busy && (pending(snapshot).length || snapshot.member?.phase === 'leaving')) refresh();
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('storage', change);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  return state;
}
