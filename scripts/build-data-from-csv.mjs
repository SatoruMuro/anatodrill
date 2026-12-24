import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { choiceTermsConflict } from './choice-conflicts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const csvRoot = join(root, 'content', 'csv');
const dataRoot = join(root, 'src', 'data');

function readText(path) {
  return readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
}

function parseCsv(text, sourceName) {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        value += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        value += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n') {
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else if (char === '\r') {
      if (next === '\n') {
        continue;
      }
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }

  if (inQuotes) {
    throw new Error(`${sourceName}: unterminated quoted field.`);
  }

  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }

  const meaningfulRows = rows.filter((items) => items.some((item) => item.trim() !== ''));
  if (meaningfulRows.length === 0) {
    return [];
  }

  const headers = meaningfulRows[0].map((header) => header.trim());
  return meaningfulRows.slice(1).map((items, rowIndex) => {
    const record = {};
    headers.forEach((header, columnIndex) => {
      record[header] = items[columnIndex] ?? '';
    });

    if (items.length > headers.length) {
      throw new Error(`${sourceName}: row ${rowIndex + 2} has more columns than the header.`);
    }

    return record;
  });
}

function readCsv(fileName) {
  return parseCsv(readText(join(csvRoot, fileName)), fileName);
}

function emptyToUndefined(value) {
  const text = String(value ?? '').trim();
  return text === '' ? undefined : text;
}

function parseNumber(value, fieldName, rowId) {
  const text = emptyToUndefined(value);
  if (text === undefined) {
    return undefined;
  }

  const parsed = Number(text);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${rowId}: ${fieldName} must be numeric.`);
  }
  return parsed;
}

function parseBoolean(value, fieldName, rowId) {
  const text = String(value ?? '').trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(text)) {
    return true;
  }
  if (['false', '0', 'no', 'n'].includes(text)) {
    return false;
  }
  throw new Error(`${rowId}: ${fieldName} must be true or false.`);
}

function parsePipeArray(value) {
  const text = String(value ?? '').trim();
  if (text === '') {
    return [];
  }
  return text
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePipeScalarOrArray(value) {
  const items = parsePipeArray(value);
  return items.length <= 1 ? items[0] ?? '' : items;
}

function normalizeTermReference(value) {
  return String(value ?? '').trim().toLowerCase();
}

function resolveTermReference(value, terms, context) {
  const rawValue = String(value ?? '').trim();
  if (!rawValue) {
    throw new Error(`${context}: termId or anatomical name is required.`);
  }

  const normalizedValue = normalizeTermReference(rawValue);
  const idMatches = terms.filter((term) => normalizeTermReference(term.id) === normalizedValue);
  if (idMatches.length === 1) {
    return idMatches[0];
  }
  if (idMatches.length > 1) {
    throw new Error(`${context}: duplicate term ID "${rawValue}" exists in terms.csv.`);
  }

  const matches = new Map();
  for (const term of terms) {
    const searchableValues = [term.japanese, term.english, term.latin].map(normalizeTermReference);
    if (searchableValues.includes(normalizedValue)) {
      matches.set(term.id, term);
    }
  }

  const completeMatches = [...matches.values()].filter(termHasCompleteNames);
  if (completeMatches.length === 1) {
    return completeMatches[0];
  }
  if (completeMatches.length > 1) {
    throw new Error(
      `${context}: term reference "${rawValue}" is ambiguous. Complete matches: ${completeMatches
        .map((term) => term.id)
        .join(', ')}.`,
    );
  }

  if (matches.size === 1) {
    return [...matches.values()][0];
  }

  if (matches.size === 0) {
    throw new Error(
      `${context}: term reference "${rawValue}" was not found in terms.csv by id, japanese, english, or latin.`,
    );
  }

  throw new Error(`${context}: term reference "${rawValue}" is ambiguous. Matches: ${[...matches.keys()].join(', ')}.`);
}

function parseOptionalHotspots(value, rowId) {
  const text = String(value ?? '').trim();
  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${rowId}: hotspots must be valid JSON when provided. ${error.message}`);
  }
}

