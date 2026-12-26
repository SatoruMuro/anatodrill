import type { AnatomyImage } from '../types/anatodrill';
import { useLanguage } from '../lib/language';
import { plateTitle } from '../lib/plateContent';
import { englishModification } from '../lib/imageCredits.en';

interface ImageCreditsProps {
  images: AnatomyImage[];
}

const sourceTypeLabels: Record<AnatomyImage['sourceType'], [string, string]> = {
  placeholder: ['プレースホルダー', 'Placeholder'],
  gray_anatomy: ["Gray's Anatomy 1918 public domain", "Gray’s Anatomy (1918)"],
  openstax: ['OpenStax', 'OpenStax'],
  wikimedia_commons: ['Wikimedia Commons', 'Wikimedia Commons'],
  other: ['その他', 'Other'],
};

export function ImageCredits({ images }: ImageCreditsProps) {
  const { language, en, t } = useLanguage();
  return (
    <main className="page-shell">
      <section className="mode-heading">
        <div>
          {!en && <p className="eyebrow">Image credits</p>}
          <h2>{t('画像クレジット', 'Image credits')}</h2>
        </div>
      </section>

      <p className="muted">{en ? `Sources, licenses and modifications for all ${images.length} illustrations.`
        : `収録図版 ${images.length} 枚の出典・ライセンス・改変内容を掲載しています。`}</p>

      <section className="credit-list" aria-label={t('画像クレジット一覧', 'Illustration credits')}>
        {images.map((image) => (
          <article className="credit-item" key={image.id}>
            <div>
              <p className="eyebrow">{t(...sourceTypeLabels[image.sourceType])}</p>
              <h3>{plateTitle(image, language)}</h3>
            </div>
            <dl className="compact-list">
              <div>
                <dt>ID</dt>
                <dd>{image.id}</dd>
              </div>
              <div>
                <dt>{t('ファイル', 'File')}</dt>
                <dd>{image.file}</dd>
              </div>
              <div>
                <dt>{t('出典', 'Source')}</dt>
                <dd>{image.source}</dd>
              </div>
              <div>
                <dt>{t('作者', 'Author')}</dt>
                <dd>{image.author}</dd>
              </div>
              <div>
                <dt>{t('版・年', 'Edition / year')}</dt>
                <dd>{image.editionYear || t('未設定', 'Not specified')}</dd>
              </div>
              <div>
                <dt>{t('ライセンス', 'License')}</dt>
                <dd>{image.license}</dd>
              </div>
              <div>
                <dt>Source URL</dt>
                <dd>
                  {image.sourceUrl ? (
                    <a href={image.sourceUrl} target="_blank" rel="noreferrer">
                      {image.sourceUrl}
                    </a>
                  ) : (
                    t('なし', 'None')
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('改変', 'Modified')}</dt>
                <dd>{image.modified ? t('あり', 'Yes') : t('なし', 'No')}</dd>
              </div>
              <div>
                <dt>{t('改変内容', 'Modification details')}</dt>
                <dd>{image.modificationDescription
                  ? (en ? englishModification(image.modificationDescription) : image.modificationDescription)
                  : t('なし', 'None')}</dd>
              </div>
            </dl>
          </article>
        ))}
      </section>
    </main>
  );
}
