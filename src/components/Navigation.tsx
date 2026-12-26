import { useLayoutEffect, useRef } from 'react';
import { tabs, editorTabs } from '../lib/learningMenu';
import { useChallengeLanguage, type Language } from '../lib/challengeLanguage';
import type { ViewKey } from '../types/anatodrill';

interface NavigationProps {
  onLanguage?: (value: Language) => void;
  current: ViewKey;
  onNavigate: (view: ViewKey) => void;
  isDevMode?: boolean;
}

export function Navigation({ onLanguage, current, onNavigate, isDevMode = false }: NavigationProps) {
  const { language, en, t } = useChallengeLanguage();
  const visibleItems = isDevMode ? editorTabs : tabs;
  const menu = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = menu.current;
    if (!nav) return;
    const reveal = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active || current === 'home') {
        nav.scrollLeft = 0;
        return;
      }
      const pinned = nav.firstElementChild?.clientWidth ?? 0;
      const tab = active.getBoundingClientRect();
      const row = nav.getBoundingClientRect();
      if (tab.left < row.left + pinned || tab.right > row.right) {
        nav.scrollLeft += tab.left + tab.width / 2 - row.left - (row.width + pinned) / 2;
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [current, language]);

  return (
    <header className={onLanguage ? "app-header with-language" : "app-header"}>
      <div className="brand-block">
        <img className="brand-mark" src={`${import.meta.env.BASE_URL}anatodrill.svg`} alt="" />
        <div>
          <p className="eyebrow">Anatomy Terminology</p>
          <h1>AnatoDrill</h1>
        </div>
      </div>

      <nav ref={menu} className="main-nav" aria-label={t('メインナビゲーション', 'Main navigation')}>
        {visibleItems.map((item) => (
          <button
            className={item.key === current ? 'nav-button active' : 'nav-button'}
            key={item.key}
            aria-current={item.key === current ? 'page' : undefined}
            title={en && item.key !== 'home' && item.key !== 'challenge' ? 'Available in Japanese' : undefined}
            type="button"
            onClick={() => onNavigate(item.key)}
          >
            {t(...item.label)}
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
