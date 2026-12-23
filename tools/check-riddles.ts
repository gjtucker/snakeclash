import { ANSWER_ICONS } from '../packages/content/src/answer-icons.ts';
import { RIDDLES } from '../packages/content/src/riddles.ts';
import type { AnswerIcon, RiddleLevel } from '../packages/content/src/types.ts';

const MIN_TOTAL = 150;
const MIN_PER_LEVEL = 50;
const MAX_TEXT = 110;
const MAX_WORD = 12;
const MAX_SVG = 620;
const MAX_SAME_ANSWER = 3;
/** share of meaningful words two riddles may have in common */
const MAX_OVERLAP = 0.6;
const STOP = new Set(
  ('a an and are as at be but by can do does for from get has have how i in is it its many me my never no not of off on one or out ' +
    'so than that the them then there they this to too up us was we when with without you your').split(' '),
);
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

const problems: string[] = [];
const fail = (where: string, what: string): void => { problems.push(`${where}: ${what}`); };

const wordsOf = (text: string): string[] => text.toLowerCase().replace(/['’]/g, '').match(/[a-z0-9]+/g) ?? [];
const keywords = (text: string): Set<string> => new Set(wordsOf(text).filter((w) => !STOP.has(w)));

function checkSvg(icon: AnswerIcon): void {
  const { svg, id } = icon;
  if (svg.length > MAX_SVG) fail(id, `svg is ${svg.length} characters, limit ${MAX_SVG}`);
  if (/<(text|tspan|image|use|style|script|linearGradient|radialGradient|foreignObject)\b/i.test(svg)) fail(id, 'svg uses a forbidden element');
  if (/\s(id|class|style|href|on\w+)=/i.test(svg)) fail(id, 'svg uses a forbidden attribute');
  if (/NaN|undefined|null/.test(svg)) fail(id, 'svg contains a broken value');
  // Strict little tokenizer: only tags, no stray text, quoted attributes, balanced nesting.
  const tag = /<(\/?)([a-zA-Z]+)((?:\s+[\w-]+="[^"<>&]*")*)\s*(\/?)>/y;
  const open: string[] = [];
  while (tag.lastIndex < svg.length) {
    const at = tag.lastIndex;
    const m = tag.exec(svg);
    if (!m) { fail(id, `svg is not well-formed near "${svg.slice(at, at + 24)}"`); return; }
    const [, close, name, attributes, selfClose] = m as unknown as [string, string, string, string, string];
    if (close) {
      if (attributes || selfClose || open.pop() !== name) { fail(id, `svg has an unexpected </${name}>`); return; }
    } else {
      const names = [...attributes.matchAll(/([\w-]+)=/g)].map((a) => a[1]);
      if (new Set(names).size !== names.length) fail(id, `svg has a repeated attribute on <${name}>`);
      for (const d of attributes.matchAll(/\sd="([^"]*)"/g)) {
        if (!/^M[\d\s,.\-+a-zA-Z]+$/.test(d[1]!) || /[^MLHVCSQTAZ\d\s,.\-+]/i.test(d[1]!)) fail(id, 'svg has a broken path');
      }
      if (!selfClose) open.push(name);
    }
  }
  if (open.length) fail(id, `svg leaves <${open.join('>, <')}> open`);
}

const icons = new Map<string, AnswerIcon>();
const iconWords = new Set<string>();
const drawings = new Map<string, string>();
for (const icon of ANSWER_ICONS) {
  if (icons.has(icon.id)) fail(icon.id, 'duplicate icon id');
  if (iconWords.has(icon.word.toLowerCase())) fail(icon.id, `duplicate icon word "${icon.word}"`);
  const same = drawings.get(icon.svg);
  if (same) fail(icon.id, `same drawing as ${same}`);
  if (!/^[A-Z][a-z]+( [a-z]+)?$/.test(icon.word) || icon.word.length > MAX_WORD) fail(icon.id, `bad label "${icon.word}"`);
  icons.set(icon.id, icon);
  iconWords.add(icon.word.toLowerCase());
  drawings.set(icon.svg, icon.id);
  checkSvg(icon);
}

const ids = new Set<string>();
const usedIcons = new Set<string>();
const correctCount = new Map<string, number>();
const perLevel: Record<RiddleLevel, number> = { 1: 0, 2: 0, 3: 0 };
const seen: { id: string; text: string; words: Set<string> }[] = [];

for (const { id, level, text, answers } of RIDDLES) {
  if (ids.has(id)) fail(id, 'duplicate riddle id');
  ids.add(id);
  perLevel[level]++;
  if (!id.startsWith(`r${level}-`)) fail(id, `id does not match level ${level}`);
  if (text.length > MAX_TEXT || text.length < 15 || text !== text.trim()) fail(id, `text is ${text.length} characters, limit ${MAX_TEXT}`);

  if (answers.length < 3 || answers.length > 4) fail(id, `${answers.length} answers instead of 3 or 4`);
  if (new Set(answers).size !== answers.length) fail(id, 'repeats an answer');
  for (const a of answers) {
    if (icons.has(a)) usedIcons.add(a);
    else fail(id, `unknown icon "${a}"`);
  }

  const correct = icons.get(answers[0] ?? '');
  if (correct) {
    const count = (correctCount.get(correct.id) ?? 0) + 1;
    correctCount.set(correct.id, count);
    if (count > MAX_SAME_ANSWER) fail(id, `"${correct.word}" is the correct answer more than ${MAX_SAME_ANSWER} times`);
    const word = correct.word.toLowerCase().replace(/ /g, '');
    const inText = wordsOf(text);
    const forms = [word, `${word}s`, `${word}es`];
    const digit = NUMBER_WORDS.indexOf(word);
    if (digit >= 0) forms.push(String(digit));
    if (forms.some((f) => inText.includes(f)) || (word.length > 4 && inText.join('').includes(word))) fail(id, `gives away the answer "${correct.word}"`);
  }

  const words = keywords(text);
  for (const other of seen) {
    const shared = [...words].filter((w) => other.words.has(w)).length;
    const smaller = Math.min(words.size, other.words.size);
    if (other.text.toLowerCase() === text.toLowerCase()) fail(id, `same text as ${other.id}`);
    else if (shared >= 3 && shared / smaller >= MAX_OVERLAP) fail(id, `nearly the same text as ${other.id} (${shared} of ${smaller} words)`);
  }
  seen.push({ id, text, words });
}

if (RIDDLES.length < MIN_TOTAL) fail('riddles', `only ${RIDDLES.length}, need ${MIN_TOTAL}`);
for (const level of [1, 2, 3] as const) {
  if (perLevel[level] < MIN_PER_LEVEL) fail(`level ${level}`, `only ${perLevel[level]} riddles, need ${MIN_PER_LEVEL}`);
}
for (const id of icons.keys()) if (!usedIcons.has(id)) fail(id, 'icon is not used by any riddle');

if (problems.length) {
  console.error(`check-riddles: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `check-riddles: ${RIDDLES.length} riddles ok (${perLevel[1]}/${perLevel[2]}/${perLevel[3]}), ` +
    `${correctCount.size} different answers, ${icons.size} icons ok`,
);
