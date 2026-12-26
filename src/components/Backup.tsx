import { useRef, useState, type ChangeEvent } from 'react';
import type { LearningData } from '../types/anatodrill';
import { buildBackup, parseBackupFile } from '../lib/storage';
import { dateKey } from '../lib/dates';
import './study-charts.css';

interface BackupProps {
  data: LearningData;
  knownTermIds: Set<string>;
  onImportData: (data: LearningData) => void;
  onHistory: () => void;
}

export function Backup({ data, knownTermIds, onImportData, onHistory }: BackupProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);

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

  return (
    <main className="page-shell narrow study-history">
      <section className="mode-heading study-heading">
        <div>
          <p className="eyebrow">Backup &amp; restore</p>
          <h2>バックアップ</h2>
        </div>
        <button type="button" className="secondary-button" onClick={onHistory}>学習記録を見る</button>
      </section>
      <section className="study-card transfer" aria-label="端末移行">
        <h3>別の端末に学習記録を移す</h3>
        <p>学習記録はこのブラウザに保存されています。機種変更やブラウザの変更時には、次の手順で引き継げます。</p>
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
