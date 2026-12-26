import { useChallengeLanguage, type Language } from '../lib/challengeLanguage';
import type { ViewKey } from '../types/anatodrill';

interface NavigationProps {
  onLanguage?: (value: Language) => void;
  current: ViewKey;
  onNavigate: (view: ViewKey) => void;
  isDevMode?: boolean;
}

const items: Array<{ key: ViewKey; label: string }> = [
  { key: 'home', label: 'ホーム' },
  { key: 'drill', label: 'ドリル' },
  { key: 'review', label: '今日の復習' },
  { key: 'test', label: '授業用テスト' },
  { key: 'questions', label: '問題一覧' },
  { key: 'plates', label: '図版学習' },
  { key: 'history', label: '履歴・バックアップ' },
];

const devItems: Array<{ key: ViewKey; label: string }> = [{ key: 'label_editor', label: 'ラベル作成' }];

const englishNames: Partial<Record<ViewKey, string>> = {
  home: 'Home', drill: 'Drills', review: 'Today’s review', test: 'Class test',
  questions: 'Questions', plates: 'Plates', history: 'History',
};

export function Navigation({ onLanguage, current, onNavigate, isDevMode = false }: NavigationProps) {
  const { language, en, t } = useChallengeLanguage();
  const visibleItems = isDevMode ? [...items, ...devItems] : items;

  return (
    <header className={onLanguage ? "app-header with-language" : "app-header"}>
      <div className="brand-block">
        <img className="brand-mark" src={`${import.meta.env.BASE_URL}anatodrill.svg`} alt="" />
        <div>
          <p className="eyebrow">Anatomy Terminology</p>
          <h1>AnatoDrill</h1>
        </div>
      </div>

      <nav className="main-nav" aria-label={t('メインナビゲーション', 'Main navigation')}>
        {visibleItems.map((item) => (
          <button
            className={item.key === current ? 'nav-button active' : 'nav-button'}
            key={item.key}
            title={en && item.key !== 'home' ? 'Available in Japanese' : undefined}
            type="button"
            onClick={() => onNavigate(item.key)}
          >
            {en ? englishNames[item.key] ?? item.label : item.label}
          </button>
        ))}
      </nav>
      {onLanguage && (
        <div className="language-switch" role="group" aria-label={t('画面の言語', 'Interface language')}>
          {(['ja','en'] as const).map(code => (
            <button key={code} type="button" lang={code} aria-pressed={language === code}
              onClick={() => onLanguage(code)}>{code === 'ja' ? '日本語' : 'English'}</button>
          ))}
        </div>
      )}
    </header>
  );
}
