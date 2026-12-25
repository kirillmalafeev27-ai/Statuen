import { balance } from '../config/balance';
import type { Pt } from './hall';

/**
 * Что значит тап по полю (план 2.5.3). Все точки — в клетках экрана: центр клетки целочисленный.
 * Направления и углы тоже экранные; к залу их приводит раскладка.
 */
export interface TapField {
  hero: Pt;
  cols: number;
  rows: number;
  /** где стоят статуи, по номерам */
  statues: readonly { id: number; at: Pt }[];
  /** CSS-пикселей в клетке */
  cellPx: number;
}

export type TapMeaning =
  | { kind: 'self' }
  /** 0 — вверх по экрану, дальше по часовой стрелке */
  | { kind: 'step'; dir: 0 | 1 | 2 | 3 }
  | { kind: 'lock'; id: number }
  | { kind: 'aim'; angle: number };

const T = balance.tap;

/** Радиус круга шага, клеток: на мелком поле он не меньше 48 CSS px */
export const stepRadius = (cellPx: number): number => Math.max(T.stepCells, T.stepMinPx / cellPx);

const dirOf = (dx: number, dy: number): 0 | 1 | 2 | 3 =>
  Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;

export function readTap(f: TapField, p: Pt): TapMeaning {
  const dx = p.x - f.hero.x;
  const dy = p.y - f.hero.y;
  const d = Math.hypot(dx, dy);
  if (d < T.selfCells) return { kind: 'self' };

  const cx = Math.round(p.x);
  const cy = Math.round(p.y);
  const inside = cx >= 0 && cy >= 0 && cx < f.cols && cy < f.rows;
  if (inside && Math.abs(cx - f.hero.x) + Math.abs(cy - f.hero.y) === 1) {
    const there = f.statues.find((s) => s.at.x === cx && s.at.y === cy);
    return there
      ? { kind: 'lock', id: there.id }
      : { kind: 'step', dir: dirOf(cx - f.hero.x, cy - f.hero.y) };
  }

  // фигура вместе с головой; если фигуры заслоняют друг друга, тап достаётся той, что ближе к зрителю
  const figure = f.statues
    .filter(({ at }) => {
      const up = at.y + 0.5 - p.y;
      return Math.abs(p.x - at.x) <= T.statueHalfW && up >= 0 && up <= T.statueH;
    })
    .sort((a, b) => b.at.y - a.at.y)[0];
  if (figure) return { kind: 'lock', id: figure.id };

  if (d <= stepRadius(f.cellPx)) return { kind: 'step', dir: dirOf(dx, dy) };
  return { kind: 'aim', angle: Math.atan2(dy, dx) };
}

/** Жест, начатый за кругом шага, ведёт луч за пальцем; начатый рядом с героем — нет */
export const startsAim = (f: TapField, p: Pt): boolean =>
  Math.hypot(p.x - f.hero.x, p.y - f.hero.y) > stepRadius(f.cellPx);
