/** How often does a round end at the start for somebody who does not steer at all? npx tsx tools/openings.ts */
import { SKINS } from '../packages/content/src/index.ts';
import { Round } from '../packages/sim/src/index.ts';
const skins = SKINS.map((s) => s.id);
for (const [name, world, intro] of [['first round', 1, true], ['World 1', 1, false], ['World 3', 3, false], ['World 1,000', 1000, false]] as const) {
  let five = 0, ten = 0, twin = 0, rank = 0; const N = 150;
  for (let i = 0; i < N; i++) {
    const r = new Round({ seed: 1 + i, world, mode: 'solo', intro, players: [{ name: 'P', skin: 'pip' }], botSkins: skins }); if (r.snakes.some((s) => s.kind === 'bot' && s.skin === 'pip')) twin++;
    rank += r.snakes.filter((s) => s.kind === 'bot' && s.alive && s.size > 100).length; let end = 99;
    while (r.phase !== 'over' && r.clock < 11 && r.phase !== 'gate') r.step([{ angle: r.snakes[0]!.heading, dash: false }]); if (r.phase === 'over') end = r.outcome!.seconds;
    if (end < 5) five++; if (end < 10) ten++;
  }
  console.log(`${name.padEnd(12)} dead within 5 s: ${((100 * five) / N).toFixed(0)}%  within 10 s: ${((100 * ten) / N).toFixed(0)}%  bots larger at the start: ${(rank / N).toFixed(1)}  your skin on a bot: ${twin}`);
}
