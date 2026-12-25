import { CELLS, around, manhattan, solidMap, type Cell } from './hall';
import type { GameState } from './state';

/** Очередь обхода: одна на все поиски, они не вложены друг в друга */
const queue = new Int16Array(CELLS);

/**
 * Расстояния в шагах от клетки до всех остальных; −1 — не дойти. `blocked` — куда ступать нельзя;
 * сама исходная клетка всегда доступна.
 */
export function distances(from: Cell, blocked: Uint8Array, out = new Int16Array(CELLS)): Int16Array {
  out.fill(-1);
  out[from] = 0;
  queue[0] = from;
  for (let head = 0, tail = 1; head < tail; head++) {
    const c = queue[head]!;
    const d = out[c]! + 1;
    for (const n of around(c))
      if (n >= 0 && out[n]! < 0 && !blocked[n]) {
        out[n] = d;
        queue[tail++] = n;
      }
  }
  return out;
}

/** Кратчайший путь: клетки после `from` до `to` включительно; null — пути нет */
export function shortestPath(from: Cell, to: Cell, blocked: Uint8Array): Cell[] | null {
  const open = blocked.slice();
  open[from] = 0;
  const dist = distances(to, open);
  if (dist[from]! < 0) return null;
  const path: Cell[] = [];
  for (let c = from; c !== to;) {
    let best = -1;
    for (const n of around(c)) {
      if (n < 0 || dist[n]! < 0 || dist[n]! >= dist[c]!) continue;
      // при равных путях — к цели напрямик, чтобы отпечатки не петляли
      if (
        best < 0 ||
        dist[n]! < dist[best]! ||
        (dist[n] === dist[best] && manhattan(n, to) < manhattan(best, to))
      )
        best = n;
    }
    path.push(best);
    c = best;
  }
  return path;
}

/** Куда герою нельзя: колонны, витрины, статуи и закрытый выход */
export function heroBlocked(s: Pick<GameState, 'hall' | 'statues' | 'keys'>): Uint8Array {
  const m = solidMap(s.hall);
  for (const st of s.statues) m[st.cell] = 1;
  if (s.keys.some((k) => !k.taken)) m[s.hall.exit] = 1;
  return m;
}

/**
 * Отпечатки ботинок (план 2.8.7): путь до ближайшего ключа, а когда ключи собраны — до выхода.
 * Заступили статуи — путь считается сквозь них: они ещё сойдут.
 */
export function suggestPath(s: GameState): Cell[] {
  const goals = s.keys.filter((k) => !k.taken).map((k) => k.cell);
  if (!goals.length) goals.push(s.hall.exit);
  const loose = solidMap(s.hall);
  if (goals[0] !== s.hall.exit) loose[s.hall.exit] = 1;
  for (const blocked of [heroBlocked(s), loose]) {
    const dist = distances(s.hero.cell, blocked);
    const near = goals.filter((g) => dist[g]! >= 0).sort((a, b) => dist[a]! - dist[b]!)[0];
    if (near !== undefined) return shortestPath(s.hero.cell, near, blocked) ?? [];
  }
  return [];
}
