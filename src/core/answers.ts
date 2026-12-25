import { balance } from '../config/balance';
import { mulberry32, type Rng } from './rng';

/** Стандартная нормальная величина (Бокс — Мюллер) */
const normal = (rng: Rng): number => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

/** Время ответа — логнормальное с заданной медианой, с (план 14.2) */
export const answerSec = (rng: Rng, medianSec: number, sigma: number = balance.sim.sigma): number =>
  medianSec * Math.exp(sigma * normal(rng));

export interface AnswerModel {
  medianSec: number;
  /** доля верных */
  p: number;
  sigma?: number;
  wrongSec?: number;
}

/** Сколько секунд пройдёт до следующего верного ответа, если прошлый только что дан */
export function nextCorrectSec(rng: Rng, m: AnswerModel): number {
  const { swapSec, wrongSec } = balance.sim;
  let t: number = swapSec;
  for (;;) {
    t += answerSec(rng, m.medianSec, m.sigma);
    if (rng() < m.p) return t;
    t += (m.wrongSec ?? wrongSec) + swapSec;
  }
}

/**
 * Вероятность не успеть: доля случаев, когда верный ответ придёт позже, чем через t единиц A.
 * Таблица считается один раз на темп и точность.
 */
export class LateTable {
  private readonly sorted: Float64Array;

  constructor(m: AnswerModel, unitSec: number, samples = 20_000, seed = 17) {
    const rng = mulberry32(seed);
    this.sorted = Float64Array.from({ length: samples }, () => nextCorrectSec(rng, m) / unitSec).sort();
  }

  late(tA: number): number {
    const a = this.sorted;
    if (tA <= 0) return 1;
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid]! <= tA) lo = mid + 1;
      else hi = mid;
    }
    return 1 - lo / a.length;
  }
}
