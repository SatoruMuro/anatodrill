import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { InterfaceLanguage, initialLanguage, rememberLanguage, syncLanguageUrl, type Language } from './lib/language';
import { hasEnglishContent, pageTitle } from './lib/learningMenu';
import imagesJson from './data/images.json';
import questionsJson from './data/questions.json';
import testSetsJson from './data/testSets.json';
import termsJson from './data/terms.json';
import { DrillMode } from './components/DrillMode';
import { StudyHistory } from './components/StudyHistory';
import { Backup } from './components/Backup';
import { Home } from './components/Home';
import { ImageCredits } from './components/ImageCredits';
import { LabelEditor } from './components/LabelEditor';
import { Navigation } from './components/Navigation';
import { PlateStudy } from './components/PlateStudy';
import { QuestionBrowser } from './components/QuestionBrowser';
import { ReviewMode } from './components/ReviewMode';
import { TestMode } from './components/TestMode';
import type { AnatomyImage, AnswerRecord, LearningData, Question, Term, TestAttempt, TestSet, ViewKey } from './types/anatodrill';
import { dueQuestions, progressKey, updateProgressRecord } from './lib/progress';
import { buildImageMap, buildTermMap } from './lib/questions';
import { loadLearningData, saveLearningData } from './lib/storage';

import { recordDay, studyTerms } from './lib/studyHistory';
import { initialLevel, rememberLevel } from './lib/levels';

const TeacherTools = lazy(() => import('./components/TeacherTools'));
const images = imagesJson as AnatomyImage[];
const testSets = testSetsJson as TestSet[];
const terms = termsJson as Term[];
const questions = questionsJson as Question[];
const bank = studyTerms(questions, terms);
const knownTermIds = new Set(terms.map((term) => term.id));
const originalTitle = document.title;
const initialSearchParams = new URLSearchParams(window.location.search);
const isDevMode = initialSearchParams.get('dev') === '1';
const assigned = initialSearchParams.getAll('test');
const assignment = assigned.length === 1 ? assigned[0] : assigned.length ? '' : null;
const teacher = initialSearchParams.get('teacher');
const isDirectChallenge = !isDevMode && assignment === null && initialSearchParams.get('challenge') === '10';

function initialView(): ViewKey {
  if (isDevMode) return 'label_editor';
  if (assignment !== null) return 'test';
  if (teacher) return 'teacher';
  if (isDirectChallenge) return 'challenge';
  const page = initialSearchParams.get('view');
  // A shared URL may open a practice session directly. In-app practice
  // keeps the original entry point on reload, including Challenge links.
  return page === 'history' || page === 'backup' || page === 'questions' ||
    page === 'drill' || page === 'review' ? page : 'home';
}

