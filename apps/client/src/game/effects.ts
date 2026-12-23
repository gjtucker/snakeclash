import { BIOMES } from '@snake/content';
import { FoodKind, shortNumber, type Round, type SimEvent } from '@snake/sim';
import type { GameAudio, SfxOptions } from '../audio/index.ts';
import type { GameView, Viewable } from '../render/view.ts';
import { Shape } from '../render/fx.ts';
import { devourFx } from '../render/show.ts';
import { skinById } from '../render/skins.ts';
import { LOOKS } from '../render/biome.ts';
import type { Hud } from '../ui/hud.ts';

/** Time control the session reads every frame. */
export class Tempo { freeze = 0; slow = 1; slowFor = 0; hold(s: number): void { this.freeze = Math.max(this.freeze, s); } slowTo(k: number, s: number): void { this.slow = k; this.slowFor = s; } }
export interface FxContext { view: GameView; hud: Hud; audio: GameAudio; tempo: Tempo; meId: number; buzz: (ms: number | number[]) => void }
const CLEAN = ['', '', '', 'Clean x3!', 'Clean x4!', 'Clean x5!', 'Untouchable!'];
const HAZARD_SOUND = ['hazardSlam', 'hazardFire', 'hazardSlam', 'hazardShard', 'hazardFire'] as const;
const BOSS_ORDER = ['dunehorn', 'vitrelle', 'briar', 'mainspring', 'galehusk', 'cindermaw'];

