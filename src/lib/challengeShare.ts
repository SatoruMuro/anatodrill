import { englishLevels, type Language } from './language';
import { levelNames, type ChallengeLevel } from './levels';

const ANATODRILL_HOME_URL = 'https://satorumuro.github.io/anatodrill/';
const challengeUrl = (level: ChallengeLevel, lang: Language = 'ja') => `${ANATODRILL_HOME_URL}?challenge=10&level=${level}${lang === 'en' ? '&lang=en' : ''}`;
export const ANATODRILL_SHARE_HASHTAG = '#AnatoDrill';

const SHARE_CARD_SIZE = 1080;
const SHARE_CARD_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans JP", "Noto Sans CJK JP", sans-serif';
// Load the logo while the learner is answering the challenge.
const brandMark = new Image();
brandMark.src = `${import.meta.env.BASE_URL}anatodrill.svg`;

export function buildChallengeResultShareText(correct: number, level: ChallengeLevel, lang: Language = 'ja'): string {
  return [
    lang === 'en' ? `I scored ${correct}/10 in the AnatoDrill 10-Question Challenge (${englishLevels[level]}).` :
      `解剖学用語10問Challenge（${levelNames[level]}）、${correct}/10でした。`,
    '',
    challengeUrl(level, lang),
    ANATODRILL_SHARE_HASHTAG,
  ].join('\n');
}

export function buildChallengeXShareUrl(correct: number, level: ChallengeLevel, lang: Language = 'ja'): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(buildChallengeResultShareText(correct, level, lang))}`;
}

export function buildThreadsShareUrl(correct: number, level: ChallengeLevel, lang: Language = 'ja'): string {
  return `https://www.threads.com/intent/post?text=${encodeURIComponent(
    buildChallengeResultShareText(correct, level, lang),
  )}`;
}

export function buildFacebookShareUrl(level: ChallengeLevel, lang: Language = 'ja'): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(challengeUrl(level, lang))}`;
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.lineTo(x + width - safeRadius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  context.lineTo(x + width, y + height - safeRadius);
  context.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
  context.lineTo(x + safeRadius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  context.lineTo(x, y + safeRadius);
  context.quadraticCurveTo(x, y, x + safeRadius, y);
  context.closePath();
}

function dataUrlToFile(dataUrl: string, fileName: string): File {
  const [, base64 = ''] = dataUrl.split(',');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new File([bytes], fileName, { type: 'image/png' });
}

export function createChallengeShareCard(correct: number, level: ChallengeLevel, lang: Language = 'ja') {
  const en = lang === 'en';
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_SIZE;
  canvas.height = SHARE_CARD_SIZE;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('結果画像を作成できませんでした。');
  }

  context.fillStyle = '#f4f8f6';
  context.fillRect(0, 0, SHARE_CARD_SIZE, SHARE_CARD_SIZE);

  const gradient = context.createLinearGradient(0, 0, SHARE_CARD_SIZE, SHARE_CARD_SIZE);
  gradient.addColorStop(0, 'rgba(13, 107, 95, 0.16)');
  gradient.addColorStop(1, 'rgba(241, 208, 122, 0.18)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, SHARE_CARD_SIZE, SHARE_CARD_SIZE);

  context.fillStyle = '#ffffff';
  roundedRect(context, 70, 70, 940, 940, 46);
  context.fill();
  context.strokeStyle = '#c7d6cf';
  context.lineWidth = 3;
  context.stroke();

  const showMark = brandMark.complete && brandMark.naturalWidth > 0;
  if (showMark) context.drawImage(brandMark, 120, 110, 136, 136);
  const titleX = showMark ? 275 : 120;
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  context.fillStyle = '#0d6b5f';
  context.font = `800 28px ${SHARE_CARD_FONT}`;
  context.fillText('ANATOMY TERMINOLOGY  /  ' + (en ? englishLevels[level] : levelNames[level]), titleX, 153, 675);
  context.fillStyle = '#17211e';
  context.font = `900 58px ${SHARE_CARD_FONT}`;
  context.fillText('AnatoDrill', titleX, 207);

  context.textAlign = 'center';
  context.fillStyle = '#17211e';
  context.font = `800 56px ${SHARE_CARD_FONT}`;
  context.fillText(en ? '10-Question Anatomy Challenge' : '解剖学用語10問Challenge', 540, 343, 850);

  context.fillStyle = '#0d6b5f';
  context.font = `900 178px ${SHARE_CARD_FONT}`;
  context.fillText(`${correct} / 10`, 540, 530);
  for (let i = 0; i < 10; i++) {
    context.fillStyle = i < correct ? '#0d6b5f' : '#dce5e1';
    roundedRect(context, 155 + 78 * i, 660, 68, 24, 12);
    context.fill();
  }
  context.fillStyle = '#17211e';
  context.font = `800 37px ${SHARE_CARD_FONT}`;
  context.fillText(en ? (correct === 10 ? 'Perfect score!' : `${correct} of 10 correct`) : correct === 10 ? '全問正解！' : `10問中${correct}問正解`, 540, 747);

  context.strokeStyle = '#dce5e1';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(120, 815);
  context.lineTo(960, 815);
  context.stroke();

  context.fillStyle = '#17211e';
  context.font = `900 39px ${SHARE_CARD_FONT}`;
  context.fillText(en ? 'Try the challenge' : 'あなたと通る、アナトドリル', 540, 873);

  context.fillStyle = '#0d6b5f';
  context.font = `800 27px ${SHARE_CARD_FONT}`;
  context.fillText(challengeUrl(level, lang), 540, 927, 830);
  context.fillText(ANATODRILL_SHARE_HASHTAG, 540, 967);

  const src = canvas.toDataURL('image/png');
  if (!src.startsWith('data:image/png;base64,')) throw new Error('PNG export failed');
  return { src, file: dataUrlToFile(src, `AnatoDrill-Challenge-${correct}-of-10.png`) };
}

export function downloadChallengeShareCard(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function copyChallengeShareText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();
  const copied = document.execCommand('copy');
  textArea.remove();

  if (!copied) {
    throw new Error('共有文をコピーできませんでした。');
  }
}
