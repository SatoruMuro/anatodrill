import { useMemo, useState } from 'react';
import { expectedCode, reviewSubmissions, type Submission } from '../lib/submissions';
import { formatDuration } from '../lib/dates';

type Props = {expected: string; onExpected: (value: string) => void};

export function SubmissionPanel({expected, onExpected}: Props) {
  const [data, setData] = useState<Submission[]>([]);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [onlyCheck, setOnlyCheck] = useState(false);
  const [over, setOver] = useState(false);
  const code = expectedCode(expected);
  const rows = useMemo(() => reviewSubmissions(data, code ?? ''), [data, code]);
  const check = rows.filter(r => r.checks.length);
  const count = rows.filter(r => r.certificate).length;

  async function load(files: File[]) {
    if (!files.length || progress) return;
    setError('');
    setProgress('PDFを準備中…');
    try {
      const {readBatch} = await import('../lib/readCertificates');
      const batch = await readBatch(files, n => setProgress(n + ' / ' + files.length + ' 件を処理'));
      setData(prev => [...prev, ...batch]);
      setOnlyCheck(false);
    } catch {
      setError('PDFの読込を開始できませんでした。接続を確認し、再度お試しください。');
    } finally { setProgress(''); }
  }

  async function download() {
    setProgress('Excelを作成中…');
    setError('');
    try {
      const {exportSubmissions} = await import('../lib/exportSubmissions');
      await exportSubmissions(rows);
    } catch {
      setError('Excelを作成できませんでした。通信環境や端末の空き容量を確認してください。');
    } finally { setProgress(''); }
  }

  return <section className="teacher-card teacher-batch">
    <h3>提出された合格証を集計</h3>
    <p>PDFはこのブラウザ内で読み取ります。外部への送信やアプリへの保存は行いません。集計後にExcelを保存してください。</p>
    <label>照合する課題URLまたは課題コード（任意）
      <input type="text" autoComplete="off" value={expected} placeholder="配布したURLを貼り付け"
        onChange={e => onExpected(e.target.value)} />
    </label>
    {code === null && <span role="alert" className="error-text">課題URLか課題コードを確認してください。空欄にすると課題の照合を省略します。</span>}
    <label className={'teacher-drop' + (over ? ' over' : '')} onDragOver={e => {e.preventDefault();setOver(true);}}
      onDragLeave={() => setOver(false)} onDrop={e => {e.preventDefault();setOver(false);void load(Array.from(e.dataTransfer.files));}}>
      <input type="file" accept=".pdf,application/pdf" multiple disabled={!!progress}
        onChange={e => {void load(Array.from(e.target.files ?? []));e.target.value = '';}} />
      <span className="teacher-drop-icon" aria-hidden="true">↑</span>
      <strong>合格証PDFを選択</strong>
      <small>複数選択・ドラッグ＆ドロップ可</small>
    </label>
    {progress && <p role="status">{progress}</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    {rows.length > 0 && <>
      <div className="teacher-actions">
        <strong>提出 {rows.length}件　読取 {count}件　読取不可 {rows.length-count}件</strong>
        <button type="button" className="primary-button" disabled={!!progress || code === null} onClick={download}>全件をExcelに保存</button>
        <button type="button" className="secondary-button" disabled={!!progress}
          onClick={() => {setData([]);setOnlyCheck(false);setError('');}}>一覧をクリア</button>
      </div>
      <label className="teacher-check"><input type="checkbox" checked={onlyCheck}
        onChange={e => setOnlyCheck(e.target.checked)} />要確認のみ表示（読取不可を含む{check.length}件）</label>
      <p>一致先は提出一覧のNo.です。再提出や偶然の一致もあるため、原本と照らし合わせてください。PDFの真正性は保証できません。</p>
      <div className="teacher-table" role="region" aria-label="集計結果" tabIndex={0}>
        <table>
          <thead><tr>{['No.', '学籍番号', '氏名', '得点', '正答数', '確認事項', 'ID重複先', '出題順一致先', '解答一致先',
            '完了日時', '所要時間', '出題範囲', '選択肢', '合格基準', '課題コード', '証明書ID', 'ファイル名'].map(t => <th key={t}>{t}</th>)}</tr></thead>
          <tbody>{(onlyCheck ? check : rows).map(r => {
            const c = r.certificate;
            return <tr key={r.no}>
              <td>{r.no}</td><td>{c?.studentId || '—'}</td><td>{c?.name || '—'}</td>
              <td>{c ? c.score + '%' : '—'}</td><td>{c && c.correct + ' / ' + c.total}</td>
              <td className={r.checks.length ? 'flag' : ''}>{r.checks.join(' ／ ') || '—'}</td>
              <td>{r.duplicateId}</td><td>{r.duplicateOrder}</td><td>{r.duplicateAnswers}</td>
              <td>{c?.date}</td><td>{c && formatDuration(c.duration)}</td><td>{c?.scope}</td><td>{c?.language}</td>
              <td>{c && c.pass + '%'}</td><td>{c?.code}</td><td>{c?.id}</td><td>{r.file}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
