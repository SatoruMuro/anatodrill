import { useEffect, useRef, useState } from 'react';
import { levelNames, type ChallengeLevel } from '../lib/levels';
import { boardPrefix, hasPreviousBoard, pending, rankingUrl, weeklyStore, validName, weekLabel, type Entry, type Run } from '../lib/weekly';
import './weekly.css';

const percent = (correct: number, runs: number) =>
  runs ? Number((correct * 10 / runs).toFixed(1)) + '%' : '—';

function Podium({entries, mine}: {entries: Entry[]; mine?: Entry | null}) {
  return <ol className="podium">
    {entries.map(e => <li key={e.name} className={mine?.name === e.name ? 'my-entry' : ''}>
      <span className={'place place-' + e.rank}>{e.rank}<small>位</small></span>
      <span>{e.name}</span><strong>{e.correct.toLocaleString('ja-JP')} <small>問</small></strong>
    </li>)}
  </ol>;
}

export function Weekly({level, current}: {level: ChallengeLevel; current?: Run}) {
  const [previous, setPrevious] = useState(false);
  const showPrevious = !current && (previous || hasPreviousBoard());
  return <section className={'weekly' + (current ? ' weekly-result' : '')} aria-label="週間成績">
    <Board key={previous ? 'legacy' : level} level={previous ? 'legacy' : level} current={current} />
    {showPrevious && <button type="button" className="rank-link" onClick={() => setPrevious(!previous)}>
      {previous ? levelNames[level] + 'の成績に戻る' : '旧基本編の成績・参加設定'}
    </button>}
  </section>;
}

