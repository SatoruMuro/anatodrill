import { getDocument, GlobalWorkerOptions, PDFWorker } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { certificateText } from './certificateText';
import type { Language } from './language';
import { compact, type ReadError, type Certificate, type ResponseRow, type Submission } from './submissions';

GlobalWorkerOptions.workerSrc = workerUrl;
type Part = { x: number; y: number; text: string };

class FormatError extends Error {
  constructor(readonly reason: ReadError) { super(reason); }
}

function requireField(ok: unknown, message: ReadError = 'invalid'): asserts ok {
  if (!ok) throw new FormatError(message);
}

function join(parts: Part[]) {
  return parts.map(p => p.text).join(' ').trim();
}

// Read the printed certificate, including PDFs issued before assignment links existed.
function readSummary(pages: Part[][], id: string, language: Language): Certificate {
  const en = language === 'en';
  const text = certificateText[language];
  const page = pages[0];
  const summary = (left: number, right: number) =>
    compact(join(page.filter(p => p.y === 211 && p.x >= left && p.x < right)));
  const score = summary(36, 166).match(/^([\d.]+)%$/);
  const count = summary(166, 298).match(en ? /^(\d+)\/(\d+)$/ : /^(\d+)\/(\d+)問$/);
  const pass = summary(298, 428).match(/^(\d+)%$/);
  requireField(score && count && pass && summary(428, 560) === text.passed);
  const fields = new Map<string, string>();
  for (const parts of pages) {
    const labels = parts.filter(p => p.x === 45 && p.y > 120 && p.y < 705);
    labels.forEach((p, i) => {
      const end = (labels[i+1]?.y ?? 734) - 20;
      const value = join(parts.filter(v => v.x >= 183 && v.y >= p.y - 1 && v.y < end));
      fields.set(compact(p.text), value);
    });
  }
  function field(key: keyof typeof text.fields) {
    const value = fields.get(compact(text.fields[key]));
    requireField(value, key);
    return value;
  }
  const time = compact(field('duration')).match(en ? /^(\d+)min(\d+)s$/ : /^(\d+)分(\d+)秒$/);
  const code = fields.has(compact(text.fields.assignment)) ? compact(field('assignment')).split('/')[0] : '';
  const studentId = field('studentId');
  requireField(time && Number(count[2]) > 0 && Number(count[1]) <= Number(count[2]) && Number(score[1]) <= 100);
  return {
    interfaceLanguage: language,
    name: field('name'), studentId: studentId === text.noId ? '' : studentId,
    date: field('completed'), duration: Number(time[1]) * 60 + Number(time[2]),
    scope: field('test'), language: field('language'), code,
    score: Number(score[1]), correct: Number(count[1]), total: Number(count[2]),
    pass: Number(pass[1]), id, answers: [],
  };
}

function appendAnswers(parts: Part[], answers: ResponseRow[], language: Language) {
  const text = certificateText[language];
  const body = parts.filter(p => p.y > 135 && p.y < 783);
  // PDF drawing order starts each row with its number, then the three cells and verdict.
  const starts = body.flatMap((p, i) => p.x < 63 && /^\d+$/.test(p.text) ? [i] : []);
  requireField(starts.length, 'answerRows');
  starts.forEach((index, i) => {
    const row = body.slice(index, starts[i+1]);
    const cell = (left: number, right: number) => join(row.filter(p => p.x >= left && p.x < right));
    const question = cell(64, 227), selected = cell(227, 370), answer = cell(370, 515);
    const verdict = compact(cell(515, 560));
    requireField(Number(row[0].text) === answers.length + 1 && question && selected && answer &&
      (verdict === text.correct || verdict === text.incorrect), 'order');
    answers.push({question, selected, answer, correct: verdict === text.correct});
  });
}

async function readOne(file: File, worker: PDFWorker) {
  const loading = getDocument({
    data: new Uint8Array(await file.arrayBuffer()), worker, disableFontFace: true,
    isEvalSupported: false, useWasm: false, useSystemFonts: false, enableXfa: false,
  });
  // A password-protected document must not block the rest of the batch.
  loading.onPassword = (update: (error: Error) => void) => update(new Error('Password required'));
  try {
    const pdf = await loading.promise;
    const summary: Part[][] = [];
    const answers: ResponseRow[] = [];
    let id = '';
    let language: Language = 'ja';
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const {items} = await page.getTextContent();
      const parts: Part[] = [];
      for (const item of items) {
        if ('str' in item && item.str.trim()) {
          parts.push({ x: Math.round(item.transform[4]), y: Math.round(page.view[3] - item.transform[5]), text: item.str.trim() });
        }
      }
      page.cleanup();
      const at = (y: number, min: number, max: number) =>
        compact(join(parts.filter(p => p.y === y && p.x >= min && p.x < max)));
      requireField(at(54, 25, 110) === 'AnatoDrill');
      const heading = at(91, 25, 420);
      if (n === 1 && heading === compact(certificateText.en.title)) language = 'en';
      const text = certificateText[language];
      const footer = at(808, 25, 490).match(new RegExp('^' + compact(text.id) + '(AD-[A-Z0-9-]+)$', 'i'));
      requireField(footer && at(808, 490, 560) === n + '/' + pdf.numPages, 'pages');
      if (n === 1) id = footer[1];
      requireField(id === footer[1], 'idMismatch');
      if (n === 1) {
        requireField(heading === compact(text.title));
        summary.push(parts);
      } else if (!answers.length && heading === compact(text.continued)) {
        summary.push(parts);
      } else {
        requireField(heading === compact(text.sheet), 'answerPage');
        appendAnswers(parts, answers, language);
      }
    }
    const certificate = readSummary(summary, id, language);
    return { ...certificate, answers };
  } finally {
    await loading.destroy();
  }
}

export async function readBatch(files: File[], progress: (n: number) => void) {
  const results: Submission[] = [];
  const worker = new PDFWorker();
  try {
    for (const file of files) {
      try {
        results.push({ file: file.name, certificate: await readOne(file, worker) });
      } catch (error) {
        results.push({ file: file.name, error: error instanceof FormatError ? error.reason : 'unreadable' });
      }
      progress(results.length);
    }
    return results;
  } finally {
    worker.destroy();
  }
}
