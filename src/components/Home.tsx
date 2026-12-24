import type { DrillPreset, LearningData, Question, Term, ViewKey } from '../types/anatodrill';
import { APP_VERSION } from '../lib/constants';
import { progressSummary } from '../lib/progress';
import { formatDateTime } from '../lib/dates';
import { assetUrl } from '../lib/questions';
import { Weekly } from './Weekly';

import type { ChallengeLevel } from '../lib/levels';
import { LevelPicker } from './LevelPicker';

interface HomeProps {
  level: ChallengeLevel;
  onLevelChange: (value: ChallengeLevel) => void;
  terms: Term[];
  questions: Question[];
  data: LearningData;
  onNavigate: (view: ViewKey) => void;
  onStartChallenge: () => void;
  onStartDrill: (preset: DrillPreset) => void;
}

const icons = {
  quiz: 'M4 5h16v14H4z M8 9h8M8 13h4',
  plate: 'M3 4h18v16H3z M3 17l6-7 5 6 3-3 4 4 M16 8h.4',
  weak: 'M4 20V9m6 11V4m6 16v-7m5 7H2',
  review:'M3 11a9 9 0 1 1 2 7M3 5v6h6 M12 7v6l4 2',
  test: 'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 14l3 3 5-6',
  history: 'M3 3v17h18 M6 15l5-5 3 3 6-8',
};
export function Home({level, onLevelChange, terms, questions, data, onNavigate, onStartChallenge, onStartDrill}: HomeProps) {
  const summary = progressSummary(terms, data, undefined, 'image');
  const latest = data.attempts[0];
  const actions = [
    ['quiz','テーマ別に解く','レベル・部位・言語を選ぶ',()=>onNavigate('drill')],
    ['plate','図版で学ぶ','番号から構造を確認',()=>onNavigate('plates')],
    ['weak','苦手10問',summary.weak ? '苦手項目 '+summary.weak+'件' : '間違えた問題を優先',()=>onStartDrill('weak10')],
    ['review','今日の復習',summary.due ? '復習の対象 '+summary.due+'件' : '今は復習なし',()=>onNavigate('review')],
    ['test','授業用テスト','30問・合格証PDF',()=>onNavigate('test')],
    ['history','学習記録','履歴とバックアップ',()=>onNavigate('history')],
  ] as const;
  return (
    <main className="page-shell home">
      <div className="home-grid">
        <section className="cover">
          <div className="cover-plate" aria-hidden="true">
            <img src={assetUrl('/images/gray/clean/gray491_az_plate.png')} alt=""/>
          </div>
          <p className="cover-label">AnatoDrill</p>
          <h2 aria-label="解剖学用語10問Challenge">解剖学用語<br/><em>10</em>問<span>Challenge</span></h2>
          <p className="cover-copy">解剖図からランダムに10問。</p>
          <LevelPicker single value={level} onChange={onLevelChange} />
          <button className="primary-button challenge-button" type="button" onClick={onStartChallenge}>
            10問Challengeを開始
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg>
          </button>
        </section>
        <Weekly key={level} level={level} />
        <section className="learn-menu">
          <h2>自分のペースで学ぶ</h2>
          <div className="learn-buttons">{actions.map(([icon,title,note,click])=>(
            <button key={icon} type="button" onClick={click}>
              <svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={icons[icon]}/></svg>
              <span>{title}<small>{note}</small></span>
            </button>
          ))}</div>
        </section>
        <section className="home-progress">
          <h2>学習状況</h2>
          <div><span>学習した用語</span><b>{summary.answered.toLocaleString('ja-JP')} 語</b></div>
          <div><span>習熟済み</span><b>{summary.mastered.toLocaleString('ja-JP')} 語</b></div>
          {latest && <div><span>前回のテスト<small>{formatDateTime(latest.completedAt)}</small></span><b>{latest.score}%</b></div>}
          <p>学習履歴はこのブラウザに保存されます。</p>
        </section>
      </div>
      <footer className="home-meta">
        <span>図版 {new Set(questions.map(q => q.imageId)).size}枚　全{questions.length.toLocaleString('ja-JP')}問</span>
        <a className="teacher-link" href="?teacher=1">教員用ツール</a>
        <button type="button" onClick={()=>onNavigate('credits')}>画像クレジット</button>
        <span>v{APP_VERSION}</span>
      </footer>
    </main>
  );
}
