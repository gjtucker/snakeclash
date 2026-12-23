import type { Finish, Palette, SkinDef } from '../types.ts';
const gloss: Finish = { rough: 0.24, metal: 0, glow: 0, sheen: 0.3 };
const pal = (name: string, a: number, b: number, c: number, glow = c, eye = 0x2b1d14): Palette => ({ name, a, b, c, glow, eye });
const mk = (id: string, name: string, silhouette: number, pattern: number, palette: Palette, line: string): SkinDef => ({ id, name, tier: 'starter', price: 0, silhouette, pattern, scale: 1, palette, finish: gloss, line });
/** Replaced by the full catalog in M4. */
export const SKINS: readonly SkinDef[] = [
  mk('pip', 'Pip', 0, 1, pal('Tomato', 0xf2542d, 0xffc145, 0xfff1d0), 'Small, round, unreasonably confident.'),
  mk('moss', 'Mossby', 1, 2, pal('Leaf', 0x37a567, 0xc7e86b, 0xfdf6d8), 'Naps in the clover, wins anyway.'),
  mk('inky', 'Inky', 2, 4, pal('Ink', 0x2d6cdf, 0x9fe0ff, 0xffffff), 'Leaves no smudges. Usually.'),
  mk('b1', 'Plum', 0, 3, pal('Plum', 0x9b3f86, 0xffa7c4, 0xffe6b0), ''), mk('b2', 'Honey', 1, 5, pal('Honey', 0xf5a81c, 0x6b3b17, 0xfff0c2), ''),
  mk('b3', 'Reef', 2, 1, pal('Reef', 0x19a7a0, 0xff7a59, 0xfff4dc), ''), mk('b4', 'Cocoa', 0, 2, pal('Cocoa', 0x7a4526, 0xf0c38a, 0xff6b4a), ''),
  mk('b5', 'Berry', 1, 4, pal('Berry', 0xd7263d, 0xffffff, 0x2b1d14), ''), mk('b6', 'Slate', 2, 3, pal('Slate', 0x41576b, 0xe8eef2, 0xffb627), ''),
  mk('b7', 'Lime', 0, 5, pal('Lime', 0xa5cf28, 0x2f7d4a, 0xfef6cf), ''),
];
