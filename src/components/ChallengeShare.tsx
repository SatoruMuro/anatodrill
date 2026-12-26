import { useLanguage } from '../lib/language';
import { useMemo, useState } from 'react';
import {
  buildChallengeResultShareText,
  buildChallengeXShareUrl,
  buildFacebookShareUrl,
  buildThreadsShareUrl,
  copyChallengeShareText,
  createChallengeShareCard,
  downloadChallengeShareCard,
} from '../lib/challengeShare';

import type { Language } from '../lib/language';
import type { ChallengeLevel } from '../lib/levels';

const targets = (level: ChallengeLevel, language: Language) => ({
  Instagram: 'https://www.instagram.com/',
  Facebook: buildFacebookShareUrl(level, language),
});

function openShareWindow(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function ChallengeShare({ correct, level }: { correct: number; level: ChallengeLevel }) {
  const { language, t } = useLanguage();
  const [isSharing, setSharing] = useState(false);
  const [notice, setNotice] = useState({language, text: ''});
  const status = notice.language === language ? notice.text : '';
  const setStatus = (text: string) => setNotice({language, text});
  const text = buildChallengeResultShareText(correct, level, language);

  // Use exactly the same PNG for the preview, native sharing and saving.
  const card = useMemo(() => {
    try {
      return createChallengeShareCard(correct, level, language);
    } catch {
      return null;
    }
  }, [correct, level, language]);

  async function copyText() {
    try {
      await copyChallengeShareText(text);
      setStatus(t('共有文をコピーしました。', 'Copied to clipboard.'));
    } catch {
      setStatus(t('コピーできませんでした。プレビューの本文を選択してコピーしてください。', 'Copy failed. Select and copy the preview text instead.'));
    }
  }

  function saveImage() {
    if (!card) return false;
    try {
      downloadChallengeShareCard(card.file);
      setStatus(t('結果画像の保存を開始しました。', 'Image download started.'));
      return true;
    } catch {
      setStatus(t('画像を保存できませんでした。プレビューから保存してください。', 'Download failed. Save the image from the preview instead.'));
      return false;
    }
  }

  async function shareImage(target?: keyof ReturnType<typeof targets>) {
    if (!card || isSharing) return;
    setSharing(true);
    setStatus('');
    try {
      const files = [card.file];
      try {
        // Keep share() in the tap handler. Older text-only browsers can ignore files.
        if (typeof navigator.share === 'function' && navigator.canShare?.({ files })) {
          await navigator.share({ title: t('AnatoDrill 10問Challenge', 'AnatoDrill 10-Question Challenge'), text, files });
          setStatus(t('共有画面を閉じました。', 'Share sheet closed.'));
          return;
        }
      } catch (error) {
        if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') {
          setStatus(t('共有をキャンセルしました。', 'Sharing cancelled.'));
          return;
        }
        // A failed capability check or rejected file share uses the same manual path.
      }
      if (!saveImage()) return;
      if (!target) {
        setStatus(t('保存した画像を投稿に添付してください。本文は「本文をコピー」からコピーできます。',
          'Image download started. Attach the saved image to your post, then use “Copy text” to paste the caption.'));
        return;
      }
      const copy = copyChallengeShareText(text);
      openShareWindow(targets(level, language)[target]);
      const message = await copy.then(() => t('共有文をコピーしました。', 'Copied to clipboard.'), () => t('共有文はプレビューからコピーできます。', 'You can copy the text from the preview.'));
      setStatus(t(`保存した画像を${target}の投稿に添付してください。${message}`, `Attach the saved image to your ${target} post. ${message}`));
    } finally {
      setSharing(false);
    }
  }

  return (
    <section className="challenge-share-panel" aria-labelledby="challenge-share-heading">
      <div className="challenge-share-heading">
        <h3 id="challenge-share-heading">{t('今回の結果をシェア', 'Share your score')}</h3>
        <span className="privacy-badge">{t('名前は含みません', 'No name included')}</span>
      </div>
      <div className="share-card-row">
        {card && <img className="share-card-preview" src={card.src} width="1080" height="1080"
          alt={t(`結果画像のプレビュー（10問中${correct}問正解）`, `Result image preview (${correct}/10)`)} />}
        <div className="share-actions">
          {card ? <>
            <button type="button" className="primary-button share-image-button" disabled={isSharing}
              onClick={() => void shareImage()} aria-describedby="share-image-hint">
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2" />
              </svg>
              {t('画像付きでシェア', 'Share with image')}
            </button>
            <p id="share-image-hint">{t('共有画面でXやInstagramなどの投稿先を選んでください。画像共有に未対応の端末では、画像を保存します。',
              'Choose X, Instagram or another app. If image sharing is unavailable, the image will download instead.')}</p>
          </> : <p role="alert">{t('結果画像を作成できませんでした。本文は共有できます。',
            'Could not create the image. You can still share the text.')}</p>}
          <div className="share-utility-row">
            {card && <button type="button" className="secondary-button" disabled={isSharing}
              onClick={saveImage}>{t('結果画像を保存', 'Save image')}</button>}
            <button type="button" className="secondary-button" onClick={() => void copyText()}>{t('本文をコピー', 'Copy text')}</button>
          </div>
          <p className="share-status" role="status">{status}</p>
        </div>
      </div>
      <div className="share-text-preview" aria-label={t('共有される本文', 'Post text')}>
        <span>{t('共有文のプレビュー', 'Post preview')}</span>
        <pre>{text}</pre>
      </div>
      <div className="sns-share-grid" role="group" aria-label={t('その他のシェア方法', 'Other sharing options')}>
        {card && <>
          <button type="button" className="secondary-button sns-share-button" disabled={isSharing}
            onClick={() => void shareImage('Instagram')}>Instagram</button>
          <button type="button" className="secondary-button sns-share-button" disabled={isSharing}
            onClick={() => void shareImage('Facebook')}>Facebook</button>
        </>}
        <button type="button" className="secondary-button sns-share-button"
          onClick={() => openShareWindow(buildChallengeXShareUrl(correct, level, language))}>
          X <small>{t('本文のみ', 'Text only')}</small>
        </button>
        <button type="button" className="secondary-button sns-share-button"
          onClick={() => openShareWindow(buildThreadsShareUrl(correct, level, language))}>
          Threads <small>{t('本文のみ', 'Text only')}</small>
        </button>
      </div>
    </section>
  );
}
