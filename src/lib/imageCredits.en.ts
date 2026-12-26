// Some records combine multiple notes and a license URL. Preserve the original
// attribution and any text without a known translation.
const edits: Readonly<Record<string, string>> = {
  '既存の出題用画像で、解答に関わる図中の文字を追加で覆いました。':
    'Additional text that could reveal the answer was masked in the existing quiz image.',
  '原図を保持し、出題の手がかりとなる文字と番号をSVGで覆いました。':
    'An SVG overlay masks text and numbers that could reveal the answer. The original image is preserved.',
  '出題内容に関わる原図の文字や引出線の一部を覆いました。':
    'Some text and leader lines in the original illustration were masked for the quiz.',
  '出題の手がかりとなる文字をSVGで隠しました。':
    'An SVG overlay masks text that could reveal the answer.',
  '出題用に画像形式を変更しました。':
    'The image format was changed for the quiz.',
  '第14回の出題に関わる注記を追加で覆いました。':
    'Additional annotations were masked for questions added in review round 14.',
  '脳葉の名称を示す文字をSVGから除きました。':
    'The names of the cerebral lobes were removed from the SVG.',
  '原図の注記を同じ図の濃淡で覆い、解答の手がかりを隠しました。':
    'Annotations were covered with shading sampled from the same illustration to conceal clues to the answer.',
  '副腎と尿管の英字部分を、原図の周囲の濃淡を使って補正しました。':
    'The English labels for the adrenal gland and ureter were retouched using the surrounding shading.',
  '原図をそのままSVGに格納しました。':
    'The original image was embedded in an SVG without alteration.',
  '原図の文字が重なった部分に同じ図の模様を重ね、出題の手がかりを隠しました。':
    'Patterns from the same illustration were used to cover text that could reveal the answer.',
  '原図の出題の手がかりとなる文字をSVGで隠しました。':
    'An SVG overlay masks text in the original illustration that could reveal the answer.',
  '文字が重なった部分に同じ図の模様や線を重ね、出題の手がかりを隠しました。':
    'Patterns and lines from the same illustration were used to cover text that could reveal the answer.',
  '原図の筋膜名を同じ図の近くの陰影で覆いました。':
    'The names of fasciae were covered with shading from nearby areas of the same illustration.',
  '断面の周囲の英語ラベルを出題用に隠しました。':
    'English labels around the cross section were hidden for the quiz.',
  '原図を縮小し、出題に関わる英語の筋名を同じ図の周囲の陰影で覆いました。':
    'The original illustration was scaled down. English muscle names relevant to the quiz were masked using nearby shading.',
  '原図を縮小し、筋に重なる英語の注記を周囲の色や筋線維の向きを参考に補間しました。':
    'The original illustration was scaled down. Areas covered by English labels on muscles were filled in using nearby colors and the direction of the muscle fibers.',
  '原図を縮小し、JPEG形式で保存しました。':
    'The original illustration was scaled down and saved as a JPEG.',
  '原図を縮小し、余白にある出題に関わる英語の注記を消しました。':
    'The original illustration was scaled down. English annotations in the margins that could reveal the answer were removed.',
  '骨に重なる英語の注記を周囲の色と陰影で補間しました。':
    'Areas where English labels overlapped bone were filled in using nearby colors and shading.',
  '背景を白に統一し、PNG形式で保存しました。':
    'The background was made uniformly white and the image was saved as a PNG.',
  '原図をJPEG形式に変換し、英語の注記がある余白をSVGの表示範囲から外しました。':
    'The original illustration was converted to JPEG. Margins containing English annotations were excluded from the SVG view.',
  '原図をJPEG形式に変換し、原語の注記がある余白をSVGの表示範囲から外しました。':
    'The original illustration was converted to JPEG. Margins containing original-language annotations were excluded from the SVG view.',
  '出題に関わる原語の注記を隠しました。':
    'Original-language annotations relevant to the quiz were hidden.',
  '原図をJPEG形式で掲載しています。':
    'The original illustration is shown in JPEG format.',
  '出題に関わる図中の文字を覆った出題用画像です。':
    'Text relevant to the quiz was masked in this version of the illustration.',
  '原図を使用しています。':
    'The original illustration was used.',
  '出題に関わる腸管の名称を図中で覆いました。':
    'Names of parts of the intestine relevant to the quiz were masked.',
  '出題に関わる英語注記を隠しました。':
    'English annotations relevant to the quiz were hidden.',
};

export function englishModification(description: string): string {
  return description.replace(/[^。]+。/gu, (sentence, offset) =>
    (offset ? ' ' : '') + (edits[sentence] ?? sentence));
}
