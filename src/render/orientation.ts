import { balance } from '../config/balance';
import type { Dir, Pt } from '../core/hall';

/**
 * Как зал лежит на экране (план 2.1.4). В портрете экран и есть зал. В ландшафте зал повёрнут на 90°:
 * герой входит слева, выход — справа. Правила об этом не знают; переводит только вид.
 */
export interface Orientation {
  landscape: boolean;
  cols: number;
  rows: number;
  /** точка зала (в клетках) → точка экрана (в клетках) */
  at: (p: Pt) => Pt;
  back: (p: Pt) => Pt;
  angle: (a: number) => number;
  unangle: (a: number) => number;
  dir: (d: Dir) => Dir;
  undir: (d: Dir) => Dir;
}

const { cols, rows } = balance.hall;
const same = <T>(v: T): T => v;

const portrait: Orientation = {
  landscape: false,
  cols,
  rows,
  at: same,
  back: same,
  angle: same,
  unangle: same,
  dir: same,
  undir: same,
};

const turned: Orientation = {
  landscape: true,
  cols: rows,
  rows: cols,
  at: ({ x, y }) => ({ x: rows - 1 - y, y: x }),
  back: ({ x, y }) => ({ x: y, y: rows - 1 - x }),
  angle: (a) => a + Math.PI / 2,
  unangle: (a) => a - Math.PI / 2,
  dir: (d) => ((d + 1) % 4) as Dir,
  undir: (d) => ((d + 3) % 4) as Dir,
};

export const orient = (landscape: boolean): Orientation => (landscape ? turned : portrait);
