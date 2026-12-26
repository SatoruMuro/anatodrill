import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import { formatDuration } from './dates';
import { certificateText } from './certificateText';
import type { Language } from './language';
import type { ReviewRow } from './submissions';

function sheet(name: string, headings: string[], widths: number[], rows: (number | string)[][]) {
  const header: Row = headings.map(value => ({
    value, fontWeight: 'bold', backgroundColor: '#0D6B5F', textColor: '#FFFFFF', height: 26, alignVertical: 'center',
  }));
  // Strings remain literal cells even for IDs with leading zeros or filenames starting with "=".
  const data: Row[] = rows.map((values, i) => values.map(value => {
    const backgroundColor = i % 2 ? '#EDF6F3' : '#FFFFFF';
    return typeof value === 'number' ? { type: Number, value, backgroundColor } :
      { type: String, value, backgroundColor };
  }));
  return { sheet: name, data: [header, ...data], columns: widths.map(width => ({width})),
    stickyRowsCount: 1, stickyColumnsCount: 3, autoFilter: { from: {row: 1, column: 1}, to: {row: data.length + 1, column: headings.length} } };
}

export async function exportSubmissions(rows: ReviewRow[], language: Language = 'ja') {
  const en = language === 'en';
  const verdict = certificateText[language];
  const summary = rows.map(row => {
    const c = row.certificate;
    return [row.no, c?.studentId ?? '', c?.name ?? '', en ? (row.error ? 'Unreadable' : row.checks.length ? 'Review' : 'Read')
      : row.error ? '読取不可' : row.checks.length ? '要確認' : '読取済み',
      c?.score ?? '', c?.correct ?? '', c?.total ?? '', c?.pass ?? '', c?.date ?? '',
      c ? formatDuration(c.duration, language) : '', c?.duration ?? '', c?.scope ?? '', c?.language ?? '', c?.code ?? '',
      c?.id ?? '', row.duplicateId, row.duplicateOrder, row.duplicateAnswers, row.checks.join(en ? ' / ' : '／'), row.file];
  });
  const detail = rows.flatMap(({no, certificate: c}) => c ? c.answers.map((a, i) =>
    [no, c.studentId, c.name, i + 1, a.question, a.selected, a.answer, a.correct ? verdict.correct : verdict.incorrect, c.id]) : []);
  const sheets = [sheet(en ? 'Submissions' : '提出一覧',
    en ? ['No.', 'Student ID', 'Name', 'Status', 'Score (%)', 'Correct', 'Questions', 'Pass mark (%)', 'Completed', 'Duration',
      'Seconds', 'Test scope', 'Answer language', 'Assignment code', 'Certificate ID', 'Same ID (No.)', 'Same order (No.)',
      'Same answers (No.)', 'Review notes', 'File name']
    : ['No.', '学籍番号', '氏名', '読取結果', '得点 (%)', '正答数', '問題数', '基準 (%)', '完了日時', '所要時間', '秒数',
      '出題範囲', '選択肢', '課題コード', '証明書ID', 'ID重複先 No.', '出題順一致先 No.', '解答一致先 No.', '確認事項', 'ファイル名'],
    [8, 19, 22, 15, 12, 12, 15, 18, 28, 15, 12, 46, 30, 38, 38, 20, 22, 22, 55, 54], summary)];
  if (detail.length) {
    sheets.push(sheet(en ? 'Answers' : '解答明細',
      en ? ['Submission No.', 'Student ID', 'Name', 'No.', 'Question / plate', 'Student answer', 'Correct answer', 'Result', 'Certificate ID']
      : ['提出 No.', '学籍番号', '氏名', '問', '設問・図版', '受験者の解答', '正答', '判定', '証明書ID'],
      [19, 19, 22, 8, 54, 62, 62, 12, 38], detail));
  }
  await writeXlsxFile(sheets, { worker: false }).toFile(en ? 'AnatoDrill_Submissions.xlsx' : 'AnatoDrill_提出一覧.xlsx');
}
