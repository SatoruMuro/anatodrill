import type { ViewKey } from '../types/anatodrill';

type Item = { key: ViewKey; label: readonly [string, string] };

export const challenge = { key: 'challenge', label: ['10問Challengeを開始', 'Start the challenge'] } as const;
export const review = { key: 'review', label: ['今日の復習', 'Today’s review'] } as const;

// Shared by the home cards and the navigation in both languages.
export const practice = [
  { key: 'drill', label: ['カスタムドリル', 'Custom drills'], note: ['問題数や範囲を選ぶ', 'Choose your topics and question count'] },
  { key: 'plates', label: ['図版で学ぶ', 'Study plates'], note: ['番号から構造を確認', 'Explore labeled illustrations'] },
  { key: 'test', label: ['授業用テスト', 'Class test'], note: ['30問・合格証PDF', '30 questions and a PDF certificate'] },
  { key: 'history', label: ['学習記録', 'History'], note: ['学習量と成長を確認', 'Track your progress'] },
  { key: 'backup', label: ['バックアップ', 'Backup'], note: ['端末の移行・復元', 'Transfer or restore your progress'] },
] as const;

export const tabs: Item[] = [
  { key: 'home', label: ['ホーム', 'Home'] }, challenge, review, ...practice,
];
export const editorTabs: Item[] = [...tabs, { key: 'label_editor', label: ['ラベル作成', 'Label editor'] }];

export function hasEnglishContent(view: ViewKey) {
  return view === 'home' || view === 'challenge' || view === 'drill' || view === 'review' ||
    view === 'plates' || view === 'questions' || view === 'history' || view === 'backup' ||
    view === 'test' || view === 'teacher';
}

export function pageTitle(view: ViewKey) {
  if (view === 'home') return 'AnatoDrill | Anatomy practice';
  if (view === 'challenge') return 'AnatoDrill | 10-Question Anatomy Challenge';
  const label = editorTabs.find(item => item.key === view)?.label[1] ??
    ({ questions: 'Question list', teacher: 'Teacher tools', credits: 'Image credits' } as Partial<Record<ViewKey, string>>)[view];
  return label ? 'AnatoDrill | ' + label : 'AnatoDrill';
}
