import { useLanguage } from '../lib/language';
import { LevelPicker } from './LevelPicker';
import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import type { Question, Term } from '../types/anatodrill';
import {
  assignmentCode, assignmentPool, assignmentTitle, assignmentUrl, categoryChoices, defaultSettings,
  regionChoices, requiredCorrect, type Assignment,
} from '../lib/assignment';
import { CHOICE_LANGUAGE_OPTIONS, choiceLanguageModeLabel } from '../lib/choiceLanguage';
import { SubmissionPanel } from './SubmissionPanel';
import './teacher.css';

type Props = { questions: Question[]; terms: Map<string, Term>; collect: boolean };

function ChoiceGroup({ title, items, values, onChange }: {
  title: string; items: { value: string; label: string; englishLabel: string }[]; values: string[]; onChange: (values: string[]) => void;
}) {
  const { en, t } = useLanguage();
  function toggle(value: string) {
    if (values.includes(value)) return onChange(values.filter(v => v !== value));
    const next = values.filter(v => {
      if (value === 'vessel') return v !== 'artery' && v !== 'vein';
      if (value === 'artery' || value === 'vein') return v !== 'vessel';
      return true;
    });
    onChange([...next, value]);
  }
  return <fieldset className="teacher-group">
    <legend>{title} <small>{t('複数選択可', 'Select one or more')}</small></legend>
    <div className="teacher-pills">
      <button type="button" aria-pressed={!values.length} onClick={() => onChange([])}>{t('すべて', 'All')}</button>
      {items.map(o => <button type="button" key={o.value} aria-pressed={values.includes(o.value)}
        onClick={() => toggle(o.value)}>{en ? o.englishLabel : o.label}</button>)}
    </div>
  </fieldset>;
}

function qrImage(url: string) {
  const qr = qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  const canvas = document.createElement('canvas');
  const step = 18;
  canvas.width = canvas.height = (count + 8) * step;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#092D2A';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) ctx.fillRect((col + 4) * step, (row + 4) * step, step, step);
    }
  }
  return canvas.toDataURL('image/png');
}

function Distribution({code}: {code: string}) {
  const { language, t } = useLanguage();
  const url = assignmentUrl(code, language);
  const qr = useMemo(() => qrImage(url), [url]);
  const [message, setMessage] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(t('配布用URLをコピーしました。', 'Assignment link copied.'));
    } catch {
      setMessage(t('URL欄を選択し、コピーしてください。', 'Select the link and copy it manually.'));
    }
  };
  return <section className="teacher-share">
    <h3>{t('学生に配布', 'Share with students')}</h3>
    <img src={qr} alt={t('課題URLのQRコード', 'Assignment QR code')} />
    <a className="teacher-link" download={'AnatoDrill-' + code + '.png'} href={qr}>{t('QRコードを保存（PNG）', 'Download QR code (PNG)')}</a>
    <label>{t('配布用URL', 'Assignment link')}<input readOnly value={url} onFocus={e => e.target.select()} /></label>
    <button type="button" className="primary-button" onClick={copy}>{t('URLをコピー', 'Copy link')}</button>
    {message && <small role="status">{message}</small>}
    <a href={url} className="teacher-link" target="_blank" rel="noopener noreferrer">{t('学生用画面を確認 ↗', 'Preview student view ↗')}</a>
    <p>{t('配布したURLを控えてください。集計時に同じ課題かを照合できます。', 'This link opens the test in English. Keep it to check submissions against your assignment.')}</p>
  </section>;
}

