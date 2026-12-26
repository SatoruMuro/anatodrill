import { useState } from 'react';
import { useLanguage, type Language } from '../lib/language';
import { difficulties } from '../lib/levels';
import { recentDays, studySummary } from '../lib/studyHistory';
import type { LearningData, Term } from '../types/anatodrill';
import './study-charts.css';

type Days = ReturnType<typeof recentDays>;
const englishDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
function shortDate(date: Date, language: Language) {
  return language === 'en' ? englishDate.format(date) : (date.getMonth() + 1) + '/' + date.getDate();
}
const fmt = (value: number) => value.toLocaleString('en');

function scale(max: number) {
  // Two grid intervals, labelled with whole numbers even on day one.
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, max / 2))));
  return Math.max(1, Math.ceil(max / (2 * step))) * step * 2;
}

function DailyChart({ days, metric }: { days: Days; metric: 'answers' | 'mastered' }) {
  const { language, en, t } = useLanguage();
  const [cursor, setCursor] = useState(days.length - 1);
  const bars = metric === 'answers';
  const title = bars ? t('日別の解答数', 'Questions answered per day') : t('習熟済み用語の推移', 'Terms mastered over time');
  const unit = (n: number) => bars ? t('問', n === 1 ? 'question' : 'questions') : t('語', n === 1 ? 'term' : 'terms');
  const untracked = t('記録開始前', 'Before tracking');
  const values = days.map(d => d[metric]);
  const known = values.flatMap((v, index) => v === null ? [] : [{ index, value: v }]);
  const first = known[0]?.index ?? days.length;
  const total = bars ? known.reduce((n, p) => n + p.value, 0) : values[days.length - 1] ?? 0;
  const top = scale(Math.max(0, ...known.map(p => p.value)));
  const x = (index: number) => (index + 0.5) * 100 / days.length;
  const y = (value: number) => 100 - value * 100 / top;
  const selected = values[cursor];
  const label = shortDate(days[cursor].date, language) + (cursor === days.length - 1 ? t('（今日）', ' (today)') : '');
  const reading = selected === null ? untracked : fmt(selected) + (en ? ' ' : '') + unit(selected);
  const points = known.map(p => x(p.index) + ',' + y(p.value)).join(' ');

  return (
    <section className={'study-card daily-chart ' + metric} aria-label={title}>
      <div className="study-top">
        <h3>{title}</h3>
        <span>{t('直近30日', 'Last 30 days')}</span>
      </div>
      <div className="study-total">
        <strong>{fmt(total)}</strong>{unit(total)}
        <small>{bars ? t('期間合計', '30-day total') : t('現在', 'Current')}</small>
      </div>
      <div className="study-plot">
        {[top, top / 2, 0].map(tick => (
          <div className="study-gridline" key={tick} style={{top: y(tick) + '%'}}><span>{fmt(tick)}</span></div>
        ))}
        {first > 0 && <div className="before-study" style={{width: first * 100 / days.length + '%'}}>
          {first >= 15 && <span>{untracked}</span>}
        </div>}
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          {bars ? known.map(({index, value}) => value > 0 && (
            <rect key={index} x={x(index) - 1.15} y={y(value)} width="2.3" height={100 - y(value)}
              rx=".45" fill="currentColor" opacity={index === cursor ? 1 : .73} />
          )) : known.length > 1 && (
            <>
              <polygon points={x(first) + ',100 ' + points + ' ' + x(days.length - 1) + ',100'} fill="currentColor" opacity=".09" />
              <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {!bars && known.map(({index, value}) => (
          <i key={index} className="study-point" style={{left: x(index) + '%', top: y(value) + '%'}} />
        ))}
        <div className="study-guide" style={{left: x(cursor) + '%'}}>
          {selected !== null && <i className="study-point active" style={{top: y(selected) + '%'}} />}
        </div>
        <div className="study-ticks">
          {[0, 7, 14, 21, 29].map(i => <span key={i} style={{left: x(i) + '%'}}>{shortDate(days[i].date, language)}</span>)}
        </div>
        <input className="study-scrubber" type="range" min={0} max={days.length - 1} value={cursor}
          aria-label={t(title + 'の日付', 'Date for ' + title)} aria-valuetext={label + ' ' + reading}
          onChange={event => setCursor(event.target.valueAsNumber)} />
      </div>
      <div className="study-readout">
        <button type="button" aria-label={t(title + 'の前日', 'Previous day · ' + title)} disabled={cursor === 0} onClick={() => setCursor(cursor - 1)}>‹</button>
        <output aria-live="polite"><span>{label}</span> <b>{reading}</b></output>
        <button type="button" aria-label={t(title + 'の翌日', 'Next day · ' + title)} disabled={cursor === days.length - 1} onClick={() => setCursor(cursor + 1)}>›</button>
      </div>
    </section>
  );
}

interface ChartProps {
  data: LearningData;
  bank: ReadonlyMap<string, Term>;
  today: Date;
}

export function StudyCharts({ data, bank, today }: ChartProps) {
  const { language, levels, en, t } = useLanguage();
  const title = t('レベル別の達成率', 'Mastery by level');
  const days = recentDays(data.daily ?? {}, today);
  const { mastered, total, masteredIds } = studySummary(data, bank);
  const start = days.find(d => d.answers !== null);
  return (
    <div className="study-charts">
      <section className="study-card study-levels" aria-label={title}>
        <div className="study-top">
          <h3>{title}</h3>
          <span>{en ? `${fmt(mastered)} of ${fmt(total)} terms mastered` : `習熟済み ${fmt(mastered)} / ${fmt(total)}語`}</span>
        </div>
        {difficulties.map(level => {
          const terms = [...bank.values()].filter(t => t.difficulty === level);
          const total = terms.length;
          const mastered = terms.filter(t => masteredIds.has(t.id)).length;
          const percent = total ? mastered * 100 / total : 0;
          const label = Number(percent.toFixed(1)) + '%';
          return (
            <div key={level} className="study-level">
              <b>{levels[level]}</b>
              <div className="study-track" role="progressbar" aria-label={levels[level]} aria-valuemin={0}
                aria-valuemax={total} aria-valuenow={mastered} aria-valuetext={en ? `${mastered} of ${total} terms mastered (${label})` : mastered + ' / ' + total + '語'}>
                <div style={{width: percent + '%'}} />
              </div>
              <strong>{label}</strong>
              <span>{mastered} / {total}{!en && '語'}</span>
            </div>
          );
        })}
        <p className="study-note">{t('選択肢の言語を変えずに4回連続で正解すると習熟済みです。図や言語が違っても、同じ用語は1語と数えます。',
          'A term is mastered after four correct answers in a row in the same answer language. Each term counts once across all plates and languages.')}</p>
      </section>
      <DailyChart days={days} metric="answers" />
      <DailyChart days={days} metric="mastered" />
      <p className="study-note">
        {start && start !== days[0] && (en
          ? `Daily tracking started on ${shortDate(start.date, language)}. `
          : `${shortDate(start.date, language)}から日別に記録しています。 `)}
        {t('グラフをタップすると、その日の記録を確認できます。', 'Select a day on either chart to see its values.')}
      </p>
    </div>
  );
}
