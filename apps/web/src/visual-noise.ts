// Stable variation for visual details reconstructed from a saved duel.
export function visualNoise(seed: number) {
  seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  seed = Math.imul(seed ^ (seed >>> 15), 0x846ca68b);
  return ((seed ^ (seed >>> 16)) >>> 0) / 0x100000000;
}
