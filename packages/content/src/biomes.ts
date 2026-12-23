import type { BiomeDef } from './types.ts';
export const BIOMES: readonly BiomeDef[] = [
  { id: 'clover', name: 'Clover Court', line: 'A picnic lawn with places to hide', zone: 'grass', zoneCount: 9, zoneRadius: [4, 7], feature: 'Tall grass hides small snakes' },
  { id: 'dunes', name: 'Amber Dunes', line: 'Hot sand and a wind at your tail', zone: 'vent', zoneCount: 8, zoneRadius: [3.2, 4.4], feature: 'Wind vents give a burst of speed' },
  { id: 'floe', name: 'Glimmer Floe', line: 'Packed snow and slippery blue ice', zone: 'ice', zoneCount: 8, zoneRadius: [5, 8], feature: 'Ice makes every turn wider' },
  { id: 'hollow', name: 'Lantern Hollow', line: 'Dusk, moss and glowing caps', zone: 'puff', zoneCount: 9, zoneRadius: [2.2, 3], feature: 'Bump a lantern cap and it drops food' },
  { id: 'tidepool', name: 'Tidepool Steps', line: 'Warm shallows that carry you along', zone: 'current', zoneCount: 7, zoneRadius: [5, 7.5], feature: 'Currents drift you sideways' },
  { id: 'ember', name: 'Ember Terrace', line: 'Terracotta steps over a sleepy volcano', zone: 'geyser', zoneCount: 7, zoneRadius: [3, 4], feature: 'Geysers throw out hot food' },
];
