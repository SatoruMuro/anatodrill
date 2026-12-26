import { useMemo, useState } from 'react';
import type { LearningData, Term, TestAttempt, TestSet } from '../types/anatodrill';
import { assignmentTitle, parseAssignment } from '../lib/assignment';
import { englishLevels, questionCount, useLanguage } from '../lib/language';
import { difficulties } from '../lib/levels';
import { formatDateTime } from '../lib/dates';
import { progressSummary } from '../lib/progress';
import { buildTestSetMap } from '../lib/testSets';
import { generateCertificatePdf } from '../lib/pdf';
import { buildCertificatePayload, downloadTestResultCsv, downloadTestResultJson } from '../lib/testResults';
import { CHOICE_LANGUAGE_OPTIONS, choiceLanguageModeLabel } from '../lib/choiceLanguage';
import { StudyCharts } from './StudyCharts';

interface StudyHistoryProps {
  today: Date;
  bank: ReadonlyMap<string, Term>;
  data: LearningData;
  terms: Term[];
  testSets: TestSet[];
  onBackup: () => void;
}

// Translate the display only. Keep the submitted title intact for reissues and exports.
function englishTestTitle(attempt: TestAttempt, set?: TestSet) {
  const id = attempt.testSetId;
  if (id === 'all_range') return 'All levels';
  if (id.startsWith('levels-')) {
    const selected = id.split('-').slice(1);
    const names = difficulties.filter(d => selected.includes(d)).map(d => englishLevels[d]);
    if (names.length && names.length === selected.length) return names.join(', ');
  }
  const assignment = parseAssignment(id);
  if (assignment) return assignmentTitle(assignment, 'en');
  return set?.titleEn || attempt.testSetTitleJa;
}

