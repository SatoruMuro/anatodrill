import type { ViewKey } from '../types/anatodrill';

type Item = { key: ViewKey; label: readonly [string, string] };

export const challenge = { key: 'challenge', label: ['10問Challengeを開始', 'Start the challenge'] } as const;
export const review = { key: 'review', label: ['今日の復習', 'Today’s review'] } as const;

// Shared by the home cards and the navigation in both languages.
export const practice = [
  { key: 'drill', label: ['テーマ別に解く', 'Custom drills'], note: ['レベル・部位・言語を選ぶ', 'Choose a topic'] },
  { key: 'plates', label: ['図版で学ぶ', 'Study plates'], note: ['番号から構造を確認', 'Identify labels'] },
  { key: 'weak', label: ['苦手10問', 'Weak spots'], note: ['苦手な用語を集中的に練習', 'Focus on difficult terms'] },
  { key: 'test', label: ['授業用テスト', 'Class test'], note: ['30問・合格証PDF', '30 questions and PDF'] },
  { key: 'history', label: ['学習記録', 'History'], note: ['学習量と成長を確認', 'Track your progress'] },
  { key: 'backup', label: ['バックアップ', 'Backup'], note: ['端末の移行・復元', 'Transfer or restore'] },
] as const;

export const tabs: Item[] = [
  { key: 'home', label: ['ホーム', 'Home'] }, challenge, review, ...practice,
];
export const editorTabs: Item[] = [...tabs, { key: 'label_editor', label: ['ラベル作成', 'Label editor'] }];
