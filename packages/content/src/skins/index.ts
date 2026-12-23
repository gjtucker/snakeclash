import type { SkinDef } from '../types.ts';
import { HANDMADE } from './handmade.ts';
import { vipFromId } from './vip.ts';

export * from './finishes.ts';
export * from './names.ts';
export * from './palettes.ts';
export * from './vip.ts';
/** The 63 handmade skins, cheapest first. */
export const SKINS: readonly SkinDef[] = HANDMADE;
const byId = new Map(SKINS.map((s) => [s.id, s]));
/** Any skin that can be owned: handmade, or a number from the VIP collection. */
export const skinForId = (id: string): SkinDef | undefined => byId.get(id) ?? vipFromId(id);
