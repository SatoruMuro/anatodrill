import { plateTitle } from '../lib/plateContent';
import { useLanguage } from '../lib/language';
import type { AnatomyImage, ImagePlateLabel } from '../types/anatodrill';
import { assetUrl } from '../lib/questions';

interface ImagePlateProps {
  image: AnatomyImage;
  activeLabel?: string;
  targetOnly?: boolean;
  lazy?: boolean;
  feedbackLabel?: string;
  selectedLabel?: string;
  altText?: string;
  onSelectLabel?: (label: ImagePlateLabel) => void;
}

export function ImagePlate({ image, lazy, activeLabel, targetOnly, feedbackLabel, selectedLabel, altText, onSelectLabel }: ImagePlateProps) {
  const { t, language } = useLanguage();
  const labels = targetOnly ? image.labels.filter(label => label.label === activeLabel) : image.labels;
  return (
    <div className="plate-viewer">
      <img src={assetUrl(image.file)} alt={altText ?? plateTitle(image, language)} loading={lazy ? 'lazy' : 'eager'} />
      <div className="plate-marker-layer" aria-label={targetOnly ? t('出題位置', 'Target') : t('番号付き解剖図ラベル', 'Numbered labels')}>
        {labels.map((label) => {
          const isActive = label.label === activeLabel;
          const isSelected = label.label === selectedLabel;
          const isFeedback = label.label === feedbackLabel;
          const markerClass = ['plate-marker', isActive ? 'active' : '', isFeedback ? 'answer-highlight' : '', isSelected ? 'selected' : '']
            .filter(Boolean)
            .join(' ');

          if (onSelectLabel && !targetOnly) {
            return (
              <button
                key={label.label}
                type="button"
                className={markerClass}
                style={{ left: `${label.x * 100}%`, top: `${label.y * 100}%` }}
                data-normalized-x={label.x}
                data-normalized-y={label.y}
                aria-pressed={isSelected}
                onClick={() => onSelectLabel(label)}
                aria-label={`${t('ラベル', 'Label')} ${label.label}`}
              >
                <span className="plate-marker-visual">{label.label}</span>
              </button>
            );
          }

          return (
            <span
              key={label.label}
              className={markerClass}
              style={{ left: `${label.x * 100}%`, top: `${label.y * 100}%` }}
              data-normalized-x={label.x}
              data-normalized-y={label.y}
              role={targetOnly ? 'img' : undefined}
              aria-label={targetOnly ? t('出題位置を示す丸', 'Target circle') : `${t('ラベル', 'Label')} ${label.label}`}
            >
              <span className={targetOnly ? 'plate-marker-visual target-ring' : 'plate-marker-visual'}>
                {targetOnly ? null : label.label}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
