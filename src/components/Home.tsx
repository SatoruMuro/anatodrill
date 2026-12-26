import { useLanguage } from '../lib/language';
import { challenge, review, practice, hasEnglishContent } from '../lib/learningMenu';
import type { LearningData, Question, Term, ViewKey } from '../types/anatodrill';
import { APP_VERSION } from '../lib/constants';
import { studySummary } from '../lib/studyHistory';
import { formatDateTime } from '../lib/dates';
import { assetUrl } from '../lib/questions';
import { Weekly } from './Weekly';
import './featured-review.css';

import type { ChallengeLevel } from '../lib/levels';
import { LevelPicker } from './LevelPicker';

interface HomeProps {
  level: ChallengeLevel;
  onLevelChange: (value: ChallengeLevel) => void;
  bank: ReadonlyMap<string, Term>;
  questions: Question[];
  data: LearningData;
  reviewCount: number;
  onNavigate: (view: ViewKey) => void;
}

const icons = {
  drill: 'M4 5h16v14H4z M8 9h8M8 13h4',
  plates: 'M3 4h18v16H3z M3 17l6-7 5 6 3-3 4 4 M16 8h.4',
  review:'M3 11a9 9 0 1 1 2 7M3 5v6h6 M12 7v6l4 2',
  test: 'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 14l3 3 5-6',
  history: 'M3 3v17h18 M6 15l5-5 3 3 6-8',
  backup: 'M12 3v12m-5-5 5 5 5-5 M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
};
export function Home({level, onLevelChange, bank, questions, data, reviewCount, onNavigate}: HomeProps) {
  const { en, t } = useLanguage();
  const summary = studySummary(data, bank);
  const latest = data.attempts[0];
  return (
    <main className="page-shell home">
      <div className="home-grid">
        <section className="cover">
          <div className="cover-plate" aria-hidden="true">
            <img src={assetUrl('/images/gray/clean/gray491_az_plate.png')} alt=""/>
          </div>
          <p className="cover-label">AnatoDrill</p>
          <h2 aria-label={t('解剖学用語10問Challenge', '10-Question Anatomy Challenge')}>
            {en ? <><em>10</em>-Question<br/><span>Challenge</span></> : <>解剖学用語<br/><em>10</em>問<span>Challenge</span></>}
          </h2>
          <p className="cover-copy">{t('解剖図からランダムに10問。', '10 random questions with illustrations.')}</p>
          <LevelPicker single value={level} onChange={onLevelChange} />
          <button className="primary-button challenge-button" type="button" onClick={() => onNavigate(challenge.key)}>
            {t(...challenge.label)}
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg>
          </button>
        </section>
        <Weekly key={level} level={level} />
        <section className="learn-menu">
          <h2>{t('自分のペースで学ぶ', 'Study at your own pace')}</h2>
          <div className="learn-buttons">
            <button className="featured-review" type="button" onClick={() => onNavigate(review.key)}>
              <svg width="28" height="28" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true"><path d={icons.review}/></svg>
              <span className="featured-review-copy">
                <strong>{t(...review.label)} <span className="featured-review-count">{t(reviewCount + '問', reviewCount + ' due')}</span></strong>
                <small>{t('忘れかけた頃に、もう一度', 'Review terms at spaced intervals.')}</small>
              </span>
              <svg className="featured-review-arrow" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
            </button>
            {practice.map(({ key, label, note }) => (
            <button key={key} className={`menu-${key}`} type="button" onClick={() => onNavigate(key)}>
              <svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={icons[key]}/></svg>
              <span>{t(label[0], label[1])}<small>{t(note[0], note[1])}{en && !hasEnglishContent(key) && ' (JA)'}</small></span>
            </button>
          ))}</div>
        </section>
        <section className="home-progress">
          <h2>{t('学習状況', 'Your progress')}</h2>
          <div><span>{t('学習した用語', 'Terms studied')}</span><b>{summary.answered.toLocaleString(en ? 'en' : 'ja-JP')}{!en && ' 語'}</b></div>
          <div><span>{t('習熟済み', 'Terms mastered')}</span><b>{summary.mastered.toLocaleString(en ? 'en' : 'ja-JP')}{!en && ' 語'}</b></div>
          {latest && <div><span>{t('前回のテスト', 'Last test')}<small>{en ? new Date(latest.completedAt).toLocaleString('en') : formatDateTime(latest.completedAt)}</small></span><b>{latest.score}%</b></div>}
          <p>{t('学習履歴はこのブラウザに保存されます。', 'Your progress is saved in this browser.')}</p>
        </section>
      </div>
      <footer className="home-meta">
        <span>{en ? `${new Set(questions.map(q => q.imageId)).size} illustrations · ${questions.length.toLocaleString('en')} questions` :
          <>図版 {new Set(questions.map(q => q.imageId)).size}枚　全{questions.length.toLocaleString('ja-JP')}問</>}</span>
        <a className="question-list-link" href={en ? '?view=questions&lang=en' : '?view=questions'} onClick={event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onNavigate('questions');
        }}>{t('問題一覧', 'Question list (JA)')}</a>
        <a className="teacher-link" href={en ? '?teacher=1&lang=en' : '?teacher=1'}>{t('教員用ツール', 'Teacher tools (JA)')}</a>
        <button type="button" onClick={()=>onNavigate('credits')}>{t('画像クレジット', 'Image credits (JA)')}</button>
        <span>v{APP_VERSION}</span>
      </footer>
    </main>
  );
}
