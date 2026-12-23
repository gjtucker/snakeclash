/** Scores on disk: one JSON file, replaced in one move so a crash never leaves half of it. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validSkin, type BoardRow, type Leaderboard, type NamePair } from '@snake/sim';

/** Everything the server ever keeps about a person. `key` is a hash of the device's secret, needed to delete the entry. */
export interface PlayerRecord { key: string; name: NamePair; avatar: number[]; level: number; skin: string; size: number; crown: number; wins: number; rounds: number }
interface FileShape { v: 1; players: Record<string, PlayerRecord> }
export interface RoundScore { id: string; secret: string; name: NamePair; avatar: number[]; level: number; skin: string; size: number; crown: number; won: boolean }

const TOP = 50, MAX_PLAYERS = 50_000;
const hash = (secret: string): string => createHash('sha256').update('snake:' + secret).digest('base64url');
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export class Store {
  readonly file: string;
  private readonly players = new Map<string, PlayerRecord>();
  private timer: NodeJS.Timeout | null = null; private writing: Promise<void> | null = null; private dirty = false;
  private board: Leaderboard | null = null;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'scores.json');
    if (!existsSync(this.file)) return;
    try {
      const f = JSON.parse(readFileSync(this.file, 'utf8')) as FileShape;
      if (f.v !== 1 || typeof f.players !== 'object') throw new Error('unknown format');
      for (const [id, p] of Object.entries(f.players)) {
        if (typeof p.key === 'string' && num(p.size) && num(p.crown) && num(p.wins) && num(p.rounds) && Array.isArray(p.name) && Array.isArray(p.avatar)) {
          // Files from before these two were kept.
          this.players.set(id, { ...p, level: num(p.level) ? p.level : 1, skin: validSkin(p.skin) ? p.skin : '' });
        }
      }
    } catch (e) {
      const aside = `${this.file}.damaged-${this.freeNumber()}`;
      renameSync(this.file, aside);
      console.error(`Could not read the scores (${e instanceof Error ? e.message : 'error'}). Kept the file as ${aside} and started a new one.`);
    }
  }
  private freeNumber(): number { let n = 1; while (existsSync(`${this.file}.damaged-${n}`)) n++; return n; }

  get size(): number { return this.players.size; }
  /** Records of a person, if the secret fits. */
  find(id: string, secret: string): PlayerRecord | null { const p = this.players.get(id); return p && same(p.key, hash(secret)) ? p : null; }

  /** Only rooms call this, with numbers from their own simulation. False = the id belongs to somebody else. */
  record(s: RoundScore): boolean {
    let p = this.players.get(s.id);
    if (p && !same(p.key, hash(s.secret))) return false;
    if (!p) { if (this.players.size >= MAX_PLAYERS) this.dropWeakest(); p = { key: hash(s.secret), name: s.name, avatar: s.avatar, level: s.level, skin: s.skin, size: 0, crown: 0, wins: 0, rounds: 0 }; this.players.set(s.id, p); }
    p.name = s.name; p.avatar = s.avatar; p.level = s.level; p.skin = s.skin; p.rounds++;
    p.size = Math.max(p.size, Math.round(s.size)); p.crown = Math.max(p.crown, Math.round(s.crown * 10) / 10); if (s.won) p.wins++;
    this.changed();
    return true;
  }
  /** 'none' = nothing was stored, which is as good as deleted. */
  forget(id: string, secret: string): 'done' | 'none' | 'denied' {
    const p = this.players.get(id);
    if (!p) return 'none';
    if (!same(p.key, hash(secret))) return 'denied';
    this.players.delete(id); this.changed();
    return 'done';
  }
  leaderboard(me = ''): Leaderboard {
    const list = (get: (p: PlayerRecord) => number): BoardRow[] => [...this.players].filter(([, p]) => get(p) > 0).sort((a, b) => get(b[1]) - get(a[1])).slice(0, TOP)
      .map(([id, p]) => ({ name: p.name, avatar: p.avatar, value: get(p), level: p.level, skin: p.skin, best: p.size, crown: p.crown, ...(id === me ? { me: true } : {}) }));
    const make = (): Leaderboard => ({ size: list((p) => p.size), crown: list((p) => p.crown), wins: list((p) => p.wins) });
    return me ? make() : (this.board ??= make());
  }

  private dropWeakest(): void {
    let worst = '', low = Infinity;
    for (const [id, p] of this.players) { const v = p.size + p.crown * 50; if (v < low) { low = v; worst = id; } }
    this.players.delete(worst);
  }
  private changed(): void {
    this.board = null; this.dirty = true;
    this.timer ??= setTimeout(() => { this.timer = null; void this.save(); }, 1000).unref();
  }
  private text(): string { return JSON.stringify({ v: 1, players: Object.fromEntries(this.players) } satisfies FileShape); }
  async save(): Promise<void> {
    while (this.writing) await this.writing;
    if (!this.dirty) return;
    this.dirty = false;
    const tmp = this.file + '.tmp';
    this.writing = writeFile(tmp, this.text(), { mode: 0o600 }).then(() => rename(tmp, this.file)).catch((e: unknown) => {
      this.dirty = true; console.error('Could not save the scores:', e instanceof Error ? e.message : e);
    }).finally(() => { this.writing = null; });
    await this.writing;
  }
  async close(): Promise<void> { if (this.timer) clearTimeout(this.timer); this.timer = null; await this.save(); }
  /** For a sudden stop. */
  saveNow(): void { if (!this.dirty) return; writeFileSync(this.file + '.tmp', this.text(), { mode: 0o600 }); renameSync(this.file + '.tmp', this.file); this.dirty = false; }
}
