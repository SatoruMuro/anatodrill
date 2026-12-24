import { useChallengeLanguage } from '../lib/challengeLanguage';
import { useEffect, useRef, useState } from 'react';
import type { ChallengeLevel } from '../lib/levels';
import { boardPrefix, pending, rankingUrl, weeklyStore, validName, weekLabel, type Entry, type Run } from '../lib/weekly';
import './weekly.css';

const englishErrors: Record<string, string> = {
  'この名前は使用中です。別の名前を選んでください。': 'That name is taken. Choose another.',
  '端末の日時をご確認ください。': 'Check the date and time on this device.',
  '送信を停止しました。公開記録の削除を再試行してください。': 'Uploads stopped. Please retry deleting your public record.',
  '端末に保存済みです。今週中に送信を再試行してください。': 'Saved locally. Try sending again this week.',
  'ランキングに接続できません。学習は続けられます。': 'Leaderboard unavailable. You can keep practising.',
};

const percent = (correct: number, runs: number) =>
  runs ? Number((correct * 10 / runs).toFixed(1)) + '%' : '—';

function Podium({entries, mine}: {entries: Entry[]; mine?: Entry | null}) {
  const { en } = useChallengeLanguage();
  return <ol className="podium">
    {entries.map(e => <li key={e.name} className={mine?.name === e.name ? 'my-entry' : ''}>
      <span className={'place place-' + e.rank}>{e.rank}{!en && <small>位</small>}</span>
      <span>{e.name}</span><strong>{e.correct.toLocaleString('ja-JP')} {!en && <small>問</small>}</strong>
    </li>)}
  </ol>;
}

