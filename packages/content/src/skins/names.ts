/** Index = SkinDef.silhouette. 0-19 are shared with the numbered collection, 20-29 belong to one Legendary each, 30-39 to one Impossible each. */
export const SILHOUETTE_NAMES = [
  'Pebble', 'Sprout', 'Finlet', 'Lopper', 'Cubby', 'Ramble', 'Thicket', 'Ruffle', 'Buttoncap', 'Whirligig',
  'Bowknot', 'Cowl', 'Nutbeak', 'Sunburst', 'Quiff', 'Paddle', 'Conch', 'Mothling', 'Lancer', 'Anvil',
  'Lanternjaw', 'Kindlecrest', 'Teapot', 'Rosewindow', 'Nightowl', 'Monarch', 'Regatta', 'Prickle', 'Gramophone', 'Geode',
  'Carousel', 'Orrery', 'Showfan', 'Cuckoo', 'Moonjelly', 'Lighthouse', 'Festival', 'Crescent', 'Orchard', 'Gateau',
] as const;
/** Index = SkinDef.pattern. The first 25 are the numbered collection's. */
export const PATTERN_NAMES = [
  'Hoop', 'Button', 'Scale', 'Chevron', 'Harlequin', 'Lattice', 'Tide', 'Tortoise', 'Star', 'Heart', 'Inlay', 'Flame', 'Marble',
  'Plume', 'Wicker', 'Checker', 'Ribbon', 'Zigzag', 'Petal', 'Bubble', 'Aurora', 'Rain', 'Cinder', 'Constellation', 'Cog',
  'Racer', 'Saddle', 'Icing', 'Rosette', 'Bumble', 'Melon', 'Argyle', 'Quilt', 'Honeycomb', 'Volt', 'Moon', 'Swirl', 'Magma', 'Eyespot',
  'Dial', 'Leadlight', 'Koi', 'Window', 'Galaxy', 'Mended', 'Keys', 'Contour', 'Facet', 'Marquee', 'Firework', 'Tartan', 'Vine',
] as const;
export const VIP_PATTERN_NAMES: readonly string[] = PATTERN_NAMES.slice(0, 25);