function sortByOrderThenId(a, b) {
  const orderDiff = (a.order ?? 0) - (b.order ?? 0);
  return orderDiff === 0 ? String(a.id).localeCompare(String(b.id)) : orderDiff;
}

function buildTerms() {
  return readCsv('terms.csv').map((row) => ({
    id: row.id,
    japanese: row.japanese,
    english: row.english,
    latin: row.latin,
    category: row.category,
    region: row.region,
    testSet: parsePipeScalarOrArray(row.testSet),
    explanation: row.explanation,
  }));
}

function markCoreTerms(terms, questions, plateRows) {
  const termsById = new Map(terms.map(term => [term.id, term]));
  const answers = new Set(questions.map(question => question.answerTermId));
  // These explicit answers are validated and added after vocabulary enrichment.
  for (const row of plateRows) answers.add(row.termId);
  const rows = readCsv('core_terms.csv');
  for (const { termId, japanese } of rows) {
    const term = termsById.get(termId);
    if (!term || term.core || term.japanese !== japanese || !term.english || !term.latin || !answers.has(termId)) {
      throw new Error(`Invalid, duplicate or untested core term: ${termId} (${japanese})`);
    }
    term.core = true;
  }
  if (rows.length < 10) throw new Error('Not enough core terms for the challenge');
}

// Enrich reference terms after generating plate questions. New vocabulary must
// not silently activate a label or change distractors on an existing plate.
function addCorePractice(terms, questions) {
  const rows = readCsv('core_practice.csv');
  const byId = new Map(terms.map(term => [term.id, term]));
  const answers = new Set(questions.map(question => question.answerTermId));
  for (const row of rows) {
    const { termId: id, japanese, english, latin, category, region, testSet, explanation } = row;
    const current = byId.get(id);
    if (answers.has(id) || !id || !japanese || !english || !latin || !explanation ||
        (current && (!isReferenceOnlyTerm(current) || current.japanese !== japanese || current.english || current.latin)) ||
        (!current && !id.startsWith('core_'))) {
      throw new Error(`Missing fields or conflicting core term: ${id}`);
    }
    // The reference list includes typographic variants and sex markers.
    // Keep Japanese parentheses around alternate names in learner-facing labels.
    const displayName = japanese.normalize('NFKC').replace(/[♀♂]$/, '').replace(/\(([^()]+)\)/g, '（$1）');
    const term = { id, japanese: displayName, english, latin, category, region, testSet, explanation, core: true };
    if (current) Object.assign(current, term);
    else {
      terms.push(term);
      byId.set(id, term);
    }
    answers.add(id);
  }

  for (const { termId, testSet, prompt, distractors, explanation } of rows) {
    const choices = [termId, ...parsePipeArray(distractors)];
    if (!prompt || prompt.includes(byId.get(termId).japanese) || choices.length !== 4) {
      throw new Error(`Check core question or choices: ${termId}`);
    }
    for (const language of ['japanese', 'english', 'latin']) {
      const names = choices.map(id => byId.get(id)?.[language]?.normalize('NFKC').trim().toLowerCase());
      if (!names.every(Boolean) || new Set(names).size !== 4) {
        throw new Error(`Missing or duplicate ${language} choice: ${termId}`);
      }
    }
    questions.push({
      id: `q_practice_${termId}`, type: 'text_mcq', testSet, prompt,
      answerTermId: termId, choices, explanation,
    });
  }
}

