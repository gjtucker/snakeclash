import type { AnswerIcon } from './types.ts';

// Flat toy colors; the walnut outline comes from the wrapping group.
const INK = '#2B1D14', WHITE = '#FFFFFF', RED = '#E5533D', ORANGE = '#F58A33', YELLOW = '#FFC63D', GREEN = '#55AD6A', DARK_GREEN = '#2F8558';
const BLUE = '#4C9FDB', SKY = '#BFE5F5', PINK = '#F49AB0', BROWN = '#A9693B', TAN = '#E8BE82', GRAY = '#A9B3BC', SILVER = '#DDE4E8', VIOLET = '#8E78C4';

const n1 = (v: number) => String(Math.round(v * 10) / 10);
/** filled shape with outline */
const p = (fill: string, d: string) => `<path fill="${fill}" d="${d}"/>`;
/** ink line */
const l = (d: string) => `<path d="${d}"/>`;
/** flat detail without outline */
const s = (fill: string, d: string) => `<path stroke="none" fill="${fill}" d="${d}"/>`;
const c = (fill: string, x: number, y: number, r: number) => `<circle fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
const e = (fill: string, x: number, y: number, rx: number, ry: number) => `<ellipse fill="${fill}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const r = (fill: string, x: number, y: number, w: number, h: number, rx = 2) => `<rect fill="${fill}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
/** colored line without outline */
const q = (color: string, d: string, w = 2.5) => `<path stroke="${color}" stroke-width="${w}" d="${d}"/>`;
/** ink dots, drawn as zero-length round lines: "x y" pairs */
const dots = (d: string, w = 4) => `<path stroke-width="${w}" d="${d.split(',').map((xy) => `M${xy.trim()}h0`).join('')}"/>`;
/** colored line with an ink outline */
const tube = (color: string, d: string, w = 4) => q(INK, d, w + 5) + q(color, d, w);
const turn = (deg: number, ...parts: string[]) => `<g transform="rotate(${deg} 24 24)">${parts.join('')}</g>`;
const star = (x: number, y: number, outer: number, inner: number, points: number) => {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points, rad = i % 2 ? inner : outer;
    d += `${i ? 'L' : 'M'}${n1(x + Math.sin(a) * rad)} ${n1(y - Math.cos(a) * rad)}`;
  }
  return `${d}z`;
};

const icon = (id: string, word: string, ...parts: string[]): AnswerIcon => ({
  id, word,
  svg: `<g fill="none" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${parts.join('')}</g>`,
});

const BLOCKS = [BLUE, RED, GREEN, YELLOW, VIOLET, ORANGE];
/** a painted toy block with a chunky numeral */
const number = (i: number, id: string, word: string, d: string) =>
  icon(id, word, r(BLOCKS[i % BLOCKS.length]!, 4, 4, 40, 40, 8), q(INK, d, 8.5), q(WHITE, d, 4.5));

