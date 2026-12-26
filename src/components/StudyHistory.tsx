import { useMemo, useState } from 'react';
import type { LearningData, Term, TestSet } from '../types/anatodrill';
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

export function StudyHistory({ data, terms, testSets, bank, today, onBackup }: StudyHistoryProps) {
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
          <h2>学習記録</h2>
        </div>
        <button type="button" className="secondary-button" onClick={onBackup}>
          バックアップ・端末移行へ
        </button>
      </section>

      <StudyCharts data={data} bank={bank} today={today} />

      <details className="study-card study-details">
        <summary>累計・言語別の学習記録</summary>
        <section className="stat-grid" aria-label="保存済み学習データ">
          <article className="stat-card">
            <span>解答済み用語</span>
            <strong>
              {summary.answered}語
            </strong>
          </article>
          <article className="stat-card">
            <span>正答</span>
            <strong>{summary.correct}</strong>
          </article>
          <article className="stat-card attention">
            <span>誤答</span>
            <strong>{summary.wrong}</strong>
          </article>
          <article className="stat-card">
            <span>テスト履歴</span>
            <strong>{data.attempts.length}</strong>
          </article>
        </section>

        <section className="study-languages">
          <h3>言語別の習熟状況</h3>
          <dl className="compact-list">
            {languageSummaries.map(({ option, summary: languageSummary, textSummary, imageSummary }) => (
              <div key={option.value}>
                <dt>{option.label}</dt>
                <dd>
                  全体: 解答済み {languageSummary.answered} / 習熟 {languageSummary.mastered} / 復習期限 {languageSummary.due}
                  <br />
                  旧・文章問題: 解答済み {textSummary.answered} / 習熟 {textSummary.mastered} / 復習期限 {textSummary.due}
                  <br />
                  画像: 解答済み {imageSummary.answered} / 習熟 {imageSummary.mastered} / 復習期限 {imageSummary.due}
                </dd>
              </div>
            ))}
          </dl>
          <p className="muted">過去の文章問題の記録も全体集計とバックアップに残ります。グラフの対象は10問Challenge・ドリル・今日の復習・授業用テストの図版問題です。</p>
        </section>
      </details>

      <section className="study-card study-tests">
        <h3>授業用テストの履歴・書き出し</h3>
        {data.attempts.length === 0 ? (
          <p className="muted">テスト履歴はまだありません。</p>
        ) : (
          <div className="attempt-list">
            {data.attempts.slice(0, 8).map((attempt) => {
              const currentTestSet = testSetsById.get(attempt.testSetId);
              return (
                <article className="attempt-item" key={attempt.id}>
                  <div>
                    <strong>{attempt.score}%</strong>
                    <span>{attempt.passed ? '合格' : '未合格'}</span>
                  </div>
                  <dl className="attempt-detail-list">
                    <div>
                      <dt>dateTime</dt>
                      <dd>{formatDateTime(attempt.completedAt)}</dd>
                    </div>
                    <div>
                      <dt>name</dt>
                      <dd>{attempt.name}</dd>
                    </div>
                    <div>
                      <dt>studentId</dt>
                      <dd>{attempt.studentId || 'なし'}</dd>
                    </div>
                    <div>
                      <dt>出題範囲</dt>
                      <dd>{attempt.testSetTitleJa}</dd>
                    </div>
                    {attempt.testSetId.startsWith('A1-') && (
                      <div><dt>課題コード</dt><dd>{attempt.testSetId}</dd></div>
                    )}
                    <div>
                      <dt>choiceLanguage</dt>
                      <dd>{choiceLanguageModeLabel(attempt.choiceLanguageMode)}</dd>
                    </div>
                    <div>
                      <dt>scorePercentage</dt>
                      <dd>{attempt.score}%</dd>
                    </div>
                    <div>
                      <dt>pass/fail</dt>
                      <dd>{attempt.passed ? '合格' : '未合格'}</dd>
                    </div>
                    <div>
                      <dt>certificateId</dt>
                      <dd>{attempt.certificateId}</dd>
                    </div>
                  </dl>
                  {currentTestSet && currentTestSet.version !== attempt.testSetVersion ? (
                    <small>Version {attempt.testSetVersion} / 現行版と異なります</small>
                  ) : (
                    <small>Version {attempt.testSetVersion}</small>
                  )}
                  {attempt.passed && <small>{attempt.answers
                    ? `解答記録付き（${attempt.total}問）`
                    : '個別の解答記録がないため、合格証のみ再発行できます。'}</small>}
                  {pdfErrorId === attempt.id && <p className="error-text" role="alert">合格証を作成できませんでした。通信状況を確認し、もう一度お試しください。</p>}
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
                        {generatingPdfAttemptId === attempt.id ? 'PDF生成中' : '合格証PDFを再発行'}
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
