/** Shared tuning frequencies across the Guitar Tuner, Guitar Score, MP3 Exporter & Cover Turntable */
export const TUNER_FREQUENCIES = [
  7, 38, 123, 285, 432, 444, 528, 639, 741, 852, 888, 963,
] as const;

/**
 * Resolves ultra-low harmonic reference frequencies (7 Hz, 38 Hz, 123 Hz) to their exact
 * audible concert-register octave (7×2⁶ = 448 Hz, 38×2³ = 304 Hz, 123×2² = 492 Hz) so every
 * string, fret, and turntable harmonic resonates clearly in pure octave alignment.
 */
export function resolveEffectiveConcertHz(hz: number): number {
  let ref = Math.max(1, hz);
  while (ref < 240) ref *= 2;
  return ref;
}