export function StudyHistory({ data, terms, testSets, bank, today, onBackup }: StudyHistoryProps) {
  const { language, en, t } = useLanguage();
  const [generatingPdfAttemptId, setGeneratingPdfAttemptId] = useState<string | null>(null);
  const [pdfErrorId, setPdfErrorId] = useState<string | null>(null);
  const testSetsById = useMemo(() => buildTestSetMap(testSets), [testSets]);
  const summary = progressSummary(terms, data);
  const languageSummaries = CHOICE_LANGUAGE_OPTIONS.map((option) => ({
    option,
    summary: progressSummary(terms, data, option.value),
    textSummary: progressSummary(terms, data, option.value, 'text'),
    imageSummary: progressSummary(terms, data, option.value, 'image'),
  }));

  const downloadAttemptPdf = async (attemptId: string) => {
    const attempt = data.attempts.find((item) => item.id === attemptId);
    if (!attempt?.passed) {
      return;
    }

    setPdfErrorId(null);
    setGeneratingPdfAttemptId(attempt.id);
    try {
      await generateCertificatePdf(buildCertificatePayload(attempt));
    } catch (error) {
      setPdfErrorId(attempt.id);
      console.warn('AnatoDrill PDF: certificate generation failed from history.', error);
    } finally {
      setGeneratingPdfAttemptId(null);
    }
  };

  return (
    <main className="page-shell study-history">
      <section className="mode-heading study-heading">
        <div>
          <p className="eyebrow">Study progress</p>
          <h2>{t('学習記録', 'History')}</h2>
        </div>
        <button type="button" className="secondary-button" onClick={onBackup}>
          {t('バックアップ・端末移行へ', 'Backup & transfer')}
        </button>
      </section>

      <StudyCharts data={data} bank={bank} today={today} />

      <details className="study-card study-details">
        <summary>{t('累計・言語別の学習記録', 'Totals and progress by answer language')}</summary>
        <section className="stat-grid" aria-label={t('保存済み学習データ', 'Saved study totals')}>
          <article className="stat-card">
            <span>{t('解答済み用語', 'Terms studied')}</span>
            <strong>{summary.answered}{!en && '語'}</strong>
          </article>
          <article className="stat-card">
            <span>{t('正答', 'Correct answers')}</span>
            <strong>{summary.correct}</strong>
          </article>
          <article className="stat-card attention">
            <span>{t('誤答', 'Incorrect answers')}</span>
            <strong>{summary.wrong}</strong>
          </article>
          <article className="stat-card">
            <span>{t('テスト履歴', 'Tests taken')}</span>
            <strong>{data.attempts.length}</strong>
          </article>
        </section>

        <section className="study-languages">
          <h3>{t('言語別の習熟状況', 'Progress by answer language')}</h3>
          <div className="language-tables">
            {languageSummaries.map(({ option, summary: overall, textSummary, imageSummary }) => (
              <table key={option.value}>
                <caption>{t(option.label, option.englishLabel)}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('対象', 'Type')}</th>
                    <th scope="col">{t('解答済み', 'Studied')}</th>
                    <th scope="col">{t('習熟', 'Mastered')}</th>
                    <th scope="col">{t('復習期限', 'Due')}</th>
                  </tr>
                </thead>
                <tbody>
                  {([
                    [t('全体', 'All'), overall],
                    [t('画像', 'Images'), imageSummary],
                    [t('旧・文章問題', 'Legacy text'), textSummary],
                  ] as const).map(([label, counts]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      <td>{counts.answered}</td><td>{counts.mastered}</td><td>{counts.due}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          <p className="study-note">{t('過去の文章問題の記録も全体集計とバックアップに残ります。グラフの対象は10問Challenge・ドリル・今日の復習・授業用テストの図版問題です。',
            'Totals and backups include older text questions. Charts cover illustrated questions from the challenge, custom drills, reviews and class tests.')}</p>
        </section>
      </details>

      <section className="study-card study-tests">
        <h3>{t('授業用テストの履歴・書き出し', 'Class test history and downloads')}</h3>
        {data.attempts.length === 0 ? (
          <p className="muted">{t('テスト履歴はまだありません。', 'No class tests recorded yet.')}</p>
        ) : (
          <div className="attempt-list">
            {en && <p className="study-note">Certificates are issued in Japanese. Downloads keep the original test details.</p>}
            {data.attempts.slice(0, 8).map((attempt) => {
              const currentTestSet = testSetsById.get(attempt.testSetId);
              const outcome = attempt.passed ? t('合格', 'Passed') : t('未合格', 'Not passed');
              return (
                <article className="attempt-item" key={attempt.id}>
                  <div>
                    <strong>{attempt.score}%</strong>
                    <span>{outcome}</span>
                  </div>
                  <dl className="attempt-detail-list">
                    <div>
                      <dt>{t('dateTime', 'Completed')}</dt>
                      <dd>{formatDateTime(attempt.completedAt, language)}</dd>
                    </div>
                    <div>
                      <dt>{t('name', 'Name')}</dt>
                      <dd>{attempt.name}</dd>
                    </div>
                    <div>
                      <dt>{t('studentId', 'Student ID')}</dt>
                      <dd>{attempt.studentId || t('なし', 'None')}</dd>
                    </div>
                    <div>
                      <dt>{t('出題範囲', 'Test scope')}</dt>
                      <dd>{en ? englishTestTitle(attempt, currentTestSet) : attempt.testSetTitleJa}</dd>
                    </div>
                    {attempt.testSetId.startsWith('A1-') && (
                      <div><dt>{t('課題コード', 'Assignment code')}</dt><dd>{attempt.testSetId}</dd></div>
                    )}
                    <div>
                      <dt>{t('choiceLanguage', 'Answer language')}</dt>
                      <dd>{choiceLanguageModeLabel(attempt.choiceLanguageMode, language)}</dd>
                    </div>
                    <div>
                      <dt>{t('scorePercentage', 'Score')}</dt>
                      <dd>{attempt.score}%</dd>
                    </div>
                    <div>
                      <dt>{t('pass/fail', 'Result')}</dt>
                      <dd>{outcome}</dd>
                    </div>
                    <div>
                      <dt>{t('certificateId', 'Certificate ID')}</dt>
                      <dd>{attempt.certificateId}</dd>
                    </div>
                  </dl>
                  <small>
                    Version {attempt.testSetVersion}
                    {currentTestSet && currentTestSet.version !== attempt.testSetVersion &&
                      t(' / 現行版と異なります', ' · Different from the current version')}
                  </small>
                  {attempt.passed && <small>{attempt.answers
                    ? t(`解答記録付き（${attempt.total}問）`, `Includes the answer sheet for ${questionCount(attempt.total)}.`)
                    : t('個別の解答記録がないため、合格証のみ再発行できます。', 'Only the certificate can be reissued. Individual answers were not saved.')}</small>}
                  {pdfErrorId === attempt.id && <p className="error-text" role="alert">{t('合格証を作成できませんでした。通信状況を確認し、もう一度お試しください。', 'Could not create the certificate. Check your connection and try again.')}</p>}
                  <div className="attempt-actions">
                    <button type="button" className="secondary-button" onClick={() => downloadTestResultJson(attempt)}>
                      JSON
                    </button>
                    <button type="button" className="secondary-button" onClick={() => downloadTestResultCsv(attempt)}>
                      CSV
                    </button>
                    {attempt.passed ? (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={generatingPdfAttemptId !== null}
                        onClick={() => downloadAttemptPdf(attempt.id)}
                      >
                        {generatingPdfAttemptId === attempt.id ? t('PDF生成中', 'Creating PDF…') : t('合格証PDFを再発行', 'Reissue certificate PDF')}
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
