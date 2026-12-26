import { useLanguage } from '../lib/language';
import { useId, useMemo, useState, type MouseEvent } from 'react';
import type { AnatomyImage, AnswerRecord, ChoiceLanguageMode, Question, Term } from '../types/anatodrill';
import { englishPrompt, englishExplanation } from '../lib/challengeContent';
import { shuffle } from '../lib/random';
import { assetUrl, detailLabel } from '../lib/questions';
import { termChoiceLabel } from '../lib/choiceLanguage';
import { ZoomableImage } from './ZoomableImage';
import { ImagePlate } from './ImagePlate';
import { questionModality } from '../lib/modality';
import { reportUrl } from '../lib/report';
import { QuestionReport } from './QuestionReport';

interface QuestionCardProps {
  question: Question;
  termsById: Map<string, Term>;
  imagesById: Map<string, AnatomyImage>;
  sequenceLabel: string;
  choiceLanguageMode?: ChoiceLanguageMode;
  continueLabel?: string;
  allowReport?: boolean;
  onAnswer: (record: AnswerRecord) => void;
  onContinue: () => void;
}

interface AnswerState {
  selectedTermId?: string;
  correct: boolean;
  point?: {
    x: number;
    y: number;
  };
}

const ANSWER_PROMPT_QUESTION_TYPES = new Set<Question['type']>([
  'image_number_mcq',
  'image_label_mcq',
  'single_image_mcq',
]);

function questionTypeLabel(type: Question['type']): string {
  if (type === 'single_image_mcq') {
    return '画像同定問題';
  }
  if (type === 'image_number_mcq') {
    return '図版問題';
  }
  if (type === 'image_label_mcq') {
    return '画像選択';
  }
  if (type === 'image_hotspot') {
    return 'ホットスポット';
  }
  return '用語選択';
}

function choiceLabel(term: Term, question: Question, choiceLanguageMode: ChoiceLanguageMode): string {
  if (choiceLanguageMode !== 'bilingual') {
    return termChoiceLabel(term, choiceLanguageMode);
  }

  const prompt = question.prompt.trim();
  if (/対応する英語|英語は/.test(prompt)) {
    return term.english;
  }

  if (/対応する日本語|日本語は/.test(prompt)) {
    return term.japanese;
  }

  return termChoiceLabel(term, 'bilingual');
}

