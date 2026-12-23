import { useId, useRef, useState, type FormEvent } from 'react';
import { reportReasons, sendReport, type ReportContext } from '../lib/report';

const errors = {
  busy: '現在、報告が集中しています。少し待ってから再送してください。',
  invalid: '報告を受け付けられませんでした。入力内容をご確認ください。',
  unknown: '受付を確認できませんでした。通信環境を確認して再送できます。',
};

export function QuestionReport({ context }: { context: ReportContext }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | keyof typeof errors>('idle');
  const receiptId = useRef('');
  const pending = status === 'sending';
  const uncertain = status === 'unknown';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason || pending || status === 'sent') return;
    setStatus('sending');
    // A response can be lost after a successful write. Retry that exact submission.
    receiptId.current ||= crypto.randomUUID();
    const result = await sendReport(context, receiptId.current, reason, comment);
    setStatus(result);
    if (result === 'sent') {
      setComment('');
      dialog.current?.close();
    }
  }

  if (status === 'sent') {
    return <p className="report-thanks" role="status">ご報告ありがとうございます。教材の改善に役立てます。</p>;
  }

  return (
    <div className="question-report">
      <button type="button" className="report-link" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path d="M4 18V3c4-4 8 4 13 0v9c-5 4-9-4-13 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        この問題について報告する
      </button>
      <dialog className="report-dialog" aria-labelledby={heading} ref={dialog}
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <form onSubmit={submit} aria-busy={pending}>
          <h2 id={heading}>この問題について報告する</h2>
          <p className="report-answer">表示された正答　<strong>{context.choices.find(c => c.id === context.answerId)?.text}</strong></p>
          <fieldset disabled={pending || uncertain}>
            <legend>報告の種類を選んでください</legend>
            {reportReasons.map(([value, label]) => {
              if (value === 'position' && !context.target) return null;
              if (value === 'image' && !context.imageId) return null;
              return (
                <label className="report-option" key={value}>
                  <input type="radio" name="reason" value={value} checked={reason === value}
                    onChange={() => setReason(value)} required />
                  {label}
                </label>
              );
            })}
          </fieldset>
          <label className="report-comment">
            <span>詳細（任意）<small>{comment.length} / 500</small></span>
            <textarea rows={3} value={comment} maxLength={500} disabled={pending || uncertain}
              placeholder="気になった点をお書きください" onChange={e => setComment(e.target.value)} />
          </label>
          <p className="report-notice">
            個人情報は書かないでください。問題情報、選択肢、選んだ回答、表示言語と報告内容を教材管理者の非公開のGoogleスプレッドシートに送ります。
          </p>
          {status !== 'idle' && status !== 'sending' && <p role="alert" className="report-error">{errors[status]}</p>}
          <div className="report-actions">
            <button type="button" className="secondary-button" disabled={pending} onClick={() => dialog.current?.close()}>
              {uncertain ? '閉じる' : 'キャンセル'}
            </button>
            <button type="submit" className="primary-button" disabled={!reason || pending}>
              {pending ? '送信中…' : uncertain || status === 'busy' ? '再送する' : '報告を送信'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
