export { arenaScale, biomeIndex, bossOf, bossSize, modifierOf, neededPower, shortNumber } from '@snake/sim';
import { modsFor, type Progress } from '../game/progress.ts';
/** Everything that makes you grow, as one factor. */
export function playerPower(p: Progress): number { const m = modsFor(p); return m.food! * m.all!; }
