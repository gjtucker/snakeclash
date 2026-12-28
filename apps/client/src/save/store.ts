import { DIFFICULTY, type DifficultyId } from '@snake/content';
import { newProgress, NEW_STATS, type Progress } from '../game/progress.ts';
import { DEFAULT_KEYS, type KeyMap } from '../game/input.ts';
import type { QualityId } from '../render/quality.ts';

export interface Settings {
  music: number; effects: number; vibrate: boolean; quality: QualityId | 'auto'; reducedMotion: boolean; shake: number; text: number; contrast: boolean; colorSafe: boolean;
  dashSide: 'right' | 'left'; difficulty: DifficultyId; breaks: boolean; keys: KeyMap;
}
export interface Avatar { head: number; back: number; frame: number; badge: number }
export interface SaveData {
  version: number; saved: number; id: string; secret: string;
  /** typed on this device, never sent anywhere */
  customName: string; nameA: number; nameB: number; avatar: Avatar; progress: Progress; settings: Settings;
}
export const VERSION = 4;
const KEYS = ['snake.save.a', 'snake.save.b'] as const, BROKEN = 'snake.save.broken', ROUND = 'snake.round';

const token = (n: number): string => { const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };
export function newSave(): SaveData {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    version: VERSION, saved: 0, id: token(12), secret: token(16), customName: '', nameA: Math.floor(Math.random() * 80), nameB: Math.floor(Math.random() * 80), avatar: { head: 0, back: 0, frame: 0, badge: 0 }, progress: newProgress(),
    settings: { music: 0.7, effects: 0.9, vibrate: true, quality: 'auto', reducedMotion: calm, shake: calm ? 0 : 1, text: 1, contrast: false, colorSafe: false, dashSide: 'right', difficulty: 'normal', breaks: true, keys: { ...DEFAULT_KEYS } },
  };
}
/** Each entry lifts a save from version i+1 to i+2. */
const MIGRATIONS: ((d: Record<string, unknown>) => void)[] = [
  // 1 -> 2: break reminder and relaxed mode arrived; blades became choosable.
  (d) => { const s = d.settings as Record<string, unknown>; s.breaks ??= true; s.relaxed ??= false; (d.progress as Record<string, unknown>).blade ??= 'skin'; },
  // 2 -> 3: riddles left the game. Their medals go, but whoever earned the Hummed Tune with them keeps it.
  (d) => {
    const p = d.progress as Record<string, unknown>; if (!Array.isArray(p.achievements)) return; const had = p.achievements as unknown[];
    p.achievements = had.filter((a) => !['riddle1', 'riddle10', 'riddle50', 'wrong5'].includes(a as string)); if (had.includes('riddle10') && !had.includes('combo30')) (p.achievements as unknown[]).push('combo30');
  },
  // 3 -> 4: the relaxed switch became the easiest of three difficulties.
  (d) => { const s = d.settings as Record<string, unknown>; s.difficulty ??= s.relaxed === true ? 'relaxed' : 'normal'; delete s.relaxed; },
];

