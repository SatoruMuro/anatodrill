import { useChallengeLanguage } from '../lib/challengeLanguage';
import { useId, useRef, useState, type FormEvent } from 'react';
import { reportReasons, sendReport, type ReportContext } from '../lib/report';

const errors = {
  busy: '現在、報告が集中しています。少し待ってから再送してください。',
  invalid: '報告を受け付けられませんでした。入力内容をご確認ください。',
  unknown: '受付を確認できませんでした。通信環境を確認して再送できます。',
};

export function QuestionReport({ context }: { context: ReportContext }) {
  const { en, t } = useChallengeLanguage();
  const reasonLabels = {
    answer: 'Incorrect answer key', position: 'Misplaced circle', image: 'Unclear illustration',
    multiple: 'More than one correct answer', term: 'Terminology or spelling error', other: 'Other',
  };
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
    return <p className="report-thanks" role="status">{t('ご報告ありがとうございます。教材の改善に役立てます。', 'Thank you for helping us improve this question.')}</p>;
  }

  return (
    <div className="question-report">
      <button type="button" className="report-link" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path d="M4 18V3c4-4 8 4 13 0v9c-5 4-9-4-13 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        {t('この問題について報告する', 'Report this question')}
      </button>
      <dialog className="report-dialog" aria-labelledby={heading} ref={dialog}
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <form onSubmit={submit} aria-busy={pending}>
          <h2 id={heading}>{t('この問題について報告する', 'Report this question')}</h2>
          <p className="report-answer">{t('表示された正答　', 'Answer shown ')}<strong>{context.choices.find(c => c.id === context.answerId)?.text}</strong></p>
          <fieldset disabled={pending || uncertain}>
            <legend>{t('報告の種類を選んでください', 'What is the issue?')}</legend>
            {reportReasons.map(([value, label]) => {
              if (value === 'position' && !context.target) return null;
              if (value === 'image' && !context.imageId) return null;
              return (
                <label className="report-option" key={value}>
                  <input type="radio" name="reason" value={value} checked={reason === value}
                    onChange={() => setReason(value)} required />
                  {en ? reasonLabels[value] : label}
                </label>
              );
            })}
          </fieldset>
          <label className="report-comment">
            <span>{t('詳細（任意）', 'Details (optional)')}<small>{comment.length} / 500</small></span>
            <textarea rows={3} value={comment} maxLength={500} disabled={pending || uncertain}
              placeholder={t('気になった点をお書きください', 'What did you notice?')} onChange={e => setComment(e.target.value)} />
          </label>
          <p className="report-notice">
            {t('個人情報は書かないでください。問題情報、選択肢、選んだ回答、表示言語と報告内容を教材管理者の非公開のGoogleスプレッドシートに送ります。', 'Please omit personal information. The question, choices, selected answer, answer language and report will be sent to a private Google Sheet managed by the author.')}
          </p>
          {status !== 'idle' && status !== 'sending' && <p role="alert" className="report-error">{en ? ({
            busy: 'Too many reports. Please try again shortly.',
            invalid: 'Please check your report and try again.',
            unknown: 'Could not confirm receipt. Check your connection and try again.',
          })[status] : errors[status]}</p>}
          <div className="report-actions">
            <button type="button" className="secondary-button" disabled={pending} onClick={() => dialog.current?.close()}>
              {uncertain ? t('閉じる', 'Close') : t('キャンセル', 'Cancel')}
            </button>
            <button type="submit" className="primary-button" disabled={!reason || pending}>
              {pending ? t('送信中…', 'Sending…') : uncertain || status === 'busy' ? t('再送する', 'Try again') : t('報告を送信', 'Send report')}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