export function App() {
  const [view, setView] = useState<ViewKey>(initialView);
  const [learningData, setLearningData] = useState<LearningData>(() => recordDay(loadLearningData(knownTermIds), bank, new Date()));
  const [storageError, setStorageError] = useState(false);
  const [level, setLevel] = useState(() => initialLevel(isDirectChallenge ? initialSearchParams.get('level') : null));
  const challengeMode = view === 'challenge';
  const [language, setLanguage] = useState(() => initialLanguage(initialSearchParams.get('lang')));
  const japaneseOnly = !hasEnglishContent(view);
  const switchLanguage = (next: Language) => {
    setLanguage(next);
    rememberLanguage(next);
  };
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === 'en' ? pageTitle(view) : originalTitle;
  }, [language, view]);
  const termsById = useMemo(() => buildTermMap(terms), []);
  const imagesById = useMemo(() => buildImageMap(images), []);
  const isEditorMode = isDevMode;

  // Refresh the due list at local midnight even if the tab stays open.
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    return () => window.clearTimeout(timer);
  }, [today]);
  const needsReviewList = view === 'home' || view === 'review';
  const reviewItems = useMemo(
    () => needsReviewList ? dueQuestions(questions, learningData, termsById, today) : [],
    [needsReviewList, learningData, termsById, today],
  );

  useEffect(() => {
    try {
      saveLearningData(learningData);
      setStorageError(false);
    } catch {
      // A full browser store must not prevent a student from saving the PDF.
      setStorageError(true);
    }
  }, [learningData]);

  const recordAnswer = (record: AnswerRecord) => {
    const now = new Date();
    setLearningData((current) => {
      const key = progressKey(record.termId, record.choiceLanguageMode, record.modality);
      const next = {
        ...current,
        progress: {
          ...current.progress,
          [key]: updateProgressRecord(
            current.progress[key],
            record.termId,
            record.choiceLanguageMode,
            record.modality,
            record.correct,
            now,
          ),
        },
      };
      return record.modality === 'image' ? recordDay(next, bank, now, true) : next;
    });
  };

  const saveAttempt = (attempt: TestAttempt) => {
    setLearningData((current) =>
      ({
        ...current,
        attempts: [attempt, ...current.attempts],
      }),
    );
  };

  const importData = (data: LearningData) => {
    setLearningData(recordDay(data, bank, new Date()));
  };

  const closeEditor = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('dev');
    window.location.assign(url.toString());
  };

  useEffect(() => {
    const restoreView = (event: PopStateEvent) => {
      syncLanguageUrl(language);
      setView(event.state?.anatodrillView ?? initialView());
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', restoreView);
    return () => window.removeEventListener('popstate', restoreView);
  }, [language]);

  const navigate = (nextView: ViewKey) => {
    if (nextView !== view && !isDevMode && assignment === null && !teacher && !isDirectChallenge) {
      const url = new URL(window.location.href);
      const direct = nextView === 'history' || nextView === 'backup' || nextView === 'questions';
      if (direct || url.searchParams.has('view')) {
        if (direct) url.searchParams.set('view', nextView);
        else url.searchParams.delete('view');
        try {
          window.history.replaceState({ ...window.history.state, anatodrillView: view }, '', window.location.href);
          window.history.pushState({ anatodrillView: nextView }, '', url);
        } catch { /* Embedded previews can still switch views. */ }
      }
    }
    setView(nextView);
    window.scrollTo(0, 0);
  };

  return (
    <InterfaceLanguage.Provider value={language}>
      <Navigation onLanguage={switchLanguage} current={view} onNavigate={navigate} isDevMode={isEditorMode} />
      {storageError && (
        <div className="warning-band" role="alert">
          {language === 'en'
            ? 'This browser cannot save your progress. Save a backup before closing the page.'
            : 'このブラウザに学習履歴を保存できません。ページを閉じる前に、必要な合格証PDFやバックアップを保存してください。'}
        </div>
      )}
      {japaneseOnly && language === 'en' && (
        <p className="language-notice">This page is currently available in Japanese. Your language setting is still English.</p>
      )}
      {isEditorMode ? (
        <aside lang="ja" className="dev-mode-notice">
          <span>編集者モードです。一括更新JSON・CSVには、ラベルと要登録用語が一緒に保存されます。</span>
          <button className="secondary-button" type="button" onClick={closeEditor}>
            閉じる
          </button>
        </aside>
      ) : null}
      {view === 'home' ? (
        <Home
          level={level}
          onLevelChange={value => { rememberLevel(value); setLevel(value); }}
          bank={bank}
          questions={questions}
          data={learningData}
          reviewCount={reviewItems.length}
          onNavigate={navigate}
        />
      ) : null}
      {view === 'drill' || challengeMode ? (
        <DrillMode
          key={view}
          questions={questions}
          termsById={termsById}
          imagesById={imagesById}
          data={learningData}
          challengeMode={challengeMode}
          challengeLevel={level}
          onRecordAnswer={recordAnswer}
        />
      ) : null}
      {view === 'review' ? (
        <ReviewMode
          items={reviewItems}
          termsById={termsById}
          imagesById={imagesById}
          data={learningData}
          onRecordAnswer={recordAnswer}
        />
      ) : null}
      {japaneseOnly && (
        <InterfaceLanguage.Provider value="ja">
          <div lang="ja" className="japanese-content">
            {view === 'teacher' && (
              <Suspense fallback={<p className="page-shell">教員用ツールを読み込み中…</p>}>
                <TeacherTools questions={questions} terms={termsById} collect={teacher === 'collect'} />
              </Suspense>
            )}
            {view === 'test' ? (
              <TestMode
                code={assignment}
                questions={questions}
                termsById={termsById}
                imagesById={imagesById}
                onRecordAnswer={recordAnswer}
                onSaveAttempt={saveAttempt}
              />
            ) : null}
            {view === 'questions' ? (
              <QuestionBrowser questions={questions} termsById={termsById} imagesById={imagesById} testSets={testSets} />
            ) : null}
            {view === 'plates' ? <PlateStudy images={images} termsById={termsById} questions={questions} /> : null}
            {view === 'history' ? (
              <StudyHistory data={learningData} terms={terms} bank={bank} today={today}
                testSets={testSets} onBackup={() => navigate('backup')} />
            ) : null}
            {view === 'backup' ? (
              <Backup data={learningData} knownTermIds={knownTermIds} onImportData={importData}
                onHistory={() => navigate('history')} />
            ) : null}
            {view === 'credits' ? <ImageCredits images={images} /> : null}
            {isEditorMode && view === 'label_editor' ? <LabelEditor images={images} terms={terms} /> : null}
          </div>
        </InterfaceLanguage.Provider>
      )}
    </InterfaceLanguage.Provider>
  );
}
