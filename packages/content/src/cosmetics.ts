import type { BladeDef, TrailDef } from './types.ts';

/** Particles that follow the tail. Every id has a recipe in render/trails.ts. */
export const TRAILS: readonly TrailDef[] = [
  { id: 'crumbs', name: 'Cookie Crumbs', line: 'Someone will sweep. Not you.', unlock: { kind: 'free' } },
  { id: 'dust', name: 'Workshop Dust', line: 'Soft little puffs of felt.', unlock: { kind: 'free' } },
  { id: 'gilt', name: 'Gilt Flecks', line: 'You wore the crown so long it flaked.', unlock: { kind: 'achievement', id: 'king60' } },
  { id: 'notes', name: 'Hummed Tune', line: 'You know the answer, and the melody.', unlock: { kind: 'achievement', id: 'riddle10' } },
  { id: 'confetti', name: 'Confetti', line: 'A party for one hundred. They were delicious.', unlock: { kind: 'achievement', id: 'kills100' } },
  { id: 'petals', name: 'Orchard Petals', line: 'Golden fruit, pink blossom.', unlock: { kind: 'achievement', id: 'golden25' } },
  { id: 'leaves', name: 'Lucky Leaves', line: 'Clover Court sends its regards.', unlock: { kind: 'monument', biome: 'clover', stage: 3 } },
  { id: 'snowflakes', name: 'Paper Snow', line: 'Cut out with very small scissors.', unlock: { kind: 'monument', biome: 'floe', stage: 3 } },
  { id: 'bubbles', name: 'Tide Bubbles', line: 'They pop politely.', unlock: { kind: 'monument', biome: 'tidepool', stage: 3 } },
  { id: 'cinders', name: 'Warm Cinders', line: 'Still glowing from the terrace.', unlock: { kind: 'monument', biome: 'ember', stage: 3 } },
  { id: 'sparks', name: 'Workshop Sparks', line: 'Something is being repaired.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'raindrops', name: 'Small Weather', line: 'A cloud follows you. It is shy.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'hearts', name: 'Paper Hearts', line: 'To whom it may concern.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'feathers', name: 'Loose Feathers', line: 'There was a pillow. There was a fight.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'steam', name: 'Kettle Steam', line: 'Nearly ready.', unlock: { kind: 'tier', tier: 'legendary' } },
  { id: 'lanterns', name: 'Drifting Lanterns', line: 'So the way home stays lit.', unlock: { kind: 'tier', tier: 'legendary' } },
  { id: 'silk', name: 'Silk Loops', line: 'Rings that open and let go.', unlock: { kind: 'tier', tier: 'legendary' } },
  { id: 'stardust', name: 'Stardust', line: 'Swept up from the night shift.', unlock: { kind: 'tier', tier: 'impossible' } },
  { id: 'comet', name: 'Comet Tail', line: 'Seen once every seventy-six snacks.', unlock: { kind: 'tier', tier: 'impossible' } },
  { id: 'aurora', name: 'Aurora Mist', line: 'The sky, but at ankle height.', unlock: { kind: 'tier', tier: 'impossible' } },
];
/** Pieces along the body, always slimmer than the body itself. Every id has a shape in render/blades.ts. */
export const BLADES: readonly BladeDef[] = [
  { id: 'leaflets', name: 'Leaflets', line: 'Freshly sprouted, twice a day.', unlock: { kind: 'free' } },
  { id: 'ribbons', name: 'Coil Ribbons', line: 'For a proper wrapping.', unlock: { kind: 'achievement', id: 'coil10' } },
  { id: 'studs', name: 'Boss Studs', line: 'Rivets from ten very large snakes.', unlock: { kind: 'achievement', id: 'boss10' } },
  { id: 'sharkfins', name: 'Close Shaves', line: 'That was near. So was that.', unlock: { kind: 'achievement', id: 'near50' } },
  { id: 'ridge', name: 'Long Road Ridge', line: 'One plate for every hard day out there.', unlock: { kind: 'achievement', id: 'world50' } },
  { id: 'sunshards', name: 'Sun Shards', line: 'Warm to the touch at any hour.', unlock: { kind: 'monument', biome: 'dunes', stage: 3 } },
  { id: 'caps', name: 'Hollow Caps', line: 'They grow where stories are told.', unlock: { kind: 'monument', biome: 'hollow', stage: 3 } },
  { id: 'pennants', name: 'Pennants', line: 'Your own team, all in a row.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'frills', name: 'Frills', line: 'Practical? No. Next question.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'paddles', name: 'Paddles', line: 'Rows gently through the grass.', unlock: { kind: 'tier', tier: 'epic' } },
  { id: 'quills', name: 'Quills', line: 'Could write a strongly worded letter.', unlock: { kind: 'tier', tier: 'legendary' } },
  { id: 'bows', name: 'Little Bows', line: 'Gift-wrapped trouble.', unlock: { kind: 'tier', tier: 'legendary' } },
  { id: 'icicles', name: 'Icicles', line: 'Never quite melting.', unlock: { kind: 'tier', tier: 'impossible' } },
  { id: 'gossamer', name: 'Gossamer Wings', line: 'Eighteen wings, no flying.', unlock: { kind: 'tier', tier: 'impossible' } },
];

/** One-off effects that come with a skin: what happens when it devours, arrives, wins, and which crown it wears. */
export interface EffectDef { id: string; name: string }
export const DEVOURS: readonly EffectDef[] = [
  { id: 'confetti', name: 'Party Popper' }, { id: 'swirl', name: 'Down the Drain' }, { id: 'stars', name: 'Seeing Stars' }, { id: 'bubbles', name: 'Big Burp' },
  { id: 'petals', name: 'Flower Shower' }, { id: 'sparks', name: 'Short Circuit' }, { id: 'coins', name: 'Loose Change' }, { id: 'ink', name: 'Ink Splash' }, { id: 'shards', name: 'Dropped Vase' },
];
export const ENTRANCES: readonly EffectDef[] = [
  { id: 'parachute', name: 'Soft Landing' }, { id: 'sprout', name: 'Straight Out of the Ground' }, { id: 'cannon', name: 'Circus Cannon' }, { id: 'curtain', name: 'Curtain Up' }, { id: 'comet', name: 'From Above' }, { id: 'giftbox', name: 'Unwrapped' },
];
export const POSES: readonly EffectDef[] = [
  { id: 'bow', name: 'Deep Bow' }, { id: 'spiral', name: 'Perfect Spiral' }, { id: 'heart', name: 'Heart Shape' }, { id: 'encore', name: 'Encore' }, { id: 'nap', name: 'Victory Nap' }, { id: 'flex', name: 'Big Stretch' },
];
export const CROWNS: readonly EffectDef[] = [
  { id: 'classic', name: 'Gold Points' }, { id: 'laurel', name: 'Laurel Wreath' }, { id: 'candles', name: 'Birthday Crown' }, { id: 'icicle', name: 'Frost Tiara' }, { id: 'gears', name: 'Clockwork Band' }, { id: 'halo', name: 'Star Halo' }, { id: 'tophat', name: 'Crowned Top Hat' }, { id: 'coral', name: 'Reef Crown' },
];