export function checksum(s: string): string { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
export function pack(d: SaveData): string { const j = JSON.stringify(d); return checksum(j) + ':' + j; }
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Fills holes from a fresh save and drops values of the wrong type, so one bad field never costs the whole save. */
function mend<T>(fresh: T, got: unknown): T {
  if (Array.isArray(fresh)) return (Array.isArray(got) ? got : fresh) as T;
  if (isObj(fresh)) { const o: Record<string, unknown> = {}, g = isObj(got) ? got : {}; for (const k of Object.keys(fresh)) o[k] = mend((fresh as Record<string, unknown>)[k], g[k]); return o as T; }
  if (typeof fresh === 'number') return (typeof got === 'number' && Number.isFinite(got) ? got : fresh) as T;
  return (typeof got === typeof fresh ? got : fresh) as T;
}
export function unpack(raw: string | null): SaveData | null {
  if (!raw) return null;
  const i = raw.indexOf(':'), j = raw.slice(i + 1);
  if (i < 1 || checksum(j) !== raw.slice(0, i)) return null;
  try {
    const d = JSON.parse(j) as Record<string, unknown>;
    if (!isObj(d) || typeof d.version !== 'number' || !isObj(d.progress) || !isObj(d.settings) || d.version > VERSION) return null;
    for (let v = d.version; v < VERSION; v++) MIGRATIONS[v - 1]?.(d);
    d.version = VERSION;
    const s = mend(newSave(), d), p = s.progress;
    p.stats = { ...NEW_STATS, ...p.stats };
    for (const k of ['coins', 'gems', 'cakes', 'boosters'] as const) p[k] = Math.max(0, Math.floor(p[k]));
    p.world = Math.min(1e9, Math.max(1, Math.floor(p.world))); p.picked = Math.min(p.world, Math.max(1, Math.floor(p.picked)));
    if (!Object.hasOwn(DIFFICULTY, s.settings.difficulty)) s.settings.difficulty = 'normal';
    if (p.skins.length === 0) p.skins = newProgress().skins;
    return s;
  } catch { return null; }
}

/** Two slots written in turn. A half-written or damaged slot fails its checksum and the other one is used. */
export class SaveStore {
  data: SaveData;
  /** true when the newest slot was damaged and an older copy was used */
  recovered = false;
  readonly fresh: boolean;
  private slot = 0; private readonly box: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  constructor(box: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
    this.box = box;
    const raw = KEYS.map((k) => this.read(k)), got = raw.map(unpack);
    const best = got[0] && got[1] ? (got[0].saved >= got[1].saved ? 0 : 1) : got[0] ? 0 : got[1] ? 1 : -1;
    raw.forEach((r, i) => { if (r && !got[i]) { this.recovered = true; this.write(BROKEN, r); } });
    this.fresh = best < 0; this.data = best < 0 ? newSave() : got[best]!; this.slot = best === 0 ? 1 : 0;
  }
  private read(k: string): string | null { try { return this.box.getItem(k); } catch { return null; } }
  private write(k: string, v: string): boolean { try { this.box.setItem(k, v); return true; } catch { return false; } }
  save(): void { this.data.saved = Math.max(Date.now(), this.data.saved + 1); if (this.write(KEYS[this.slot]!, pack(this.data))) this.slot = 1 - this.slot; }
  /** The round being played, for when the device throws the page away. See game/keep.ts. */
  get round(): string | null { return this.read(ROUND); }
  set round(v: string | null) { if (v) this.write(ROUND, v); else try { this.box.removeItem(ROUND); } catch { /* storage blocked */ } }
  exportCode(): string { const b = new TextEncoder().encode(pack(this.data)); let s = ''; for (const x of b) s += String.fromCharCode(x); return 'SC1-' + btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); }
  /** Reads a save code without using it. */
  readCode(code: string): SaveData | null {
    try {
      const t = code.trim().replace(/\s+/g, ''); if (!t.startsWith('SC1-')) return null;
      const s = atob(t.slice(4).replaceAll('-', '+').replaceAll('_', '/')), d = unpack(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))));
      return d;
    } catch { return null; }
  }
  importCode(code: string): boolean { const d = this.readCode(code); if (!d) return false; this.data = d; this.round = null; this.save(); this.save(); return true; }
  /** Forgets everything except which brushing gifts were opened, or starting over would hand them all out again. */
  wipe(): void { this.round = null; for (const k of KEYS) { try { this.box.removeItem(k); } catch { /* storage blocked */ } } const b = this.data.progress.brush; this.data = newSave(); this.data.progress.brush = b; this.save(); }
}
/** Private windows may refuse storage: play on, remember nothing. */
export function safeStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try { localStorage.setItem('snake.probe', '1'); localStorage.removeItem('snake.probe'); return localStorage; } catch { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; }
}
