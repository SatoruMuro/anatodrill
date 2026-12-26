import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Question, Term } from '../src/types/anatodrill';
import { assignmentCode, assignmentPool, assignmentTitle, defaultSettings, parseAssignment } from '../src/lib/assignment';
import { buildChallengeQueue, filterDrillQuestions } from '../src/lib/drill';
import { difficulties, levelLabel } from '../src/lib/levels';

const rawTerms: Term[] = JSON.parse(readFileSync('src/data/terms.json', 'utf8'));
const terms = new Map(rawTerms.map(t => [t.id, t]));
const questions: Question[] = JSON.parse(readFileSync('src/data/questions.json', 'utf8'));
const filters = {choiceLanguageMode:'trilingual', region:'all', category:'all', questionFormat:'all'} as const;

test('one level per answer, same bank for drill, challenge and assigned tests', () => {
  const all = filterDrillQuestions(questions, terms, filters);
  expect(all.length).toBe(questions.length);
  const covered = new Set<string>();
  for (const level of difficulties) {
    const pool = filterDrillQuestions(questions, terms, {...filters, levels:[level]});
    expect(pool.every(q => terms.get(q.answerTermId)?.difficulty === level && !covered.has(q.id))).toBeTruthy();
    pool.forEach(q => covered.add(q.id));
    expect(new Set(buildChallengeQueue(pool).map(q => q.answerTermId)).size).toBe(10);
  }
  expect(covered.size).toBe(questions.length);
  for (let mask = 0; mask < 7; mask++) {
    const levels = difficulties.filter((_, i) => mask & (1 << i));
    const config = {...defaultSettings, levels};
    const code = assignmentCode(config, 'ABCD1234');
    const parsed = parseAssignment(code)!;
    expect(parsed).toEqual(config);
    expect(assignmentTitle(parsed)).toContain(levelLabel(levels));
    expect(assignmentPool(questions, terms, parsed).map(q => q.id)).toEqual(
      filterDrillQuestions(questions, terms, {...filters, levels}).map(q => q.id));
  }
  expect(parseAssignment('A1-ABCD1234-L7-0-0-0-30-80')).toBeNull();
});

test('preserve existing C and F codes, scope labels and pools', () => {
  for (const flag of ['C','F']) {
    const code = 'A1-ABCD1234-' + flag + '-0-0-0-30-80';
    const parsed = parseAssignment(code)!;
    expect(assignmentCode(parsed, 'ABCD1234')).toBe(code);
    expect(assignmentTitle(parsed)).toBe((flag === 'C' ? '基本編' : '発展編') + ' ／ 全部位 ／ 全カテゴリ');
    expect(assignmentPool(questions, terms, parsed).map(q => q.id)).toEqual(
      questions.filter(q => flag === 'F' || terms.get(q.answerTermId)?.core).map(q => q.id));
  }
});

test('home remembers the selected level, a shared link starts its specified level', async ({page}) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.goto('./');
  const advanced = page.getByRole('button', {name:'上級', exact:true});
  await advanced.click();
  await page.reload();
  await expect(advanced).toHaveAttribute('aria-pressed','true');
  await page.getByRole('main').getByRole('button',{name:'10問Challengeを開始'}).click();
  await expect(page.locator('.mode-heading .eyebrow')).toHaveText('上級');
  await page.goto('./?challenge=10&level=intermediate');
  await expect(page.locator('.mode-heading .eyebrow')).toHaveText('中級');
  await page.goto('./?challenge=10&level=all');
  await expect(page.locator('.mode-heading .eyebrow')).toContainText(/全レベル.*(初級|中級|上級)/);
});

test('question browser and standalone classroom test use the approved levels', async ({page}) => {
  await page.route('https://script.google.com/**', route => route.abort());
  await page.setViewportSize({width: 320, height: 740});
  await page.goto('./');
  const nav = page.getByRole('navigation');
  await page.getByRole('link', {name:'問題一覧', exact:true}).click();
  await page.getByLabel('出題レベル').selectOption('advanced');
  const count = questions.filter(q => terms.get(q.answerTermId)?.difficulty === 'advanced').length;
  await expect(page.locator('.mode-heading')).toContainText(count + ' / ' + questions.length);
  await expect(page.locator('.question-review-header .eyebrow').first()).toContainText('上級');
  await nav.getByRole('button',{name:'授業用テスト'}).click();
  await page.getByRole('button',{name:'上級', exact:true}).click();
  await expect(page.locator('.test-set-detail')).toContainText(count + '問');
  await page.getByRole('button',{name:'初級', exact:true}).click();
  await expect(page.locator('.test-set-detail')).toContainText('初級・上級テスト');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
