/** Injected source of randomness. The engine never draws randomness on its own. */
export interface Rng {
  /** Uniform integer in `[0, maxExclusive)`. */
  int(maxExclusive: number): number;
}
