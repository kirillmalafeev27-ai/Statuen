import { balance } from '../config/balance';

/**
 * Зал в своих координатах (план 2.1): 8 клеток в ширину, 10 в глубину. Герой входит в ближнем ряду
 * (y = 9), выход — в дальнем (y = 0). Как зал лежит на экране, правилам всё равно.
 */
export interface Pt {
  x: number;
  y: number;
}
/** Номер клетки: y · ширина + x */
export type Cell = number;
/** 0 — вглубь зала, 1 — направо, 2 — назад, 3 — налево */
export type Dir = 0 | 1 | 2 | 3;
export const DIRS: readonly Dir[] = [0, 1, 2, 3];

const { cols: W, rows: H } = balance.hall;
export const CELLS = W * H;

const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;

export const cellAt = (x: number, y: number): Cell => y * W + x;
export const xOf = (c: Cell): number => c % W;
export const yOf = (c: Cell): number => (c / W) | 0;
export const ptOf = (c: Cell): Pt => ({ x: xOf(c), y: yOf(c) });
export const dirVector = (d: Dir): Pt => ({ x: DX[d], y: DY[d] });
/** угол направления, рад: 0 — направо, четверть оборота — назад, к входу */
export const angleOf = (d: Dir): number => Math.atan2(DY[d], DX[d]);

/** Соседи каждой клетки, посчитанные один раз; −1 — стена */
const NEIGHBORS: readonly (readonly number[])[] = Array.from({ length: CELLS }, (_, c) =>
  DIRS.map((d) => {
    const x = xOf(c) + DX[d];
    const y = yOf(c) + DY[d];
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : cellAt(x, y);
  }),
);

export function neighbor(c: Cell, d: Dir): Cell | null {
  const n = NEIGHBORS[c]![d]!;
  return n < 0 ? null : n;
}
/** Соседи с −1 вместо стен — для быстрых обходов */
export const around = (c: Cell): readonly number[] => NEIGHBORS[c]!;

/** Расстояние по сумме координат */
export const manhattan = (a: Cell, b: Cell): number => Math.abs(xOf(a) - xOf(b)) + Math.abs(yOf(a) - yOf(b));

export function dirBetween(from: Cell, to: Cell): Dir | null {
  const i = NEIGHBORS[from]!.indexOf(to);
  return i < 0 ? null : (i as Dir);
}

export type StatueKind = 'dame' | 'athlet' | 'ritter' | 'floetist' | 'koechin' | 'gelehrter';
export const STATUE_KINDS: readonly StatueKind[] = [
  'dame',
  'athlet',
  'ritter',
  'floetist',
  'koechin',
  'gelehrter',
];

export type ExhibitKind = 'vase' | 'mask' | 'helmet' | 'crown' | 'clock' | 'egg';
export const EXHIBIT_KINDS: readonly ExhibitKind[] = ['vase', 'mask', 'helmet', 'crown', 'clock', 'egg'];

export type LostKind = 'teddy' | 'umbrella' | 'glasses' | 'glove' | 'cap' | 'book' | 'camera' | 'backpack';
export const LOST_KINDS: readonly LostKind[] = [
  'teddy',
  'umbrella',
  'glasses',
  'glove',
  'cap',
  'book',
  'camera',
  'backpack',
];

/** Узор на бирке ключа и на постаменте его хранителя */
export type PatternKind = 'rhomb' | 'boomerang' | 'star';
export const PATTERN_KINDS: readonly PatternKind[] = ['rhomb', 'boomerang', 'star'];

export interface Showcase {
  cell: Cell;
  exhibit: ExhibitKind;
}
export interface KeyPlace {
  cell: Cell;
  pattern: PatternKind;
  /** номер хранителя в списке статуй; null — ключ никто не сторожит */
  guard: number | null;
}
export interface StatuePlace {
  kind: StatueKind;
  cell: Cell;
  /** узор постамента; null — статуя бродит с самого начала */
  pattern: PatternKind | null;
}

/** Готовый зал: всё, что стоит на своих местах в начале раунда */
export interface Hall {
  seed: number;
  start: Cell;
  exit: Cell;
  columns: readonly Cell[];
  showcases: readonly Showcase[];
  keys: readonly KeyPlace[];
  statues: readonly StatuePlace[];
  lost: { cell: Cell; kind: LostKind };
}

/** Что неподвижно и навсегда: колонны и витрины */
export function solidMap(hall: Pick<Hall, 'columns' | 'showcases'>): Uint8Array {
  const m = new Uint8Array(CELLS);
  for (const c of hall.columns) m[c] = 1;
  for (const s of hall.showcases) m[s.cell] = 1;
  return m;
}
