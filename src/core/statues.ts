import { CELLS, around, solidMap, xOf, yOf, type Cell, type Hall } from './hall';
import { distances } from './path';
import type { GameState } from './state';

/** Что нужно знать о зале, чтобы посчитать шаги статуй. Боты примеряют их к клеткам, где героя ещё нет */
export interface Crowd {
  /** куда статуи не ступают никогда: колонны, витрины, несобранные ключи, выход */
  floor: Uint8Array;
  /** где сейчас стоят статуи, по номерам */
  cells: readonly Cell[];
}

export function crowdOf(s: Pick<GameState, 'hall' | 'statues' | 'keys'>): Crowd {
  const floor = solidMap(s.hall);
  for (const k of s.keys) if (!k.taken) floor[k.cell] = 1;
  floor[s.hall.exit] = 1;
  return { floor, cells: s.statues.map((x) => x.cell) };
}

export interface Move {
  /** клетка следующего шага; клетка героя — касание; null — стоит в очереди */
  next: Cell | null;
  /** сколько шагов до героя; Infinity — не дойти совсем */
  steps: number;
}

const free = new Int16Array(CELLS);
const through = new Int16Array(CELLS);
const wall = new Uint8Array(CELLS);

/**
 * Шаги всех статуй разом (план 2.3.3). Каждая идёт кратчайшим путём в обход остальных; обойти нельзя —
 * путь считается сквозь них, и статуя ждёт. Хватает одного обхода от героя: статуи в нём стенки, а
 * до самой статуи доходят от её соседей.
 */
export function movesOf(crowd: Crowd, hero: Cell): Move[] {
  wall.set(crowd.floor);
  for (const c of crowd.cells) wall[c] = 1;
  distances(hero, wall, free);
  let ghosts = false;
  return crowd.cells.map((from) => {
    if (from === hero) return { next: hero, steps: 0 };
    const direct = chooseStep(from, hero, free);
    if (direct) return { next: direct.cell, steps: direct.steps };
    if (!ghosts) {
      ghosts = true;
      distances(hero, crowd.floor, through);
    }
    const queue = chooseStep(from, hero, through);
    if (!queue) return { next: null, steps: Infinity };
    return { next: crowd.cells.includes(queue.cell) ? null : queue.cell, steps: queue.steps };
  });
}

/** При равных путях первой идёт ось, по которой до героя дальше, а на ней — сторона, где он стоит */
function chooseStep(from: Cell, hero: Cell, dist: Int16Array): { cell: Cell; steps: number } | null {
  const dx = xOf(hero) - xOf(from);
  const dy = yOf(hero) - yOf(from);
  let best = -1;
  let bestRank = -1;
  for (const n of around(from)) {
    if (n < 0 || dist[n]! < 0) continue;
    const mx = xOf(n) - xOf(from);
    const my = yOf(n) - yOf(from);
    const rank = (mx * dx + my * dy > 0 ? 100 : 0) + Math.abs(mx ? dx : dy) * 2 + (my ? 1 : 0);
    if (best < 0 || dist[n]! < dist[best]! || (dist[n] === dist[best] && rank > bestRank)) {
      best = n;
      bestRank = rank;
    }
  }
  return best < 0 ? null : { cell: best, steps: dist[best]! + 1 };
}

/** Последний ответ: между шагами зал не меняется, а спрашивают о нём каждый кадр */
let memo: { hall: Hall; hero: Cell; cells: Cell[]; keys: string; moves: Move[] } | null = null;

export function allMoves(s: Pick<GameState, 'hall' | 'statues' | 'keys' | 'hero'>): readonly Move[] {
  const keys = s.keys.map((k) => (k.taken ? '1' : '0')).join('');
  if (
    memo &&
    memo.hall === s.hall &&
    memo.hero === s.hero.cell &&
    memo.keys === keys &&
    s.statues.every((st, i) => memo!.cells[i] === st.cell)
  )
    return memo.moves;
  const crowd = crowdOf(s);
  const moves = movesOf(crowd, s.hero.cell);
  memo = { hall: s.hall, hero: s.hero.cell, cells: [...crowd.cells], keys, moves };
  return moves;
}

/** Куда шагнёт статуя. Эту же клетку показывает подсказка «следующая клетка» */
export const nextStep = (s: GameState, id: number): Move => allMoves(s)[id]!;
