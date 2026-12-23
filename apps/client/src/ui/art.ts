/** Small painted pictures for menus: biome postcards, boss badges and avatar parts. All drawn here, flat with a walnut outline. */
import type { BiomeId, BossId } from '@snake/content';
import type { Avatar } from '../save/store.ts';

const o = 'stroke="#2B1D14" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
export const BIOME_COLORS: Record<BiomeId, [string, string, string]> = {
  clover: ['#8FB87A', '#5F8F58', '#D9E8B8'], dunes: ['#E9B56B', '#C9823F', '#FBE3B0'], floe: ['#BFDDEA', '#7FB2CC', '#EEF8FB'],
  hollow: ['#7C8A5C', '#4E5B45', '#FFCB73'], tidepool: ['#7CCFC4', '#3E9C98', '#F6DFB4'], ember: ['#C9694A', '#7E3F35', '#FFC27A'],
};
const SCENES: Record<BiomeId, string> = {
  clover: `<path d="M0 44c16-10 34-10 64 0v20H0z" fill="#5F8F58"/><rect x="29" y="30" width="6" height="18" fill="#9A6A3F" ${o}/><path d="M32 8c10 0 17 6 16 13 5 3 3 13-6 13H21c-8 0-11-9-5-13C15 13 22 8 32 8z" fill="#6FA562" ${o}/><circle cx="25" cy="22" r="2.500" fill="#F2542D"/><circle cx="38" cy="18" r="2.500" fill="#F2542D"/><circle cx="36" cy="28" r="2.500" fill="#F2542D"/>`,
  dunes: `<circle cx="46" cy="16" r="8" fill="#FFF1C9"/><path d="M0 46c14-12 26-10 38-2 9 5 18 3 26-3v23H0z" fill="#C9823F"/><path d="M14 48V26c0-9 20-9 20 0v22h-6V31c0-4-8-4-8 0v17z" fill="#F0C688" ${o}/><path d="M11 22h26" ${o}/>`,
  floe: `<path d="M8 50 24 16l9 15 7-9 16 28z" fill="#fff" ${o}/><path d="M24 16l9 15-6-2-4 4-5-4z" fill="#9CCBE0"/><path d="M0 50c20-6 44-6 64 0v14H0z" fill="#8DBFD6"/><circle cx="50" cy="12" r="1.800" fill="#fff"/><circle cx="12" cy="14" r="1.800" fill="#fff"/><circle cx="36" cy="8" r="1.500" fill="#fff"/>`,
  hollow: `<path d="M0 48c18-7 44-7 64 0v16H0z" fill="#3D4A38"/><path d="M27 48c2-8 1-14 0-18h11c-1 5-2 10 0 18z" fill="#F4E3BF" ${o}/><path d="M12 32c0-13 9-20 20-20s21 7 21 20c-12 4-30 4-41 0z" fill="#FFB650" ${o}/><circle cx="26" cy="22" r="3" fill="#FFF1C9"/><circle cx="39" cy="20" r="2.300" fill="#FFF1C9"/><circle cx="44" cy="27" r="2" fill="#FFF1C9"/>`,
  tidepool: `<path d="M0 40c8-4 12 3 20 0s12-3 20 0 14 3 24-1v25H0z" fill="#3E9C98"/><path d="M27 44 29 16h8l2 28z" fill="#FFF4DC" ${o}/><path d="M28.200 28h9.600l.6 7H27.600z" fill="#F2542D"/><path d="M27 16h12l-6-8z" fill="#F2542D" ${o}/><path d="M4 52c8-4 12 3 20 0s12-3 20 0 12 2 16 0" fill="none" stroke="#DDF5F0" stroke-width="2.400" stroke-linecap="round"/>`,
  ember: `<path d="M4 52 24 18h16l20 34z" fill="#7E4B40" ${o}/><path d="M24 18h16l4 7c-4 5-6 1-8 7s-5 0-7-3-5 0-8-6z" fill="#FF8A3D" ${o}/><path d="M0 52h64v12H0z" fill="#5B332D"/><circle cx="32" cy="9" r="3" fill="#FFC27A"/><circle cx="40" cy="6" r="2" fill="#FF8A3D"/><circle cx="25" cy="5" r="1.800" fill="#FF8A3D"/>`,
};
export function biomeArt(id: BiomeId): string { const c = BIOME_COLORS[id]; return `<svg viewBox="0 0 64 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="64" height="64" fill="${c[2]}"/>${SCENES[id]}</svg>`; }

