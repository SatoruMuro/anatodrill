import { useMemo, useState } from 'react';
import { expectedCode, reviewSubmissions, type Submission } from '../lib/submissions';
import { useLanguage } from '../lib/language';
import { formatDuration } from '../lib/dates';

type Props = {expected: string; onExpected: (value: string) => void};

export function SubmissionPanel({expected, onExpected}: Props) {
  const { language, en, t } = useLanguage();
  const [data, setData] = useState<Submission[]>([]);
  const [progress, setProgress] = useState<'pdf' | 'excel' | {read: number; total: number} | null>(null);
  const [error, setError] = useState<'pdf' | 'excel' | ''>('');
  const [onlyCheck, setOnlyCheck] = useState(false);
  const [over, setOver] = useState(false);
  const code = expectedCode(expected);
  const rows = useMemo(() => reviewSubmissions(data, code ?? '', language), [data, code, language]);
  const check = rows.filter(r => r.checks.length);
  const count = rows.filter(r => r.certificate).length;

  async function load(files: File[]) {
    if (!files.length || progress) return;
    setError('');
    setProgress('pdf');
    try {
      const {readBatch} = await import('../lib/readCertificates');
      const batch = await readBatch(files, n => setProgress({read: n, total: files.length}));
      setData(prev => [...prev, ...batch]);
      setOnlyCheck(false);
    } catch {
      setError('pdf');
    } finally { setProgress(null); }
  }

  async function download() {
    setProgress('excel');
    setError('');
    try {
      const {exportSubmissions} = await import('../lib/exportSubmissions');
      await exportSubmissions(rows, language);
    } catch {
      setError('excel');
    } finally { setProgress(null); }
  }

  return <section className="teacher-card teacher-batch">
    <h3>{t('提出された合格証を集計', 'Review submitted certificates')}</h3>
    <p>{t('日本語と英語のPDFをまとめて読み取れます。処理はこのブラウザ内で行います。外部への送信やアプリへの保存は行いません。集計後にExcelを保存してください。', 'You can review English and Japanese PDFs together. Files are processed in this browser only. Save the Excel workbook before leaving, as the app does not upload or store submissions.')}</p>
    <label>{t('照合する課題URLまたは課題コード（任意）', 'Assignment link or code to check (optional)')}
      <input type="text" autoComplete="off" value={expected} placeholder={t('配布したURLを貼り付け', 'Paste the assignment link')}
        onChange={e => onExpected(e.target.value)} />
    </label>
    {code === null && <span role="alert" className="error-text">{t('課題URLか課題コードを確認してください。空欄にすると課題の照合を省略します。', 'Check the assignment link or code. Leave this field blank to skip matching.')}</span>}
    <label className={'teacher-drop' + (over ? ' over' : '')} onDragOver={e => {e.preventDefault();setOver(true);}}
      onDragLeave={() => setOver(false)} onDrop={e => {e.preventDefault();setOver(false);void load(Array.from(e.dataTransfer.files));}}>
      <input type="file" accept=".pdf,application/pdf" multiple disabled={!!progress}
        onChange={e => {void load(Array.from(e.target.files ?? []));e.target.value = '';}} />
      <span className="teacher-drop-icon" aria-hidden="true">↑</span>
      <strong>{t('合格証PDFを選択', 'Choose certificate PDFs')}</strong>
      <small>{t('複数選択・ドラッグ＆ドロップ可', 'Select multiple files or drag and drop them here')}</small>
    </label>
    {progress && <p role="status">{progress === 'pdf' ? t('PDFを準備中…', 'Preparing PDFs…')
      : progress === 'excel' ? t('Excelを作成中…', 'Creating Excel workbook…')
      : en ? `Processed ${progress.read} of ${progress.total}` : `${progress.read} / ${progress.total} 件を処理`}</p>}
    {error && <p className="error-text" role="alert">{error === 'pdf'
      ? t('PDFの読込を開始できませんでした。接続を確認し、再度お試しください。', 'Could not start reading PDFs. Check your connection and try again.')
      : t('Excelを作成できませんでした。通信環境や端末の空き容量を確認してください。', 'Could not create the workbook. Check your connection and available storage.')}</p>}
    {rows.length > 0 && <>
      <div className="teacher-actions">
        <strong>{en ? `Submitted ${rows.length} · Read ${count} · Unreadable ${rows.length-count}`
          : `提出 ${rows.length}件　読取 ${count}件　読取不可 ${rows.length-count}件`}</strong>
        <button type="button" className="primary-button" disabled={!!progress || code === null} onClick={download}>{t('全件をExcelに保存', 'Export all to Excel')}</button>
        <button type="button" className="secondary-button" disabled={!!progress}
          onClick={() => {setData([]);setOnlyCheck(false);setError('');}}>{t('一覧をクリア', 'Clear list')}</button>
      </div>
      <label className="teacher-check"><input type="checkbox" checked={onlyCheck}
        onChange={e => setOnlyCheck(e.target.checked)} />{en ? `Show only files to review, including unreadable PDFs (${check.length})`
          : `要確認のみ表示（読取不可を含む${check.length}件）`}</label>
      <p>{t('一致先は提出一覧のNo.です。再提出や偶然の一致もあるため、原本と照らし合わせてください。PDFの真正性は保証できません。', 'Matches refer to row numbers in the full list. Check the original PDFs for resubmissions or coincidental matches. This tool cannot verify authenticity.')}</p>
      <div className="teacher-table" role="region" aria-label={t('集計結果', 'Submission results')} tabIndex={0}>
        <table>
          <thead><tr>{(en ? ['No.', 'Student ID', 'Name', 'Score', 'Correct', 'Review notes', 'Same ID', 'Same order', 'Same answers',
            'Completed', 'Duration', 'Test scope', 'Answer language', 'Pass mark', 'Assignment code', 'Certificate ID', 'File name']
            : ['No.', '学籍番号', '氏名', '得点', '正答数', '確認事項', 'ID重複先', '出題順一致先', '解答一致先',
            '完了日時', '所要時間', '出題範囲', '選択肢', '合格基準', '課題コード', '証明書ID', 'ファイル名']).map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{(onlyCheck ? check : rows).map(r => {
            const c = r.certificate;
            return <tr key={r.no}>
              <td>{r.no}</td><td>{c?.studentId || '—'}</td><td>{c?.name || '—'}</td>
              <td>{c ? c.score + '%' : '—'}</td><td>{c && c.correct + ' / ' + c.total}</td>
              <td className={r.checks.length ? 'flag' : ''}>{r.checks.join(en ? ' / ' : ' ／ ') || '—'}</td>
              <td>{r.duplicateId}</td><td>{r.duplicateOrder}</td><td>{r.duplicateAnswers}</td>
              <td>{c?.date}</td><td>{c && formatDuration(c.duration, language)}</td><td>{c?.scope}</td><td>{c?.language}</td>
              <td>{c && c.pass + '%'}</td><td>{c?.code}</td><td>{c?.id}</td><td>{r.file}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