export function Weekly({level, current}: {level: ChallengeLevel; current?: Run}) {
  const { en, t, levels } = useChallengeLanguage();
  const {useWeekly, join, leave, refresh} = weeklyStore(level);
  const state = useWeekly();
  const label = levels[level];
  const {board, week, runs, busy, member, error, storage} = state;
  const date = (time: number) => new Date(time).toLocaleDateString('en-US', {month:'short', day:'numeric', timeZone:'UTC'});
  const range = en ? date(Date.parse(week)) + ' – ' + date(Date.parse(week) + 6 * 86400000) : weekLabel(week);
  const mine = board?.mine;
  const correct = runs.reduce((sum, r) => sum + r.correct, 0);
  const currentRun = runs.find(r => r.id === current?.id);
  const [mode, setMode] = useState<'board'|'join'|'leave'>('board');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = member && member.phase !== 'name';
  const leaving = member?.phase === 'leaving';
  const waiting = pending(state).length;
  const goal = mine && mine.rank > 10 && board ? board.entries[9].correct - mine.correct : 0;
  const showJoin = () => {
    setMode('join');
    setName(member?.name || '');
    setConsent(false);
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const showBoard = () => {
    setMode('board');
    dialog.current?.showModal();
    if (!busy) refresh();
  };
  useEffect(() => {
    if (!state.busy && (!current || !state.board)) refresh();
  }, [week]);
  const feedback = <div className="rank-feedback" role="status">
    {!storage ? t('ブラウザに記録できません。保存設定をご確認ください。', 'Check your browser settings. Progress could not be saved.') :
      error ? <>{en ? englishErrors[error] ?? "Unable to load the leaderboard." : error} {member?.phase !== 'name' && <button type="button" disabled={busy} onClick={refresh}>{t('再試行', 'Retry')}</button>}</> :
      leaving ? t('公開記録を削除しています…', 'Removing public record…') :
      member?.phase === 'joining' ? t('参加手続き中…', 'Joining…') :
      waiting ? t('成績を送信中…', 'Sending scores…') : null}
  </div>;
  const joinButton = <button type="button" className="rank-link" disabled={!storage} onClick={showJoin}>
    {member?.phase === 'name' ? t('名前を変更する', 'Change name') : t('ランキングに参加する', 'Join leaderboard')}
  </button>;
  const empty = !board ? (busy ? t('ランキングを読み込み中…', 'Loading leaderboard…') : '') :
    !board.entries.length ? t('今週の完走者はまだいません。', 'No completed challenges yet this week.') : null;
  return <section className={'weekly' + (current ? ' weekly-result' : '')} aria-label={t('週間成績', 'Weekly activity')}>
    <div className="week-heading"><h3>{t('今週の成績', 'This week')} <span className="level-tag">{label}</span></h3><span>{range}</span></div>
    <div className="week-stats">
      <div><span>{t('累計正解数', 'Correct')}</span><strong>{correct.toLocaleString('ja-JP')}{!en && <small>問</small>}</strong></div>
      <div><span>{t('完走回数', 'Rounds')}</span><strong>{runs.length}{!en && <small>回</small>}</strong></div>
      <div><span>{t('正答率', 'Accuracy')}</span><strong>{percent(correct, runs.length)}</strong></div>
    </div>
    {currentRun && <p className="run-added">{en ? <>This round: +{currentRun.correct} correct</> : <>今回の正解　＋{currentRun.correct}問</>}</p>}
    {current && current.week !== week && <p className="rank-note">{t('この結果は前週の記録です。', 'This round belongs to the previous week.')}</p>}
    {rankingUrl && <>
      <div className="week-heading rank-heading">
        <h3><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v6m-5 1h10"/></svg>{t('週間ランキング', 'Weekly leaderboard')}</h3>
        <button className="rank-link" type="button" aria-label={t('ランキングを見る', 'View leaderboard')} onClick={showBoard}>{t('一覧を見る', 'View all')}</button>
      </div>
      {active && !leaving && <p className="my-rank">{member.name}　{mine ? (en ? <><b>#{mine.rank}</b> of {board?.entries.length} · {mine.correct} correct</> : <><b>{mine.rank}位</b> ／ {board?.entries.length}人　{mine.correct}問正解</>) :
        (busy || error) ? t('集計を確認中', 'Checking rank…') : t('次の完走で順位がつきます', 'Finish a round to receive a rank.')}</p>}
      {goal > 0 && <p className="rank-note">{en ? <>{goal} more correct to reach the top 10!</> : <>あと{goal}問正解でトップ10入り！</>}</p>}
      {!current && board && <Podium entries={board.entries.filter(e=>e.rank <= 3).slice(0,3)} mine={mine}/>}
      {!current && empty && <p className="rank-note">{empty}</p>}
      {feedback}
      {!active ? <div className="rank-invite"><small>{t('参加はレベルごとに任意です', 'Opt in separately for each level.')}</small>{joinButton}</div> :
        <div className="rank-invite"><small>{t('参加中の完走分のみ公開', 'Only rounds completed while participating count.')}</small>
          <button className="rank-link" type="button" onClick={showBoard}>{t('参加設定', 'Settings')}</button></div>}
      <dialog ref={dialog} className="rank-dialog" aria-labelledby="rank-title">
        <div className="rank-top"><h2 id="rank-title">{mode==='board' ? t('週間ランキング', 'Weekly leaderboard') : mode==='join' ? t('ランキングに参加', 'Join leaderboard') : t('参加をやめる', 'Leave leaderboard')}</h2>
          <button type="button" aria-label={t('閉じる', 'Close')} onClick={() => dialog.current?.close()}>×</button></div>
        {mode==='join' && !active ? <form onSubmit={e=>{
          e.preventDefault();
          if (consent && validName.test(name)) {
            join(name, currentRun);
            setMode('board');
          }
        }}>
          <p>{en ? <>Weekly totals for {label} on this browser start with {currentRun && !currentRun.participant ? `this round (${currentRun.correct} correct)` : 'your next completed round'}. Reviews and regular drills do not count.</> : <>{currentRun && !currentRun.participant ? '今回の' + currentRun.correct + '問正解から' : '次の完走から'}、このブラウザの「{label}」の10問Challengeの成績を毎週自動で集計します。解き直しや通常のドリルは対象外です。</>}</p>
          <label className="rank-name">{t('ニックネーム', 'Nickname')}
            <input type="text" value={name} autoComplete="off" maxLength={9}
              placeholder={t('例　こつこつ', 'e.g. Atlas')} onChange={e=>setName(e.target.value)} />
          </label>
          <p className="rank-note">{en ? <>Use 1–9 letters, digits or Japanese characters. A level prefix is sent with your nickname but hidden on the board. Do not use your real name or student ID.</> : <>日本語・英数字で1〜9文字。集計用に「{boardPrefix[level]}」を付けて送信し、一覧では名前のみを表示します。実名や学籍番号は使わないでください。</>}</p>
          <p>{en ? <>Your nickname, weekly total correct, rounds, accuracy and rank will be public. Each score and a random ID go to a dedicated Google Apps Script. Your name field and individual answers are never sent.</> : <>ニックネーム、週間正解数、完走回数、正答率、順位が一般公開されます。完走ごとの正解数と識別用のランダムなIDをランキング専用のGoogle Apps Scriptに送ります。氏名欄や個別の解答は送りません。</>}</p>
          <p className="rank-note">{en ? <>Scores reset at 00:00 Monday in Japan. Participation continues each week. Leave via Settings to remove this week’s public record before clearing browser data.</> : <>月曜0時（日本時間）に集計を更新します。参加は次週も続きます。参加設定で今週の公開記録を削除できます。ブラウザのデータを消す前に参加を解除してください。</>}</p>
          <label className="rank-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t('上記の送信と公開に同意します', 'I agree to the transfer and publication described above.')}</label>
          <button type="submit" className="primary-button" disabled={!validName.test(name) || !consent}>{t('同意して参加する', 'Agree and join')}</button>
        </form> : mode==='leave' ? <>
          <p>{en ? <>Stop sending {label} scores and remove {member?.name} and this week’s results from the leaderboard. Your local progress will remain.</> : <>「{label}」の成績の送信を停止し、今週の「{member?.name}」の表示名と成績をランキングから削除します。端末内の学習記録は残ります。</>}</p>
          <button className="secondary-button danger" type="button" onClick={()=>{leave();setMode('board');}}>{t('参加をやめて記録を削除', 'Leave and remove my record')}</button>
          <button type="button" className="rank-link" onClick={()=>setMode('board')}>{t('キャンセル', 'Cancel')}</button>
        </> : <>
          <p className="rank-note">{range}{t('　毎週月曜 0時リセット（日本時間）',' · Resets Monday at 00:00 JST')}</p>
          <p>{en ? <>Rankings use the total number of correct answers in {label} challenges. Equal totals share a rank.</> : <>「{label}」の10問Challengeの累計正解数で順位を決めます。同じ正解数なら同順位です。</>}</p>
          {active && !leaving && <p className="my-rank">{member.name}　{mine ? (en ? `#${mine.rank} · ${mine.correct} correct` : mine.rank+'位 ・ '+mine.correct+'問正解') : t('参加中', 'Participating')}</p>}
          {feedback}
          <div className="rank-invite">
            {!active ? joinButton : !leaving && <button type="button" className="rank-link" onClick={()=>setMode('leave')}>{t('参加をやめる', 'Leave leaderboard')}</button>}
            {member?.phase === 'name' && <button type="button" className="rank-link" onClick={()=>setMode('leave')}>{t('参加をやめる', 'Leave leaderboard')}</button>}
            <button type="button" className="rank-link" onClick={refresh} disabled={busy}>{busy?t('更新中…', 'Refreshing…'):t('更新する', 'Refresh')}</button>
          </div>
          {empty && <p>{empty}</p>}
          {!!board?.entries.length && <table className="standings">
            <thead><tr><th>{t('順位', 'Rank')}</th><th>{t('名前', 'Name')}</th><th>{t('正解数', 'Correct')}</th><th>{t('完走', 'Rounds')}</th><th>{t('正答率', 'Accuracy')}</th></tr></thead>
            <tbody>{board.entries.map(e=><tr key={e.name} className={e.name===mine?.name?'my-entry':''}>
              <td>{e.rank}</td><td>{e.name}</td><td>{e.correct}{!en && '問'}</td><td>{e.runs}{!en && '回'}</td><td>{percent(e.correct,e.runs)}</td>
            </tr>)}</tbody>
          </table>}
        </>}
      </dialog>
    </>}
  </section>;
}