const eyes = (x1: number, x2: number, y: number, r = 5): string => `<circle cx="${x1}" cy="${y}" r="${r}" fill="#fff" ${o}/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff" ${o}/><circle cx="${x1 + 1}" cy="${y + 1}" r="${r * 0.45}" fill="#2B1D14"/><circle cx="${x2 - 1}" cy="${y + 1}" r="${r * 0.45}" fill="#2B1D14"/>`;
const BOSS: Record<BossId, string> = {
  dunehorn: `<path d="M14 24C6 20 5 10 9 5c2 7 7 9 13 11zM50 24c8-4 9-14 5-19-2 7-7 9-13 11z" fill="#FFF1D0" ${o}/><path d="M12 34c0-14 9-20 20-20s20 6 20 20-9 24-20 24-20-10-20-24z" fill="#D99A4E" ${o}/><path d="M20 50c7 6 17 6 24 0" fill="none" ${o}/>${eyes(23, 41, 33)}<path d="M15 26l13 4M49 26l-13 4" ${o}/>`,
  vitrelle: `<path d="M32 4l8 12h12l-4 12 8 9-12 5-12 18-12-18-12-5 8-9-4-12h12z" fill="#9BE0E8" ${o}/><path d="M32 4l-4 14 4 40" fill="none" stroke="#E9FBFF" stroke-width="2.500"/>${eyes(23, 41, 32, 4.600)}<path d="M28 45h8" ${o}/>`,
  briar: `<path d="M3 34c0-10 6-15 14-15s14 5 14 15-6 16-14 16S3 44 3 34z" fill="#5E9A4B" ${o}/><path d="M33 34c0-10 6-15 14-15s14 5 14 15-6 16-14 16-14-6-14-16z" fill="#3F7A45" ${o}/><path d="M17 19c-5-2-6-8-3-12 5 2 7 7 3 12zM47 19c5-2 6-8 3-12-5 2-7 7-3 12z" fill="#E4577A" ${o}/>${eyes(12, 23, 33, 4)}${eyes(42, 53, 33, 4)}`,
  mainspring: `<path d="M27 8h10v8H27zM21 5h22v6H21z" fill="#B9A78C" ${o}/><path d="M10 26c0-7 5-11 12-11h20c7 0 12 4 12 11v16c0 9-6 14-13 14H23c-7 0-13-5-13-14z" fill="#D8A13C" ${o}/>${eyes(23, 41, 32, 6)}<path d="M22 47h20M27 47v5M32 47v5M37 47v5" ${o}/>`,
  galehusk: `<path d="M8 22 2 8l16 6zM56 22l6-14-16 6z" fill="#CFE3EE" ${o}/><path d="M11 32c0-13 9-19 21-19s21 6 21 19-10 25-21 25-21-12-21-25z" fill="#5C7FA6" ${o}/><path d="M33 15 25 27h8l-4 9" fill="none" stroke="#FFE27A" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round"/>${eyes(21, 43, 37)}<path d="M25 50c4 2 10 2 14 0" fill="none" ${o}/>`,
  cindermaw: `<path d="M9 34c0-15 10-23 23-23s23 8 23 23-10 23-23 23S9 49 9 34z" fill="#5A3A36" ${o}/><path d="M18 17l6 8-4 6M46 17l-6 8 5 6M32 11v9" fill="none" stroke="#FF8A3D" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>${eyes(22, 42, 36)}<path d="M19 48c8 6 18 6 26 0-3 7-23 7-26 0z" fill="#FF8A3D" ${o}/>`,
};
export function bossArt(id: BossId): string { return `<svg viewBox="0 0 64 64" aria-hidden="true">${BOSS[id]}</svg>`; }

