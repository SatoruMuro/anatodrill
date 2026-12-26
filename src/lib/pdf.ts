import { jsPDF } from 'jspdf';
import type { CertificatePayload } from '../types/anatodrill';
import { certificateText } from './certificateText';
import { APP_NAME } from './constants';
import { formatDateTime, formatDuration } from './dates';

const JAPANESE_FONT_FAMILY = 'NotoSansJP';
const REGULAR_FONT_FILE = 'NotoSansJP-Regular.ttf';
const BOLD_FONT_FILE = 'NotoSansJP-Bold.ttf';

function fontUrl(fileName: string): string {
  return `${import.meta.env.BASE_URL}fonts/${fileName}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';

  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

async function fetchFontAsBase64(fileName: string): Promise<string> {
  const response = await fetch(fontUrl(fileName));
  if (!response.ok) {
    throw new Error(`Failed to load ${fileName}: ${response.status} ${response.statusText}`);
  }

  return arrayBufferToBase64(await response.arrayBuffer());
}

async function registerJapaneseFonts(doc: jsPDF) {
  // Never silently drop Japanese names or answers from a submission.
  const regular = await fetchFontAsBase64(REGULAR_FONT_FILE);
  doc.addFileToVFS(REGULAR_FONT_FILE, regular);
  doc.addFont(REGULAR_FONT_FILE, JAPANESE_FONT_FAMILY, 'normal');
  try {
    const bold = await fetchFontAsBase64(BOLD_FONT_FILE);
    doc.addFileToVFS(BOLD_FONT_FILE, bold);
    doc.addFont(BOLD_FONT_FILE, JAPANESE_FONT_FAMILY, 'bold');
    return 'bold';
  } catch {
    return 'normal';
  }
}

const pine = '#0D6B5F';
const ink = '#172F2B';
const muted = '#526963';
const rule = '#CFDDD8';
const pale = '#EAF6F2';
const brick = '#A13927';

export async function generateCertificatePdf(payload: CertificatePayload): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const boldStyle = await registerJapaneseFonts(doc);
  const right = doc.internal.pageSize.getWidth() - 36;
  const width = right - 36;
  const { participant, answers, total, correct, score, language } = payload;
  const en = language === 'en';
  const text = certificateText[language];
  const fields = text.fields;
  doc.setProperties({ title: APP_NAME + ' ' + text.title + ' ' + payload.certificateId });

  function font(size: number, color = ink, bold = false) {
    doc.setFont(JAPANESE_FONT_FAMILY, bold ? boldStyle : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color);
  }
  function line(y: number) {
    doc.setLineWidth(0.6).setDrawColor(rule).line(36, y, right, y);
  }
  function header(title: string, info: string) {
    doc.setFillColor(pine).rect(36, 31, 24, 4, 'F');
    font(13, pine, true);
    doc.text(APP_NAME, 36, 54);
    font(10, muted);
    doc.text(info, right, 54, { align: 'right' });
    font(23, ink, true);
    doc.text(title, 36, 91);
  }

  const assigned = payload.testSetId.startsWith('A1-');
  const shortTitle = assigned ? (en ? 'Assignment ' : '指定課題 ') + payload.testSetId.split('-')[1] : payload.testSetTitle;
  header(text.title, en ? (answers ? 'Anatomy terminology / Class test' : 'Anatomy terminology / Self-test')
    : answers ? '解剖学用語　／　授業用テスト' : '解剖学用語　／　セルフチェックテスト');
  font(11, muted);
  doc.text(en ? 'The student named below met the passing score for this test.'
    : '以下の受験者は、記載のテストで合格基準に達しました。', 36, 119);
  doc.setFillColor(pale).roundedRect(36, 145, width, 90, 6, 6, 'F');
  const summary = [
    [en ? 'Score' : '得点', score + '%'], [en ? 'Correct' : '正答数', correct + ' / ' + total + (en ? '' : ' 問')],
    [en ? 'Pass mark' : '合格基準', payload.passingScore + '%'], [en ? 'Result' : '判定', text.passed],
  ];
  summary.forEach(([title, value], i) => {
    const x = 36 + width * (i + 0.5) / summary.length;
    font(10, muted);
    doc.text(title, x, 173, { align: 'center' });
    font(19, pine, true);
    doc.text(value, x, 211, { align: 'center' });
  });

  const details = [
    [fields.name, participant.name],
    [fields.studentId, participant.studentId || text.noId],
    [fields.test, payload.testSetTitle],
    [fields.language, payload.choiceLanguageLabel],
    [fields.completed, formatDateTime(payload.completedAt, language).replace(/\u202f/g, ' ')],
    [fields.duration, formatDuration(payload.durationSeconds, language)],
    [assigned ? fields.assignment : fields.testId, payload.testSetId + '  /  ' + payload.testSetVersion],
    [fields.app, APP_NAME + '  v' + payload.appVersion],
    [fields.answers, en ? (answers ? 'See the following pages' : 'Individual answers unavailable')
      : answers ? '全' + answers.length + '問（次ページ以降）' : '個別の解答記録なし'],
  ];
  let y = 266;
  for (const [label, value] of details) {
    font(12);
    const lines: string[] = doc.splitTextToSize(value, right - 184);
    const height = 42 + (lines.length - 1) * 16;
    if (y + height > 707) {
      doc.addPage();
      header(text.continued, shortTitle);
      y = 119;
    }
    line(y);
    font(10, muted);
    doc.text(label, 45, y + 26);
    font(12);
    doc.text(lines, 184, y + 26, { lineHeightFactor: 16 / 12 });
    y += height;
  }
  line(y);
  font(9.5, muted);
  doc.text(en ? 'This study record was generated in the student’s browser. It is not an official academic transcript.'
    : 'この合格証は受験者のブラウザで作成した学習記録です。大学等が発行する公式の成績証明書ではありません。', 36, y + 35,
    { maxWidth: width, lineHeightFactor: 1.5 });

  if (answers?.length) {
    // Keep each response on a single page, including long Latin terms and Japanese prompts.
    const cellX = [68, 230, 374];
    const cellWidths = [151, 134, 134];
    const lineHeight = 10.4;
    const size = 9;
    let rows = 0;
    answers.forEach((record, i) => {
      font(size);
      const cells = [record.question, record.selected, record.answer].map((value, j): string[] => {
        const content = j === 0 ? value : value.split(' / ').join('\n');
        const lines: string[] = doc.splitTextToSize(content, cellWidths[j]);
        // Hang closing punctuation in the gutter instead of leaving it on its own line.
        for (let k = lines.length - 1; k > 0; k--) {
          if (/^[。、）」]$/.test(lines[k])) lines[k - 1] += lines.splice(k, 1)[0];
        }
        return lines;
      });
      const height = Math.max(38, 6 + Math.max(...cells.map(cell => cell.length)) * lineHeight);
      if (i === 0 || rows === 15 || y + height > 777) {
        doc.addPage();
        header(text.sheet, shortTitle + (en ? ' · ' : '　／　') + payload.choiceLanguageLabel);
        font(10, muted);
        doc.text(correct + ' / ' + total + (en ? ' correct     ' : ' 問正解　　') + score + '%', right, 90, { align: 'right' });
        doc.setFillColor(pine).rect(36, 110, width, 26, 'F');
        font(9, '#FFFFFF', true);
        doc.text('No.', 42, 127);
        doc.text(en ? 'Question / plate' : '設問・図版', cellX[0], 127);
        doc.text(en ? 'Your answer' : '受験者の解答', cellX[1], 127);
        doc.text(en ? 'Correct answer' : '正答', cellX[2], 127);
        doc.text(en ? 'Result' : '判定', 536, 127, { align: 'center' });
        y = 136;
        rows = 0;
      }
      if (!record.correct || rows % 2 === 1) {
        doc.setFillColor(record.correct ? '#F5F9F8' : '#FFF2ED').rect(36, y, width, height, 'F');
      }
      const center = y + height / 2 + 3;
      font(9, muted, true);
      doc.text(String(i + 1), 49, center, { align: 'center' });
      cells.forEach((lines, j) => {
        font(size, j === 1 && !record.correct ? brick : ink);
        doc.text(lines, cellX[j], center - (lines.length - 1) * lineHeight / 2, { lineHeightFactor: lineHeight / size });
      });
      font(en ? 8 : 9, record.correct ? pine : brick, true);
      doc.text(record.correct ? text.correct : text.incorrect, 536, center, { align: 'center' });
      y += height;
      line(y);
      rows++;
    });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    line(789);
    font(9, pine, true);
    doc.text(text.id + (en ? '  ' : '　') + payload.certificateId, 36, 808);
    font(9, muted);
    doc.text(i + ' / ' + pages, right, 808, { align: 'right' });
  }
  doc.save(`AnatoDrill-certificate-${payload.certificateId}.pdf`);
}
