// Sorteio com semente: a mesma semente dá sempre o mesmo cenário (o render em pedaços e refeito não pode mudar nada).
import { random } from "remotion";

export type Rng = {
  /** número entre a e b */
  n: (k: string, a: number, b: number) => number;
  /** inteiro de 0 a m-1 */
  i: (k: string, m: number) => number;
  pick: <T>(k: string, list: readonly T[]) => T;
  /** sorteio "filho" com outra semente */
  sub: (k: string) => Rng;
};

export const rng = (seed: string): Rng => ({
  n: (k, a, b) => a + random(`${seed}|${k}`) * (b - a),
  i: (k, m) => Math.min(m - 1, Math.floor(random(`${seed}|${k}`) * m)),
  pick: (k, list) => list[Math.min(list.length - 1, Math.floor(random(`${seed}|${k}`) * list.length))],
  sub: (k) => rng(`${seed}|${k}`),
});