// ---------------------------------------------------------------- avatars
const HEADS: [string, string, string][] = [
  ['Pip', '#F2542D', ''], ['Moss', '#5BA15A', '<path d="M32 13c-7-2-9-8-5-12 5 2 8 7 5 12z" fill="#8CCB6A" ' + o + '/>'], ['Inky', '#3C5A9A', '<path d="M12 24 5 14l13 3zM52 24l7-10-13 3z" fill="#6E8FD0" ' + o + '/>'],
  ['Sunny', '#FFB627', '<path d="M20 15l-3-9 9 5 6-9 6 9 9-5-3 9z" fill="#F2542D" ' + o + '/>'], ['Rosy', '#FF8FB1', '<path d="M32 13c-10 2-15-9-9-11 4-1 7 3 9 6 2-3 5-7 9-6 6 2 1 13-9 11z" fill="#D7263D" ' + o + '/>'], ['Minty', '#5CCBB6', '<circle cx="18" cy="14" r="6" fill="#DDF5F0" ' + o + '/><circle cx="46" cy="14" r="6" fill="#DDF5F0" ' + o + '/>'],
  ['Cocoa', '#8A5A3C', '<path d="M18 15C18 4 46 4 46 15z" fill="#FFF1D0" ' + o + '/><circle cx="32" cy="4.500" r="3" fill="#F2542D" ' + o + '/>'], ['Plum', '#8D5AA8', '<path d="M32 14V4M32 4l9 3-9 3" fill="#FFB627" ' + o + '/>'], ['Snow', '#EAF2F5', '<path d="M16 16c2-9 30-9 32 0l3 4H13z" fill="#4FB8FF" ' + o + '/>'],
  ['Coal', '#4A403C', '<path d="M22 14C20 4 27 6 27 1c8 3 6 8 5 13M34 14c-1-5 4-6 5-10 6 4 5 8 3 11" fill="#FF8A3D" ' + o + '/>'], ['Lime', '#A9CF3E', '<path d="M24 13 19 3M40 13l5-10" ' + o + '/><circle cx="19" cy="3.500" r="2.800" fill="#FFB627" ' + o + '/><circle cx="45" cy="3.500" r="2.800" fill="#FFB627" ' + o + '/>'], ['Coral', '#FF7B5A', '<path d="M12 28C2 26 3 16 6 14c2 5 5 7 8 8zM52 28c10-2 9-12 6-14-2 5-5 7-8 8z" fill="#FFC9A8" ' + o + '/>'],
];
const BACKS: [string, string, string][] = [
  ['Cream', '#FFF1D0', ''], ['Picnic', '#F7C6BC', '<path d="M0 16h64M0 48h64M16 0v64M48 0v64" stroke="#EE9C8E" stroke-width="12"/>'], ['Meadow', '#A9CF8C', '<path d="M0 46c16-8 40-8 64 0v18H0z" fill="#6FA562"/>'], ['Dunes', '#FBDDA0', '<path d="M0 40c20-12 34 4 64-6v30H0z" fill="#E9B56B"/>'], ['Ice', '#CFE9F2', '<path d="M0 22 22 0M10 64 64 10M36 64l28-28" stroke="#fff" stroke-width="7"/>'],
  ['Dusk', '#5E6B8C', '<circle cx="12" cy="12" r="2" fill="#FFF1D0"/><circle cx="50" cy="9" r="2.600" fill="#FFF1D0"/><circle cx="56" cy="30" r="1.800" fill="#FFF1D0"/><circle cx="7" cy="36" r="1.800" fill="#FFF1D0"/>'], ['Lagoon', '#7CCFC4', '<path d="M0 14c11-7 21 7 32 0s21 7 32 0M0 32c11-7 21 7 32 0s21 7 32 0M0 50c11-7 21 7 32 0s21 7 32 0" fill="none" stroke="#B9EAE2" stroke-width="5"/>'], ['Ember', '#C9694A', '<path d="M0 64 20 34l12 14 14-22 18 38z" fill="#8E4637"/>'],
  ['Rays', '#FFD37A', '<path d="M32 32 0 8v14zM32 32 14 0h14zM32 32 46 0h14zM32 32l32-12v16zM32 32l32 18v14zM32 32l10 32H28zM32 32 0 64V48z" fill="#FFB627"/>'], ['Dots', '#F9E2B4', '<g fill="#F2542D"><circle cx="8" cy="8" r="4"/><circle cx="32" cy="8" r="4"/><circle cx="56" cy="8" r="4"/><circle cx="20" cy="26" r="4"/><circle cx="46" cy="26" r="4"/><circle cx="8" cy="46" r="4"/><circle cx="56" cy="46" r="4"/></g>'],
];
const FRAMES: [string, string, number][] = [['Walnut', '#2B1D14', 5], ['Tomato', '#F2542D', 7], ['Marigold', '#FFB627', 7], ['Leaf', '#2F9E77', 7], ['Teal', '#1FA7A0', 7], ['Rope', '#C98A5A', 7], ['Sky', '#4FB8FF', 7], ['Blush', '#FF8FB1', 7]];
const BADGES: [string, string][] = [
  ['None', ''], ['Star', '<path d="M50 40l3.500 7 7.500 1-5.500 5 1.500 7.500-7-3.500-7 3.500 1.500-7.500-5.500-5 7.500-1z" fill="#FFB627" ' + o + '/>'], ['Heart', '<path d="M50 60c-9-6-11-10-10-14s7-5 10 0c3-5 9-4 10 0s-1 8-10 14z" fill="#F2542D" ' + o + '/>'], ['Clover', '<g fill="#5BA15A" ' + o + '><circle cx="46" cy="47" r="5"/><circle cx="55" cy="47" r="5"/><circle cx="50.500" cy="54" r="5"/></g>'],
  ['Crown', '<path d="M40 45l5 4 5-8 5 8 5-4-2 14H42z" fill="#FFB627" ' + o + '/>'], ['Gem', '<path d="M44 42h12l5 6-11 13-11-13z" fill="#1FA7A0" ' + o + '/>'], ['Cake', '<path d="M41 50h18v10H41z" fill="#FFF1D0" ' + o + '/><path d="M41 51c0-8 18-8 18 0-3 3-6-1-9 1-3-2-6 2-9-1z" fill="#FF8FB1" ' + o + '/>'], ['Bolt', '<path d="M53 39 42 52h7l-2 9 12-13h-7z" fill="#FFB627" ' + o + '/>'],
];
export const AVATAR_PARTS = { head: HEADS.map((x) => x[0]), back: BACKS.map((x) => x[0]), frame: FRAMES.map((x) => x[0]), badge: BADGES.map((x) => x[0]) } as const;
let uid = 0;
export function avatarArt(a: Avatar): string {
  const h = HEADS[a.head % HEADS.length]!, b = BACKS[a.back % BACKS.length]!, f = FRAMES[a.frame % FRAMES.length]!, g = BADGES[a.badge % BADGES.length]!, id = `av${uid++}`;
  return `<svg viewBox="-3 -3 70 70" aria-hidden="true"><clipPath id="${id}"><rect width="64" height="64" rx="17"/></clipPath><g clip-path="url(#${id})"><rect width="64" height="64" fill="${b[1]}"/>${b[2]}<path d="M22 66c-3-9 0-14 10-14s13 5 10 14z" fill="${h[1]}" ${o}/></g>${h[2]}<path d="M12 33c0-13 9-20 20-20s20 7 20 20-9 22-20 22-20-9-20-22z" fill="${h[1]}" ${o}/>${eyes(23, 41, 31, 6)}<path d="M25 45c4 3.500 10 3.500 14 0" fill="none" ${o}/><rect width="64" height="64" rx="17" fill="none" stroke="#2B1D14" stroke-width="${f[2] + 3}"/><rect width="64" height="64" rx="17" fill="none" stroke="${f[1]}" stroke-width="${f[2] - 1.5}"/>${g[1]}</svg>`;
}