export const ANSWER_ICONS: readonly AnswerIcon[] = [
  // sky and nature
  icon('sun', 'Sun', p(ORANGE, star(24, 24, 21, 14, 10)), c(YELLOW, 24, 24, 11)),
  icon('moon', 'Moon', p(YELLOW, 'M29 5a19.5 19.5 0 1 0 14 27A17 17 0 0 1 29 5z'), c(ORANGE, 15, 27, 2.5), c(ORANGE, 23, 36, 2)),
  icon('star', 'Star', p(YELLOW, star(24, 26, 22, 10, 5))),
  icon('cloud', 'Cloud', p(WHITE, 'M13 38a9 9 0 0 1-1-18 12 12 0 0 1 23-3 10.5 10.5 0 0 1 0 21z'), q(SKY, 'M13 34h22', 4)),
  icon('snowflake', 'Snowflake', tube(SKY, 'M24 6v36M8.4 15l31.2 18M8.4 33l31.2-18M19 9l5 5 5-5M19 39l5-5 5 5', 3)),
  icon('rainbow', 'Rainbow', p(RED, 'M4 37a20 20 0 0 1 40 0z'), s(YELLOW, 'M9 37a15 15 0 0 1 30 0z'), s(GREEN, 'M13 37a11 11 0 0 1 22 0z'), p(SKY, 'M17 37a7 7 0 0 1 14 0z'), e(WHITE, 10, 37, 7.5, 5), e(WHITE, 38, 37, 7.5, 5)),
  icon('lightning', 'Lightning', p(YELLOW, 'M29 3L10 27h11l-5 18 22-26H26z')),
  icon('river', 'River', r(GREEN, 4, 4, 40, 40, 8), p(BLUE, 'M22 4c-6 8 8 11 5 18S8 32 10 44h22c-1-8 9-12 9-21S27 12 31 4z'), q(WHITE, 'M17 38q3-3 6 0M29 26q3-3 6 0')),
  icon('mountain', 'Mountain', p(GRAY, 'M18 41L32 14l13 27z'), p(BROWN, 'M3 41L19 7l17 34z'), p(WHITE, 'M12 22l7-15 7.5 15-4-2-3.5 4-3.5-4z')),
  icon('island', 'Island', p(YELLOW, 'M8 38c3-9 29-9 32 0z'), p(BROWN, 'M22 32c2-6 1-11-1-16h4c3 5 3 10 2 16z'), p(GREEN, 'M23 16C19 8 10 9 7 17c6-3 11-3 16-1zM23 16c0-9 12-13 18-3-7-1-12 0-18 3z'), p(BLUE, 'M3 38q5-4 10.5 0t10.5 0 10.5 0 10.5 0v6H3z')),
  icon('tree', 'Tree', p(BROWN, 'M20 28h8l2 16H18z'), p(GREEN, 'M15 33a9.5 9.5 0 0 1-4-18 13 13 0 0 1 26 0 9.5 9.5 0 0 1-4 18z')),
  icon('leaf', 'Leaf', p(GREEN, 'M10 38C4 18 18 6 42 6c1 24-12 38-32 32z'), l('M5 43L31 17M17 31v-9M24 24v-8M17 31h9M24 24h8')),
  icon('flower', 'Flower', q(INK, 'M24 26v18', 3.5), p(GREEN, 'M24 42c1-7 7-9 13-8-1 6-6 9-13 8z'), ...[[24, 9], [32.5, 15], [29.5, 25], [18.5, 25], [15.5, 15]].map(([x, y]) => c(PINK, x!, y!, 5.5)), c(YELLOW, 24, 18, 5)),
  icon('acorn', 'Acorn', p(TAN, 'M10 22c0 12 7 18 14 22 7-4 14-10 14-22z'), l('M24 11c0-4 1-6 4-7'), p(BROWN, 'M6 23C6 7 42 7 42 23z'), l('M14 17l4 4M22 14l7 7M32 15l3 4')),
  icon('cactus', 'Cactus', tube(GREEN, 'M12 17v4q0 5 5 5h14q5 0 5-5v-8', 5), tube(GREEN, 'M24 11v26', 9), q(DARK_GREEN, 'M24 12v20'), p(RED, 'M13 34h22l-3 11H16z')),
  icon('fire', 'Fire', tube(BROWN, 'M10 41l28-5M10 36l28 5', 4), p(ORANGE, 'M24 3c2 9 13 12 13 23 0 8-6 12-13 12s-13-4-13-12c0-6 3-9 5-13 2 3 3 4 4 5 3-4 4-9 4-15z'), p(YELLOW, 'M24 20c1 5 6 6 6 11 0 4-3 6-6 6s-6-2-6-6c0-5 5-6 6-11z')),
  icon('shadow', 'Shadow', '<g transform="matrix(1 0 -.75 -.6 23 48)" fill="#7D6A5C" stroke="none"><circle cx="16" cy="9" r="7"/><path d="M8 31V19q0-5 8-5t8 5v12h-6v-5h-4v5z"/></g>', p(RED, 'M9 30V18q0-4 7-4t7 4v12h-5v-6h-4v6z'), c(TAN, 16, 8, 5.5)),
  icon('ice', 'Ice cube', p(SKY, 'M24 5l17 9v20l-17 10L7 34V14z'), p(WHITE, 'M24 5l17 9-17 9L7 14z'), l('M24 23v21'), q(WHITE, 'M12 22v7M30 35l5-3')),

  // animals
  icon('cat', 'Cat', p(ORANGE, 'M7 25V6l10 6h14l10-6v19c0 12-8 17-17 17S7 37 7 25z'), q(BROWN, 'M24 14.5v5M19 14.5v3M29 14.5v3', 2.8), dots('17 23, 31 23', 5), p(PINK, 'M21.5 28h5L24 31z'), l('M24 31q-1 4-5 3M24 31q1 4 5 3M3 27l7 1M3 34l8-2M45 27l-7 1M45 34l-8-2')),
  icon('dog', 'Dog', p(TAN, 'M11 20C11 2 37 2 37 20v10c0 16-26 16-26 0z'), p(BROWN, 'M12 9C2 8 2 28 7 31c5 2 7-9 7-15zM36 9c10-1 10 19 5 22-5 2-7-9-7-15z'), dots('19 20, 29 20', 5), p(PINK, 'M21 34v4a3 3 0 0 0 6 0v-4z'), p(INK, 'M20.5 27h7L24 30.5z'), l('M24 31q-1 4-6 3M24 31q1 4 6 3')),
  icon('fish', 'Fish', p(ORANGE, 'M31 24l13-11v22z'), p(ORANGE, 'M22 14l8-7 2 10z'), e(ORANGE, 20, 24, 16, 11), p(WHITE, 'M22 14.5q6 9 0 19h5q12-9.5 0-19z'), dots('12 21', 5), l('M6 28q3 1 5-1')),
  icon('owl', 'Owl', p(BROWN, 'M8 5q7 5 16 3 9 2 16-3c2 8 1 12 1 20 0 12-7 19-17 19S7 37 7 25C7 17 6 13 8 5z'), e(TAN, 24, 35, 9, 7), c(WHITE, 16, 19, 7), c(WHITE, 32, 19, 7), dots('17 19, 31 19', 6.5), p(YELLOW, 'M20.5 24h7L24 30z')),
  icon('bee', 'Bee', e(SKY, 20, 12, 6, 9), e(SKY, 31, 12, 6, 8), p(INK, 'M39 28l6 2-6 3z'), e(YELLOW, 23, 29, 18, 12), q(INK, 'M22 19v20M31 20v18', 4.5), dots('11 27', 4.5), l('M10 18q-1-5-5-6M10 33q3 2 5 0')),
  icon('spider', 'Spider', l('M24 2v18M16 24L7 17 4 23M15 28l-11 1-1 7M16 33l-9 5 1 6M32 24l9-7 3 6M33 28l11 1 1 7M32 33l9 5-1 6'), c(VIOLET, 24, 28, 11), c(WHITE, 20, 27, 3.5), c(WHITE, 28, 27, 3.5), dots('20.5 27.5, 27.5 27.5', 3), l('M21 34q3 2 6 0')),
  icon('snail', 'Snail', p(TAN, 'M4 42c-1-6 4-4 6-9V20q4-4 8 0v12h20q3 7 7 10z'), l('M11 19L7 11M16 18l2-8'), c(RED, 29, 25, 13), l('M29 26c-2-3 3-6 6-2 3 6-5 12-11 7-7-7 0-17 8-15'), dots('7 11, 18 10', 4)),
  icon('frog', 'Frog', p(GREEN, 'M4 29c0-9 5-12 6-14 0-11 12-11 13-3h2c1-8 13-8 13 3 1 2 6 5 6 14 0 9-9 13-20 13S4 38 4 29z'), c(WHITE, 16, 14, 4.5), c(WHITE, 32, 14, 4.5), dots('16.5 14, 31.5 14', 4), l('M11 29q13 10 26 0'), dots('22 23, 26 23', 2.5)),
  icon('butterfly', 'Butterfly', p(BLUE, 'M23 22C18 6 5 6 4 14s6 11 19 10zM25 22C30 6 43 6 44 14s-6 11-19 10z'), p(ORANGE, 'M23 25C10 24 7 32 11 38s11 1 12-13zM25 25c13-1 16 7 12 13s-11 1-12-13z'), dots('12 15, 36 15', 5), l('M24 14l-5-9M24 14l5-9'), q(INK, 'M24 15v21', 5)),
  icon('duck', 'Duck', p(ORANGE, 'M34 13l11 3-10 5z'), p(YELLOW, 'M19 24V15a9 9 0 0 1 17 3c0 5-3 6-2 9 8 10-2 15-12 15C8 42 3 32 4 23c4 4 9 4 15 1z'), l('M14 31q6 7 13 0'), dots('28 15', 4.5)),
  icon('turtle', 'Turtle', p(TAN, 'M8 32h9l-1 9H9zM26 32h9l-1 9h-7z'), p(TAN, 'M33 32c5-2 1-15 7-15 8 0 6 15-7 17z'), p(GREEN, 'M4 33C4 9 36 9 36 33z'), l('M14 17l4 7h7l3-7M18 24l-4 9M25 24l4 9'), dots('41 22', 3.5)),
  icon('rabbit', 'Rabbit', p(WHITE, 'M17 23C8 12 10 2 14 3s8 8 7 18zM31 23C40 12 38 2 34 3s-8 8-7 18z'), q(PINK, 'M15 9q0 5 2 8M33 9q0 5-2 8', 3), e(WHITE, 24, 31, 14, 12.5), dots('18 28, 30 28', 5), p(PINK, 'M21.5 32h5L24 35z'), l('M24 35v3M21 38h6')),
  icon('elephant', 'Elephant', c(GRAY, 10, 19, 8.5), c(GRAY, 38, 19, 8.5), p(WHITE, 'M15 30l-3 8q5 1 7-5zM33 30l3 8q-5 1-7-5z'), p(GRAY, 'M12 19C12 4 36 4 36 19c0 9-6 9-6 16 0 9 0 10-7 10-5 0-6-6-2-6 3 0 1-8-2-12-4-3-7-4-7-8z'), dots('19 18, 29 18', 4.5), l('M22 29h7M23 34h6')),
  icon('penguin', 'Penguin', p(ORANGE, 'M13 40h9v4h-11zM26 40h9l2 4H26z'), p('#46566B', 'M24 3c9 0 11 8 12 15l6 13-5-1c0 7-5 12-13 12s-13-5-13-12l-5 1 6-13C13 11 15 3 24 3z'), p(WHITE, 'M24 14c3-5 9-2 8 4 4 9 0 20-8 20s-12-11-8-20c-1-6 5-9 8-4z'), dots('20 16, 28 16', 4), p(ORANGE, 'M20 20h8l-4 5z')),
  icon('bat', 'Bat', p(VIOLET, 'M18 18C12 9 5 12 2 17c5 1 5 7 6 13 4-4 7-2 9 3 3-1 5 0 7 4 2-4 4-5 7-4 2-5 5-7 9-3 1-6 1-12 6-13-3-5-10-8-16 1l-1-9-4 4h-2l-4-4z'), dots('21 20, 27 20', 4), s(WHITE, 'M20.5 25h7l-2 3.5-1.5-3-1.5 3z')),
  icon('octopus', 'Octopus', tube(PINK, 'M15 27q-1 8-10 6M19 29q0 11-8 12M29 29q0 11 8 12M33 27q1 8 10 6M22 29q0 8-2 13M26 29q0 8 2 13', 3.5), p(PINK, 'M11 27C5 0 43 0 37 27q-13 9-26 0z'), c(WHITE, 19, 18, 4), c(WHITE, 29, 18, 4), dots('19.5 18.5, 28.5 18.5', 3.5)),
  icon('giraffe', 'Giraffe', l('M18 12l-2-8M26 11l1-7'), dots('16 4, 27 4', 5), p(YELLOW, 'M16 19L6 23c-5 2-4 9 2 9h10l-2 13h18L30 17c4 0 8-3 9-7-5 0-8 1-10 2-4-3-11-1-13 7z'), s(BROWN, 'M23 23l5-1 1 5-5 1zM21 32l5 1-1 5-5-1zM28 33h3l1 5-4-1zM25 41h6v3h-6z'), dots('20 18', 4.5), dots('7 26', 2.5)),
  icon('camel', 'Camel', q(INK, 'M39 25q3 3 3 7', 3), p(TAN, 'M11 18V11L4 13c-3-6 4-9 10-8 4 1 4 4 4 9v7c2-1 2-9 7-9s4 7 6 8c9 1 9 7 9 13v10h-5l-1-11H22l-1 11h-5V31c-5-2-5-7-5-13z'), dots('10 9', 3.5), l('M23 21q3 3 7 1')),
  icon('snake', 'Snake', tube(GREEN, 'M38 41H14q-8 0-8-6.5T14 28h18q7 0 7-6t-7-6h-6', 6.5), p(GREEN, 'M27 9c-7-5-18-2-18 6s11 10 18 5q4-6 0-11z'), dots('17 12', 4.5), q(RED, 'M9 17l-6 2M5 18.3l-2-3')),

  // food
  icon('apple', 'Apple', p(RED, 'M24 15c-6-5-18-3-18 10 0 11 8 19 13 19 3 0 3-1 5-1s2 1 5 1c5 0 13-8 13-19 0-13-12-15-18-10z'), l('M24 15q0-7 3-11'), p(GREEN, 'M27 10c1-5 6-7 11-6-1 5-5 8-11 6z'), q(WHITE, 'M12 25q0-5 4-6', 3)),
  icon('banana', 'Banana', p(YELLOW, 'M35 4l5 1c0 4 1 7 2 12 1 15-12 26-28 26-6 0-9-2-9-6C22 37 33 28 34 12z'), l('M10 40q24-1 29-22'), p(BROWN, 'M35 4l5 1v4l-6-1z')),
  icon('carrot', 'Carrot', p(GREEN, 'M30 18C24 9 27 4 31 5l2 5 6-6c4 2 1 6-1 9l6 1c2 4-7 8-14 4z'), p(ORANGE, 'M20 17c7-7 17 3 11 11C25 34 12 41 5 43c2-7 9-20 15-26z'), l('M19 20l5 4M14 29l4 3M27 29l-3-3')),
  icon('egg', 'Egg', p('#F8E3C4', 'M24 4c9 0 16 14 16 24S33 44 24 44 8 38 8 28 15 4 24 4z'), q(WHITE, 'M15 25q1-7 5-11', 3.5), dots('27 33, 32 26, 25 24', 2)),
  icon('cheese', 'Cheese', p(YELLOW, 'M4 22L30 7q13 3 14 15v18H4z'), l('M4 22h40'), c(ORANGE, 13, 32, 4), c(ORANGE, 28, 29, 3), c(ORANGE, 35, 36, 3.2)),
  icon('pizza', 'Pizza', p(YELLOW, 'M7 13l17 32 17-32z'), p(BROWN, 'M5 15q-3-6 2-8 17-6 34 0 5 2 2 8-19-7-38 0z'), c(RED, 18, 20, 3.6), c(RED, 29, 21, 3.6), c(RED, 24, 32, 3.4)),
  icon('icecream', 'Ice cream', p(TAN, 'M12 25l12 21 12-21z'), l('M18 26l10 13M30 26L20 39'), p(PINK, 'M11 27c-4 0-5-6-1-8C10 1 38 1 38 19c4 2 3 8-1 8-3 0-4-2-6-2s-3 3-7 3-5-3-7-3-3 2-6 2z'), c(RED, 24, 5, 3.2)),
  icon('lemon', 'Lemon', p(YELLOW, 'M5 34c2-3 2-5 3-9C11 13 25 6 34 11q4-2 7-1 2 3 0 7c4 11-6 23-19 24-4 0-6 0-9 2-6 1-9-5-8-9z'), q(WHITE, 'M15 25q3-7 9-9', 3), p(GREEN, 'M36 11q-1-7 7-7 2 6-7 7z')),
  icon('onion', 'Onion', p(VIOLET, 'M22 4h4c0 8 17 10 17 23 0 10-9 14-19 14S5 37 5 27C5 14 22 12 22 4z'), l('M24 13c-9 8-10 20-4 28M24 13c9 8 10 20 4 28M19 42l-2 3M24 42v3M29 42l2 3')),
  icon('corn', 'Corn', p(YELLOW, 'M24 3c7 0 10 9 10 19s-3 19-10 19-10-9-10-19S17 3 24 3z'), q(ORANGE, 'M20 9v26M24 7v30M28 9v26M17 15h14M16 21h16M16 27h16', 1.8), p(GREEN, 'M24 45C10 44 6 34 8 21c9 3 14 11 16 24zM24 45c14-1 18-11 16-24-9 3-14 11-16 24z')),
  icon('watermelon', 'Watermelon', p(GREEN, 'M3 17h42a21 21 0 0 1-42 0z'), p(RED, 'M9 17h30a15 15 0 0 1-30 0z'), dots('18 22, 24 26, 30 22', 3.5)),
  icon('popcorn', 'Popcorn', p('#FFF3C9', 'M11 21a6 6 0 0 1 2-11 7 7 0 0 1 11-4 7 7 0 0 1 11 4 6 6 0 0 1 2 11z'), l('M18 14q3-3 5 1M28 11q3 0 3 4'), p(WHITE, 'M9 19h30l-4 26H13z'), s(RED, 'M15 20.3h5l1 23.5h-4zM28 20.3h5l-2 23.5h-4z'), l('M9 19h30l-4 26H13z')),

  // things
  icon('clock', 'Clock', c(RED, 24, 24, 20.5), c(WHITE, 24, 24, 14.5), l('M24 11.5v1.5M24 35v1.5M11.5 24H13M35 24h1.5'), q(INK, 'M24 16v8l6 4', 3.2)),
  icon('umbrella', 'Umbrella', l('M24 7V3M24 22v17a4 4 0 0 1-8 0'), p(RED, 'M3 26a21 20 0 0 1 42 0q-7-5-13 0-8-5-16 0-6-5-13 0z'), l('M16 26q1-12 8-19 7 7 8 19')),
  icon('candle', 'Candle', p(YELLOW, 'M24 2c4 5 5 7 5 9a5 5 0 0 1-10 0c0-2 1-4 5-9z'), l('M24 15v4'), p(WHITE, 'M17 19h14v20H17z'), q(SKY, 'M28 23v11', 3), p(BLUE, 'M8 37h32q-2 8-10 8H18Q10 45 8 37z')),
  icon('map', 'Map', p('#F6E0A8', 'M4 10l13-4 14 4 13-4v32l-13 4-14-4-13 4z'), l('M17 6v32M31 10v32'), `<path stroke="${BLUE}" stroke-width="2.8" stroke-dasharray="4 4.5" d="M9 32q6-12 13-8t13-3"/>`, q(RED, 'M34 13l6 6M40 13l-6 6', 3.4)),
  icon('mirror', 'Mirror', p(ORANGE, 'M20 32h8l1 11q-5 4-10 0z'), e(ORANGE, 24, 19, 16, 17), e(SKY, 24, 19, 11, 12), q(WHITE, 'M18 20l7-8M22 25l8-9', 3)),
  icon('key', 'Key', p(YELLOW, 'M21 17h23v6h-3v7h-5v-7h-4v5h-5v-5h-6z'), c(YELLOW, 14, 20, 11), c(WHITE, 13, 20, 4.5)),
  icon('ladder', 'Ladder', q(INK, 'M13 10h22M13 19h22M13 28h22M13 37h22', 7), q(YELLOW, 'M13 10h22M13 19h22M13 28h22M13 37h22', 2.6), tube(BROWN, 'M12 5v38M36 5v38', 3.5)),
  icon('book', 'Book', p(RED, 'M3 12h42v29H3z'), p(WHITE, 'M24 13Q15 5 6 9v27q9-3 18 3 9-6 18-3V9q-9-4-18 4z'), l('M24 13v26M11 17q4-1 8 1M11 24q4-1 8 1M37 17q-4-1-8 1M37 24q-4-1-8 1')),
  icon('pencil', 'Pencil', turn(45, p(PINK, 'M18 3q0-3 6-3t6 3v5H18z'), r(SILVER, 18, 6, 12, 5, 0), r(YELLOW, 18, 11, 12, 24, 0), l('M24 11v24'), p(TAN, 'M18 35h12l-6 13z'), p(INK, 'M22.2 44h3.6L24 48z'))),
  icon('scissors', 'Scissors', p(SILVER, 'M12 4q-3 7 3 14l12 14 4-4z'), p(SILVER, 'M36 4q3 7-3 14L21 32l-4-4z'), dots('24 24', 3.5), tube(RED, 'M20 36a5 5 0 1 1-10 0 5 5 0 1 1 10 0zM38 36a5 5 0 1 1-10 0 5 5 0 1 1 10 0z', 2.6)),
  icon('hammer', 'Hammer', turn(40, r(BROWN, 20.5, 19, 7, 28, 3), p(GRAY, 'M10 9h20q7 1 9 8-5-2-9 3H10z'), r(GRAY, 6, 7.5, 6, 14, 2))),
  icon('chair', 'Chair', tube(BROWN, 'M14 18v8M34 18v8M18 33v6M30 33v6M11 33v9M37 33v9', 2.5), r(ORANGE, 11, 4, 26, 15, 4), l('M20 5v13M28 5v13'), p(RED, 'M12 24h24l5 9H7z')),
  icon('bed', 'Bed', tube(BROWN, 'M5 9v32M43 22v19', 3.5), p(TAN, 'M5 30h38v7H5z'), p(WHITE, 'M8 23q0-5 5-5h5q4 0 4 5v7H8z'), p(BLUE, 'M18 30q0-9 8-9h9q8 0 8 8v3H18z')),
  icon('door', 'Door', r(BROWN, 7, 3, 34, 42, 3), r(RED, 12, 8, 24, 37, 1), r(ORANGE, 17, 13, 14, 10, 1), r(ORANGE, 17, 32, 14, 8, 1), c(YELLOW, 31, 28, 2.4)),
  icon('window', 'Window', r(BROWN, 6, 4, 36, 35, 3), r(SKY, 11, 9, 26, 25, 0), q(WHITE, 'M14 18l5-6M28 31l6-7', 3), tube(BROWN, 'M24 10v23M12 21.5h24', 1.5), r(TAN, 3, 38, 42, 6, 2)),
  icon('bell', 'Bell', c(ORANGE, 24, 39, 5), c(YELLOW, 24, 7, 4), p(YELLOW, 'M24 7c10 0 12 8 12 17 0 7 3 8 6 13H6c3-5 6-6 6-13 0-9 2-17 12-17z'), l('M11 30h26'), q(WHITE, 'M18 22q0-6 3-9', 3)),
  icon('drum', 'Drum', p(RED, 'M6 20v17c0 9 36 9 36 0V20z'), l('M6 23l8 18 10-14 10 14 8-18'), e(WHITE, 24, 20, 18, 7), tube(TAN, 'M8 4l12 14M40 4L28 18', 2), dots('20 18, 28 18', 6)),
  icon('guitar', 'Guitar', turn(40, p(ORANGE, 'M24 19c6-3 11 1 9 6-1 3 4 5 4 10.5C37 42 31 46 24 46s-13-4-13-10.5C11 30 16 28 15 25c-2-5 3-9 9-6z'), r(BROWN, 21, 5, 6, 22, 1), r(RED, 19, 1, 10, 8, 2), c(INK, 24, 30, 3), r(BROWN, 18, 38, 12, 2, 1), q(WHITE, 'M24 11v26', 1.2))),
  icon('piano', 'Piano', r(BROWN, 5, 5, 38, 19, 3), l('M12 14h24'), tube(BROWN, 'M8 36v8M40 36v8', 2.5), r(WHITE, 3, 23, 42, 14, 2), l('M11.4 24v12M19.8 24v12M28.2 24v12M36.6 24v12'), q(INK, 'M11.4 24v6M19.8 24v6M28.2 24v6M36.6 24v6', 5)),
  icon('balloon', 'Balloon', l('M24 35q-5 5 0 11'), p(RED, 'M21 37l3-5 3 5z'), e(RED, 24, 18, 14, 16), q(WHITE, 'M16 17q1-6 6-8', 3)),
  icon('ball', 'Ball', c(WHITE, 24, 24, 20), p(RED, 'M24 14C17 13 9 12 8 12A20 20 0 0 0 6 32c7-1 14-9 18-18z'), p(BLUE, 'M24 14c-3 10-7 20-12 26a20 20 0 0 0 19 3C31 33 29 23 24 14z'), p(YELLOW, 'M24 14c7 5 13 12 17 20a20 20 0 0 0-5-26c-5 0-9 3-12 6z')),
  icon('kite', 'Kite', p(RED, 'M28 3L12 19l19 14z'), p(YELLOW, 'M28 3l15 13-12 17z'), l('M12 19l31-3M28 3l3 30M31 33c1 9-7 3-12 6s-3 6-11 5'), p(BLUE, 'M20 35l-3 7 6-3zM11 40l-1 7-4-5z')),
  icon('dice', 'Dice', p(WHITE, 'M24 3l18 10v21L24 45 6 34V13z'), p(RED, 'M24 24v21L6 34V13zM42 13v21L24 45V24z'), l('M6 13l18 11 18-11'), dots('24 13.5', 5.5), q(WHITE, 'M11 23h0M19 37h0M15 30h0M29 37h0M37 23h0', 4.5)),
  icon('puzzle', 'Puzzle', p(BLUE, 'M6 15h11c-4-11 12-11 8 0h10v10c11-4 11 12 0 8v11H24c3-9-11-9-8 0H6V33c9 3 9-11 0-8z')),
  icon('magnet', 'Magnet', p(RED, 'M7 42V22a17 17 0 0 1 34 0v20H30V22a6 6 0 0 0-12 0v20z'), p(SILVER, 'M7 33h11v10H7zM30 33h11v10H30z')),
  icon('compass', 'Compass', c(YELLOW, 24, 6, 3.5), c(YELLOW, 24, 27, 18), c(WHITE, 24, 27, 13), p(RED, 'M32 18l-4.5 12.5-7-7z'), p(BLUE, 'M16 36l4.5-12.5 7 7z')),
  icon('telescope', 'Telescope', tube(BROWN, 'M24 28L14 44M24 28l10 16M24 28v14', 2), turn(-25, r(BLUE, 3, 17, 15, 9, 1), r(YELLOW, 17, 15, 14, 13, 1), r(BLUE, 30, 12, 15, 19, 2))),
  icon('glasses', 'Glasses', l('M4 22l4-9M44 22l-4-9M21 24q3-4 6 0'), c(SKY, 12.5, 26, 9), c(SKY, 35.5, 26, 9), q(WHITE, 'M9 26l4-4M32 26l4-4', 2.6), q(RED, 'M21.5 26a9 9 0 1 1-18 0 9 9 0 1 1 18 0zM44.5 26a9 9 0 1 1-18 0 9 9 0 1 1 18 0z', 1)),
  icon('shoe', 'Shoe', p(BLUE, 'M5 14q6 3 13-2l10 12c8 2 15 3 16 12H4z'), l('M19 21l5-4M23 26l5-4M29 29l3-5'), p(WHITE, 'M3 35h42v3q0 4-4 4H7q-4 0-4-4z')),
  icon('sock', 'Sock', p(GREEN, 'M17 5h17v20c0 5-3 7-7 10l-7 6C10 48 2 37 10 31c5-4 7-5 7-9z'), s(YELLOW, 'M18.3 14h14.5v5H18.3z'), p(RED, 'M16 4h19v7H16z'), p(YELLOW, 'M11 30c5 2 8 6 8 12-10 5-16-6-8-12z')),
  icon('glove', 'Glove', tube(RED, 'M15 22V13M22 20V8M29 20V8M36 22V13M8 25l6 6', 4.5), s(RED, 'M12.7 20h25.5v12q0 5-4 6H17q-3-1-7-9z'), p(YELLOW, 'M14 36h23v8H14z')),
  icon('button', 'Button', c(BLUE, 24, 24, 20), c(SKY, 24, 24, 14), dots('19 19, 29 19, 19 29, 29 29', 5.5)),
  icon('needle', 'Needle', p(SILVER, 'M4 44L31 13c2-4 8-9 11-7s-1 8-5 11z'), q(INK, 'M35 13l3-3', 2.8), q(RED, 'M36 12C25-2 15 6 17 13s-9 9-12 3', 2.8)),
  icon('comb', 'Comb', p(PINK, 'M3 14q0-5 5-5h32q5 0 5 5v25h-4.5V24H37v15h-4.5V24H29v15h-4.5V24H21v15h-4.5V24H13v15H8.5V24H7.5V39H3z')),
  icon('toothbrush', 'Toothbrush', p(WHITE, 'M27 12h17v13H27z'), l('M32.5 13v11M38.5 13v11'), p(SKY, 'M27 12c0-9 7-4 9-7 3 4 8 1 8 7z'), p(RED, 'M4 30q0-4 4-4h12q4 0 6-2h16q3 0 3 3.5T42 31H24q-3 0-5 1.5T8 34q-4 0-4-4z')),
  icon('soap', 'Soap', p(PINK, 'M4 28q0-6 6-6h28q6 0 6 6v8q0 6-6 6H10q-6 0-6-6z'), r(WHITE, 13, 28, 22, 8, 4), c(SKY, 14, 14, 6), c(SKY, 26, 9, 4.5), c(SKY, 35, 15, 3.5)),
  icon('bucket', 'Bucket', q(INK, 'M7 17C7-1 41-1 41 17', 3), p(RED, 'M6 16h36l-5 26q-13 5-26 0z'), e(BLUE, 24, 16, 18, 5.5), p(YELLOW, 'M8.5 27q15 5 31 0l-1.3 6.5q-14 4-28.4 0z')),
  icon('broom', 'Broom', turn(35, r(BROWN, 21.5, 0, 5, 26, 2), p(YELLOW, 'M18 26h12l6 17H12z'), l('M20 33l-2 10M24 33v10M28 33l2 10'), r(RED, 17, 22, 14, 6, 2))),
  icon('spoon', 'Spoon', turn(40, r(SILVER, 21.5, 20, 5, 27, 2.5), e(SILVER, 24, 10, 9, 12), q(GRAY, 'M19 9q1-5 5-6', 2.6))),
  icon('cup', 'Cup', q(INK, 'M33 22h4a6 6 0 0 1 0 12h-4', 7.5), q(YELLOW, 'M33 22h4a6 6 0 0 1 0 12h-4', 2.5), p(YELLOW, 'M8 16h26v19q0 8-8 8H16q-8 0-8-8z'), s(RED, 'M9.3 24h23.4v6H9.3z'), l('M16 11q-3-3 0-7M25 11q-3-3 0-7')),
  icon('teapot', 'Teapot', q(INK, 'M11 21q-9 1-6 9 2 6 9 6', 7), q(BLUE, 'M11 21q-9 1-6 9 2 6 9 6', 2.2), p(BLUE, 'M33 32c5 0 4-14 12-14-2 4-2 18-12 20z'), p(BLUE, 'M11 18h26c4 12 1 24-6 25H17c-7-1-10-13-6-25z'), p(SKY, 'M12 18q2-7 12-7t12 7z'), c(RED, 24, 8, 3.5)),
  icon('letter', 'Letter', r(WHITE, 3, 9, 42, 31, 3), l('M4 38l14-13M44 38L30 25'), p('#F6E0A8', 'M4 10.5L21 27q3 2 6 0l17-16.5'), p(RED, 'M24 31c-9-5-6-11-3-10 2 0 3 2 3 2s1-2 3-2c3-1 6 5-3 10z')),
  icon('camera', 'Camera', p(GRAY, 'M15 14l3-7h12l3 7z'), r('#5B6B7F', 3, 13, 42, 28, 5), c(WHITE, 24, 27, 11), c(BLUE, 24, 27, 6.5), dots('26 25', 0.1), c(YELLOW, 38, 19, 2)),
  icon('battery', 'Battery', r(GRAY, 18, 3, 12, 8, 2), r(GREEN, 11, 8, 26, 37, 4), s(YELLOW, 'M12.3 9.3h23.4V18H12.3z'), l('M11 18.5h26M24 23v8M20 27h8M20 38h8')),
  icon('wheel', 'Wheel', c('#5A4A42', 24, 24, 20.5), c(SILVER, 24, 24, 13), l('M24 11v26M11 24h26M15 15l18 18M33 15L15 33'), c(RED, 24, 24, 4.5)),
  icon('bike', 'Bike', c(WHITE, 11.5, 31, 9), c(WHITE, 36.5, 31, 9), q(INK, 'M11.5 31l7-14h13l5 14M18.5 17L24 31h-12.5M24 31l8-14', 5.5), q(RED, 'M11.5 31l7-14h13l5 14M18.5 17L24 31h-12.5M24 31l8-14', 2), q(INK, 'M31.5 17l-1-7h6M14 14h8', 3.5)),
  icon('car', 'Car', p(RED, 'M3 34V25q0-3 4-4l5-1 5-9q1-2 4-2h10q3 0 4 2l5 9q5 1 5 5v9z'), p(SKY, 'M16 20l4-7h4v7zM28 13h3l4 7h-7z'), c('#5A4A42', 13, 35, 6), c('#5A4A42', 35, 35, 6), dots('13 35, 35 35', 0.1), c(YELLOW, 42, 26, 1.6)),
  icon('train', 'Train', p(BLUE, 'M22 18V8h-2l0-3h25v3h-2v27H22z'), p(RED, 'M6 19h20v16H6z'), p(YELLOW, 'M9 19V9H7V5h10v4h-2v10z'), r(SKY, 27, 12, 11, 9, 1), p(ORANGE, 'M6 31l-4 8h9z'), c(YELLOW, 14, 37, 5.5), c(YELLOW, 26, 37, 5.5), c(YELLOW, 38, 37, 5.5), l('M2 44h44')),
  icon('boat', 'Boat', l('M23 3v28'), p(WHITE, 'M26 5q15 10 16 23H26z'), p(YELLOW, 'M20 9Q12 17 8 28h12z'), p(RED, 'M4 31h40q-3 11-11 11H15Q7 42 4 31z')),
  icon('anchor', 'Anchor', tube(BLUE, 'M24 14v27M15 19h18M7 29q2 12 17 12t17-12M7 29l-1 5M7 29l5 3M41 29l1 5M41 29l-5 3', 3), c(BLUE, 24, 8.5, 5), c(WHITE, 24, 8.5, 1.8)),
  icon('plane', 'Plane', p(BLUE, 'M20 22L15 5h6l12 17z'), p(WHITE, 'M3 9h6l6 10h21q9 1 9 7t-10 6H15Q7 31 3 9z'), p(BLUE, 'M20 27l-9 16h6l16-16z'), dots('20 23.5, 26 23.5, 32 23.5', 2.8), l('M38 20v5h6')),
  icon('rocket', 'Rocket', p(ORANGE, 'M18 34h12c0 5-3 8-6 12-3-4-6-7-6-12z'), p(RED, 'M15 22L7 32v7l9-4zM33 22l8 10v7l-9-4z'), p(WHITE, 'M24 2c10 8 11 21 8 33H16C13 23 14 10 24 2z'), p(RED, 'M24 2c4 3 6 6 7.3 10H16.7C18 8 20 5 24 2z'), c(SKY, 24, 20, 4.5)),
  icon('bridge', 'Bridge', p(BLUE, 'M3 35h42v9H3z'), p(BROWN, 'M3 18q21-12 42 0v21h-8V32a13 13 0 0 0-26 0v7H3z'), l('M3 24q21-11 42 0'), q(WHITE, 'M17 40q3-3 6 0t6 0')),
  icon('house', 'House', r(BROWN, 33, 6, 6, 12, 0), p('#F6E0A8', 'M9 21h30v23H9z'), p(RED, 'M24 4L3 24h42z'), r(BLUE, 27, 29, 8, 15, 0), r(SKY, 13, 29, 9, 8, 0)),
  icon('crown', 'Crown', p(YELLOW, 'M6 38L3 14l11 9L24 7l10 16 11-9-3 24z'), l('M6 32h36'), c(RED, 24, 7, 3), c(BLUE, 4.5, 14, 2.6), c(BLUE, 43.5, 14, 2.6), c(RED, 24, 27, 2.5)),
  icon('coin', 'Coin', c(ORANGE, 27, 26, 18), c(YELLOW, 21, 23, 18), `<circle cx="21" cy="23" r="13" stroke-width="1.8"/>`, p(ORANGE, star(21, 24, 8, 3.6, 5))),
  icon('gift', 'Gift', p(YELLOW, 'M24 14C12 14 9 4 15 4c5 0 8 5 9 10 1-5 4-10 9-10 6 0 3 10-9 10z'), r(RED, 7, 21, 34, 23, 2), r(RED, 4, 13, 40, 10, 2), r(YELLOW, 20, 13, 8, 31, 0)),
  icon('feather', 'Feather', p(WHITE, 'M10 36C10 18 22 5 43 4c0 5-1 9-3 12l-6 1 4 2c-3 5-6 8-9 10l-6-1 3 3c-5 4-10 6-16 5z'), s(BLUE, 'M41.7 5.3c0 4-1 7-2.4 9.7l-6 .8L26.5 9.5q7-3.8 15.2-4.2z'), l('M5 44Q12 27 33 13')),
  icon('footprint', 'Footprint', p(BROWN, 'M15 20c4-6 16-5 18 3 2 7-4 9-4 14 0 11-13 10-14 0-1-7-4-11 0-17z'), c(BROWN, 14, 10, 4.5), c(BROWN, 22.5, 7.5, 3.4), c(BROWN, 29.5, 9, 3), c(BROWN, 35, 13, 2.6), c(BROWN, 38, 18.5, 2.3)),
  icon('zipper', 'Zipper', p(BLUE, 'M5 4h12l7 20 7-20h12v40H5z'), `<path stroke-width="7" stroke-dasharray="2.5 2.8" stroke-linecap="butt" d="M24 27v17M18 5l5 16M30 5l-5 16"/>`, r(YELLOW, 19, 19, 10, 9, 3), p(YELLOW, 'M21.5 27h5l1.5 11h-8z')),
  icon('calendar', 'Calendar', r(WHITE, 5, 8, 38, 36, 4), p(RED, 'M5 19v-7q0-4 4-4h30q4 0 4 4v7z'), l('M15 4v8M33 4v8'), dots('13 26, 20.5 26, 28 26, 35.5 26, 13 36, 20.5 36', 4.5), q(RED, 'M28 33l7 7M35 33l-7 7', 3)),
  icon('hourglass', 'Hourglass', p(SKY, 'M12 8h24c0 9-9 12-9 16s9 7 9 16H12c0-9 9-12 9-16s-9-7-9-16z'), s(ORANGE, 'M15 15.5h18c-2 4-6 5-7.5 8h-3c-1.5-3-5.5-4-7.5-8zM14 38.8c1-5 6-7 10-7s9 2 10 7z'), q(ORANGE, 'M24 22v10', 2), r(BROWN, 8, 3, 32, 6), r(BROWN, 8, 39, 32, 6)),
  icon('snowman', 'Snowman', l('M12 26L3 19M36 26l9-7M5 24v-3.5M43 24v-3.5'), c(WHITE, 24, 33, 12), c(WHITE, 24, 16, 9), p(INK, 'M18 8V2h12v6zM14 8h20'), dots('21 14, 27 14', 3.2), p(ORANGE, 'M23 16l11 2.5-11 2.5z'), dots('24 30, 24 36', 3.2)),
  icon('echo', 'Echo', p(ORANGE, 'M3 9q0-4 4-4h15q4 0 4 4v11q0 4-4 4h-9l-6 7v-7q-4 0-4-4z'), p(YELLOW, 'M21 26q0-3 3-3h8q3 0 3 3v6q0 3-3 3h-3l-4 5v-5q-4 0-4-3z'), p(WHITE, 'M36 37q0-2 2-2h5q2 0 2 2v3q0 2-2 2h-2l-2 3v-3q-3 0-3-2z'), q(INK, 'M14.5 9.5v5.5M14.5 19.5h0', 3.5), q(INK, 'M28 26v2.5M28 32h0', 2.6)),
  icon('rope', 'Rope', tube(TAN, 'M36 35q6 1 5 7', 4.5), ...[33, 24, 15].map((y) => e(TAN, 21, y, 18, 9)), e(BROWN, 21, 14.5, 9, 3.5), l('M9 13l3 1M14 8l2 3M25 7l-1 3M34 10l-3 2M31 19l-2-2M21 23v-4M12 20l2-3M8 30l2-3M18 33l1-4M28 32l1-3M36 28l1-3M8 39l2-3M18 42l1-4M28 41l1-3')),
  icon('nest', 'Nest', e(SKY, 16, 20, 6, 8.5), e(SKY, 32, 20, 6, 8.5), e(SKY, 24, 18, 6.5, 9), p(BROWN, 'M3 24q21 9 42 0c0 12-9 19-21 19S3 36 3 24z'), l('M10 32l9 4M16 30l12 3M38 30l-9 5M20 40l10-2M5 25L2 20M43 25l3-5')),
  icon('web', 'Web', p(WHITE, 'M24 4l14 6 6 14-6 14-14 6-14-6-6-14 6-14z'), l('M24 4v40M4 24h40M10 10l28 28M38 10L10 38'), l('M24 11q3 4 9 4 0 5 4 9-4 4-4 9-5 0-9 4-4-4-9-4 0-5-4-9 4-4 4-9 6 0 9-4z')),
  icon('bubble', 'Bubble', c(SKY, 20, 27, 17), q(WHITE, 'M10 27q0-8 7-11M27 36q3-2 4-5', 3.4), c(SKY, 39, 12, 6), c(SKY, 25, 5, 2.8)),
  icon('stairs', 'Stairs', p(TAN, 'M5 44V34h10V25h10V16h9V8h10v36z'), r(RED, 3, 32, 13, 5), r(RED, 13, 23, 13, 5), r(RED, 23, 14, 12, 5), r(RED, 32, 5, 13, 5)),
  icon('pillow', 'Pillow', p(BLUE, 'M5 10q3-2 8 1 11-3 22 0 5-3 8-1 2 3-1 7 2 7 0 14 3 4 1 7-3 2-8-1-11 3-22 0-5 3-8 1-2-3 1-7-2-7 0-14-3-4-1-7z'), q(WHITE, 'M14 17v14M24 16v16M34 17v14', 3.4)),
  icon('thermometer', 'Thermometer', p(WHITE, 'M17 9a7 7 0 0 1 14 0v18a10 10 0 1 1-14 0z'), q(RED, 'M24 15v19', 4), c(RED, 24, 35, 5.5), l('M35 9h6M35 16h4M35 23h6')),

  // numbers
  number(0, 'n2', 'Two', 'M16 17q1-6 8-6 7 0 8 6 0 5-16 19h17'),
  number(1, 'n3', 'Three', 'M16 14q3-4 9-3 7 1 6 7-1 5-8 5 9 0 9 7 0 7-8 7-6 0-9-4'),
  number(2, 'n4', 'Four', 'M28 37V11L14 29h20'),
  number(3, 'n5', 'Five', 'M31 11H18l-1 11q15-4 15 6 0 9-8 9-5 0-8-4'),
  number(4, 'n6', 'Six', 'M29 11Q16 17 16 29q0 8 8 8t8-7q0-7-7-7-7 0-9 6'),
  number(5, 'n7', 'Seven', 'M15 11h18Q24 23 21 37'),
  number(0, 'n8', 'Eight', 'M24 23q-7 0-7-6t7-6 7 6-7 6q-8 0-8 7t8 7 8-7-8-7z'),
  number(1, 'n9', 'Nine', 'M19 37q13-6 13-18 0-8-8-8t-8 7q0 7 7 7 7 0 9-6'),
  number(2, 'n10', 'Ten', 'M10 16l5-4v24M31 12q7 0 7 12t-7 12-7-12 7-12z'),
  number(3, 'n12', 'Twelve', 'M10 16l5-4v24M24 17q1-5 7-5t7 5q0 5-14 19h14'),
];
