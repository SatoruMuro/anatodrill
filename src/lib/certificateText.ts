// These labels are part of the printed format. The collector reads them from the PDF.
export const certificateText = {
  ja: {
    title: '合格証', continued: '合格証（続き）', sheet: '解答記録', id: '証明書ID',
    passed: '合格', correct: '正解', incorrect: '不正解', noId: 'なし',
    fields: {
      name: '氏名', studentId: '学籍番号', test: 'テスト', language: '選択肢の言語',
      completed: '完了日時', duration: '所要時間', assignment: '課題コード・版',
      testId: '出題範囲ID・版', app: 'アプリの版', answers: '解答記録',
    },
  },
  en: {
    title: 'Certificate of Achievement', continued: 'Certificate of Achievement (continued)',
    sheet: 'Answer sheet', id: 'Certificate ID',
    passed: 'Passed', correct: 'Correct', incorrect: 'Incorrect', noId: '—',
    fields: {
      name: 'Name', studentId: 'Student ID', test: 'Test', language: 'Answer language',
      completed: 'Completed', duration: 'Duration', assignment: 'Assignment / version',
      testId: 'Test ID / version', app: 'App version', answers: 'Answer sheet',
    },
  },
};
