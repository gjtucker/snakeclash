import { hashRound, type PlayerInput, type Round, type RoundConfig } from '@snake/sim';
import type { StartOptions } from '../app/app.ts';
import { checksum } from '../save/store.ts';

const HALF = 2048, FULL = HALF * 2, NOWHERE = FULL, DASH = 1 << 13, MAX = 16384;
/** Every move of the local player, one number per step. A round is its settings plus these, so nothing else has to be stored. */
export class Moves {
  private readonly list = new Uint16Array(MAX);
  count = 0;
  /** Rounds the move to what is stored (a tenth of a degree) and writes that back, so the round runs on exactly the stored moves. */
  add(i: PlayerInput): void {
    const a = Number.isNaN(i.angle) ? NOWHERE : (Math.round((i.angle * HALF) / Math.PI) + FULL * 4) % FULL;
    if (this.count < MAX) this.list[this.count] = a | (i.dash ? DASH : 0);
    this.count++; Moves.read(a | (i.dash ? DASH : 0), i);
  }
  static read(v: number, out: PlayerInput): void { const a = v & (DASH - 1); out.angle = a === NOWHERE ? Number.NaN : ((a > HALF ? a - FULL : a) * Math.PI) / HALF; out.dash = v >= DASH; }
  at(k: number): number { return this.list[k]!; }
  get complete(): boolean { return this.count <= MAX; }
  /** Runs of the same move are stored once: "move*times". */
  text(): string { const out: string[] = []; for (let k = 0; k < this.count; ) { let n = 1; while (k + n < this.count && this.list[k + n] === this.list[k]) n++; out.push(this.list[k]!.toString(36) + (n > 1 ? '*' + n.toString(36) : '')); k += n; } return out.join(' '); }
  static from(text: string): Moves { const m = new Moves(); if (text) for (const t of text.split(' ')) { const [v, n] = t.split('*'), x = parseInt(v!, 36), times = n ? parseInt(n, 36) : 1; for (let k = 0; k < times && m.count < MAX; k++) m.list[m.count++] = x; } return m; }
}

export interface KeptRound { cfg: RoundConfig; opts: StartOptions; moves: Moves; hash: number }
/** The names and skins of the bots are the same in every round, so they are left out and filled in again. */
export function packRound(r: Round, opts: StartOptions, moves: Moves): string | null {
  if (!moves.complete || moves.count !== r.tick) return null;
  const j = JSON.stringify({ cfg: { ...r.cfg, botNames: undefined, botSkins: undefined }, opts, moves: moves.text(), hash: hashRound(r) }); return checksum(j) + ':' + j;
}
export function unpackRound(raw: string | null): KeptRound | null {
  if (!raw) return null; const i = raw.indexOf(':'), j = raw.slice(i + 1); if (i < 1 || checksum(j) !== raw.slice(0, i)) return null;
  try { const d = JSON.parse(j) as Omit<KeptRound, 'moves'> & { moves: string }; return { ...d, moves: Moves.from(d.moves) }; } catch { return null; }
}