export function QuestionCard({
  question,
  termsById,
  imagesById,
  sequenceLabel,
  choiceLanguageMode = 'bilingual',
  continueLabel,
  allowReport = true,
  onAnswer,
  onContinue,
}: QuestionCardProps) {
  const { en, t } = useLanguage();
  const answerPromptId = useId();
  const answerTerm = termsById.get(question.answerTermId);
  const imageCredit = question.imageId ? imagesById.get(question.imageId) : undefined;
  const imagePath = imageCredit?.file ?? question.image;
  const isPlate = question.type === 'image_number_mcq';
  // The quiz hides label numbers. Keep authored prompts, including questions about
  // what passes through a marked opening, distinct from identifying the opening.
  const prompt = question.prompt.trim();
  const displayPrompt = en ? englishPrompt(question) : isPlate && (!prompt || /^図中の「[0-9]+」で示す構造はどれか。$/.test(prompt))
    ? '丸で示した構造はどれか。'
    : prompt || 'この構造物はどれか。';
  const targetPlateLabel =
    imageCredit?.labels.find((label) => label.label === question.targetLabel) ??
    imageCredit?.labels.find((label) => label.termId === question.answerTermId);
  const showAnswerPrompt = Boolean(imagePath) && ANSWER_PROMPT_QUESTION_TYPES.has(question.type);
  const answerPrompt = displayPrompt.replace(/か。$/, 'か？');
  // Keep the numbered reference in the question browser, outside the quiz.
  const explanation = en ? englishExplanation(question, answerTerm) : isPlate
    ? question.explanation?.replace(/^番号\d+は.+?を示しています。/, '').replace(/^図の番号は/, '丸は')
    : question.explanation;
  const [answerState, setAnswerState] = useState<AnswerState | null>(null);

  const choices = useMemo(() => {
    const ids = new Set(question.choices);
    ids.add(question.answerTermId);
    return shuffle([...ids].map((id) => termsById.get(id)).filter(Boolean) as Term[]);
  }, [question, termsById]);

  if (!answerTerm) {
    return (
      <article className="question-card">
        <p className="error-text">{t('解答用語が見つかりません', 'Answer not found')}: {question.answerTermId}</p>
      </article>
    );
  }

  const submitAnswer = (state: AnswerState) => {
    if (answerState) {
      return;
    }
    setAnswerState(state);
    onAnswer({
      questionId: question.id,
      imageId: question.imageId,
      termId: question.answerTermId,
      choiceLanguageMode,
      modality: questionModality(question),
      selectedTermId: state.selectedTermId,
      point: state.point,
      correct: state.correct,
    });
  };

  const handleChoice = (termId: string) => {
    submitAnswer({
      selectedTermId: termId,
      correct: termId === question.answerTermId,
    });
  };

  const handleHotspotClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (answerState) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    const hotspots = question.hotspots ?? [];
    const correct = hotspots.some((hotspot) => {
      const sameTerm = !hotspot.termId || hotspot.termId === question.answerTermId;
      const distance = Math.hypot(hotspot.x - x, hotspot.y - y);
      return sameTerm && distance <= hotspot.radius;
    });

    submitAnswer({
      correct,
      point: { x, y },
    });
  };

  return (
    <article className="question-card">
      <div className="question-meta">
        <span>{sequenceLabel}</span>
        <span>{en ? (isPlate ? 'Illustration' : 'Identification') : questionTypeLabel(question.type)}</span>
      </div>

      <h3>{displayPrompt}</h3>

      {imagePath ? (
        <ZoomableImage
          key={question.id}
          target={isPlate ? targetPlateLabel : undefined}
        >
          {isPlate && imageCredit ? (
            <ImagePlate
              image={imageCredit}
              targetOnly
              activeLabel={targetPlateLabel?.label}
              feedbackLabel={answerState ? targetPlateLabel?.label : undefined}
              altText={t('問題画像', 'Anatomy illustration')}
            />
          ) : question.type === 'image_hotspot' ? (
            <button
              type="button"
              className="hotspot-target"
              onClick={handleHotspotClick}
              disabled={Boolean(answerState)}
              aria-label={t('画像内の構造をクリックして解答', 'Select the structure in the image')}
            >
              <img src={assetUrl(imagePath)} alt={t('問題画像', 'Anatomy illustration')} />
              {answerState
                ? (question.hotspots ?? [])
                    .filter((hotspot) => !hotspot.termId || hotspot.termId === question.answerTermId)
                    .map((hotspot, hotspotIndex) => (
                      <span
                        aria-label={t('正解領域', 'Correct area')}
                        className="hotspot-correct-region"
                        key={`${hotspot.x}-${hotspot.y}-${hotspotIndex}`}
                        style={{
                          left: `${hotspot.x - hotspot.radius}%`,
                          top: `${hotspot.y - hotspot.radius}%`,
                          width: `${hotspot.radius * 2}%`,
                          height: `${hotspot.radius * 2}%`,
                        }}
                      />
                    ))
                : null}
              {answerState?.point ? (
                <span
                  className={answerState.correct ? 'click-marker correct' : 'click-marker wrong'}
                  style={{ left: `${answerState.point.x}%`, top: `${answerState.point.y}%` }}
                />
              ) : null}
            </button>
          ) : (
            <div className="answer-location-image">
              <img src={assetUrl(imagePath)} alt={t('問題画像', 'Anatomy illustration')} />
              {answerState && targetPlateLabel ? (
                <span
                  className="answer-location-marker"
                  aria-label={t('正解位置', 'Correct location')}
                  style={{ left: `${targetPlateLabel.x * 100}%`, top: `${targetPlateLabel.y * 100}%` }}
                />
              ) : null}
            </div>
          )}
        </ZoomableImage>
      ) : null}

      {showAnswerPrompt ? (
        <p className="answer-prompt" id={answerPromptId}>
          {answerPrompt}
        </p>
      ) : null}

      {question.type === 'image_hotspot' && (!question.hotspots || question.hotspots.length === 0) ? (
        <div className="placeholder-support">
          <p>{t('このホットスポット問題には判定範囲が未設定です。', 'No target area has been set for this question.')}</p>
          <div className="button-row">
            <button
              type="button"
              className="secondary-button"
              disabled={Boolean(answerState)}
              onClick={() => submitAnswer({ correct: true })}
            >
              {t('正解として記録', 'Mark correct')}
            </button>
            <button
              type="button"
              className="secondary-button danger"
              disabled={Boolean(answerState)}
              onClick={() => submitAnswer({ correct: false })}
            >
              {t('不正解として記録', 'Mark incorrect')}
            </button>
          </div>
        </div>
      ) : null}

      {question.type !== 'image_hotspot' ? (
        <div
          className="choice-grid"
          role="list"
          aria-label={showAnswerPrompt ? undefined : t('解答選択肢', 'Answer choices')}
          aria-labelledby={showAnswerPrompt ? answerPromptId : undefined}
        >
          {choices.map((term) => {
            const isSelected = answerState?.selectedTermId === term.id;
            const isCorrectChoice = term.id === question.answerTermId;
            const className = [
              'choice-button',
              answerState && isCorrectChoice ? 'correct' : '',
              answerState && isSelected && !isCorrectChoice ? 'wrong' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={term.id}
                type="button"
                className={className}
                lang={choiceLanguageMode === 'japanese' ? 'ja' : choiceLanguageMode === 'english' ? 'en' : choiceLanguageMode === 'latin' ? 'la' : undefined}
                disabled={Boolean(answerState)}
                onClick={() => handleChoice(term.id)}
              >
                {choiceLabel(term, question, choiceLanguageMode)}
              </button>
            );
          })}
        </div>
      ) : null}

      {answerState ? (
        <div className={answerState.correct ? 'answer-panel correct' : 'answer-panel wrong'}>
          <p className="answer-result">{answerState.correct ? t('正解', 'Correct') : t('不正解', 'Incorrect')}</p>
          <p>
            {t('正答', 'Correct answer')}: <strong>{en ? answerTerm.english : detailLabel(answerTerm)}</strong>
            {en && ['japanese', 'trilingual'].includes(choiceLanguageMode) && <span lang="ja"> · {answerTerm.japanese}</span>}
            {en && answerTerm.latin && <span lang="la"> · <i>{answerTerm.latin}</i></span>}
          </p>
          {en ? (explanation && <p>{explanation}</p>) : <p>{explanation || answerTerm.explanation}</p>}
          <button type="button" className="primary-button" onClick={onContinue}>
            {continueLabel ?? t('次へ', 'Next')}
          </button>
        </div>
      ) : null}
      {allowReport && reportUrl && answerState?.selectedTermId && (
        <QuestionReport context={{
          questionId: question.id,
          prompt: displayPrompt,
          imageId: question.imageId ?? null,
          target: isPlate && targetPlateLabel
            ? { label: targetPlateLabel.label, x: targetPlateLabel.x, y: targetPlateLabel.y }
            : null,
          language: choiceLanguageMode,
          choices: choices.map(term => ({ id: term.id, text: choiceLabel(term, question, choiceLanguageMode) })),
          answerId: answerTerm.id,
          selectedId: answerState.selectedTermId,
        }} />
      )}
    </article>
  );
}
