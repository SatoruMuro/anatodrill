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

import type { ChallengeLevel } from '../lib/levels';

const targets = (level: ChallengeLevel) => ({
  Instagram: 'https://www.instagram.com/',
  Facebook: buildFacebookShareUrl(level),
});

function openShareWindow(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function ChallengeShare({ correct, level }: { correct: number; level: ChallengeLevel }) {
  const [isSharing, setSharing] = useState(false);
  const [status, setStatus] = useState('');
  const text = buildChallengeResultShareText(correct, level);

  async function copyText() {
    try {
      await copyChallengeShareText(text);
      setStatus('共有文をコピーしました。');
    } catch {
      setStatus('コピーできませんでした。プレビューの本文を選択してコピーしてください。');
    }
  }

  async function shareImage(target?: keyof ReturnType<typeof targets>) {
    setSharing(true);
    setStatus('');
    try {
      const image = createChallengeShareCard(correct, level);
      const files = [image];
      if (target && navigator.share && (!navigator.canShare || navigator.canShare({ files }))) {
        try {
          await navigator.share({ title: 'AnatoDrill 10問Challenge', text, files });
          setStatus('共有画面を閉じました。');
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') {
            setStatus('共有をキャンセルしました。');
            return;
          }
          // Unsupported file sharing falls through to a single local download.
        }
      }
      downloadChallengeShareCard(image);
      if (!target) {
        setStatus('結果画像を保存しました。');
        return;
      }
      const copy = copyChallengeShareText(text);
      openShareWindow(targets(level)[target]);
      const message = await copy.then(() => '共有文をコピーしました。', () => '共有文はプレビューからコピーできます。');
      setStatus(`保存した画像を${target}の投稿に添付してください。${message}`);
    } catch {
      setStatus('画像を準備できませんでした。「本文をコピー」をお試しください。');
    } finally {
      setSharing(false);
    }
  }

  return (
    <section className="challenge-share-panel" aria-labelledby="challenge-share-heading">
      <div className="challenge-share-heading">
        <h3 id="challenge-share-heading">今回の結果をシェア</h3>
        <span className="privacy-badge">名前は含みません</span>
      </div>
      <div className="share-text-preview" aria-label="共有される本文">
        <span>共有文のプレビュー</span>
        <pre>{text}</pre>
      </div>
      <div className="sns-share-grid" aria-label="SNSを選択">
        <button type="button" className="sns-share-button x" aria-label="Xで結果をシェア"
          onClick={() => openShareWindow(buildChallengeXShareUrl(correct, level))}>X</button>
        <button type="button" className="sns-share-button instagram" disabled={isSharing}
          onClick={() => void shareImage('Instagram')}>Instagram</button>
        <button type="button" className="sns-share-button facebook" disabled={isSharing}
          onClick={() => void shareImage('Facebook')}>Facebook</button>
        <button type="button" className="sns-share-button threads"
          onClick={() => openShareWindow(buildThreadsShareUrl(correct, level))}>Threads</button>
      </div>
      <div className="share-utility-row">
        <button type="button" className="secondary-button" onClick={() => void copyText()}>本文をコピー</button>
        <button type="button" className="secondary-button" disabled={isSharing}
          onClick={() => void shareImage()}>結果画像を保存</button>
        <p>Instagram・Facebookは端末の共有画面で投稿先を選ぶか、保存した画像を添付してください。</p>
      </div>
      {status && <p className="share-status" role="status">{status}</p>}
    </section>
  );
}
