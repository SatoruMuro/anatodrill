import { useLanguage, questionCount } from '../lib/language';
import { englishExplanation } from '../lib/challengeContent';
import { listPrompt, plateTitle, questionSearchText } from '../lib/plateContent';
import { difficulties, type ChallengeLevel } from '../lib/levels';
import { useMemo, useState } from 'react';
import type { AnatomyImage, Question, QuestionType, Term, TestSet } from '../types/anatodrill';
import { assetUrl, answerLabel } from '../lib/questions';
import { buildTestSetMap, fallbackTestSet } from '../lib/testSets';
import { ImagePlate } from './ImagePlate';
import { QuestionCard } from './QuestionCard';

interface QuestionBrowserProps {
  questions: Question[];
  termsById: Map<string, Term>;
  imagesById: Map<string, AnatomyImage>;
  testSets: TestSet[];
}

type QuestionTypeFilter = 'all' | QuestionType;

interface QuestionDiagnostics {
  ok: boolean;
  messages: string[];
}

const QUESTION_TYPE_OPTIONS: QuestionType[] = ['image_number_mcq', 'single_image_mcq'];

const IMAGE_QUESTION_TYPES = new Set<QuestionType>([
  'single_image_mcq',
  'image_label_mcq',
  'image_number_mcq',
  'image_hotspot',
]);

const questionTypeLabels: Record<QuestionType, [string, string]> = {
  text_mcq: ['テキスト選択', 'Text question'],
  single_image_mcq: ['画像同定', 'Whole image'],
  image_label_mcq: ['画像選択', 'Image choice'],
  image_number_mcq: ['番号図選択', 'Numbered plate'],
  image_hotspot: ['ホットスポット', 'Hotspot'],
};

function normalizeSearchText(value: string): string {
  return value.trim().normalize('NFKC').toLowerCase();
}

function countBy<T extends string>(items: readonly Question[], getKey: (question: Question) => T): Record<T, number> {
  return items.reduce<Record<T, number>>(
    (acc, question) => ({
      ...acc,
      [getKey(question)]: (acc[getKey(question)] ?? 0) + 1,
    }),
    {} as Record<T, number>,
  );
}

function diagnosticsForQuestion(
  question: Question,
  termsById: Map<string, Term>,
  imagesById: Map<string, AnatomyImage>,
  testSetIds: Set<string>,
  t: ReturnType<typeof useLanguage>['t'],
): QuestionDiagnostics {
  const messages: string[] = [];
  const answerTerm = termsById.get(question.answerTermId);
  const image = question.imageId ? imagesById.get(question.imageId) : undefined;

  if (!answerTerm) {
    messages.push(t(`answerTermId が見つかりません: ${question.answerTermId}`, `Unknown answer term: ${question.answerTermId}`));
  }

  if (!testSetIds.has(question.testSet)) {
    messages.push(t(`testSet が見つかりません: ${question.testSet}`, `Unknown test set: ${question.testSet}`));
  }

  if (!question.choices.includes(question.answerTermId)) {
    messages.push(t('choices に answerTermId が含まれていません', `The correct answer is missing from the choices.`));
  }

  for (const choice of question.choices) {
    if (!termsById.has(choice)) {
      messages.push(t(`choice が見つかりません: ${choice}`, `Unknown choice: ${choice}`));
    }
  }

  if (IMAGE_QUESTION_TYPES.has(question.type)) {
    if (!question.imageId) {
      messages.push(t('画像問題ですが imageId がありません', `This question has no image ID.`));
    } else if (!image) {
      messages.push(t(`imageId が見つかりません: ${question.imageId}`, `Unknown image: ${question.imageId}`));
    }
  }

  if (question.type === 'image_number_mcq') {
    if (!question.targetLabel) {
      messages.push(t('image_number_mcq ですが targetLabel がありません', `This question has no target label.`));
    } else if (image) {
      const target = image.labels.find((label) => label.label === question.targetLabel);
      if (!target) {
        messages.push(t(`targetLabel が図版 labels にありません: ${question.targetLabel}`, `Label ${question.targetLabel} is missing from the plate.`));
      } else if (target.termId !== question.answerTermId) {
        messages.push(t(`targetLabel の termId (${target.termId}) が answerTermId と一致しません`, `The term for this label (${target.termId}) does not match the correct answer.`));
      }
    }
  }

  return {
    ok: messages.length === 0,
    messages,
  };
}