export default function TeacherTools({questions, terms, collect}: Props) {
  const { language, en, t } = useLanguage();
  const [panel, setPanel] = useState(collect ? 'collect' : 'make');
  const [config, setConfig] = useState<Assignment>(() => en ? {...defaultSettings, mode: 'english'} : defaultSettings);
  const [code, setCode] = useState('');
  const [expected, setExpected] = useState<string | null>(null);
  const pool = useMemo(() => assignmentPool(questions, terms, config), [questions, terms, config]);
  const update = (patch: Partial<Assignment>) => {
    if (code && expected === null) setExpected(assignmentUrl(code, language));
    setCode('');
    setConfig(prev => ({...prev, ...patch}));
  };
  const {count, pass, mode} = config;
  const issue = !pool.length ? t('この条件に合う図の問題がありません。範囲を広げてください。', 'No questions match these settings. Try a broader selection.')
    : !Number.isInteger(count) || count < 1 || count > pool.length ?
      t(`問題数を1〜${pool.length}問の整数にしてください。`, `Enter a whole number from 1 to ${pool.length} for the question count.`)
    : !Number.isInteger(pass) || pass < 1 || pass > 100 ?
      t('合格基準を1〜100%の整数にしてください。', 'Enter a whole number from 1 to 100 for the pass mark.') : '';
  const generate = () => {
    if (issue) return;
    const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
    const next = assignmentCode(config, id);
    setCode(next);
    setExpected(null);
  };
  return <main className="page-shell teacher">
    <header className="teacher-top">
      <div><p className="eyebrow">AnatoDrill for teachers</p><h2>{t('教員用ツール', 'Teacher tools')}</h2></div>
      <div className="teacher-tabs">
        <button type="button" aria-pressed={panel === 'make'} onClick={() => setPanel('make')}>{t('課題を作成', 'Create assignment')}</button>
        <button type="button" aria-pressed={panel === 'collect'} onClick={() => setPanel('collect')}>{t('合格証を集計', 'Review certificates')}</button>
      </div>
    </header>
    <div hidden={panel !== 'make'}>
      <div className="teacher-layout">
        <section className="teacher-card">
          <h3>{t('出題条件', 'Test settings')}</h3>
          <LevelPicker value={config.levels ?? []} onChange={levels => update({levels})} />
          <ChoiceGroup title={t('解剖学的部位', 'Body region')} items={regionChoices} values={config.regions} onChange={regions => update({regions})} />
          <ChoiceGroup title={t('構造カテゴリ', 'Structure type')} items={categoryChoices} values={config.categories} onChange={categories => update({categories})} />
          <label>{t('選択肢の言語', 'Answer language')}
            <select value={mode} onChange={event => update({mode: event.target.value as Assignment['mode']})}>
              {CHOICE_LANGUAGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{en ? o.englishLabel : o.label}</option>)}
            </select>
          </label>
          <div className="teacher-numbers">
            <label>{t('問題数（問）', 'Questions')}<input type="number" min={1} max={pool.length} inputMode="numeric"
              value={count || ''} onChange={e => update({count: Number(e.target.value)})} /></label>
            <label>{t('合格基準（%）', 'Pass mark (%)')}<input type="number" min={1} max={100} inputMode="numeric"
              value={pass || ''} onChange={e => update({pass: Number(e.target.value)})} /></label>
          </div>
        </section>
        <aside className="teacher-card teacher-preview">
          <h3>{t('配布する課題', 'Assignment preview')}</h3>
          <p>{assignmentTitle(config, language)}<br/>{choiceLanguageModeLabel(mode, language)}</p>
          <div className="teacher-count" aria-live="polite">
            <span>{t('出題候補', 'Questions')} <b>{pool.length.toLocaleString(language)}{!en && '問'}</b></span>
            <span>{t('図版', 'Plates')} <b>{new Set(pool.map(q => q.imageId)).size}{!en && '枚'}</b></span>
          </div>
          {issue ? <p role="alert" className="error-text">{issue}</p> : <>
            <strong>{en ? `Pass with ${requiredCorrect(count, pass)} out of ${count} correct (${pass}%)`
              : `全${count}問中 ${requiredCorrect(count, pass)}問正解で合格（${pass}%）`}</strong>
            <p>{t('受験ごとにランダムに出題します。学生は合格証PDFを保存し、授業で指定された方法で提出します。', 'Each attempt draws questions at random. Students who pass download a PDF certificate and submit it as you instruct.')}</p>
          </>}
          {code ? <Distribution key={language} code={code} /> :
            <button type="button" className="primary-button" disabled={!!issue} onClick={generate}>{t('配布用URLとQRコードを作成', 'Create link and QR code')}</button>}
        </aside>
      </div>
    </div>
    <div hidden={panel !== 'collect'}>
      <SubmissionPanel expected={expected ?? (code ? assignmentUrl(code, language) : '')} onExpected={setExpected} />
    </div>
  </main>;
}
