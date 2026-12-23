import type { TierId } from '../balance.ts';
import type { Finish, Palette, SkinDef } from '../types.ts';
import { FINISHES, lit } from './finishes.ts';
import { PATTERN_NAMES, SILHOUETTE_NAMES } from './names.ts';

type Head = (typeof SILHOUETTE_NAMES)[number];
type Pattern = (typeof PATTERN_NAMES)[number];
const { lacquer, enamel, metal, felt, pearl } = FINISHES;
const pal = (name: string, a: number, b: number, c: number, glow = c): Palette => ({ name, a, b, c, glow, eye: 0x2b1d14 });
type Extras = Pick<SkinDef, 'trail' | 'blade' | 'devour' | 'entrance' | 'pose' | 'crown'>;
const mk = (tier: TierId) => (id: string, name: string, price: number, head: Head, pattern: Pattern, scale: number, palette: Palette, finish: Finish, line: string, extras: Extras = {}): SkinDef => ({
  id, name, tier, price, silhouette: SILHOUETTE_NAMES.indexOf(head), pattern: PATTERN_NAMES.indexOf(pattern), scale, palette, finish, line, ...extras,
});
const starter = mk('starter'), easy = mk('easy'), rare = mk('rare'), epic = mk('epic'), legendary = mk('legendary'), impossible = mk('impossible');

