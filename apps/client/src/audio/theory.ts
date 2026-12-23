/** Seven semitone offsets from the tonic. */
export type Scale = readonly number[];

export const IONIAN: Scale = [0, 2, 4, 5, 7, 9, 11];
export const DORIAN: Scale = [0, 2, 3, 5, 7, 9, 10];
export const LYDIAN: Scale = [0, 2, 4, 6, 7, 9, 11];
export const MIXOLYDIAN: Scale = [0, 2, 4, 5, 7, 9, 10];
export const AEOLIAN: Scale = [0, 2, 3, 5, 7, 8, 10];
export const PHRYGIAN_DOMINANT: Scale = [0, 1, 4, 5, 7, 8, 10];

export const midiToFreq = (m: number): number => 440 * 2 ** ((m - 69) / 12);

/** Degree 0 is the tonic, 7 the octave above, -1 the note below. */
export function degree(root: number, scale: Scale, d: number): number {
  const oct = Math.floor(d / 7);
  return root + oct * 12 + (scale[d - oct * 7] ?? 0);
}

/** Moves a note by octaves into [low, low + 12). */
export function fold(midi: number, low: number): number {
  return low + ((((midi - low) % 12) + 12) % 12);
}

/** The key effects are tuned to, so pickups always sound right over the music. */
export interface Key {
  root: number;
  scale: Scale;
}

/** Five-note scale that avoids the half steps of the mode it is taken from. */
export function pentatonic(scale: Scale): readonly number[] {
  if (scale[1] === 1) return [0, 4, 5, 7, 10];
  return scale[2] === 4 ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10];
}

const TOP = 12;
/** Climbs two and a half octaves, then hovers up and down over the top five notes instead of jumping back. */
export function comboNote(key: Key, step: number): number {
  let s = Math.max(0, Math.floor(step));
  if (s > TOP) {
    const k = (s - TOP) % 8;
    s = TOP - (k <= 4 ? k : 8 - k);
  }
  const penta = pentatonic(key.scale);
  return fold(key.root, 60) + 12 * Math.floor(s / 5) + (penta[s % 5] ?? 0);
}
