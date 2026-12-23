import type { Finish } from '../types.ts';

/**
 * Surface recipes. The shader reads the kind from the numbers, so a Finish stays four plain numbers:
 * metal over 0.5 = brushed grain, rough over 0.8 = felt nap, sheen 1..1.4 = pearl colors, sheen 1.5 and up = tinted glass.
 */
export const FINISHES = {
  lacquer: { rough: 0.24, metal: 0, glow: 0, sheen: 0.3 },
  enamel: { rough: 0.1, metal: 0, glow: 0, sheen: 0.5 },
  glass: { rough: 0.05, metal: 0, glow: 0.35, sheen: 1.6 },
  metal: { rough: 0.33, metal: 0.62, glow: 0, sheen: 0.35 },
  felt: { rough: 0.95, metal: 0, glow: 0, sheen: 0.45 },
  pearl: { rough: 0.17, metal: 0, glow: 0.1, sheen: 1.1 },
} as const satisfies Record<string, Finish>;
export type FinishId = keyof typeof FINISHES;
/** A finish whose third color shines by itself. */
export const lit = (id: FinishId, glow: number): Finish => ({ ...FINISHES[id], glow });
/** The word a shop can print for a finish. */
export function finishName(f: Finish): string {
  return f.metal > 0.5 ? 'Brushed metal' : f.rough > 0.8 ? 'Felt' : f.sheen >= 1.5 ? 'Glass' : f.sheen >= 1 ? 'Pearl' : f.rough < 0.15 ? 'Enamel' : 'Lacquer';
}
