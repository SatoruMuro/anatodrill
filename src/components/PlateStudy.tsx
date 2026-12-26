import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnatomyImage, ImagePlateLabel, Question, Term } from '../types/anatodrill';
import { useLanguage } from '../lib/language';
import { englishExplanation } from '../lib/challengeContent';
import { plateTitle } from '../lib/plateContent';
import { detailLabel } from '../lib/questions';
import { REGION_OPTIONS } from '../lib/drill';
import { ImagePlate } from './ImagePlate';

interface PlateStudyProps {
  images: AnatomyImage[];
  termsById: Map<string, Term>;
  questions: readonly Question[];
}

export function PlateStudy({ images, termsById, questions }: PlateStudyProps) {
  const { language, en, t } = useLanguage();
  const plates = useMemo(() => images.filter((image) => image.labels.length > 0), [images]);
  const [selectedPlateId, setSelectedPlateId] = useState(plates[0]?.id ?? '');
  const [selectedLabel, setSelectedLabel] = useState<ImagePlateLabel | null>(null);
  const selectedPlate = plates.find((plate) => plate.id === selectedPlateId);
  const selectedTerm = selectedLabel ? termsById.get(selectedLabel.termId) : undefined;
  const platePanel = useRef<HTMLElement>(null);
  const [nearby, setNearby] = useState<ImagePlateLabel[]>([]);
  const matchedQuestion = selectedLabel && questions.find(q =>
    q.imageId === selectedPlateId && q.targetLabel === selectedLabel.label &&
    q.answerTermId === selectedLabel.termId
  );
  const explanation = matchedQuestion?.explanation;
  const englishNote = en && matchedQuestion && englishExplanation(matchedQuestion, selectedTerm);

  // Keep the reviewed points fixed. A separate button reaches each overlapping hit target.
  useEffect(() => {
    const viewer = platePanel.current?.querySelector('.plate-viewer');
    if (!viewer || !selectedPlate) return;
    const observer = new ResizeObserver(() => {
      const boxes = Array.from(viewer.querySelectorAll('button.plate-marker'), el => el.getBoundingClientRect());
      setNearby(selectedPlate.labels.filter((_, i) => {
        const a = boxes[i];
        return a && boxes.some((b, j) => i !== j &&
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
      }));
    });
    observer.observe(viewer);
    return () => observer.disconnect();
  }, [selectedPlate]);

  if (!selectedPlate) {
    return (
      <main className="page-shell">
        <section className="empty-state">
          <h2>{t('利用できる番号付き図版がありません', 'No numbered plates available')}</h2>
          <p>{t('番号付きの図版を追加してください。', 'Add a plate with numbered labels to begin.')}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <section className="mode-heading">
        <div>
          <p className="eyebrow">{t('Image plate study', 'Anatomy atlas')}</p>
          <h2>{t('図版学習', 'Study plates')}</h2>
        </div>
        <label className="compact-select">
          {t('図版', 'Plate')}
          <select
            value={selectedPlateId}
            onChange={(event) => {
              setSelectedPlateId(event.target.value);
              setSelectedLabel(null);
              setNearby([]);
            }}
          >
            {REGION_OPTIONS.filter(group => group.value !== 'all').map(group => {
              const entries = plates.filter(plate => (plate.region || 'general') === group.value);
              return entries.length ? (
                <optgroup key={group.value} label={t(group.label, group.englishLabel)}>
                  {entries.map(plate => <option key={plate.id} value={plate.id}>{plateTitle(plate, language)}</option>)}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
      </section>

      <section className="content-grid plate-study-layout">
        <article className="panel" ref={platePanel}>
          {en && <p className="plate-caption">{plateTitle(selectedPlate, language)}</p>}
          <ImagePlate
            image={selectedPlate}
            selectedLabel={selectedLabel?.label}
            onSelectLabel={(label) => setSelectedLabel(label)}
          />
        </article>

        <article className="panel term-reveal-panel">
          <h3>{t('番号ラベル', 'Numbered labels')}</h3>
          {nearby.length > 0 && (
            <div role="group" aria-label={t('近い番号を選ぶ', 'Select a nearby label')}>
              <p className="muted">{t('図で重なる番号は、ここからも選べます。', 'If labels overlap, select a number here.')}</p>
              <div className="button-row">
                {nearby.map(point => (
                  <button key={point.label} type="button"
                    className={point === selectedLabel ? 'primary-button' : 'secondary-button'}
                    aria-pressed={point === selectedLabel} onClick={() => setSelectedLabel(point)}>
                    {point.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {selectedLabel && selectedTerm ? (
            <div className="term-detail" aria-live="polite">
              <span className="large-label">{selectedLabel.label}</span>
              {en ? (
                <>
                  <h4>{selectedTerm.english || <span lang="ja">{selectedTerm.japanese}</span>}</h4>
                  {selectedTerm.latin && <p className="term-latin">Latin · <i lang="la">{selectedTerm.latin}</i></p>}
                  {englishNote && <p>{englishNote}</p>}
                </>
              ) : (
                <>
                  <h4>{detailLabel(selectedTerm)}</h4>
                  {selectedTerm.english && selectedTerm.latin
                    ? <p>{explanation && !explanation.startsWith('番号') ? explanation : selectedTerm.explanation}</p>
                    : <p className="muted">日本語のみ登録済みです。現在は図版学習で確認できます。</p>}
                  {selectedLabel.note && selectedLabel.note !== selectedTerm.japanese ? <p className="muted">Note: {selectedLabel.note}</p> : null}
                </>
              )}
            </div>
          ) : (
            <p className="muted">{t('図中の番号をタップすると用語が表示されます。', 'Select a number on the plate to see the English and Latin names.')}</p>
          )}
        </article>
      </section>
    </main>
  );
}