// Some core terms only acquire their full names in addCorePractice. Load
// these labels afterwards so existing plates keep their original choices.
function addCorePlateQuestions(terms, images, questions, plateRows) {
  const termsById = new Map(terms.map(term => [term.id, term]));
  const imagesById = new Map(images.map(image => [image.id, image]));
  const regions = new Set(images.map(image => image.region));
  for (const row of plateRows) {
    const { imageId, label, termId, note, testSet, explanation } = row;
    const image = imagesById.get(imageId);
    const term = termsById.get(termId);
    const key = `core_plate_labels.csv: ${imageId}#${label}`;
    const choices = [termId, ...parsePipeArray(row.distractors)];
    if (!image?.region || !label || image.labels.some(entry => entry.label === label)) {
      throw new Error(`${key}: unknown plate, missing region, or invalid label`);
    }
    // A reviewed plate can mix core and extended vocabulary. Older rows default to core.
    const scope = row.scope || 'core';
    if (!term || scope !== (term.core ? 'core' : 'all') || term.japanese !== note || !explanation || choices.length !== 4 ||
        new Set(choices).size !== 4 || choices.some(id => !termHasCompleteNames(termsById.get(id)))) {
      throw new Error(`${key}: check answer scope, names, choices and explanation`);
    }
    const x = parseNumber(row.x, 'x', key);
    const y = parseNumber(row.y, 'y', key);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error(`${key}: invalid position`);
    // One plate can span several regions, e.g. the chest and abdomen in Sobotta 245.
    const plateRegion = emptyToUndefined(row.plateRegion) ?? image.region;
    if (!regions.has(plateRegion)) throw new Error(`${key}: unknown plate region ${plateRegion}`);
    image.labels.push({ label, termId, x, y, note });
    questions.push({
      id: generatedQuestionId(imageId, label, termId),
      type: 'image_number_mcq', testSet, prompt: row.prompt?.trim() || `図中の「${label}」で示す構造はどれか。`,
      answerTermId: termId, choices, imageId, targetLabel: label, explanation, plateRegion,
    });
  }
}

function buildAuthoredQuestions() {
  return readCsv('questions.csv').map((row) => {
    const question = {
      id: row.id,
      type: row.type,
      testSet: row.testSet,
      prompt: row.prompt,
      answerTermId: row.answerTermId,
      choices: parsePipeArray(row.choices),
    };

    const imageId = emptyToUndefined(row.imageId);
    const targetLabel = emptyToUndefined(row.targetLabel);
    const explanation = emptyToUndefined(row.explanation);
    const hotspots = parseOptionalHotspots(row.hotspots, `Question ${row.id}`);

    if (imageId) {
      question.imageId = imageId;
    }
    if (targetLabel && row.type !== 'single_image_mcq') {
      question.targetLabel = targetLabel;
    }
    if (explanation) {
      question.explanation = explanation;
    }
    if (hotspots) {
      question.hotspots = hotspots;
    }

    return question;
  });
}

function termHasCompleteNames(term) {
  return Boolean(term?.japanese?.trim() && term?.english?.trim() && term?.latin?.trim());
}

