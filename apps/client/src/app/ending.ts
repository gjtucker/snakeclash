import { BIOMES, GAME_TITLE } from '@snake/content';
import { biomeArt } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import type { App } from './app.ts';
import { art, btn, full } from './parts.ts';
/** World 1,000,000,000 is beaten: a proper goodbye, then endless replay. */
export function ending(app: App): HTMLElement {
  const s = app.p.stats, line = (a: string, b: string): HTMLElement => h('p', null, h('small', null, a), h('b', null, b)); app.sfx('monument');
  return h('section.ending', null, h('div.roll', null, h('div.cards', null, BIOMES.map((b) => art('biome', biomeArt(b.id)))), h('h1', null, 'The end of the map'),
    h('p.say', null, 'You began as a small snake on a picnic lawn. One billion worlds later there is nobody left who is bigger than you.'),
    line('Rounds played', full(s.rounds)), line('Bosses devoured', full(s.wins)), line('Snakes devoured', full(s.kills)), line('Riddles solved', full(s.riddles)), line('Hours on the road', full(s.seconds / 3600)),
    h('p.say', null, `Thank you for playing ${GAME_TITLE}. The last world stays open, and its boss is always hungry.`)), btn(app, 'Back to the map', () => app.goHome(), { tone: 'go', size: 'big' }));
}
