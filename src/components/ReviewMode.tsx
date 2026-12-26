import { levelNames } from '../lib/levels';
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

  if (!started) {
    return (
      <main className="page-shell narrow">
        <section className="mode-heading">
          <div>
            <p className="eyebrow">Today’s review</p>
            <h2>今日の復習</h2>
            <p className="muted">学習済みの用語から、復習日を迎えたものを出題します。</p>
          </div>
          <span className="progress-pill">対象 {available.length}問</span>
        </section>

        <form className="setup-form" onSubmit={startReview}>
          <label>
            復習形式
            <select
              value={format}
              onChange={(event) => setFormat(event.target.value as typeof format)}
            >
              <option value="all">すべて（学習時の言語）</option>
              {CHOICE_LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}（{items.filter(item => item.choiceLanguageMode === option.value).length}問）
                </option>
              ))}
            </select>
          </label>

          <section className="test-set-detail" aria-label="選択中の復習形式">
            <h3>{selected?.label ?? 'すべての復習形式'}</h3>
            <p>{selected?.description ?? '用語ごとに、学習したときの言語で出題します。'}</p>
            {available.length ? (
              <p>正解すると次の復習までの間隔が延び、間違えた用語は今日もう一度復習できます。</p>
            ) : (
              <p>{items.length ? 'この形式で復習する用語はありません。' : '今日の復習はありません。10問Challengeやドリルで解いた用語が、復習日になるとここに並びます。'}</p>
            )}
          </section>

          <button type="submit" className="primary-button" disabled={!available.length}>
            復習開始
          </button>
        </form>
      </main>
    );
  }

  if (queue.length === 0 || completed) {
    return (
      <main className="page-shell">
        <section className="result-hero">
          <p className="eyebrow">Today’s review</p>
          <h2>{items.length ? '今回の復習が終わりました。' : '今日の復習は完了です。'}</h2>
          <p>{queue.length}問を復習しました。</p>
          {items.length > 0 && <p>今日復習できる問題があと{items.length}問あります。間違えた用語も含みます。</p>}
          <button type="button" className="secondary-button" onClick={() => setStarted(false)}>
            復習画面に戻る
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
          <p className="eyebrow">Today’s review　{difficulty && levelNames[difficulty]}</p>
          <h2>今日の復習</h2>
          <p className="muted">選択肢: {choiceLanguageModeLabel(choiceLanguageMode)}</p>
          {progress?.wrongCount ? <p className="muted">この用語の誤答数: {progress.wrongCount}</p> : null}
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
        sequenceLabel={`復習 ${index + 1}`}
        choiceLanguageMode={choiceLanguageMode}
        continueLabel={index + 1 === queue.length ? '完了' : '次へ'}
        onAnswer={onRecordAnswer}
        onContinue={() => {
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
