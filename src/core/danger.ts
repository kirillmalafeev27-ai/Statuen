import { balance } from '../config/balance';
import type { DangerLevel } from './events';
import { manhattan } from './hall';
import type { GameState } from './state';
import { nextStep } from './statues';

/** Сколько единиц A нужно игроку на один верный ответ: у того, кто ошибается, больше */
export const needA = (s: Pick<GameState, 'accuracy'>): number => 1 / s.accuracy;

/** r = нужное / оставшееся → глаза (план 2.8.1) */
export function levelOf(r: number): DangerLevel {
  const { warnFrom, dangerFrom } = balance.danger;
  return r > dangerFrom ? 'danger' : r >= warnFrom ? 'warn' : 'calm';
}

/** Когда статуя коснётся героя, если он стоит на месте, а луч не вернётся, A. Спящая — никогда */
export function timeToTouch(s: GameState, id: number): number {
  const st = s.statues[id]!;
  if (st.asleep) return Infinity;
  const { steps } = nextStep(s, id);
  return steps * s.config.statueStepA - st.clock;
}

/** Число r для отладочной панели и глаз: 0 — опасности нет */
export function dangerRatio(s: GameState, id: number): number {
  const st = s.statues[id]!;
  if (st.asleep || st.lit) return 0;
  return needA(s) / Math.max(1e-6, timeToTouch(s, id));
}

/** Глаза статуи: в луче и во сне они спокойны */
export const dangerLevel = (s: GameState, id: number): DangerLevel => levelOf(dangerRatio(s, id));

/**
 * Край луча (план 2.8.2): освещённая статуя вплотную опасна миганием, поэтому оставшееся время —
 * это заряд фонаря.
 */
export function rimLevel(s: GameState): DangerLevel {
  const near = s.statues.some((st) => !st.asleep && st.lit && manhattan(st.cell, s.hero.cell) === 1);
  return near ? levelOf(needA(s) / Math.max(1e-6, s.lamp)) : 'calm';
}

/** Кто опаснее всех: сначала те, кто идёт в темноте. Порядок для Tab и помощи с лучом */
export function byDanger(s: GameState): number[] {
  const awake = s.statues.filter((st) => !st.asleep);
  const key = new Map(awake.map((st) => [st.id, (st.lit ? 1000 : 0) + timeToTouch(s, st.id)]));
  return awake.map((st) => st.id).sort((a, b) => key.get(a)! - key.get(b)! || a - b);
}