function testSetForTerm(term) {
  const category = String(term?.category ?? '').toLowerCase();
  const region = String(term?.region ?? '').toLowerCase();

  if (category.includes('muscle')) {
    return 'basic_muscle';
  }
  if (region.includes('head') || region.includes('neck')) {
    return 'basic_head';
  }
  if (region.includes('upper limb')) {
    return 'basic_upper';
  }
  // Pelvic viscera belong to the trunk set. Retain the existing pelvic girdle routing.
  if (region === 'pelvis' && category === 'viscera') {
    return 'basic_trunk';
  }
  if (region.includes('lower limb') || region.includes('knee') || region.includes('pelvis')) {
    return 'basic_lower';
  }
  if (region.includes('trunk') || region.includes('thorax') || region.includes('spine') || region.includes('back')) {
    return 'basic_trunk';
  }

  const configuredTestSets = Array.isArray(term?.testSet) ? term.testSet : [term?.testSet];
  return configuredTestSets.find((testSet) => testSet && testSet !== 'pdf_reference_terms') ?? 'osteology_basic';
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function isReferenceOnlyTerm(term) {
  const configuredTestSets = Array.isArray(term?.testSet) ? term.testSet : [term?.testSet];
  return configuredTestSets.length > 0 && configuredTestSets.every((testSet) => testSet === 'pdf_reference_terms');
}

function generatedChoiceIds(answerTermId, image, terms, byId) {
  const quizReadyTermIds = new Set(
    terms.filter((term) => termHasCompleteNames(term) && !isReferenceOnlyTerm(term)).map((term) => term.id),
  );
  const imageTermIds = uniqueValues(image.labels.map((label) => label.termId)).filter((termId) =>
    quizReadyTermIds.has(termId),
  );
  const answerIndex = imageTermIds.indexOf(answerTermId);
  const rotatedImageTerms =
    answerIndex >= 0
      ? [...imageTermIds.slice(answerIndex + 1), ...imageTermIds.slice(0, answerIndex)]
      : imageTermIds;
  const answerTerm = byId.get(answerTermId);
  const eligibleTerms = terms.filter(
    (term) => term.id !== answerTermId && termHasCompleteNames(term) && !isReferenceOnlyTerm(term),
  );
  const sameRegionAndCategory = eligibleTerms
    .filter((term) => term.region === answerTerm?.region && term.category === answerTerm?.category)
    .map((term) => term.id);
  const sameCategory = eligibleTerms.filter((term) => term.category === answerTerm?.category).map((term) => term.id);
  // Include a plausible alternative even when the next three pins are unrelated.
  // Only use reference entries as peers if they are also trilingual targets on this plate.
  const platePeers = image.labels.map(label => label.termId).filter(id =>
    id !== answerTermId && byId.get(id)?.category === answerTerm.category && termHasCompleteNames(byId.get(id)),
  );
  // Broad categories can otherwise introduce options from unrelated body regions.
  const localOnly = ['fascia', 'landmark', 'tendon'].includes(answerTerm.category);
  const alternatives = [
    ...rotatedImageTerms.filter(id => byId.get(id).category === answerTerm.category),
    ...platePeers,
    ...sameRegionAndCategory,
    ...(localOnly ? [] : sameCategory),
  ];
  const conflicts = (a, b) => choiceTermsConflict(a, b, byId) || ['japanese', 'english', 'latin'].some(
    lang => byId.get(a)[lang].trim().toLowerCase() === byId.get(b)[lang].trim().toLowerCase(),
  );
  const peer = alternatives.find(id => !conflicts(answerTermId, id));
  // Compare both axes of the knee using the four named genicular branches.
  const genicularBranch = /^(superior|inferior)_(medial|lateral)_genicular_artery$/;
  const kneeChoices = genicularBranch.test(answerTermId) ? sameRegionAndCategory.filter(id => genicularBranch.test(id)) : [];
  const candidates = uniqueValues([
    ...kneeChoices,
    ...(peer && !rotatedImageTerms.slice(0, 3).includes(peer) ? [peer] : []),
    ...rotatedImageTerms,
    ...sameRegionAndCategory,
    ...sameCategory,
    ...eligibleTerms.map((term) => term.id),
  ]).filter((termId) => termId !== answerTermId);

  const choices = [answerTermId];
  for (const candidate of candidates) {
    if (choices.some(choice => conflicts(choice, candidate))) {
      continue;
    }
    choices.push(candidate);
    if (choices.length === 4) {
      break;
    }
  }

  return choices;
}

function generatedQuestionId(imageId, label, termId) {
  const safePart = (value) => String(value).replace(/[^a-zA-Z0-9_-]+/g, '_');
  return `q_auto_${safePart(imageId)}_label_${safePart(label)}_${safePart(termId)}`;
}

function buildQuestions(terms, images) {
  const termsById = new Map(terms.map((term) => [term.id, term]));
  const authoredQuestions = buildAuthoredQuestions().map((question) => {
    if (question.type !== 'image_number_mcq') {
      return question;
    }

    const answerTerm = termsById.get(question.answerTermId);
    return answerTerm ? { ...question, testSet: testSetForTerm(answerTerm) } : question;
  });
  const coveredLabels = new Set(
    authoredQuestions
      .filter((question) => question.type === 'image_number_mcq' && question.imageId && question.targetLabel)
      .map((question) => `${question.imageId}:${question.targetLabel}`),
  );
  const generatedQuestions = [];

  for (const image of images) {
    for (const label of image.labels) {
      const labelKey = `${image.id}:${label.label}`;
      if (coveredLabels.has(labelKey)) {
        continue;
      }

      const answerTerm = termsById.get(label.termId);
      if (!answerTerm) {
        throw new Error(`Image label ${labelKey}: termId "${label.termId}" does not exist.`);
      }
      if (!termHasCompleteNames(answerTerm)) {
        // Reference-only terms are still valid plate labels. They become quiz
        // questions only after their Japanese, English, and Latin names are complete.
        continue;
      }

      const choices = generatedChoiceIds(answerTerm.id, image, terms, termsById);
      if (choices.length < 4) {
        throw new Error(`Image label ${labelKey}: could not generate four answer choices.`);
      }

      generatedQuestions.push({
        id: generatedQuestionId(image.id, label.label, answerTerm.id),
        type: 'image_number_mcq',
        testSet: testSetForTerm(answerTerm),
        prompt: `図中の「${label.label}」で示す構造はどれか。`,
        answerTermId: answerTerm.id,
        choices,
        imageId: image.id,
        targetLabel: label.label,
        explanation: `番号${label.label}は${answerTerm.japanese}を示しています。${answerTerm.explanation}`,
      });
      coveredLabels.add(labelKey);
    }
  }

  const regions = new Map(images.map(image => [image.id, image.region]));
  return [...authoredQuestions, ...generatedQuestions].map(question => {
    if (question.imageId && termsById.get(question.answerTermId)?.region === 'general') {
      return { ...question, plateRegion: regions.get(question.imageId) };
    }
    return question;
  });
}

function buildImages(terms) {
  const labelsByImageId = new Map();
  for (const row of readCsv('image_labels.csv')) {
    const imageId = row.imageId;
    if (!labelsByImageId.has(imageId)) {
      labelsByImageId.set(imageId, []);
    }

    const context = `Image label ${imageId}:${row.label}`;
    const rawTermReference = String(row.termId ?? '').trim();
    const resolvedTerm = resolveTermReference(rawTermReference, terms, context);
    const label = {
      label: row.label,
      termId: resolvedTerm.id,
      x: parseNumber(row.x, 'x', context),
      y: parseNumber(row.y, 'y', context),
    };

    const note = emptyToUndefined(row.note) ?? (rawTermReference === resolvedTerm.japanese ? rawTermReference : undefined);
    if (note) {
      label.note = note;
    }

    labelsByImageId.get(imageId).push(label);
  }

  const suggestionsByImageId = new Map();
  const completeSuggestionTerms = terms.filter(termHasCompleteNames);
  for (const row of readCsv('image_suggestions.csv')) {
    const imageId = String(row.imageId ?? '').trim();
    if (!imageId) {
      throw new Error('image_suggestions.csv: imageId is required.');
    }
    if (suggestionsByImageId.has(imageId)) {
      throw new Error(`image_suggestions.csv: duplicate imageId "${imageId}".`);
    }

    const suggestions = parsePipeArray(row.suggestions).map((item, index) => {
      const separatorIndex = item.indexOf('::');
      if (separatorIndex <= 0 || separatorIndex === item.length - 2) {
        throw new Error(
          `Image suggestion ${imageId}:${index + 1}: use the format "Japanese::English".`,
        );
      }

      const japanese = item.slice(0, separatorIndex).trim();
      const english = item.slice(separatorIndex + 2).trim();
      if (!japanese || !english) {
        throw new Error(`Image suggestion ${imageId}:${index + 1}: Japanese and English are required.`);
      }

      const normalizedJapanese = normalizeTermReference(japanese);
      const normalizedEnglish = normalizeTermReference(english);
      const exactPairMatches = completeSuggestionTerms.filter(
        (term) =>
          normalizeTermReference(term.japanese) === normalizedJapanese &&
          normalizeTermReference(term.english) === normalizedEnglish,
      );
      if (exactPairMatches.length !== 1) {
        throw new Error(
          `Image suggestion ${imageId}:${index + 1}: "${japanese}::${english}" must match exactly one term with Japanese, English, and Latin names in terms.csv. Matches: ${exactPairMatches
            .map((term) => term.id)
            .join(', ') || 'none'}.`,
        );
      }
      const resolvedTerm = exactPairMatches[0];

      return {
        japanese,
        english,
        termId: resolvedTerm.id,
      };
    });

    suggestionsByImageId.set(imageId, suggestions);
  }

  const images = readCsv('images.csv').map((row) => {
    const image = {
      id: row.id,
      file: row.file,
      title: row.title,
      region: row.region,
      source: row.source,
      sourceType: row.sourceType,
      author: row.author,
      license: row.license,
      sourceUrl: row.sourceUrl,
      modified: parseBoolean(row.modified, 'modified', `Image ${row.id}`),
      modificationDescription: row.modificationDescription,
      labels: labelsByImageId.get(row.id) ?? [],
      suggestions: suggestionsByImageId.get(row.id) ?? [],
    };

    const editionYear = parseNumber(row.editionYear, 'editionYear', `Image ${row.id}`);
    image.editionYear = editionYear ?? row.editionYear;

    return image;
  });

  const imageIds = new Set(images.map((image) => image.id));
  for (const imageId of suggestionsByImageId.keys()) {
    if (!imageIds.has(imageId)) {
      throw new Error(`image_suggestions.csv: imageId "${imageId}" does not exist in images.csv.`);
    }
  }

  return images;
}

function buildTestSets() {
  return readCsv('test_sets.csv')
    .map((row) => ({
      id: row.id,
      titleJa: row.titleJa,
      titleEn: row.titleEn,
      descriptionJa: row.descriptionJa,
      descriptionEn: row.descriptionEn,
      category: row.category,
      region: row.region,
      passingScore: parseNumber(row.passingScore, 'passingScore', `TestSet ${row.id}`),
      defaultQuestionCount: parseNumber(row.defaultQuestionCount, 'defaultQuestionCount', `TestSet ${row.id}`),
      version: row.version,
      isActive: parseBoolean(row.isActive, 'isActive', `TestSet ${row.id}`),
      order: parseNumber(row.order, 'order', `TestSet ${row.id}`),
    }))
    .sort(sortByOrderThenId);
}

// Attach the approved level after core_practice has filled in or created terms.
// A new term requires an explicit choice, even if it does not have a question yet.
function applyTermLevels(terms, illustrated) {
  const levels = new Map([['初級', 'beginner'], ['中級', 'intermediate'], ['上級', 'advanced']]);
  const byId = new Map(terms.map(term => [term.id, term]));
  const seen = new Set();
  for (const { termId, japanese, level, review } of readCsv('term_levels.csv')) {
    const term = byId.get(termId);
    if (!term || seen.has(termId) || term.japanese !== japanese) {
      throw new Error('term_levels.csv: unknown, duplicate or renamed term ' + termId + ' (' + japanese + ')');
    }
    seen.add(termId);
    if (level === '対象外' && review === '対象外') continue;
    if (!['承認済', '仮分類'].includes(review)) throw new Error('term_levels.csv: invalid review for ' + termId);
    if (!levels.has(level)) throw new Error('term_levels.csv: invalid level for ' + termId);
    term.difficulty = levels.get(level);
  }
  for (const term of terms) {
    if (!seen.has(term.id)) throw new Error('term_levels.csv: add a level for ' + term.id + ' (' + term.japanese + ')');
  }
  for (const q of illustrated) {
    for (const id of [q.answerTermId, ...(q.choices ?? [])]) {
      if (!byId.get(id)?.difficulty) throw new Error('term_levels.csv: ' + q.id + ' uses an unclassified term ' + id);
    }
  }
}

function writeJson(fileName, value) {
  mkdirSync(dataRoot, { recursive: true });
  writeFileSync(join(dataRoot, fileName), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

try {
  const terms = buildTerms();
  const images = buildImages(terms);
  const questions = buildQuestions(terms, images);
  const plateRows = readCsv('core_plate_labels.csv');
  markCoreTerms(terms, questions, plateRows);
  addCorePractice(terms, questions);
  addCorePlateQuestions(terms, images, questions, plateRows);
  const testSets = buildTestSets();

  // Preserve the source bank and vocabulary needed by older progress and backups.
  // Every learner-facing mode consumes this single illustrated question bank.
  const illustrated = questions.filter(q => q.type !== 'text_mcq');
  applyTermLevels(terms, illustrated);
  writeJson('terms.json', terms);
  writeJson('questions.json', illustrated);
  writeJson('images.json', images);
  writeJson('testSets.json', testSets);

  console.log(
    `Built JSON data from CSV: ${terms.length} terms, ${illustrated.length} illustrated questions (${questions.length - illustrated.length} text questions archived), ${images.length} images, ${testSets.length} test sets.`,
  );
} catch (error) {
  console.error(`Failed to build JSON data from CSV: ${error.message}`);
  process.exit(1);
}
