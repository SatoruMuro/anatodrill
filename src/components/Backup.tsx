import { useRef, useState, type ChangeEvent } from 'react';
import type { LearningData } from '../types/anatodrill';
import { buildBackup, parseBackupFile } from '../lib/storage';
import { dateKey } from '../lib/dates';
import { useLanguage } from '../lib/language';
import './study-charts.css';

interface BackupProps {
  data: LearningData;
  knownTermIds: Set<string>;
  onImportData: (data: LearningData) => void;
  onHistory: () => void;
}

const messages = {
  exported: ['バックアップを書き出しました。', 'Backup download started.'],
  restored: ['バックアップから学習履歴を復元しました。', 'Your study history has been restored.'],
  invalid: ['インポートできません。JSON形式または用語IDが正しいか確認してください。',
    'This backup has an invalid format or an unknown term ID. Your existing history is unchanged.'],
  unreadable: ['インポートできません。JSONファイルを確認してください。',
    'Could not read this file. Choose a valid JSON backup. Your existing history is unchanged.'],
} as const;

export function Backup({ data, knownTermIds, onImportData, onHistory }: BackupProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<keyof typeof messages | null>(null);

  const exportBackup = () => {
    const backup = buildBackup(data);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `anatodrill-backup-${dateKey(new Date())}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus('exported');
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const imported = parseBackupFile(parsed, knownTermIds);
      if (!imported) {
        setStatus('invalid');
        return;
      }
      onImportData(imported);
      setStatus('restored');
    } catch {
      setStatus('unreadable');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <main className="page-shell narrow study-history">
      <section className="mode-heading study-heading">
        <div>
          <p className="eyebrow">{t('Backup & restore', 'Device transfer')}</p>
          <h2>{t('バックアップ', 'Backup')}</h2>
        </div>
        <button type="button" className="secondary-button" onClick={onHistory}>{t('学習記録を見る', 'View history')}</button>
      </section>
      <section className="study-card transfer" aria-label={t('端末移行', 'Transfer your progress')}>
        <h3>{t('別の端末に学習記録を移す', 'Move your progress to another device')}</h3>
        <p>{t('学習記録はこのブラウザに保存されています。機種変更やブラウザの変更時には、次の手順で引き継げます。',
          'Your study history is saved in this browser. Follow these steps to switch devices or browsers.')}</p>
        <div className="transfer-steps">
          <div>
            <h4>{t('① 今の端末で保存', '1. Save on this device')}</h4>
            <p>{t('学習記録とテスト履歴を書き出し、ファイルを新しい端末に移します。',
              'Download your study history and test results, then transfer the file to your new device.')}</p>
            <button type="button" className="primary-button" onClick={exportBackup}>{t('JSONを書き出す', 'Download JSON backup')}</button>
          </div>
          <div>
            <h4>{t('② 新しい端末で復元', '2. Restore on the new device')}</h4>
            <p id="restore-notice">{t('保存したファイルを選ぶと、このブラウザの学習記録が置き換わります。',
              'Choosing a valid backup replaces all study history and test results in this browser.')}</p>
            <button type="button" className="secondary-button" aria-describedby="restore-notice"
              onClick={() => fileInputRef.current?.click()}>{t('JSONを読み込む', 'Restore from JSON')}</button>
          </div>
        </div>
        <input ref={fileInputRef} hidden type="file" accept="application/json,.json" onChange={importBackup} />
        {status && <p className="status-line" role="status">{t(messages[status][0], messages[status][1])}</p>}
        <p className="study-note">{t('日別のグラフも引き継げます。週間ランキングの参加設定と完走記録は対象外です。テスト履歴には氏名や学籍番号が含まれる場合があります。',
          'The backup includes daily charts. Weekly leaderboard settings and completed challenge runs are excluded. Keep the file private because test results may contain your name and student ID.')}</p>
      </section>
    </main>
  );
}
