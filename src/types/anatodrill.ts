export type QuestionType =
  | 'text_mcq'
  | 'image_label_mcq'
  | 'image_hotspot'
  | 'image_number_mcq'
  | 'single_image_mcq';

export type ChoiceLanguageMode = 'trilingual' | 'japanese' | 'english' | 'latin' | 'bilingual';

export type SelectableChoiceLanguageMode = Exclude<ChoiceLanguageMode, 'bilingual'>;

export type LearningModality = 'text' | 'image';

export type DrillPreset = 'today10' | 'twenty' | 'weak10' | 'unlearned10' | 'all';

export type DrillQuestionFormat = 'all' | 'image' | 'numbered_plate' | 'hotspot';

export type ImageSourceType = 'placeholder' | 'gray_anatomy' | 'openstax' | 'wikimedia_commons' | 'other';

export interface Term {
  /** Approved vocabulary level. Independent of the student's progress.level. */
  difficulty?: import('../lib/levels').Difficulty;
  core?: boolean;
  id: string;
  japanese: string;
  english: string;
  latin: string;
  category: string;
  region: string;
  testSet: string | string[];
  explanation: string;
}

export interface Hotspot {
  x: number;
  y: number;
  radius: number;
  termId?: string;
}

export interface ImagePlateLabel {
  label: string;
  termId: string;
  x: number;
  y: number;
  note?: string;
}

export interface ImageStructureSuggestion {
  japanese: string;
  english: string;
  termId?: string;
}

export interface AnatomyImage {
  region?: string;
  id: string;
  file: string;
  title: string;
  source: string;
  sourceType: ImageSourceType;
  author: string;
  editionYear?: string | number;
  license: string;
  sourceUrl: string;
  modified: boolean;
  modificationDescription: string;
  labels: ImagePlateLabel[];
  suggestions: ImageStructureSuggestion[];
}

export interface Question {
  id: string;
  type: QuestionType;
  testSet: string;
  prompt: string;
  answerTermId: string;
  choices: string[];
  imageId?: string;
  plateRegion?: string;
  image?: string;
  targetLabel?: string;
  explanation?: string;
  hotspots?: Hotspot[];
}

export interface TestSet {
  id: string;
  titleJa: string;
  titleEn: string;
  descriptionJa: string;
  descriptionEn: string;
  category: string;
  region: string;
  passingScore: number;
  defaultQuestionCount: number;
  version: string;
  isActive: boolean;
  order: number;
}

export interface TermProgress {
  termId: string;
  choiceLanguageMode: ChoiceLanguageMode;
  modality: LearningModality;
  correctCount: number;
  wrongCount: number;
  lastAnsweredAt: string | null;
  lastImageId?: string;
  lastWrongAt: string | null;
  nextReviewAt: string | null;
  level: number;
}

// Snapshot the wording at submission so reissues survive edits to the question bank.
export interface TestAnswer {
  questionId: string;
  question: string;
  selected: string;
  answer: string;
  correct: boolean;
}

export interface TestAttempt {
  answers?: TestAnswer[];
  id: string;
  name: string;
  studentId: string;
  testSetId: string;
  testSetTitleJa: string;
  testSetVersion: string;
  choiceLanguageMode: ChoiceLanguageMode;
  completedAt: string;
  total: number;
  correct: number;
  score: number;
  passingScore: number;
  passed: boolean;
  durationSeconds: number;
  certificateId: string;
  appVersion: string;
}

export interface TestResultRecord {
  appVersion: string;
  certificateId: string;
  name: string;
  studentId: string;
  testSetId: string;
  testSetTitleJa: string;
  testSetVersion: string;
  choiceLanguageMode: ChoiceLanguageMode;
  choiceLanguageLabel: string;
  dateTime: string;
  totalQuestions: number;
  correctAnswers: number;
  scorePercentage: number;
  passingScore: number;
  pass: boolean;
  durationSeconds: number;
}

export interface DailyStudy {
  answers: number;
  mastered: number;
}

export interface LearningData {
  daily?: Record<string, DailyStudy>;
  schemaVersion: 2;
  progress: Record<string, TermProgress>;
  attempts: TestAttempt[];
}

export interface AnswerRecord {
  selectedTermId?: string;
  point?: { x: number; y: number };
  questionId: string;
  imageId?: string;
  termId: string;
  choiceLanguageMode: ChoiceLanguageMode;
  modality: LearningModality;
  correct: boolean;
}

export type ViewKey =
  | 'home'
  | 'challenge'
  | 'drill'
  | 'review'
  | 'test'
  | 'teacher'
  | 'questions'
  | 'plates'
  | 'history'
  | 'backup'
  | 'credits'
  | 'label_editor';

export interface TestParticipant {
  name: string;
  studentId: string;
}

export interface CertificatePayload {
  answers?: TestAnswer[];
  durationSeconds: number;
  certificateId: string;
  participant: TestParticipant;
  testSetId: string;
  testSetTitle: string;
  language: 'ja' | 'en';
  testSetVersion: string;
  choiceLanguageLabel: string;
  completedAt: string;
  total: number;
  correct: number;
  score: number;
  passingScore: number;
  passed: boolean;
  appVersion: string;
}
