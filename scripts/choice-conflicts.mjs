export const HIERARCHICAL_CHOICE_CONFLICTS = [
  ['scapula', 'pdf_kaibo3_1_c557ea56ae'], // Spine of scapula
  ['hip_bone', 'ilium'],
  ['hip_bone', 'ischium'],
  ['hip_bone', 'pubis'],
  ['vertebra', 'atlas'],
  ['vertebra', 'axis'],
  ['vertebra', 'cervical_vertebra'],
  ['vertebra', 'thoracic_vertebra'],
  ['vertebra', 'lumbar_vertebra'],
  ['triceps_brachii', 'long_head_of_triceps_brachii'],
  ['right_atrium', 'right_auricle'],
  ['cingulate_gyrus', 'isthmus_of_cingulate_gyrus'],
  ['pulmonary_artery', 'left_pulmonary_artery'],
  ['pulmonary_artery', 'right_pulmonary_artery'],
  ['descending_aorta', 'thoracic_aorta'],
  ['descending_aorta', 'abdominal_aorta'],
  ['gonadal_vein', 'ovarian_vein'],
  ['gonadal_vein', 'testicular_vein'],
];

// Check the reviewed Japanese names as well as IDs. Several plates share a
// Japanese label but distinguish its bone of origin in English and Latin.
const parts = new Map([
  ['椎骨', ['椎体', '棘突起', '椎弓根', '上関節突起', '下関節突起', '椎弓板', '横突起', '椎孔']],
  ['椎体', ['上肋骨窩', '下肋骨窩']],
  ['椎弓根', ['下椎切痕']],
  ['上関節突起', ['上関節面']],
  ['前弓', ['前結節', '歯突起窩']],
  ['後弓', ['後結節', '椎骨動脈溝']],
  ['横突起', ['横突孔', '横突肋骨窩']],
  ['歯突起', ['後関節面']],
  ['胸骨端', ['胸骨関節面']],
  ['肩峰端', ['肩峰関節面']],
  ['肩峰', ['鎖骨関節面']],
  ['上縁', ['肩甲切痕']],
  ['肩甲骨', ['上角', '内側縁', '下角', '肩甲下窩', '外側縁', '上縁', '肩甲切痕', '烏口突起', '肩峰', '鎖骨関節面', '関節窩', '関節下結節', '棘上窩', '棘下窩']],
  ['鎖骨', ['胸骨端', '鎖骨体', '肩峰端', '胸骨関節面', '肋鎖靱帯圧痕', '鎖骨下筋溝', '円錐靱帯結節', '菱形靱帯線', '肩峰関節面']],
  ['上腕骨', ['上腕骨頭', '解剖頸', '大結節', '小結節', '結節間溝', '外科頸', '三角筋粗面', '上腕骨体', '内側上顆', '外側上顆', '鈎突窩', '橈骨窩', '上腕骨滑車', '上腕骨小頭', '橈骨神経溝', '外側顆上稜', '内側顆上稜', '肘頭窩']],
  ['上腕骨体', ['三角筋粗面', '橈骨神経溝']],
  ['尺骨', ['肘頭']],
  ['大腿骨', ['大腿骨頭', '大腿骨頭窩', '大腿骨頸', '大転子', '小転子', '転子間線', '大腿骨体', '膝蓋面', '転子間稜', '粗線', '殿筋粗面', '膝窩面', '内側顆上線', '外側顆上線', '内側顆', '外側顆', '内側上顆', '外側上顆', '内転筋結節']],
  ['大腿骨頭', ['大腿骨頭窩']],
  ['大腿骨体', ['粗線', '殿筋粗面', '膝窩面', '内側顆上線', '外側顆上線']],
  ['膝蓋骨', ['膝蓋骨底', '膝蓋骨尖', '外側関節面']],
  ['肋骨', ['第一肋骨', '第二肋骨', '肋骨頭関節面', '肋骨頭稜', '肋骨頸', '肋骨結節', '肋骨角', '肋骨体', '肋骨溝']],
  ['肋骨体', ['肋骨角', '肋骨溝']],
  ['下顎骨', ['下顎体', '下顎角', '下顎頭', '下顎頸', '筋突起', '下顎枝']],
  ['下顎枝', ['筋突起', '下顎頭', '下顎頸']],
  ['側頭骨', ['茎状突起', '頬骨弓']],
  ['頬骨', ['頬骨弓']],
  ['寛骨', ['坐骨結節', '腸骨稜']],
  ['坐骨', ['坐骨結節']],
  ['腸骨', ['腸骨稜']],
  ['腓骨', ['腓骨頭']],
  ['踵骨', ['踵骨隆起']],
  ['横隔膜', ['腱中心', '大静脈孔', '食道裂孔', '大動脈裂孔', '右脚', '左脚', '肋骨部', '正中弓状靱帯']],
  ['腱中心', ['大静脈孔']],
  ['大内転筋', ['内転筋腱裂孔']],
  ['上腕二頭筋', ['上腕二頭筋腱膜']],
  ['陰茎', ['陰茎亀頭']],
]);

function includesPart(whole, part) {
  if (!whole || !part) return false;
  return parts.get(whole)?.includes(part) ||
    (whole.endsWith('筋') && part === whole + '腱') ||
    (whole.endsWith('筋腱') && part === whole.slice(0, -1) + 'の腱鞘');
}

export function choiceTermsConflict(firstTermId, secondTermId, termsById) {
  const a = termsById?.get(firstTermId)?.japanese;
  const b = termsById?.get(secondTermId)?.japanese;
  if (includesPart(a, b) || includesPart(b, a)) return true;
  return HIERARCHICAL_CHOICE_CONFLICTS.some(
    ([parentTermId, childTermId]) =>
      (firstTermId === parentTermId && secondTermId === childTermId) ||
      (firstTermId === childTermId && secondTermId === parentTermId),
  );
}

export function findChoiceConflicts(choiceIds, termsById) {
  const conflicts = [];
  for (let firstIndex = 0; firstIndex < choiceIds.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < choiceIds.length; secondIndex += 1) {
      const firstTermId = choiceIds[firstIndex];
      const secondTermId = choiceIds[secondIndex];
      if (choiceTermsConflict(firstTermId, secondTermId, termsById)) {
        conflicts.push([firstTermId, secondTermId]);
      }
    }
  }
  return conflicts;
}