function QuestionImagePreview({
  question,
  image,
  onOpen,
}: {
  question: Question;
  image: AnatomyImage;
  onOpen: () => void;
}) {
  const { language, t } = useLanguage();
  const title = plateTitle(image, language);
  return (
    <button type="button" className="question-thumb" onClick={onOpen} aria-label={t(`${title} を拡大表示`, `Enlarge ${title}`)}>
      {question.type === 'image_number_mcq' ? (
        <ImagePlate image={image} activeLabel={question.targetLabel} lazy />
      ) : (
        <img src={assetUrl(image.file)} alt={title} loading="lazy" />
      )}
    </button>
  );
}

function QuestionImageModal({
  question,
  image,
  onClose,
}: {
  question: Question;
  image: AnatomyImage;
  onClose: () => void;
}) {
  const { language, t } = useLanguage();
  const title = plateTitle(image, language);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('画像プレビュー', 'Image preview')}>
      <article className="image-preview-modal">
        <div className="modal-heading">
          <div>
            <p className="eyebrow">Image preview</p>
            <h3>{title}</h3>
            <p className="muted">{image.id}</p>
          </div>
          <button type="button" className="secondary-button" onClick={onClose}>
            {t('閉じる', 'Close')}
          </button>
        </div>
        {question.type === 'image_number_mcq' ? (
          <ImagePlate image={image} activeLabel={question.targetLabel} />
        ) : (
          <img className="large-preview-image" src={assetUrl(image.file)} alt={title} />
        )}
        <p className="image-credit-inline">
          {t('画像', 'Image')} · {title} / {image.license}
        </p>
      </article>
    </div>
  );
}

function QuestionTryModal({
  question,
  termsById,
  imagesById,
  onClose,
}: {
  question: Question;
  termsById: Map<string, Term>;
  imagesById: Map<string, AnatomyImage>;
  onClose: () => void;
}) {
  const { en, t } = useLanguage();
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('問題プレビュー', 'Question preview')}>
      <article className="question-preview-modal">
        <div className="modal-heading">
          <div>
            <p className="eyebrow">Question preview</p>
            <h3>{t('この問題を試す', 'Try this question')}</h3>
            <p className="muted">{question.id}</p>
          </div>
          <button type="button" className="secondary-button" onClick={onClose}>
            {t('閉じる', 'Close')}
          </button>
        </div>
        <QuestionCard
          key={question.id}
          question={question}
          termsById={termsById}
          imagesById={imagesById}
          sequenceLabel={t('プレビュー', 'Preview')}
          choiceLanguageMode={en ? 'english' : 'bilingual'}
          continueLabel={t('閉じる', 'Close')}
          onAnswer={() => undefined}
          onContinue={onClose}
        />
      </article>
    </div>
  );
}

const pageSize = 30;

