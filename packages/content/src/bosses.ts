import type { BossDef, ModifierDef } from './types.ts';
export const BOSSES: readonly BossDef[] = [
  { id: 'dunehorn', name: 'Dunehorn', title: 'The Horned Sand Serpent', line: 'It charges first and thinks later.', attacks: ['charge', 'burrow'], radius: 2.3, length: 44, speed: 7.5, rest: 0.62 },
  { id: 'vitrelle', name: 'Vitrelle', title: 'The Glass Eel', line: 'Pretty, sharp, and very easily offended.', attacks: ['shards', 'beam'], radius: 1.9, length: 50, speed: 8.5, rest: 1.05 },
  { id: 'briar', name: 'Briar & Bramble', title: 'The Two-Headed Vine', line: 'Two heads. One garden. No agreement.', attacks: ['vines', 'mortar'], radius: 2.2, length: 42, speed: 7, rest: 1.3 },
  { id: 'mainspring', name: 'Mainspring', title: 'The Clockwork Snake', line: 'Wound up in a workshop. Never wound down.', attacks: ['gears', 'pistons'], radius: 2.2, length: 42, speed: 7.5, rest: 1.15 },
  { id: 'galehusk', name: 'Galehusk', title: 'The Storm Wyrm', line: 'Bring a hat you do not like.', attacks: ['lightning', 'gust'], radius: 2.1, length: 52, speed: 8.5, rest: 1.1 },
  { id: 'cindermaw', name: 'Cindermaw', title: 'The Volcanic Python', line: 'Woke up hungry after nine hundred years.', attacks: ['lava', 'meteors'], radius: 2.6, length: 42, speed: 6.8, rest: 1.05 },
];
export const MODIFIERS: readonly ModifierDef[] = [
  { id: 'none', name: '', line: '' },
  { id: 'splitting', name: 'Splitting', line: 'Breaks off angry little helpers' },
  { id: 'armored', name: 'Armored', line: 'Weak points need cracking first' },
  { id: 'frost', name: 'Frost Trail', line: 'Leaves ice wherever it goes' },
  { id: 'mirrored', name: 'Mirrored', line: 'Every attack has a twin' },
  { id: 'swift', name: 'Swift', line: 'Moves and thinks faster' },
  { id: 'magnetic', name: 'Magnetic', line: 'Pulls you toward its head' },
  { id: 'thorned', name: 'Thorned', line: 'Do not touch the sides' },
  { id: 'eclipse', name: 'Eclipse', line: 'The lights go out' },
];
