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
  title: string; items: { value: string; label: string }[]; values: string[]; onChange: (values: string[]) => void;
}) {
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
    <legend>{title} <small>複数選択可</small></legend>
    <div className="teacher-pills">
      <button type="button" aria-pressed={!values.length} onClick={() => onChange([])}>すべて</button>
      {items.map(o => <button type="button" key={o.value} aria-pressed={values.includes(o.value)}
        onClick={() => toggle(o.value)}>{o.label}</button>)}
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
  const url = assignmentUrl(code);
  const qr = useMemo(() => qrImage(url), [url]);
  const [message, setMessage] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('配布用URLをコピーしました。');
    } catch {
      setMessage('URL欄を選択し、コピーしてください。');
    }
  };
  return <section className="teacher-share">
    <h3>学生に配布</h3>
    <img src={qr} alt="課題URLのQRコード" />
    <a className="teacher-link" download={'AnatoDrill-' + code + '.png'} href={qr}>QRコードを保存（PNG）</a>
    <label>配布用URL<input readOnly value={url} onFocus={e => e.target.select()} /></label>
    <button type="button" className="primary-button" onClick={copy}>URLをコピー</button>
    {message && <small role="status">{message}</small>}
    <a href={url} className="teacher-link" target="_blank" rel="noopener noreferrer">学生用画面を確認 ↗</a>
    <p>配布したURLを控えてください。集計時に同じ課題かを照合できます。</p>
  </section>;
}

export default function TeacherTools({questions, terms, collect}: Props) {
  const [panel, setPanel] = useState(collect ? 'collect' : 'make');
  const [config, setConfig] = useState<Assignment>(defaultSettings);
  const [code, setCode] = useState('');
  const [expected, setExpected] = useState('');
  const pool = useMemo(() => assignmentPool(questions, terms, config), [questions, terms, config]);
  const update = (patch: Partial<Assignment>) => {
    setCode('');
    setConfig(prev => ({...prev, ...patch}));
  };
  const {count, pass, mode, scope} = config;
  const issue = !pool.length ? 'この条件に合う図の問題がありません。範囲を広げてください。'
    : !Number.isInteger(count) || count < 1 || count > pool.length ? '問題数を1〜' + pool.length + '問の整数にしてください。'
    : !Number.isInteger(pass) || pass < 1 || pass > 100 ? '合格基準を1〜100%の整数にしてください。' : '';
  const generate = () => {
    if (issue) return;
    const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
    const next = assignmentCode(config, id);
    setCode(next);
    setExpected(assignmentUrl(next));
  };
  return <main className="page-shell teacher">
    <header className="teacher-top">
      <div><p className="eyebrow">AnatoDrill for teachers</p><h2>教員用ツール</h2></div>
      <div className="teacher-tabs">
        <button type="button" aria-pressed={panel === 'make'} onClick={() => setPanel('make')}>課題を作成</button>
        <button type="button" aria-pressed={panel === 'collect'} onClick={() => setPanel('collect')}>合格証を集計</button>
      </div>
    </header>
    <div hidden={panel !== 'make'}>
      <div className="teacher-layout">
        <section className="teacher-card">
          <h3>出題条件</h3>
          <div className="teacher-levels">
            {(['core', 'all'] as const).map(level => <button type="button" key={level} aria-pressed={scope === level}
              onClick={() => update({scope: level})}>
              {level === 'core' ? '基本編' : '発展編'}<small>{level === 'core' ? '基本用語の図版' : '基本編を含む全図版'}</small>
            </button>)}
          </div>
          <ChoiceGroup title="解剖学的部位" items={regionChoices} values={config.regions} onChange={regions => update({regions})} />
          <ChoiceGroup title="構造カテゴリ" items={categoryChoices} values={config.categories} onChange={categories => update({categories})} />
          <label>選択肢の言語
            <select value={mode} onChange={event => update({mode: event.target.value as Assignment['mode']})}>
              {CHOICE_LANGUAGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <div className="teacher-numbers">
            <label>問題数（問）<input type="number" min={1} max={pool.length} inputMode="numeric"
              value={count || ''} onChange={e => update({count: Number(e.target.value)})} /></label>
            <label>合格基準（%）<input type="number" min={1} max={100} inputMode="numeric"
              value={pass || ''} onChange={e => update({pass: Number(e.target.value)})} /></label>
          </div>
        </section>
        <aside className="teacher-card teacher-preview">
          <h3>配布する課題</h3>
          <p>{assignmentTitle(config)}<br/>{choiceLanguageModeLabel(mode)}</p>
          <div className="teacher-count" aria-live="polite">
            <span>出題候補 <b>{pool.length.toLocaleString('ja-JP')}問</b></span>
            <span>図版 <b>{new Set(pool.map(q => q.imageId)).size}枚</b></span>
          </div>
          {issue ? <p role="alert" className="error-text">{issue}</p> : <>
            <strong>全{count}問中 {requiredCorrect(count, pass)}問正解で合格（{pass}%）</strong>
            <p>受験ごとにランダムに出題します。学生は合格証PDFを保存し、授業で指定された方法で提出します。</p>
          </>}
          {code ? <Distribution code={code} /> :
            <button type="button" className="primary-button" disabled={!!issue} onClick={generate}>配布用URLとQRコードを作成</button>}
        </aside>
      </div>
    </div>
    <div hidden={panel !== 'collect'}>
      <SubmissionPanel expected={expected} onExpected={setExpected} />
    </div>
  </main>;
}