export const HANDMADE: readonly SkinDef[] = [
  starter('pip', 'Pip', 0, 'Pebble', 'Hoop', 1, pal('Tomato', 0xee4a26, 0xffbd3a, 0xfff1d0), lacquer, 'Small, round, unreasonably confident.'),
  starter('moss', 'Mossby', 0, 'Sprout', 'Button', 1, pal('Leaf', 0x2f9d5c, 0xcdec6f, 0x1c5c3c), lacquer, 'Naps in the clover, wins anyway.'),
  starter('inky', 'Inkwell', 0, 'Finlet', 'Racer', 1, pal('Ink', 0x2462dc, 0xf7fbff, 0x9fe0ff), lacquer, 'Leaves no smudges. Usually.'),

  easy('marmalade', 'Captain Marmalade', 2, 'Cubby', 'Racer', 1, pal('Marmalade', 0xf98a1c, 0x1d3a6b, 0xfff0cd), lacquer, 'Outranks nobody. Salutes everybody.'),
  easy('bizzy', 'Bizzy Lou', 2, 'Sprout', 'Bumble', 1, pal('Pollen', 0xffc526, 0x2d1a12, 0xfff7dd), felt, 'Has a list. You are on it.'),
  easy('melon', 'Melon Monday', 2, 'Pebble', 'Melon', 1, pal('Rind', 0x64bf4b, 0x175233, 0xe4f7a8), lacquer, 'Ninety percent water, ten percent attitude.'),
  easy('sprinkles', 'Sprinkle Theory', 2, 'Cubby', 'Icing', 1, pal('Glaze', 0xd6955a, 0xff8fb4, 0xfffbe8), enamel, 'Untested, but delicious.'),
  easy('airmail', 'Airmail Abe', 3, 'Finlet', 'Ribbon', 1, pal('Envelope', 0xfaf1de, 0xd92f36, 0x2857b5), lacquer, 'Delivered late. Delivered loudly.'),
  easy('biscuit', 'Dunk Biscuit', 3, 'Lopper', 'Button', 0.95, pal('Biscuit', 0xe2b06c, 0x6e3a1c, 0xfff3d6), felt, 'Do not leave near tea.'),
  easy('puddle', 'Puddle Jim', 3, 'Paddle', 'Bubble', 1, pal('Puddle', 0x2ba4dc, 0xc9f2ff, 0x0f4a8a), enamel, 'Everything is a pond if you believe.'),
  easy('patch', 'Pumpkin Patch', 3, 'Sprout', 'Melon', 0.9, pal('Pumpkin', 0xf5821e, 0x9c340c, 0xffe3a6), lacquer, 'Peaks in autumn. Snacks all year.'),
  easy('rook', 'Rookie Check', 3, 'Quiff', 'Checker', 1, pal('Board', 0xf6ecd4, 0x25222b, 0xd6343a), lacquer, 'Knows three moves. All of them are left.'),
  easy('radish', 'The Radish Baron', 4, 'Quiff', 'Saddle', 1, pal('Radish', 0xfff2e6, 0xe0265f, 0x4fae4a), enamel, 'Old money. Very old vegetables.'),
  easy('sock', 'Left Sock', 4, 'Lopper', 'Zigzag', 1, pal('Wool', 0xd8373c, 0xfff1da, 0x1f6b5a), felt, 'Has not seen the right one since laundry day.'),
  easy('polka', 'Aunt Polka', 4, 'Bowknot', 'Button', 1.05, pal('Teacloth', 0x1c8f94, 0xfff4de, 0xe8413c), lacquer, 'Pinches cheeks, then arenas.'),

  rare('sherbet', 'Sherbet Fizz', 5, 'Whirligig', 'Swirl', 1, pal('Sherbet', 0xff8bb0, 0xfffaee, 0xe0305a), enamel, 'May contain spinning.'),
  rare('kipper', 'Professor Kipper', 6, 'Finlet', 'Chevron', 1, pal('Harbor', 0x35506b, 0xdfe9ee, 0xff8c2e), metal, 'Holds a degree in going forward.'),
  rare('morel', 'Morel Support', 6, 'Buttoncap', 'Rosette', 1, pal('Forest floor', 0xf2dcb4, 0x6a3b22, 0xd9542f), felt, 'A good listener. Mostly fungus.'),
  rare('argyle', 'Lord Argyle', 7, 'Thicket', 'Argyle', 1, pal('Highland', 0x2c5d4a, 0x9c2f38, 0xffe7ac), felt, 'His antlers are dry clean only.'),
  rare('shackle', 'Ramshackle', 8, 'Ramble', 'Saddle', 1, pal('Barn', 0xe9d9bd, 0x3e5a78, 0xc4502c), lacquer, 'Held together by optimism and two horns.'),
  rare('quill', 'Percival Quill', 8, 'Nutbeak', 'Plume', 1, pal('Jungle', 0x159a7a, 0xffc62e, 0xd8f7d8), lacquer, 'Repeats everything. Learns nothing.'),
  rare('quilt', "Nana's Revenge", 9, 'Lopper', 'Quilt', 1, pal('Patchwork', 0xf7e3c4, 0xc64a55, 0x2e6a8c), felt, 'Hand-stitched. Hand-feared.'),
  rare('snailmail', 'Second Class Stamp', 10, 'Conch', 'Wicker', 1, pal('Parcel', 0xc98f55, 0x5d3218, 0xffe9c2), lacquer, 'It will get there. It did not say when.'),
  rare('florist', 'Solar Flora', 11, 'Sunburst', 'Petal', 1, pal('Meadow', 0x3a9b63, 0xfff3d8, 0xffa91f), lacquer, 'Turns to face whoever is winning.'),
  rare('duchess', 'Duchess of Frill', 12, 'Ruffle', 'Harlequin', 1, pal('Ballroom', 0x8c2a63, 0xffd6df, 0xf6b73c), enamel, 'Never bites without a curtsy.'),
  rare('cobble', 'Cobblehood', 13, 'Cowl', 'Scale', 1, pal('Stone lane', 0x4d6a86, 0xa9c6d8, 0xf4efe0), metal, 'The hood hides nothing. It just looks good.'),
  rare('bonk', 'Sir Bonksworth', 14, 'Anvil', 'Lattice', 1, pal('Workshop', 0x2f8fb8, 0x123c5a, 0xffd23f), enamel, 'Sees in both directions. Hits the tree anyway.'),
  rare('narwick', 'Narwick', 15, 'Lancer', 'Tide', 1, pal('Fjord', 0x1f6fae, 0xaee4f2, 0xfff8e6), enamel, 'Bookmarks his own forehead.'),
  rare('lampmoth', 'Wardrobe Guest', 16, 'Mothling', 'Tartan', 1, pal('Tweed', 0xb9864f, 0x4a2a35, 0xffdf8a), felt, 'Ate the coat. Became the coat.'),

  epic('magmallow', 'Magmallow', 40, 'Cubby', 'Magma', 1, pal('Campfire', 0x3a1f22, 0xc93320, 0xffbf3a, 0xff7a22), lit('lacquer', 1.1), 'Toasted outside. Lava inside.', { trail: 'cinders', blade: 'studs' }),
  epic('stargazer', 'Stargazer Gus', 52, 'Whirligig', 'Constellation', 1, pal('Observatory', 0x1a2452, 0x5f8fe8, 0xffe9a6), lit('lacquer', 0.8), 'Navigates by stars. Lives indoors.', { trail: 'stardust', blade: 'pennants' }),
  epic('koi', 'Koi Polloi', 64, 'Ruffle', 'Koi', 1, pal('Pond', 0xfdf5ea, 0xf0481f, 0x2a2430, 0xffb38a), pearl, 'One of the people. One of the fish.', { trail: 'bubbles', blade: 'frills' }),
  epic('static', 'Static Cling', 75, 'Thicket', 'Volt', 1, pal('Thunderhead', 0x2b2d5c, 0x4b62d8, 0xc6fbff, 0x7ae8ff), lit('enamel', 1), 'Fresh out of the dryer.', { trail: 'sparks', blade: 'quills' }),
  epic('sticky', 'Sticky Business', 86, 'Mothling', 'Honeycomb', 1, pal('Hive', 0x6b3510, 0xffb81c, 0xffe27a, 0xffb52a), lit('glass', 0.55), 'Closes every deal. Cannot let go of the pen.', { trail: 'gilt', blade: 'gossamer' }),
  epic('lanternlane', 'Lantern Lane', 98, 'Buttoncap', 'Window', 1, pal('Dusk street', 0x3f5a7d, 0x1a2540, 0xffd36a, 0xffb63e), lit('lacquer', 1.1), 'Someone in there is still awake.', { trail: 'lanterns', blade: 'caps' }),
  epic('crank', 'Crank Hopper', 108, 'Ramble', 'Cog', 1, pal('Brassworks', 0x5a3a22, 0xe3a944, 0xfff0c2, 0xffc860), lit('metal', 0.25), 'Runs on oil, tea and mild panic.', { trail: 'sparks', blade: 'ridge' }),
  epic('nightshift', 'Northern Nightshift', 118, 'Lopper', 'Aurora', 1, pal('Polar', 0x122c4e, 0x2fd6a0, 0xd4ffe0, 0x4affc0), lit('glass', 0.7), 'Turns the sky on at six. Off at five.', { trail: 'aurora', blade: 'icicles' }),
  epic('cardiac', 'Cardiac Jack', 128, 'Bowknot', 'Heart', 1, pal('Valentine', 0x8e1238, 0xffc4d2, 0xff4a5e, 0xff7a8a), lit('enamel', 0.45), 'Wears his heart on his everything.', { trail: 'hearts', blade: 'bows' }),
  epic('raincheck', 'Rain Check', 138, 'Paddle', 'Rain', 1, pal('Drizzle', 0x2c5f86, 0x7fc6ea, 0xf2fdff, 0x9fe8ff), lit('glass', 0.5), 'Would love to. Maybe Thursday.', { trail: 'raindrops', blade: 'paddles' }),
  epic('peak', 'Peak Performance', 148, 'Lancer', 'Contour', 1, pal('Summit', 0x23624f, 0xe09a4a, 0xfff8ea, 0xffe7b0), lit('lacquer', 0.3), 'It is all downhill from here. Finally.', { trail: 'snowflakes', blade: 'ridge' }),
  epic('baroque', 'Baroque and Roll', 158, 'Quiff', 'Keys', 1, pal('Grand piano', 0xfbf4e4, 0x1c1820, 0xff4d4d, 0xff8a6a), lit('enamel', 0.6), 'Plays himself. Badly, but with feeling.', { trail: 'notes', blade: 'ribbons' }),
  epic('sideeye', 'Professional Side-Eye', 168, 'Cowl', 'Eyespot', 1, pal('Courtyard', 0x0f5a5a, 0xf2b23a, 0x2fd6c0, 0x5affe0), lit('enamel', 0.5), 'Saw that. Will bring it up later.', { trail: 'feathers', blade: 'leaflets' }),
  epic('flambe', 'Flambe Fatale', 180, 'Sunburst', 'Flame', 1, pal('Brandy', 0x4a1230, 0xf0531c, 0xffd84a, 0xffa02a), lit('lacquer', 0.9), 'Dessert is served. Step back.', { trail: 'cinders', blade: 'sunshards' }),

  legendary('deepregrets', 'Deep Regrets', 181, 'Lanternjaw', 'Bubble', 1, pal('Abyss', 0x10324a, 0x1f8f9c, 0xc8fff0, 0x6affd8), lit('glass', 0.8), 'Swam down for a look. Stayed for the rent.', { trail: 'bubbles', blade: 'sharkfins', devour: 'bubbles' }),
  legendary('kindlecrest', 'Kindlecrest', 205, 'Kindlecrest', 'Plume', 1, pal('Kindling', 0xb3201f, 0xff9a1f, 0xffe58a, 0xffb52e), lit('lacquer', 0.7), 'Rises from the ashes. Complains about the ashes.', { trail: 'cinders', blade: 'quills', devour: 'sparks' }),
  legendary('teapot', 'Steeped in Trouble', 225, 'Teapot', 'Mended', 1, pal('Blue china', 0xf8f4ea, 0x2456ae, 0xe2a02c, 0xffd070), lit('enamel', 0.35), 'Broken twice. Better for it.', { trail: 'steam', blade: 'leaflets', devour: 'swirl' }),
  legendary('pane', 'Pane in the Glass', 245, 'Rosewindow', 'Leadlight', 1, pal('Chapel', 0x1d1830, 0x1fae96, 0xffb52e, 0xffb040), lit('glass', 0.75), 'Lovely from far away. Loud up close.', { trail: 'stardust', blade: 'sunshards', devour: 'shards' }),
  legendary('bedtime', 'Way Past Bedtime', 265, 'Nightowl', 'Star', 1, pal('Pillow fort', 0x35356e, 0xf0c78c, 0xfff6d2, 0xffe9a0), lit('felt', 0.5), 'One more chapter. Then one more snake.', { trail: 'stardust', blade: 'frills', devour: 'stars' }),
  legendary('flutter', 'Flutter Nonsense', 285, 'Monarch', 'Lattice', 1, pal('Wingdust', 0xff8a1c, 0x2a1626, 0xfff2cf, 0xffd27a), lit('enamel', 0.3), 'Was a caterpillar. Skipped a chapter.', { trail: 'petals', blade: 'gossamer', devour: 'petals' }),
  legendary('knotsorry', 'Knot Sorry', 305, 'Regatta', 'Tide', 1, pal('Regatta', 0xf7f3e8, 0x1f4d8c, 0xe2402f, 0xff8a6a), lit('lacquer', 0.1), 'Any port in a storm. Any snake in a port.', { trail: 'raindrops', blade: 'pennants', devour: 'swirl' }),
  legendary('freehugs', 'Free Hugs', 325, 'Prickle', 'Petal', 1, pal('Windowsill', 0x2f8f4e, 0xff7fa8, 0xffe27a, 0xffb0cc), lit('lacquer', 0.3), 'Nobody has said yes yet.', { trail: 'petals', blade: 'quills', devour: 'petals' }),
  legendary('brokenrecord', 'Broken Record', 350, 'Gramophone', 'Swirl', 1, pal('Shellac', 0x7a1f2a, 0x1c1518, 0xf2b84a, 0xffcf6a), lit('metal', 0.3), 'Was good the first time. And the first time.', { trail: 'notes', blade: 'ribbons', devour: 'swirl' }),
  legendary('unclear', 'Crystal Unclear', 370, 'Geode', 'Facet', 1, pal('Geode', 0x4a2f8a, 0xb58cf2, 0xf4e6ff, 0xd8a0ff), lit('glass', 0.55), 'Sees the future. Cannot explain it.', { trail: 'aurora', blade: 'icicles', devour: 'shards' }),

  impossible('merrygo', 'Merry-Go-Wrong', 371, 'Carousel', 'Marquee', 1, pal('Fairground', 0xfff1d8, 0xd9303a, 0xf4b32c, 0xffd86a), lit('enamel', 0.8), 'You must be this long to ride.', { trail: 'confetti', blade: 'pennants', devour: 'confetti', entrance: 'curtain', pose: 'encore', crown: 'classic' }),
  impossible('dipper', 'The Small Dipper', 396, 'Orrery', 'Galaxy', 1, pal('Deep field', 0x14153a, 0x7a4fd8, 0xffdf9a, 0xffcf8a), lit('lacquer', 0.9), 'Pours stars. Spills most of them.', { trail: 'stardust', blade: 'gossamer', devour: 'stars', entrance: 'comet', pose: 'spiral', crown: 'halo' }),
  impossible('fanclub', 'Own Biggest Fan', 421, 'Showfan', 'Eyespot', 1, pal('Royal garden', 0x0d4f8c, 0x1fbf8f, 0xffc93c, 0x7affd0), lit('metal', 0.5), 'Membership: one. Applause: constant.', { trail: 'feathers', blade: 'quills', devour: 'confetti', entrance: 'curtain', pose: 'bow', crown: 'laurel' }),
  impossible('latecuckoo', 'Fashionably Late', 447, 'Cuckoo', 'Dial', 1, pal('Clock shop', 0x5b2e1c, 0xfaeccd, 0xb8322c, 0xffc46a), lit('lacquer', 0.25), 'It is always almost time.', { trail: 'notes', blade: 'studs', devour: 'coins', entrance: 'giftbox', pose: 'encore', crown: 'gears' }),
  impossible('wobble', 'Wobble Royale', 472, 'Moonjelly', 'Aurora', 1, pal('Moon water', 0x3a2a7a, 0xff8fc4, 0xd2fbff, 0x9ff0ff), lit('pearl', 0.8), 'No bones. No plans. No problem.', { trail: 'aurora', blade: 'gossamer', devour: 'bubbles', entrance: 'parachute', pose: 'nap', crown: 'coral' }),
  impossible('beacon', 'Beacon and Eggs', 498, 'Lighthouse', 'Hoop', 1, pal('Harbor light', 0xfbf3e2, 0xd42f2c, 0x21486e, 0xffe08a), lit('enamel', 0.1), 'Guides ships. Overcooks breakfast.', { trail: 'lanterns', blade: 'sharkfins', devour: 'coins', entrance: 'cannon', pose: 'flex', crown: 'candles' }),
  impossible('loudpaper', 'Loud Paper', 523, 'Festival', 'Firework', 1, pal('Festival', 0xa81526, 0xff9a3c, 0xffe684, 0xffcf4a), lit('enamel', 0.9), 'Folded by hand. Heard from space.', { trail: 'confetti', blade: 'frills', devour: 'sparks', entrance: 'cannon', pose: 'encore', crown: 'tophat' }),
  impossible('moonlanding', 'Soft Moon Landing', 549, 'Crescent', 'Moon', 1, pal('Quiet sky', 0x1c2f5e, 0x0e1530, 0xffeebc, 0xffe6a0), lit('pearl', 0.9), 'One small slither.', { trail: 'comet', blade: 'icicles', devour: 'stars', entrance: 'comet', pose: 'nap', crown: 'icicle' }),
  impossible('branch', 'Branch Manager', 575, 'Orchard', 'Vine', 1, pal('Orchard', 0x6e4526, 0x7cc24a, 0xf04a3c, 0xffb08a), lit('lacquer', 0.35), 'Growth this quarter: excellent.', { trail: 'petals', blade: 'leaflets', devour: 'petals', entrance: 'sprout', pose: 'heart', crown: 'laurel' }),
  impossible('piece', 'Piece of Cake', 600, 'Gateau', 'Icing', 1, pal('Patisserie', 0x5a2c1e, 0xffe9ea, 0xf0457c, 0xffc05a), lit('enamel', 0.35), 'Serves one. That one is you.', { trail: 'crumbs', blade: 'bows', devour: 'confetti', entrance: 'giftbox', pose: 'heart', crown: 'candles' }),
];
