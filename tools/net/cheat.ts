/** Tries everything a cheater might: false scores, sizes, floods, broken frames, inputs from the future, other people's ids. */
import { ByteWriter, PROTOCOL, blankInput, writeInput } from '../../packages/sim/src/index.ts';

export interface CheatReport { connections: number; closed: number[]; sent: number; forgetDenied: boolean; /** what the patient cheater, who stays to the end, was given */ patient: { crown: number; best: number; coins: number; place: number } | null }
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Plays a whole round at a legal rate with impossible content. */
export const PATIENT = { id: 'patient-0000-0000', secret: 'patient-secret-0000' };
export const CHEAT = { id: 'cheater-0000-0000', secret: 'cheater-secret-0000' };

export async function cheat(base: string, victim: { id: string; secret: string }, running: () => boolean): Promise<CheatReport> {
  const rep: CheatReport = { connections: 0, closed: [], sent: 0, forgetDenied: false, patient: null };
  const w = new ByteWriter(64);
  const open = (extra: object): Promise<{ ws: WebSocket; round: number; tick: number; over: CheatReport['patient'] }> => new Promise((ok, bad) => {
    const ws = new WebSocket(base.replace('http', 'ws') + '/ws'), c = { ws, round: 0, tick: 0, over: null as CheatReport['patient'] }; ws.binaryType = 'arraybuffer';
    ws.onerror = () => bad(new Error('no line')); rep.connections++;
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, ...CHEAT, name: [0, 0], avatar: [0], level: 9999, skin: 'pip', trail: '', blade: '', resume: '', size: 1e9, crown: 9999, coins: 1e9, ...extra })); ws.send('{"t":"quick","size":1e9}'); ok(c); };
    ws.onmessage = (e: MessageEvent<unknown>) => {
      if (typeof e.data === 'string') { const m = JSON.parse(e.data) as { t: string; round: number; place: number; coins: number; rows: { crown: number; best: number }[] }; if (m.t === 'start') c.round = m.round; if (m.t === 'over') c.over ??= { ...m.rows[m.place - 1]!, coins: m.coins, place: m.place }; } else c.tick = new DataView(e.data as ArrayBuffer).getUint32(2, true);
    };
    ws.onclose = (e) => { rep.closed.push(e.code); };
  });
  const alive = (ws: WebSocket): boolean => ws.readyState === WebSocket.OPEN;
  const input = (round: number, tick: number, angle: number): Uint8Array<ArrayBuffer> => { const m = blankInput(); m.round = round; m.tick = tick; m.count = 1; m.inputs[0]!.angle = angle; m.inputs[0]!.dash = true; writeInput(w, m); return w.take(); };

  // 0. Stays for the whole round: inputs from the future, the past and for right now, wild turns, false claims in valid messages.
  const p = await open(PATIENT);
  const patient = (async () => {
    for (let i = 0; i < 9000 && alive(p.ws) && !p.over; i++) {
      p.ws.send(input(p.round, i % 3 === 0 ? 4e9 : i % 3 === 1 ? 0 : p.tick + 40, (i * 12345) & 65535)); rep.sent++;
      if (i % 60 === 0) p.ws.send('{"t":"ready","on":true,"size":1e9,"crown":9999,"coins":1e9,"x":0,"y":0}');
      await sleep(33);
    }
    rep.patient = p.over; p.ws.close();
  })();
  // 1. Claims in JSON that do not exist, until the server hangs up.
  let c = await open({}); await sleep(300);
  for (const t of ['{"t":"size","size":1e9}', '{"t":"over","crown":999}', '{"t":"score","coins":100000}', '{"t":"start","slot":-1,"size":5e8}', '[1,2]', 'null', '{', '{"t":"hello"}', '{"t":"ready","on":"yes"}']) if (alive(c.ws)) { c.ws.send(t); rep.sent++; }
  await sleep(300);
  // 2. Broken binary frames.
  c = await open({}); await sleep(300);
  for (let i = 0; i < 40 && alive(c.ws); i++) { c.ws.send(crypto.getRandomValues(new Uint8Array(i * 5))); rep.sent++; }
  await sleep(300);
  // 3. One huge message.
  c = await open({}); await sleep(200); if (alive(c.ws)) c.ws.send(new Uint8Array(200_000)); await sleep(300);
  // 4. Somebody else's id with the wrong secret.
  const r = await fetch(base + '/api/forget', { method: 'POST', body: JSON.stringify({ id: victim.id, secret: CHEAT.secret }) });
  rep.forgetDenied = r.status === 403 || ((await r.json()) as { deleted?: boolean }).deleted === false;
  // 5. A thousand messages a second, again and again.
  while (running()) {
    try { c = await open({}); } catch { break; }
    for (let i = 0; i < 100 && running() && alive(c.ws); i++) { for (let k = 0; k < 20; k++) { c.ws.send(input(c.round, c.tick + (k % 44), (k * 9999) & 65535)); rep.sent++; } await sleep(20); }
    c.ws.close(); await sleep(400);
  }
  await patient;
  return rep;
}
