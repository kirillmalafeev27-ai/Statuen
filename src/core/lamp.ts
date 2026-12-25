import { balance } from '../config/balance';
import type { LampLevel } from './events';
import type { GameState } from './state';

/** Доля заряда, 1 — полный */
export const chargeOf = (s: Pick<GameState, 'lamp' | 'config'>): number =>
  Math.max(0, Math.min(1, s.lamp / s.config.lampA));

/** Состояние фонаря (план 8.4) */
export function lampLevel(charge: number): LampLevel {
  const { dimFrom, lowFrom } = balance.lamp;
  return charge > dimFrom ? 'full' : charge > lowFrom ? 'dim' : 'low';
}

/** Насколько ночь просвечивает сквозь тускнеющий луч: 0 — луч полный */
export function dimming(charge: number): number {
  const { dimFrom, lowFrom, dimAlpha, lowAlpha } = balance.lamp;
  if (charge >= dimFrom) return 0;
  if (charge >= lowFrom) return (dimAlpha * (dimFrom - charge)) / (dimFrom - lowFrom);
  return dimAlpha + ((lowAlpha - dimAlpha) * (lowFrom - charge)) / lowFrom;
}
