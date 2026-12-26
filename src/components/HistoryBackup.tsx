import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { LearningData, Term, TestSet } from '../types/anatodrill';
import { buildBackup, parseBackupFile } from '../lib/storage';
import { dateKey, formatDateTime } from '../lib/dates';
import { progressSummary } from '../lib/progress';
import { buildTestSetMap } from '../lib/testSets';
import { generateCertificatePdf } from '../lib/pdf';
import { buildCertificatePayload, downloadTestResultCsv, downloadTestResultJson } from '../lib/testResults';
import { CHOICE_LANGUAGE_OPTIONS, choiceLanguageModeLabel } from '../lib/choiceLanguage';
import { StudyCharts } from './StudyCharts';

interface HistoryBackupProps {
  today: Date;
  showBackup: boolean;
  bank: ReadonlyMap<string, Term>;
  data: LearningData;
  terms: Term[];
  testSets: TestSet[];
  onImportData: (data: LearningData) => void;
}

export function HistoryBackup({ data, terms, testSets, onImportData, bank, today, showBackup }: HistoryBackupProps) {
  const pageTitle = useRef<HTMLHeadingElement>(null);
  const backupRef = useRef<HTMLElement>(null);
  const goToBackup = () => {
    backupRef.current?.focus({ preventScroll: true });
    backupRef.current?.scrollIntoView({ block: 'center' });
  };
  useEffect(() => {
    if (showBackup) goToBackup();
  }, [showBackup]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [generatingPdfAttemptId, setGeneratingPdfAttemptId] = useState<string | null>(null);
  const [pdfErrorId, setPdfErrorId] = useState<string | null>(null);
  const knownTermIds = useMemo(() => new Set(terms.map((term) => term.id)), [terms]);
  const testSetsById = useMemo(() => buildTestSetMap(testSets), [testSets]);
  const summary = progressSummary(terms, data);
  const languageSummaries = CHOICE_LANGUAGE_OPTIONS.map((option) => ({
    option,
    summary: progressSummary(terms, data, option.value),
    textSummary: progressSummary(terms, data, option.value, 'text'),
    imageSummary: progressSummary(terms, data, option.value, 'image'),
  }));

  const exportBackup = () => {
    const backup = buildBackup(data);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `anatodrill-backup-${dateKey(new Date())}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus('バックアップを書き出しました。');
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const imported = parseBackupFile(parsed, knownTermIds);
      if (!imported) {
        setStatus('インポートできません。JSON形式または用語IDが正しいか確認してください。');
        return;
      }

      onImportData(imported);
      setStatus('バックアップから学習履歴を復元しました。');
    } catch {
      setStatus('インポートできません。JSONファイルを確認してください。');
    } finally {
      event.target.value = '';
    }
  };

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
          <h2 ref={pageTitle} tabIndex={-1}>学習記録</h2>
        </div>
        <button type="button" className="secondary-button" onClick={goToBackup}>
          バックアップ・端末移行 ↓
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

      <section className="study-card transfer" ref={backupRef} tabIndex={-1} aria-label="バックアップ・端末移行">
        <div className="study-top">
          <h3>バックアップ・端末移行</h3>
          <button type="button" className="back-to-study" onClick={() => {
            pageTitle.current?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
          }}>学習記録に戻る ↑</button>
        </div>
        <p>学習記録はこのブラウザに保存されます。別の端末やブラウザには次の手順で移せます。</p>
        <div className="transfer-steps">
          <div>
            <h4>① 今の端末で保存</h4>
            <p>学習記録とテスト履歴を書き出し、ファイルを新しい端末に移します。</p>
            <button type="button" className="primary-button" onClick={exportBackup}>JSONを書き出す</button>
          </div>
          <div>
            <h4>② 新しい端末で復元</h4>
            <p>保存したファイルを選ぶと、このブラウザの学習記録が置き換わります。</p>
            <button type="button" className="secondary-button" onClick={() => fileInputRef.current?.click()}>JSONを読み込む</button>
          </div>
        </div>
        <input ref={fileInputRef} hidden type="file" accept="application/json,.json" onChange={importBackup} />
        {status && <p className="status-line" role="status">{status}</p>}
        <p className="study-note">日別のグラフも引き継げます。週間ランキングの参加設定と完走記録は対象外です。テスト履歴には氏名や学籍番号が含まれる場合があります。</p>
      </section>
    </main>
  );
}