/** Turns one sim event into light, motion, sound and words. */
export function playEvent(e: SimEvent, r: Viewable & Pick<Round, 'scale' | 'bossDef'>, c: FxContext): void {
  const { view, hud, audio, tempo, meId } = c, me = r.snakes[meId]!, mine = e.a === meId, onMe = e.b === meId, fx = view.fx;
  const dx = e.x - me.x, dy = e.y - me.y, far = Math.sqrt(dx * dx + dy * dy), vol = mine || onMe ? 1 : Math.max(0, 1 - far / 30) * 0.55, pan = Math.max(-0.8, Math.min(0.8, dx / 20));
  const voice = Math.max(0, BOSS_ORDER.indexOf(r.bossDef.id));
  const say = (id: Parameters<GameAudio['play']>[0], o: SfxOptions = {}): void => { if (vol > 0.03) audio.play(id, { volume: vol, pan, ...o }); };
  const big = Math.min(1, Math.max(0, (me.radius - 0.5) / 1.3));
  const face = e.a >= 0 ? view.snakes.faces[e.a] : undefined;
  switch (e.type) {
    case 'eat': {
      if (face) { face.pop = Math.min(1, face.pop + 0.55); if (e.b !== FoodKind.pellet || e.k % 3 === 0) face.swallow(0.13 + Math.min(0.12, e.v * 0.004)); }
      if (far > 26) return;
      const cs = LOOKS[BIOMES[r.biomeIndex]!.id].food, col = cs[(e.k * 3) % cs.length]!;
      if (mine) { fx.burst({ x: e.x, y: 0.6, z: e.y, n: 3, color: 0xfff3c4, color2: col, speed: 4, up: 3, size: 0.17, life: 0.32, shape: Shape.spark, gravity: 6 }); say(e.b === FoodKind.pellet ? 'eat' : 'cluster', { step: e.k, size: big, pan: 0 }); }
      break;
    }
    case 'golden':
      fx.burst({ x: e.x, y: 1.2, z: e.y, n: 34, color: 0xffd45c, color2: 0xfff3c4, speed: 9, up: 7, size: 0.32, life: 0.9, shape: Shape.star, gravity: 14 }); fx.ring(e.x, e.y, 6, 0xffc12e, 0.6);
      face?.swallow(0.55); if (mine) { say('golden'); hud.say('Golden fruit!', 'gold', 1.4); view.punch = 0.5; c.buzz(30); } else if (far < 40) say('golden', { volume: vol * 0.6 });
      break;
    case 'goldenSpawn': audio.play('goldenSpawn'); if (!hud.riddling) hud.say('Golden fruit!', 'gold', 1.6, 'Look for it on the map'); break;
    case 'devour': {
      const col = skinById(r.snakes[e.b]!.skin).palette, R = Math.min(2.4, 0.6 + r.snakes[e.b]!.radius);
      if (far < 40) {
        fx.burst({ x: e.x, y: 1, z: e.y, n: 26, color: col.a, color2: col.b, speed: 10, up: 8, size: 0.3 * R, life: 0.8, shape: Shape.dot, gravity: 18, spread: R * 0.5 });
        fx.burst({ x: e.x, y: 0.8, z: e.y, n: 8, color: 0xfff1d6, speed: 5, up: 2, size: 1.1 * R, life: 0.5, shape: Shape.puff, grow: 0.8 }); fx.ring(e.x, e.y, 4 * R, 0xfff1d6, 0.45);
      }
      if (far < 40) { const eater = skinById(r.snakes[e.a]!.skin); if (eater.devour) devourFx(fx, eater.devour, e.x, e.y, R, [eater.palette.a, eater.palette.b, eater.palette.c]); }
      if (face) { face.swallow(0.55 + 0.2 * R); face.jaw = 1; face.pulse = 0.5; face.smile = 1; }
      if (mine) { tempo.hold(0.075); view.punch = 1; view.addShake(0.35 + 0.15 * R); say('devour', { size: big }); c.buzz(45); }
      else if (onMe) { const by = r.snakes[e.a]!; hud.say(by.kind === 'wave' ? 'Wrong answer bites back' : `${by.name} ate you`, 'bad', 2.4, `Size ${shortNumber(by.size * r.scale)}, you were ${shortNumber(e.v * r.scale)}`); say('devoured'); tempo.hold(0.09); tempo.slowTo(0.35, 0.9); view.addShake(0.9); hud.flashVignette(1); c.buzz([60, 40, 90]); } else say('devour', { size: 0.4 });
      break;
    }
    case 'bite':
      if (far < 34) { const col = skinById(r.snakes[e.b]!.skin).palette; fx.burst({ x: e.x, y: 0.8, z: e.y, n: 14, color: col.a, color2: col.c, speed: 8, up: 5, size: 0.28, life: 0.55, shape: Shape.shard, gravity: 16 }); }
      if (face) face.jaw = Math.max(face.jaw, 0.8);
      if (mine) { say('bite', { size: big }); view.punch = 0.4; tempo.hold(0.035); view.addShake(0.2); }
      else if (onMe) { say('bitten'); view.addShake(0.55); hud.flashVignette(0.9); hud.say('Tail bitten off!', 'bad', 1.1); c.buzz(70); } else say('bite', { volume: vol * 0.5 });
      break;
    case 'bump': if (far < 30) fx.burst({ x: e.x, y: 0.9, z: e.y, n: 9, color: 0xfff1d6, color2: 0xffb627, speed: 7, up: 3, size: 0.24, life: 0.35, shape: Shape.star, gravity: 8 }); if (mine) { say('bump'); view.addShake(0.4); hud.flashVignette(0.6); c.buzz(35); } break;
    case 'clash': fx.burst({ x: e.x, y: 1, z: e.y, n: 14, color: 0xfff1d6, color2: 0xffb627, speed: 9, up: 4, size: 0.3, life: 0.4, shape: Shape.star, gravity: 8 }); fx.ring(e.x, e.y, 4, 0xfff1d6, 0.35); if (mine || onMe) { say('clash'); view.addShake(0.5); hud.say('Evenly matched!', 'plain', 0.9); c.buzz(35); } break;
    case 'near': if (mine) { say('near'); hud.flashVignette(0.45); } break;
    case 'dash': if (mine) say('dashStart', { size: big }); if (far < 24) fx.burst({ x: e.x, y: 0.5, z: e.y, n: 7, color: 0xfff1d6, speed: 4, up: 1.5, size: 0.7, life: 0.45, shape: Shape.puff, grow: 1 }); break;
    case 'crown':
      // When the ring closes the others leave, and the crown falls to whoever is left. That is no achievement.
      if (r.phase !== 'arena' && r.phase !== 'countdown') break;
      if (mine) { say('crown', { volume: 1, pan: 0 }); hud.say('You are King!', 'gold', 1.7, r.cfg?.mode === 'solo' ? 'Food comes to the King from further away' : ''); fx.burst({ x: e.x, y: 2, z: e.y, n: 24, color: 0xffd45c, color2: 0xfff1d6, speed: 7, up: 7, size: 0.26, life: 0.9, shape: Shape.star, gravity: 12 }); fx.ring(e.x, e.y, 9, 0xffd45c, 0.8); if (face) { face.pulse = 1; face.smile = 1; } c.buzz([20, 30, 40]); }
      else if (onMe && me.alive) { say('crownLost', { volume: 1 }); hud.say('Crown lost', 'bad', 1.2, `${r.snakes[e.a]!.name} took it`); } else if (r.phase === 'arena' && e.b >= 0) hud.say(`${r.snakes[e.a]!.name} is King`, 'plain', 1.1);
      break;
    case 'spawn': if (far < 30) fx.burst({ x: e.x, y: 0.4, z: e.y, n: 7, color: 0xe7cfa0, speed: 3, up: 2, size: 0.9, life: 0.7, shape: Shape.puff, grow: 1 }); break;
    case 'coilStart': if (mine) { say('coilCharge'); hud.say('Coil!', 'gold', 0.9); if (face) face.pulse = 0.6; } else if (onMe) { say('coilCharge'); hud.flashVignette(0.7); } break;
    case 'coilClose': fx.ring(e.x, e.y, 5, 0xffb627, 0.5); if (mine) { say('coilClose'); hud.say('Squeeze!', 'gold', 1); view.punch = 0.7; view.addShake(0.35); tempo.hold(0.05); c.buzz(50); } else if (onMe) { say('coilClose'); view.addShake(0.5); hud.flashVignette(1); c.buzz(60); } break;
    case 'coilDrain': if (far < 30) { const col = skinById(r.snakes[e.b]!.skin).palette; fx.burst({ x: e.x, y: 1.3, z: e.y, n: 6, color: col.a, color2: col.b, speed: 5, up: 6, size: 0.26, life: 0.55, shape: Shape.drop, gravity: 14 }); face?.swallow(0.16); if (mine || onMe) say('coilDrain'); } break;
    case 'coilBreak': fx.burst({ x: e.x, y: 1, z: e.y, n: 22, color: 0xfff1d6, color2: 0xffb627, speed: 12, up: 5, size: 0.32, life: 0.5, shape: Shape.star, gravity: 10 }); fx.ring(e.x, e.y, 6, 0xfff1d6, 0.4); if (mine) { say('coilBreak'); hud.say('Broke free!', 'good', 1); view.addShake(0.4); c.buzz(40); } else if (onMe) { say('coilBreak'); hud.say('It broke out!', 'bad', 0.9); } break;
    case 'coilEnd': if (mine) fx.ring(e.x, e.y, 4, 0xffd45c, 0.4); break;
    case 'shield': fx.ring(e.x, e.y, 6, 0x4fb8ff, 0.6); fx.burst({ x: e.x, y: 1.2, z: e.y, n: 20, color: 0x4fb8ff, color2: 0xe6f6ff, speed: 9, up: 5, size: 0.35, life: 0.6, shape: Shape.shard, gravity: 14 }); if (mine) { say('shield'); hud.say('Shield saved you!', 'good', 1.5); view.addShake(0.7); tempo.hold(0.08); c.buzz([40, 30, 40]); } break;
    case 'puff': fx.burst({ x: e.x, y: 1.6, z: e.y, n: 16, color: 0xffd98a, color2: 0xff9d6b, speed: 6, up: 6, size: 0.25, life: 1, shape: Shape.dot, gravity: 7 }); say('puff'); break;
    case 'geyser': if (far < 36) { fx.burst({ x: e.x, y: 0.5, z: e.y, n: 22, color: 0xffc27a, color2: 0xff7a3d, speed: 4, up: 15, size: 0.4, life: 0.9, shape: Shape.drop, gravity: 22, spread: 1 }); fx.burst({ x: e.x, y: 0.6, z: e.y, n: 8, color: 0xf6e3d0, speed: 3, up: 5, size: 1.6, life: 1.1, shape: Shape.puff, grow: 1 }); say('geyser'); } break;
    case 'vent': if (mine) { say('vent'); hud.say('Whoosh!', 'plain', 0.6); } fx.burst({ x: e.x, y: 0.5, z: e.y, n: 9, color: 0xfff3d6, speed: 7, up: 2, size: 0.8, life: 0.5, shape: Shape.puff, grow: 1 }); break;
    case 'riddle': audio.play('riddle'); break;
    case 'riddleRight': audio.play('riddleRight'); hud.say('Correct!', 'good', 1.7, 'You won a Multiplier Cake'); view.punch = 1; fx.burst({ x: e.x, y: 1.2, z: e.y, n: 60, color: 0xff8fb1, color2: 0xffd45c, speed: 13, up: 9, size: 0.3, life: 1.1, shape: Shape.square, gravity: 13, spread: 2 }); c.buzz([30, 30, 30]); break;
    case 'riddleWrong': audio.play('riddleWrong'); hud.say('Not that one!', 'bad', 1.5, 'The wave is angry. Run!'); view.addShake(0.4); hud.flashVignette(0.7); break;
    case 'cake': audio.play('cake'); break;
    case 'bossEnter': audio.play('bossRoar', { voice }); view.addShake(1); c.buzz([80, 50, 120]); fx.burst({ x: e.x, y: 0.5, z: e.y, n: 40, color: LOOKS[BIOMES[r.biomeIndex]!.id].ground[0], color2: 0xe7cfa0, speed: 11, up: 9, size: 0.9, life: 1.2, shape: Shape.puff, grow: 0.8, spread: 3 }); break;
    case 'bossWarn': audio.play('bossWarn', { voice, pan }); break;
    case 'bossAttack': audio.play('bossAttack', { voice, pan }); view.addShake(0.25); break;
    case 'bossOpen': audio.play('bossOpen', { voice }); break;
    case 'bossBite': say('bossBite', { voice }); view.punch = 1; tempo.hold(0.07); view.addShake(0.45); if (r.boss && r.boss.clean >= 3 && !r.boss.ready) hud.say(CLEAN[Math.min(r.boss.clean, 6)]!, 'plain', 0.8); c.buzz(45); fx.burst({ x: e.x, y: 2.4, z: e.y, n: 26, color: 0xffc12e, color2: 0xfff1d6, speed: 12, up: 8, size: 0.34, life: 0.7, shape: Shape.star, gravity: 16 }); fx.ring(e.x, e.y, 7, 0xffd45c, 0.5); if (e.b >= 0) view.snakes.faces[e.b]!.flash = 1; if (face) { face.jaw = 1; face.swallow(0.5); } break;
    case 'bossCrack': say('bossCrack', { voice }); hud.say('Armor cracked!', 'plain', 0.8, 'Bite the next one'); view.addShake(0.4); fx.burst({ x: e.x, y: 2.2, z: e.y, n: 20, color: 0xb9c2c8, color2: 0x7e8a92, speed: 9, up: 6, size: 0.4, life: 0.7, shape: Shape.shard, gravity: 18 }); break;
    case 'bossHit': if (onMe) { say(e.k === 9 ? 'bitten' : 'bossHit', { voice }); view.addShake(0.8); hud.flashVignette(1); c.buzz(80); fx.burst({ x: e.x, y: 1, z: e.y, n: 16, color: 0xff8d78, color2: 0xfff1d6, speed: 9, up: 5, size: 0.3, life: 0.5, shape: Shape.star, gravity: 14 }); } break;
    case 'bossRage': audio.play('bossRage', { voice }); hud.say(`${r.bossDef.name} ${r.bossDef.id === 'briar' ? 'are' : 'is'} furious!`, 'bad', 1.6); view.addShake(0.8); view.snakes.faces[e.a]!.pulse = 1; break;
    case 'bossStun': say('bossStun', { voice }); hud.say('Boss stunned!', 'gold', 1.5, 'Every weak point is open'); view.addShake(0.7); tempo.hold(0.09); break;
    case 'bossReady': audio.play('bossReady', { voice }); hud.say('Now eat it!', 'gold', 2, 'You are bigger than the boss'); view.punch = 0.6; break;
    case 'bossSplit': hud.say('It called for help!', 'plain', 1.2); say('bossCrack', { voice }); break;
    case 'bossDevour': {
      hud.say('Gulp!', 'gold', 2.2, `${r.bossDef.name} ${r.bossDef.id === 'briar' ? 'are' : 'is'} no more`); audio.play('bossDevour', { voice }); tempo.hold(0.12); tempo.slowTo(0.22, 1.6); view.addShake(1); view.punch = 2.2; c.buzz([100, 60, 160]);
      const b = r.snakes[e.b]!, col = skinById(b.skin).palette, p = { x: 0, y: 0 };
      for (let i = 0; i < 9; i++) { b.at((b.length * i) / 9, p); fx.burst({ x: p.x, y: 1.5, z: p.y, n: 26, color: i % 2 ? col.a : col.b, color2: 0xffd45c, speed: 13, up: 12, size: 0.42, life: 1.5, shape: i % 3 ? Shape.dot : Shape.star, gravity: 15, spread: 1.5 }); fx.burst({ x: p.x, y: 1, z: p.y, n: 4, color: 0xfff1d6, speed: 5, up: 3, size: 2, life: 0.8, shape: Shape.puff, grow: 1 }); }
      fx.burst({ x: e.x, y: 2, z: e.y, n: 14, color: 0x1fa7a0, color2: 0xa8f2e6, speed: 7, up: 15, size: 0.6, life: 1.6, shape: Shape.shard, gravity: 14 }); hud.gem(); view.perform('pose', meId); fx.ring(e.x, e.y, 22, 0xffd45c, 1); if (face) { face.swallow(1); face.jaw = 1; face.pulse = 1; } break;
    }
    case 'hazard': {
      const s = HAZARD_SOUND[e.k]!; say(voice === 4 && e.k === 0 ? 'hazardThunder' : voice === 5 ? 'hazardFire' : s, { volume: Math.max(0.15, 1 - far / 26) * 0.6 });
      if (e.k === 0) { fx.burst({ x: e.x, y: 0.4, z: e.y, n: 12, color: voice === 4 ? 0xdff1ff : voice === 5 ? 0xff9d3d : 0xe7cfa0, color2: voice === 5 ? 0xffd23d : 0xfff1d6, speed: 6, up: 9, size: 0.45, life: 0.6, shape: voice === 4 ? Shape.spark : Shape.dot, gravity: 18, spread: e.v * 0.6 }); if (far < 12) view.addShake(0.14); }
      break;
    }
    default: break;
  }
}
