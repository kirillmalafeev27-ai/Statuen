import { balance } from '../config/balance';
import { byDanger } from '../core/danger';
import type { GameState } from '../core/state';

/** столько секунд Tab помнит, на ком остановился */
const REMEMBER_MS = 2200;

/**
 * Луч с клавиатуры (план 11.4): Tab перебирает статуй, начиная с самой опасной; Q и E поворачивают луч
 * на 15°, а если держать — плавно.
 */
export class BeamKeys {
  private turn: { sign: -1 | 1; since: number } | null = null;
  private tour: { order: number[]; at: number; when: number } | null = null;

  /** Следующая статуя для захвата; null — ловить некого */
  next(s: GameState, back: boolean, now = performance.now()): number | null {
    const { tour } = this;
    if (tour && now - tour.when < REMEMBER_MS) {
      tour.at = (tour.at + (back ? -1 : 1) + tour.order.length) % tour.order.length;
      tour.when = now;
      return tour.order[tour.at]!;
    }
    const order = byDanger(s);
    if (!order.length) return null;
    // уже на самой опасной — значит, нужна следующая
    const same = s.aim.mode === 'lock' && s.aim.id === order[0] && order.length > 1;
    this.tour = { order, at: same ? 1 : 0, when: now };
    return order[this.tour.at]!;
  }

  /** Клавиша нажата: луч сразу поворачивается на шаг. Вернёт, на сколько */
  press(sign: -1 | 1, now = performance.now()): number {
    this.turn = { sign, since: now };
    return (sign * balance.beam.keyTurnDeg * Math.PI) / 180;
  }
  release(sign: -1 | 1): void {
    if (this.turn?.sign === sign) this.turn = null;
  }

  /** Клавишу держат: на сколько повернуть луч за этот кадр */
  hold(ms: number, now = performance.now()): number {
    const { turn } = this;
    if (!turn || now - turn.since < balance.beam.keyHoldAfterMs) return 0;
    return (turn.sign * balance.beam.keyHoldDegPerSec * Math.PI * Math.min(ms, balance.maxFrameMs)) / 180_000;
  }

  reset(): void {
    this.turn = this.tour = null;
  }
}
