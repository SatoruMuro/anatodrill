import { useLanguage, questionCount } from '../lib/language';
import { review } from '../lib/learningMenu';
import { useState, type FormEvent } from 'react';
import type {
  AnatomyImage,
  AnswerRecord,
  LearningData,
  SelectableChoiceLanguageMode,
  Term,
} from '../types/anatodrill';
import { CHOICE_LANGUAGE_OPTIONS, choiceLanguageModeLabel } from '../lib/choiceLanguage';
import { progressKey, type ReviewItem } from '../lib/progress';
import { QuestionCard } from './QuestionCard';
import { questionModality } from '../lib/modality';

interface ReviewModeProps {
  items: ReviewItem[];
  termsById: Map<string, Term>;
  imagesById: Map<string, AnatomyImage>;
  data: LearningData;
  onRecordAnswer: (record: AnswerRecord) => void;
}

export function ReviewMode({ items, termsById, imagesById, data, onRecordAnswer }: ReviewModeProps) {
  const { language, levels, en, t } = useLanguage();
  const [started, setStarted] = useState(false);
  const [format, setFormat] = useState<SelectableChoiceLanguageMode | 'all'>('all');
  const [queue, setQueue] = useState<ReviewItem[]>([]);
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const available = format === 'all' ? items : items.filter(item => item.choiceLanguageMode === format);
  const selected = CHOICE_LANGUAGE_OPTIONS.find(option => option.value === format);

  const startReview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!available.length) return;
    setQueue(available);
    setIndex(0);
    setCompleted(false);
    setStarted(true);
  };

  const heading = t(...review.label);
  const section = t('Today’s review', 'Spaced repetition');

  if (!started) {
    return (
      <main className="page-shell narrow">
        <section className="mode-heading">
          <div>
            <p className="eyebrow">{section}</p>
            <h2>{heading}</h2>
            <p className="muted">{t('学習済みの用語から、復習日を迎えたものを出題します。', 'Review terms you’ve studied that are due today or overdue.')}</p>
          </div>
          <span className="progress-pill">{en ? `${available.length} due` : `対象 ${available.length}問`}</span>
        </section>

        <form className="setup-form" onSubmit={startReview}>
          <label>
            {t('復習形式', 'Answer language')}
            <select
              value={format}
              onChange={(event) => setFormat(event.target.value as typeof format)}
            >
              <option value="all">{t('すべて（学習時の言語）', 'All (as studied)')}</option>
              {CHOICE_LANGUAGE_OPTIONS.map(option => {
                const count = items.filter(item => item.choiceLanguageMode === option.value).length;
                return (
                  <option key={option.value} value={option.value}>
                    {en ? `${option.englishLabel} (${count})` : `${option.label}（${count}問）`}
                  </option>
                );
              })}
            </select>
          </label>

          <section className="test-set-detail" aria-label={t('選択中の復習形式', 'Selected review format')}>
            <h3>{selected ? t(selected.label, selected.englishLabel) : t('すべての復習形式', 'All answer languages')}</h3>
            <p>{selected ? t(selected.description, selected.englishDescription) :
              t('用語ごとに、学習したときの言語で出題します。', 'Each term uses the answer language you studied it in.')}</p>
            <p>{t('同じ用語に複数の図版がある場合は、前回と違う図版を優先します。',
              'When possible, you’ll see a different illustration from the last time you answered this term.')}</p>
            {available.length ? (
              <p>{t('正解すると次の復習までの間隔が延び、間違えた用語は今日もう一度復習できます。',
                'A correct answer increases the review interval. You can try missed terms again today.')}</p>
            ) : (
              <p>{items.length ? t('この形式で復習する用語はありません。', 'No terms are due in this answer language.') :
                t('今日の復習はありません。10問Challengeやドリルで解いた用語が、復習日になるとここに並びます。',
                  'Nothing is due today. Terms from the challenge and custom drills will appear here when it’s time to review them.')}</p>
            )}
          </section>

          <button type="submit" className="primary-button" disabled={!available.length}>
            {t('復習開始', 'Start review')}
          </button>
        </form>
      </main>
    );
  }

  if (queue.length === 0 || completed) {
    return (
      <main className="page-shell">
        <section className="result-hero">
          <p className="eyebrow">{section}</p>
          <h2>{items.length ? t('今回の復習が終わりました。', 'Review session complete') : t('今日の復習は完了です。', 'Today’s review is complete')}</h2>
          <p>{en ? `You reviewed ${questionCount(queue.length)}.` : `${queue.length}問を復習しました。`}</p>
          {items.length > 0 && <p>{en
            ? `${questionCount(items.length)} still due today, including any missed terms.`
            : `今日復習できる問題があと${items.length}問あります。間違えた用語も含みます。`}</p>}
          <button type="button" className="secondary-button" onClick={() => setStarted(false)}>
            {t('復習画面に戻る', 'Back to review')}
          </button>
        </section>
      </main>
    );
  }

  const { question: current, choiceLanguageMode } = queue[index];
  const difficulty = termsById.get(current.answerTermId)?.difficulty;
  const progress = data.progress[progressKey(current.answerTermId, choiceLanguageMode, questionModality(current))];

  return (
    <main className="page-shell narrow">
      <section className="mode-heading">
        <div>
          <p className="eyebrow">{section} · {difficulty && levels[difficulty]}</p>
          <h2>{heading}</h2>
          <p className="muted">{t('選択肢', 'Answer choices')} · {choiceLanguageModeLabel(choiceLanguageMode, language)}</p>
          {progress?.wrongCount ? <p className="muted">{t('この用語の誤答数', 'Mistakes on this term')} · {progress.wrongCount}</p> : null}
        </div>
        <span className="progress-pill">
          {index + 1} / {queue.length}
        </span>
      </section>

      <QuestionCard
        key={`${current.id}-review-${index}`}
        question={current}
        termsById={termsById}
        imagesById={imagesById}
        sequenceLabel={`${t('復習', 'Review')} ${index + 1}`}
        choiceLanguageMode={choiceLanguageMode}
        continueLabel={index + 1 === queue.length ? t('完了', 'Finish') : t('次へ', 'Next')}
        onAnswer={onRecordAnswer}
        onContinue={() => {
          window.scrollTo(0, 0);
          if (index + 1 >= queue.length) {
            setCompleted(true);
          } else {
            setIndex((value) => value + 1);
          }
        }}
      />
    </main>
  );
}
