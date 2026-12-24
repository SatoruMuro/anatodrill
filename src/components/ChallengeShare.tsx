import { useChallengeLanguage } from '../lib/challengeLanguage';
import { useState } from 'react';
import {
  buildChallengeResultShareText,
  buildChallengeXShareUrl,
  buildFacebookShareUrl,
  buildThreadsShareUrl,
  copyChallengeShareText,
  createChallengeShareCard,
  downloadChallengeShareCard,
} from '../lib/challengeShare';

import type { Language } from '../lib/challengeLanguage';
import type { ChallengeLevel } from '../lib/levels';

const targets = (level: ChallengeLevel, language: Language) => ({
  Instagram: 'https://www.instagram.com/',
  Facebook: buildFacebookShareUrl(level, language),
});

function openShareWindow(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function ChallengeShare({ correct, level }: { correct: number; level: ChallengeLevel }) {
  const { language, t } = useChallengeLanguage();
  const [isSharing, setSharing] = useState(false);
  const [notice, setNotice] = useState({language, text: ''});
  const status = notice.language === language ? notice.text : '';
  const setStatus = (text: string) => setNotice({language, text});
  const text = buildChallengeResultShareText(correct, level, language);

  async function copyText() {
    try {
      await copyChallengeShareText(text);
      setStatus(t('共有文をコピーしました。', 'Copied to clipboard.'));
    } catch {
      setStatus(t('コピーできませんでした。プレビューの本文を選択してコピーしてください。', 'Copy failed. Select and copy the preview text instead.'));
    }
  }

  async function shareImage(target?: keyof ReturnType<typeof targets>) {
    setSharing(true);
    setStatus('');
    try {
      const image = createChallengeShareCard(correct, level, language);
      const files = [image];
      if (target && navigator.share && (!navigator.canShare || navigator.canShare({ files }))) {
        try {
          await navigator.share({ title: t('AnatoDrill 10問Challenge', 'AnatoDrill 10-Question Challenge'), text, files });
          setStatus(t('共有画面を閉じました。', 'Share sheet closed.'));
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') {
            setStatus(t('共有をキャンセルしました。', 'Sharing cancelled.'));
            return;
          }
          // Unsupported file sharing falls through to a single local download.
        }
      }
      downloadChallengeShareCard(image);
      if (!target) {
        setStatus(t('結果画像を保存しました。', 'Result image saved.'));
        return;
      }
      const copy = copyChallengeShareText(text);
      openShareWindow(targets(level, language)[target]);
      const message = await copy.then(() => t('共有文をコピーしました。', 'Copied to clipboard.'), () => t('共有文はプレビューからコピーできます。', 'You can copy the text from the preview.'));
      setStatus(t(`保存した画像を${target}の投稿に添付してください。${message}`, `Attach the saved image to your ${target} post. ${message}`));
    } catch {
      setStatus(t('画像を準備できませんでした。「本文をコピー」をお試しください。', 'Could not create the image. Try copying the text.'));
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
      <div className="share-text-preview" aria-label={t('共有される本文', 'Post text')}>
        <span>{t('共有文のプレビュー', 'Post preview')}</span>
        <pre>{text}</pre>
      </div>
      <div className="sns-share-grid" aria-label={t('SNSを選択', 'Choose a platform')}>
        <button type="button" className="sns-share-button x" aria-label={t('Xで結果をシェア', 'Share score on X')}
          onClick={() => openShareWindow(buildChallengeXShareUrl(correct, level, language))}>X</button>
        <button type="button" className="sns-share-button instagram" disabled={isSharing}
          onClick={() => void shareImage('Instagram')}>Instagram</button>
        <button type="button" className="sns-share-button facebook" disabled={isSharing}
          onClick={() => void shareImage('Facebook')}>Facebook</button>
        <button type="button" className="sns-share-button threads"
          onClick={() => openShareWindow(buildThreadsShareUrl(correct, level, language))}>Threads</button>
      </div>
      <div className="share-utility-row">
        <button type="button" className="secondary-button" onClick={() => void copyText()}>{t('本文をコピー', 'Copy text')}</button>
        <button type="button" className="secondary-button" disabled={isSharing}
          onClick={() => void shareImage()}>{t('結果画像を保存', 'Save image')}</button>
        <p>{t('Instagram・Facebookは端末の共有画面で投稿先を選ぶか、保存した画像を添付してください。', 'For Instagram or Facebook, select the app in the share sheet or attach the saved image.')}</p>
      </div>
      {status && <p className="share-status" role="status">{status}</p>}
    </section>
  );
}
