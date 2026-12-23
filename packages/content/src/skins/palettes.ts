import type { Palette } from '../types.ts';
import type { FinishId } from './finishes.ts';

export interface VipPalette extends Palette { finish: FinishId; shine: number }
const EYE = 0x2b1d14;
const p = (name: string, a: number, b: number, c: number, glow: number, finish: FinishId = 'lacquer', shine = 0.25): VipPalette => ({ name, a, b, c, glow, eye: EYE, finish, shine });
/**
 * Hand-tuned for every pattern at once: a carries the body, b is clearly lighter or darker than a, c is an accent that
 * stands out from both. tools/skins/check.ts measures all three distances. Order runs around the hue circle.
 */
export const VIP_PALETTES: readonly VipPalette[] = [
  p('Ember', 0x3b1a20, 0xe2402a, 0xffc53d, 0xff8a2a, 'lacquer', 0.5),
  p('Cherry', 0xc8142e, 0xffd3c9, 0x3d0c1a, 0xff5a5a, 'enamel'),
  p('Brick', 0xa63a22, 0xf3b88c, 0x24394a, 0xff9d6b),
  p('Coral', 0xff6a57, 0x7a1b3a, 0xffecd2, 0xffb59a, 'enamel'),
  p('Papaya', 0xff8540, 0x146f68, 0xfff0bf, 0xffd08a),
  p('Sunset', 0xf9692f, 0x642066, 0xffdf70, 0xffb04a, 'lacquer', 0.4),
  p('Apricot', 0xff9448, 0xfff0d6, 0x8c2036, 0xff7a5a),
  p('Copper', 0xb65c2c, 0x431b12, 0x86ead4, 0x5fe0c4, 'metal', 0.35),
  p('Toffee', 0xc47f3d, 0x51260f, 0xffeec8, 0xffd59a),
  p('Marigold', 0xf59410, 0x55200f, 0xfff0ae, 0xffd84a, 'enamel', 0.35),
  p('Saffron', 0xffae1a, 0xa9281a, 0xfff6d8, 0xffe08a),
  p('Honey', 0xffca45, 0xd9620f, 0x3a170c, 0xff9a2a, 'glass'),
  p('Bronze', 0x8f6a24, 0xf4d27c, 0x24160c, 0xffd070, 'metal', 0.2),
  p('Lemonade', 0xffdf45, 0xff6f93, 0x1f6d52, 0x7fe08a),
  p('Lichen', 0x8d9c55, 0x26361f, 0xffecac, 0xe9ff9a, 'felt'),
  p('Pistachio', 0xb4d862, 0x3f6424, 0xff4f66, 0xff8a8a),
  p('Clover', 0x3da84c, 0xd9f28a, 0x10402a, 0xc4ff7a),
  p('Juniper', 0x1b5742, 0x5cbf8c, 0xffce52, 0xffd86a, 'felt', 0.3),
  p('Jade', 0x12936a, 0x07382f, 0xc6ffd8, 0x7affc0, 'glass', 0.45),
  p('Mint', 0x66d3a6, 0x116050, 0xfff9e6, 0xb8ffe6, 'enamel'),
  p('Seafoam', 0xa6eedd, 0x1c93a0, 0xff5a4e, 0xff9a8a, 'pearl', 0.2),
  p('Lagoon', 0x0f9299, 0x083850, 0xffe06a, 0x7ff0ea, 'glass', 0.4),
  p('Peacock', 0x0a5a78, 0x1fcfa4, 0xffb01f, 0xffc84a, 'enamel', 0.35),
  p('Glacier', 0xc6ecfb, 0x2b83c8, 0x122a58, 0x6fd8ff, 'glass', 0.3),
  p('Skylark', 0x4fb0f4, 0xf6fbff, 0xe8431f, 0xff8a5a, 'enamel'),
  p('Storm', 0x465b72, 0xd0dee8, 0xffa81f, 0xffc85a, 'metal', 0.35),
  p('Cobalt', 0x1c49cf, 0x93d4ff, 0xffd63a, 0xffe27a, 'enamel', 0.3),
  p('Midnight', 0x18204a, 0x4579e2, 0xffe28c, 0xffe9a0, 'lacquer', 0.6),
  p('Indigo', 0x2f2f96, 0x78e2df, 0xff8f62, 0xffa27a, 'lacquer', 0.35),
  p('Violet', 0x6e3fd8, 0x22104f, 0xffc9ec, 0xf0a0ff, 'pearl', 0.4),
  p('Orchid', 0xcc58b4, 0x4b1558, 0xf0ffcf, 0xffb0f0, 'pearl', 0.3),
  p('Plum', 0x64245f, 0xe886b4, 0xffe39a, 0xffb8d8, 'lacquer', 0.35),
  p('Flamingo', 0xff87aa, 0xb8164f, 0xfff5e2, 0xffc0d8),
  p('Raspberry', 0xb01252, 0xffa3c8, 0xfff0a8, 0xffd070, 'enamel', 0.3),
  p('Cranberry', 0x74101f, 0xe85a6a, 0xffe8c8, 0xffa08a, 'glass', 0.35),
  p('Obsidian', 0x15161d, 0x8591ad, 0xff5630, 0xff6a3a, 'metal', 0.8),
  p('Domino', 0x1f1f26, 0xf6f0e3, 0xdf2f35, 0xff7a5a),
  p('Inkwash', 0xf4ecda, 0x22315a, 0xd8361f, 0xff9a7a, 'enamel', 0.1),
  p('Snowdrop', 0xf6f5ec, 0x7fc06a, 0xd23a68, 0xffa0c0, 'pearl', 0.1),
  p('Seashell', 0xf6d9cc, 0xc2577a, 0x1f5a7c, 0xffc0c8, 'pearl', 0.1),
];
