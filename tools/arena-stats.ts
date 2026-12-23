/** How open is a Crown Arena? npx tsx tools/arena-stats.ts [rounds] */
import { CROWN } from '../packages/content/src/index.ts';
import { Round } from '../packages/sim/src/index.ts';
const N = Number(process.argv[2] ?? 24);
// Try other settings without editing them: CROWN='{"par":2.2}' npx tsx tools/arena-stats.ts
if (process.env.CROWN) Object.assign(CROWN, JSON.parse(process.env.CROWN));
for (const skill of [0.3, 0.6, 0.9]) {
  let share = 0, changes = 0, holders = 0, place = 0, wins = 0, own = 0, spread = 0, kings = 0;
  for (let i = 0; i < N; i++) {
    const r = new Round({ seed: 400 + i, world: 1, mode: 'crown', players: [{ name: 'P', skin: '', pilot: skill }] }); let last = -1;
    while (r.phase !== 'over') { r.step([null]); if (r.kingId !== last) { if (last >= 0 && r.kingId >= 0) changes++; if (r.kingId >= 0) last = r.kingId; } }
    const all = r.snakes.filter((s) => s.kind === 'player' || s.kind === 'bot'), t = all.map((s) => s.crownTime).sort((a, b) => b - a), total = t.reduce((a, b) => a + b, 0), me = r.snakes[0]!;
    share += t[0]! / total; holders += t.filter((x) => x >= 5).length; own += me.crownTime; if (me.crownTime > 0) kings++; const p = 1 + all.filter((s) => s.crownTime > me.crownTime).length; place += p; if (p === 1) wins++;
    const z = all.filter((s) => s.alive).map((s) => s.size).sort((a, b) => b - a); spread += z[0]! / z[z.length >> 1]!;
  }
  console.log(`pilot ${skill}: wins ${((100 * wins) / N).toFixed(0)}%, average place ${(place / N).toFixed(1)}, own crown time ${(own / N).toFixed(0)} s, wore it in ${((100 * kings) / N).toFixed(0)}% | winner's share of the crown ${((100 * share) / N).toFixed(0)}%, ${(changes / N).toFixed(1)} changes, ${(holders / N).toFixed(1)} snakes held it 5 s or more, leader ${(spread / N).toFixed(1)}x the middle at the end`);
}
