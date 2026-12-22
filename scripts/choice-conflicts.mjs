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

export function choiceTermsConflict(firstTermId, secondTermId) {
  return HIERARCHICAL_CHOICE_CONFLICTS.some(
    ([parentTermId, childTermId]) =>
      (firstTermId === parentTermId && secondTermId === childTermId) ||
      (firstTermId === childTermId && secondTermId === parentTermId),
  );
}

export function findChoiceConflicts(choiceIds) {
  const conflicts = [];
  for (let firstIndex = 0; firstIndex < choiceIds.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < choiceIds.length; secondIndex += 1) {
      const firstTermId = choiceIds[firstIndex];
      const secondTermId = choiceIds[secondIndex];
      if (choiceTermsConflict(firstTermId, secondTermId)) {
        conflicts.push([firstTermId, secondTermId]);
      }
    }
  }
  return conflicts;
}