export function QuestionBrowser({ questions, termsById, imagesById, testSets }: QuestionBrowserProps) {
  const { language, t, en, levels } = useLanguage();
  const testSetName = (set: TestSet) => t(set.titleJa, set.titleEn);
  const formatTerm = (term?: Term) => term ? (en ? term.english : answerLabel(term)) : t('未登録', 'Unknown');
  const [level, setLevel] = useState<ChallengeLevel>('all');
  const [limit, setLimit] = useState(pageSize);
  const testSetsById = useMemo(() => buildTestSetMap(testSets), [testSets]);
  const testSetIds = useMemo(() => new Set(testSets.map((testSet) => testSet.id)), [testSets]);
  const [testSetFilter, setTestSetFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<QuestionTypeFilter>('all');
  const [imageFilter, setImageFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [previewImageQuestion, setPreviewImageQuestion] = useState<Question | null>(null);
  const [tryQuestion, setTryQuestion] = useState<Question | null>(null);

  const imageIds = useMemo(
    () =>
      [...new Set(questions.map((question) => question.imageId).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b),
      ),
    [questions],
  );

  const searchIndex = useMemo(() => questions.map(question => questionSearchText(
    question, termsById.get(question.answerTermId), imagesById.get(question.imageId ?? ''),
  )), [questions, termsById, imagesById]);

  const filteredQuestions = useMemo(() => {
    const normalizedSearchText = normalizeSearchText(searchText);
    return questions.filter((question, index) => {
      const answerTerm = termsById.get(question.answerTermId);
      return (
        (level === 'all' || answerTerm?.difficulty === level) &&
        (testSetFilter === 'all' || question.testSet === testSetFilter) &&
        (typeFilter === 'all' || question.type === typeFilter) &&
        (imageFilter === 'all' || question.imageId === imageFilter) &&
        searchIndex[index].includes(normalizedSearchText)
      );
    });
  }, [questions, termsById, searchIndex, testSetFilter, typeFilter, imageFilter, searchText, level]);

  const typeCounts = useMemo(() => countBy(filteredQuestions, (question) => question.type), [filteredQuestions]);
  const testSetCounts = useMemo(() => countBy(filteredQuestions, (question) => question.testSet), [filteredQuestions]);

  const previewImage = previewImageQuestion?.imageId ? imagesById.get(previewImageQuestion.imageId) : undefined;

  return (
    <main className="page-shell question-browser-shell">
      <section className="mode-heading">
        <div>
          <p className="eyebrow">Content review</p>
          <h2>{t('問題一覧', 'Question list')}</h2>
          <p className="muted">{t('CSVから生成された全問題を、ランダム化せずに確認できます。', 'Browse questions in order. Preview answers without changing your progress.')}</p>
        </div>
        <span className="progress-pill">
          {filteredQuestions.length} / {questions.length}
        </span>
      </section>

      <section className="question-browser-filters" aria-label={t('問題一覧フィルター', 'Question filters')} onChange={() => setLimit(pageSize)}>
        <label>
          {t('テストセット', 'Test set')}
          <select value={testSetFilter} onChange={(event) => setTestSetFilter(event.target.value)}>
            <option value="all">{t('すべて', 'All')}</option>
            {testSets
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((testSet) => (
                <option key={testSet.id} value={testSet.id}>
                  {testSetName(testSet)} ({testSet.id})
                </option>
              ))}
          </select>
        </label>

        <label>
          {t('問題タイプ', 'Question type')}
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as QuestionTypeFilter)}>
            <option value="all">{t('すべて', 'All')}</option>
            {QUESTION_TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {t(...questionTypeLabels[type])}
              </option>
            ))}
          </select>
        </label>

        <label>
          {t('図版', 'Plate')}
          <select value={imageFilter} onChange={(event) => setImageFilter(event.target.value)}>
            <option value="all">{t('すべて', 'All')}</option>
            {imageIds.map((imageId) => (
              <option key={imageId} value={imageId}>
                {imagesById.has(imageId) ? plateTitle(imagesById.get(imageId)!, language) : imageId}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('出題レベル', 'Difficulty')}
          <select value={level} onChange={event => setLevel(event.target.value as ChallengeLevel)}>
            <option value="all">{t('全レベル', 'All levels')}</option>
            {difficulties.map(d => <option key={d} value={d}>{levels[d]}</option>)}
          </select>
        </label>

        <label className="question-search">
          {t('検索', 'Search')}
          <input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder={t('用語・図版名・問題IDなど', 'Term, title or ID')}
          />
        </label>
      </section>

      <section className="question-browser-counts" aria-label={t('問題数', 'Question counts')}>
        <article className="panel">
          <h3>{t('件数', 'Questions')}</h3>
          <div className="summary-metrics">
            <div>
              <span>{t('全問題', 'Total')}</span>
              <strong>{questions.length}</strong>
            </div>
            <div>
              <span>{t('表示中', 'Matches')}</span>
              <strong>{filteredQuestions.length}</strong>
            </div>
          </div>
        </article>

        <article className="panel">
          <h3>{t('タイプ別', 'By question type')}</h3>
          <div className="source-chip-row">
            {QUESTION_TYPE_OPTIONS.map((type) => (
              <span key={type}>
                {t(...questionTypeLabels[type])}: {typeCounts[type] ?? 0}
              </span>
            ))}
          </div>
        </article>

        <article className="panel">
          <h3>{t('テストセット別', 'By test set')}</h3>
          <div className="source-chip-row">
            {Object.entries(testSetCounts)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([testSetId, count]) => {
                const testSet = testSetsById.get(testSetId) ?? fallbackTestSet(testSetId);
                return (
                  <span key={testSetId}>
                    {testSetName(testSet)}: {count}
                  </span>
                );
              })}
          </div>
        </article>
      </section>

      <section className="question-review-list" aria-label={t('問題レビュー一覧', 'Questions')}>
        {filteredQuestions.slice(0, limit).map((question) => {
          const answerTerm = termsById.get(question.answerTermId);
          const image = question.imageId ? imagesById.get(question.imageId) : undefined;
          const testSet = testSetsById.get(question.testSet) ?? fallbackTestSet(question.testSet);
          const diagnostics = diagnosticsForQuestion(question, termsById, imagesById, testSetIds, t);
          const note = en ? englishExplanation(question, answerTerm) : question.explanation || answerTerm?.explanation || 'なし';

          return (
            <article className="question-review-card" key={question.id}>
              <div className="question-review-main">
                <div className="question-review-header">
                  <div>
                    <p className="eyebrow">{answerTerm?.difficulty && levels[answerTerm.difficulty]} · {en ? t(...questionTypeLabels[question.type]) : question.type}</p>
                    <h3>{question.id}</h3>
                  </div>
                  <span className={diagnostics.ok ? 'status-chip ok' : 'status-chip warning'}>
                    {diagnostics.ok ? 'OK' : t('警告', 'Warning')}
                  </span>
                </div>

                <dl className="question-review-details">
                  <div>
                    <dt>{t('テストセット', 'Test set')}</dt>
                    <dd>
                      {testSetName(testSet)} <span className="muted">({question.testSet})</span>
                    </dd>
                  </div>
                  <div>
                    <dt>{t('prompt', 'Question')}</dt>
                    <dd>{en ? listPrompt(question) : question.prompt || 'この構造物はどれか。'}</dd>
                  </div>
                  <div>
                    <dt>{t('正答', 'Answer')}</dt>
                    <dd>
                      {formatTerm(answerTerm)}
                      {en && answerTerm?.latin && <> · <i lang="la">{answerTerm.latin}</i></>}{' '}
                      <span className="muted">({question.answerTermId})</span>
                    </dd>
                  </div>
                  <div>
                    <dt>{t('imageId', 'Image ID')}</dt>
                    <dd>{question.imageId || t('なし', 'None')}</dd>
                  </div>
                  <div>
                    <dt>{t('targetLabel', 'Label')}</dt>
                    <dd>{question.targetLabel || t('なし', 'None')}</dd>
                  </div>
                  <div>
                    <dt>{t('choices', 'Choices')}</dt>
                    <dd>
                      <div className="choice-chip-list">
                        {question.choices.map((choiceId) => {
                          const choiceTerm = termsById.get(choiceId);
                          return (
                            <span key={choiceId} className={choiceId === question.answerTermId ? 'choice-chip answer' : 'choice-chip'}>
                              {formatTerm(choiceTerm)} / {choiceId}
                            </span>
                          );
                        })}
                      </div>
                    </dd>
                  </div>
                  {note && (
                    <div>
                      <dt>{t('解説', 'Explanation')}</dt>
                      <dd>{note}</dd>
                    </div>
                  )}
                  <div>
                    <dt>{t('診断', 'Checks')}</dt>
                    <dd>
                      {diagnostics.ok ? (
                        <span className="muted">{t('参照は正常です。', 'All references are valid.')}</span>
                      ) : (
                        <ul className="diagnostic-list">
                          {diagnostics.messages.map((message) => (
                            <li key={message}>{message}</li>
                          ))}
                        </ul>
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="button-row">
                  <button type="button" className="primary-button" onClick={() => setTryQuestion(question)}>
                    {t('この問題を試す', 'Try this question')}
                  </button>
                </div>
              </div>

              <aside className="question-review-side">
                {image ? (
                  <>
                    <QuestionImagePreview question={question} image={image} onOpen={() => setPreviewImageQuestion(question)} />
                    <p className="muted">{plateTitle(image, language)}</p>
                  </>
                ) : question.imageId ? (
                  <p className="error-text">{t('画像が見つかりません。', 'Image not found.')}</p>
                ) : (
                  <p className="muted">{t('画像なし', 'No image')}</p>
                )}
              </aside>
            </article>
          );
        })}

        {limit < filteredQuestions.length && (
          <button type="button" className="secondary-button" onClick={() => setLimit(limit + pageSize)}>
            {en
              ? `Show next ${questionCount(Math.min(pageSize, filteredQuestions.length - limit))} (${limit} / ${filteredQuestions.length})`
              : `次の${Math.min(pageSize, filteredQuestions.length - limit)}問を表示（${limit} / ${filteredQuestions.length}問）`}
          </button>
        )}

        {filteredQuestions.length === 0 ? (
          <section className="empty-state">
            <h3>{t('条件に一致する問題がありません', 'No matching questions')}</h3>
            <p>{t('フィルターまたは検索語を変更してください。', 'Try a different search or change the filters.')}</p>
          </section>
        ) : null}
      </section>

      {previewImageQuestion && previewImage ? (
        <QuestionImageModal question={previewImageQuestion} image={previewImage} onClose={() => setPreviewImageQuestion(null)} />
      ) : null}

      {tryQuestion ? (
        <QuestionTryModal
          question={tryQuestion}
          termsById={termsById}
          imagesById={imagesById}
          onClose={() => setTryQuestion(null)}
        />
      ) : null}
    </main>
  );
}