function Board({level, current}: {level: ChallengeLevel | 'legacy'; current?: Run}) {
  const {useWeekly, join, leave, refresh} = weeklyStore(level);
  const state = useWeekly();
  const label = level === 'legacy' ? '旧基本編' : levelNames[level];
  const {board, week, runs, busy, member, error, storage} = state;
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
    {!storage ? 'ブラウザに記録できません。保存設定をご確認ください。' :
      error ? <>{error} {member?.phase !== 'name' && <button type="button" disabled={busy} onClick={refresh}>再試行</button>}</> :
      leaving ? '公開記録を削除しています…' :
      member?.phase === 'joining' ? '参加手続き中…' :
      waiting ? '成績を送信中…' : null}
  </div>;
  const joinButton = level !== 'legacy' && <button type="button" className="rank-link" disabled={!storage} onClick={showJoin}>
    {member?.phase === 'name' ? '名前を変更する' : 'ランキングに参加する'}
  </button>;
  const empty = !board ? (busy ? 'ランキングを読み込み中…' : '') :
    !board.entries.length ? '今週の完走者はまだいません。' : null;
  return <>
    <div className="week-heading"><h3>今週の成績 <span className="level-tag">{label}</span></h3><span>{weekLabel(week)}</span></div>
    <div className="week-stats">
      <div><span>累計正解数</span><strong>{correct.toLocaleString('ja-JP')}<small>問</small></strong></div>
      <div><span>完走回数</span><strong>{runs.length}<small>回</small></strong></div>
      <div><span>正答率</span><strong>{percent(correct, runs.length)}</strong></div>
    </div>
    {currentRun && <p className="run-added">今回の正解　＋{currentRun.correct}問</p>}
    {current && current.week !== week && <p className="rank-note">この結果は前週の記録です。</p>}
    {rankingUrl && <>
      <div className="week-heading rank-heading">
        <h3><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v6m-5 1h10"/></svg>週間ランキング</h3>
        <button className="rank-link" type="button" aria-label="ランキングを見る" onClick={showBoard}>一覧を見る</button>
      </div>
      {active && !leaving && <p className="my-rank">{member.name}　{mine ? <><b>{mine.rank}位</b> ／ {board?.entries.length}人　{mine.correct}問正解</> :
        (busy || error) ? '集計を確認中' : '次の完走で順位がつきます'}</p>}
      {goal > 0 && <p className="rank-note">あと{goal}問正解でトップ10入り！</p>}
      {!current && board && <Podium entries={board.entries.filter(e=>e.rank <= 3).slice(0,3)} mine={mine}/>}
      {!current && empty && <p className="rank-note">{empty}</p>}
      {feedback}
      {!active ? <div className="rank-invite"><small>{level === 'legacy' ? '旧基本編の新規受付は終了しました' : '参加はレベルごとに任意です'}</small>{joinButton}</div> :
        <div className="rank-invite"><small>参加中の完走分のみ公開</small>
          <button className="rank-link" type="button" onClick={showBoard}>参加設定</button></div>}
      <dialog ref={dialog} className="rank-dialog" aria-labelledby="rank-title">
        <div className="rank-top"><h2 id="rank-title">{mode==='board' ? '週間ランキング' : mode==='join' ? 'ランキングに参加' : '参加をやめる'}</h2>
          <button type="button" aria-label="閉じる" onClick={() => dialog.current?.close()}>×</button></div>
        {mode==='join' && !active ? <form onSubmit={e=>{
          e.preventDefault();
          if (consent && validName.test(name)) {
            join(name, currentRun);
            setMode('board');
          }
        }}>
          <p>{currentRun && !currentRun.participant ? '今回の' + currentRun.correct + '問正解から' : '次の完走から'}、このブラウザの「{label}」の10問Challengeの成績を毎週自動で集計します。解き直しや通常のドリルは対象外です。</p>
          <label className="rank-name">ニックネーム
            <input type="text" value={name} autoComplete="off" maxLength={9}
              placeholder="例　こつこつ" onChange={e=>setName(e.target.value)} />
          </label>
          <p className="rank-note">日本語・英数字で1〜9文字。集計用に「{boardPrefix[level]}」を付けて送信し、一覧では名前のみを表示します。実名や学籍番号は使わないでください。</p>
          <p>ニックネーム、週間正解数、完走回数、正答率、順位が一般公開されます。完走ごとの正解数と識別用のランダムなIDをランキング専用のGoogle Apps Scriptに送ります。氏名欄や個別の解答は送りません。</p>
          <p className="rank-note">月曜0時（日本時間）に集計を更新します。参加は次週も続きます。参加設定で今週の公開記録を削除できます。ブラウザのデータを消す前に参加を解除してください。</p>
          <label className="rank-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>上記の送信と公開に同意します</label>
          <button type="submit" className="primary-button" disabled={!validName.test(name) || !consent}>同意して参加する</button>
        </form> : mode==='leave' ? <>
          <p>「{label}」の成績の送信を停止し、今週の「{member?.name}」の表示名と成績をランキングから削除します。端末内の学習記録は残ります。</p>
          <button className="secondary-button danger" type="button" onClick={()=>{leave();setMode('board');}}>参加をやめて記録を削除</button>
          <button type="button" className="rank-link" onClick={()=>setMode('board')}>キャンセル</button>
        </> : <>
          <p className="rank-note">{weekLabel(week)}　毎週月曜 0時リセット（日本時間）</p>
          <p>「{label}」の10問Challengeの累計正解数で順位を決めます。同じ正解数なら同順位です。</p>
          {active && !leaving && <p className="my-rank">{member.name}　{mine ? mine.rank+'位 ・ '+mine.correct+'問正解' : '参加中'}</p>}
          {feedback}
          <div className="rank-invite">
            {!active ? joinButton : !leaving && <button type="button" className="rank-link" onClick={()=>setMode('leave')}>参加をやめる</button>}
            {member?.phase === 'name' && <button type="button" className="rank-link" onClick={()=>setMode('leave')}>参加をやめる</button>}
            <button type="button" className="rank-link" onClick={refresh} disabled={busy}>{busy?'更新中…':'更新する'}</button>
          </div>
          {empty && <p>{empty}</p>}
          {!!board?.entries.length && <table className="standings">
            <thead><tr><th>順位</th><th>名前</th><th>正解数</th><th>完走</th><th>正答率</th></tr></thead>
            <tbody>{board.entries.map(e=><tr key={e.name} className={e.name===mine?.name?'my-entry':''}>
              <td>{e.rank}</td><td>{e.name}</td><td>{e.correct}問</td><td>{e.runs}回</td><td>{percent(e.correct,e.runs)}</td>
            </tr>)}</tbody>
          </table>}
        </>}
      </dialog>
    </>}
  </>;
}
