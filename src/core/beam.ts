import { balance } from '../config/balance';
import type { Pt } from './hall';

/**
 * Геометрия луча (план 8.2) — одна на всех: по ней считают логика, картинка, подсказки и боты.
 * Координаты — в клетках: центр клетки целочисленный, край зала — на половинах.
 */
export interface BeamInput {
  /** центр клетки героя */
  origin: Pt;
  /** направление, рад */
  dir: number;
  /** половина угла луча, рад */
  half: number;
  /** дальность, клеток */
  range: number;
  columns: readonly Pt[];
  /** размер зала, клеток */
  w: number;
  h: number;
}

/** половина стороны колонны для света, клеток */
export const COLUMN_HALF = balance.beam.columnHalf;
/** шаг дуги, 3° */
const ARC_STEP = Math.PI / 60;
const EPS = 1e-4;

export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Доля отрезка a→b до входа в квадрат колонны или null, если отрезок её не задевает. */
function hitColumn(a: Pt, b: Pt, c: Pt): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const s = COLUMN_HALF;
  const p = [-dx, dx, -dy, dy];
  const q = [a.x - (c.x - s), c.x + s - a.x, a.y - (c.y - s), c.y + s - a.y];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 4; i++) {
    const pi = p[i]!;
    const qi = q[i]!;
    if (Math.abs(pi) < 1e-12) {
      if (qi < 0) return null;
      continue;
    }
    const t = qi / pi;
    if (pi < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return t0;
}

/** Не закрыта ли клетка колонной. От направления луча не зависит — боты считают её один раз. */
export function inSight(origin: Pt, cell: Pt, columns: readonly Pt[]): boolean {
  return columns.every((c) => hitColumn(origin, cell, c) === null);
}

/** Освещён ли центр клетки. Единственная проверка для логики, подсказок и ботов. */
export function isLit(b: BeamInput, cell: Pt): boolean {
  const dx = cell.x - b.origin.x;
  const dy = cell.y - b.origin.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return true;
  if (d > b.range) return false;
  if (Math.abs(wrapAngle(Math.atan2(dy, dx) - b.dir)) > b.half) return false;
  return inSight(b.origin, cell, b.columns);
}

function castRay(b: BeamInput, angle: number): Pt {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const o = b.origin;
  const toX = ux > 0 ? (b.w - 0.5 - o.x) / ux : ux < 0 ? (-0.5 - o.x) / ux : Infinity;
  const toY = uy > 0 ? (b.h - 0.5 - o.y) / uy : uy < 0 ? (-0.5 - o.y) / uy : Infinity;
  let d = Math.min(b.range, toX, toY);
  const far = { x: o.x + ux * b.range, y: o.y + uy * b.range };
  for (const c of b.columns) {
    const t = hitColumn(o, far, c);
    if (t !== null) d = Math.min(d, t * b.range);
  }
  return { x: o.x + ux * d, y: o.y + uy * d };
}

/** Многоугольник луча на полу, в клетках: вершина, потом край по часовой стрелке. Только для картинки. */
export function beamPolygon(b: BeamInput): Pt[] {
  const o = b.origin;
  const angles = [-b.half, b.half];
  for (let a = -b.half + ARC_STEP; a < b.half; a += ARC_STEP) angles.push(a);
  const addCorner = (x: number, y: number): void => {
    const a = wrapAngle(Math.atan2(y - o.y, x - o.x) - b.dir);
    for (const e of [-EPS, 0, EPS]) if (Math.abs(a + e) < b.half) angles.push(a + e);
  };
  for (const c of b.columns)
    for (const sx of [-COLUMN_HALF, COLUMN_HALF])
      for (const sy of [-COLUMN_HALF, COLUMN_HALF]) addCorner(c.x + sx, c.y + sy);
  for (const x of [-0.5, b.w - 0.5]) for (const y of [-0.5, b.h - 0.5]) addCorner(x, y);
  angles.sort((m, n) => m - n);
  return [o, ...angles.map((a) => castRay(b, b.dir + a))];
}
