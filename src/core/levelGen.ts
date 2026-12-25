import { balance } from '../config/balance';
import type { LevelConfig } from '../config/levels';
import {
  CELLS,
  EXHIBIT_KINDS,
  LOST_KINDS,
  PATTERN_KINDS,
  STATUE_KINDS,
  around,
  cellAt,
  manhattan,
  type Cell,
  type Hall,
  type KeyPlace,
  type StatuePlace,
} from './hall';
import { distances } from './path';
import { mulberry32, pick, randInt, shuffle, type Rng } from './rng';

const { cols: W, rows: H } = balance.hall;

const seen = new Int16Array(CELLS);
const low = new Int16Array(CELLS);

/**
 * Узкие места (план 5.7): клетки, без которых остальные свободные распадаются на части. Обход в
 * глубину по Тарьяну. Возвращает true, если свободные клетки связны и ни одна из них не такая.
 */
export function isOpenPlan(blocked: Uint8Array): boolean {
  let root = -1;
  let free = 0;
  for (let c = 0; c < CELLS; c++) {
    if (blocked[c]) continue;
    // тупик виден сразу: у клетки с одним выходом узкое место — её единственный сосед
    let ways = 0;
    for (const n of around(c)) if (n >= 0 && !blocked[n]) ways++;
    if (ways < 2) return false;
    free++;
    if (root < 0) root = c;
  }
  if (root < 0) return false;
  seen.fill(0);
  let clock = 0;
  const visit = (c: Cell, parent: Cell): boolean => {
    seen[c] = low[c] = ++clock;
    let children = 0;
    for (const n of around(c)) {
      if (n < 0 || blocked[n] || n === parent) continue;
      if (seen[n]) {
        if (seen[n]! < low[c]!) low[c] = seen[n]!;
        continue;
      }
      // из корня должна расти одна ветка, а из любой другой клетки — путь в обход неё
      if ((parent < 0 && ++children > 1) || !visit(n, c)) return false;
      if (low[n]! < low[c]!) low[c] = low[n]!;
      if (parent >= 0 && low[n]! >= seen[c]!) return false;
    }
    return true;
  };
  return visit(root, -1) && clock === free;
}

interface Need {
  columns: number;
  showcases: number;
}

/** Одна попытка: расставить всё случайно; null — что-то не сошлось */
function attempt(cfg: LevelConfig, need: Need, rng: Rng, seed: number): Hall | null {
  const G = balance.levelGen;
  const start = cellAt(randInt(rng, 1, W - 2), H - 1);
  const exit = cellAt(randInt(rng, 1, W - 2), 0);

  const blocked = new Uint8Array(CELLS);
  const taken = new Uint8Array(CELLS);
  taken[start] = taken[exit] = 1;
  const place = (ok: (c: Cell) => boolean): Cell | null => {
    // случайная проба, а если зал уже тесный — честный перебор
    for (let i = 0; i < 24; i++) {
      const c = Math.floor(rng() * CELLS);
      if (!taken[c] && ok(c)) return c;
    }
    const all: Cell[] = [];
    for (let c = 0; c < CELLS; c++) if (!taken[c] && ok(c)) all.push(c);
    return all.length ? pick(rng, all) : null;
  };

  const solid: Cell[] = [];
  for (let i = 0; i < need.columns + need.showcases; i++) {
    const c = place((x) => manhattan(x, start) > 1 && manhattan(x, exit) > 1);
    if (c === null) return null;
    taken[c] = blocked[c] = 1;
    solid.push(c);
  }
  // дешёвая проверка до дорогих: без спящих статуй зал уже обязан быть без узких мест
  if (!isOpenPlan(blocked)) return null;

  const fromHero = distances(start, blocked);
  const keyCells: Cell[] = [];
  for (let i = 0; i < cfg.keys; i++) {
    const c = place(
      (x) =>
        fromHero[x]! >= G.keyStepsFromHero &&
        manhattan(x, exit) > 1 &&
        keyCells.every((k) => manhattan(k, x) >= G.keyFromKey),
    );
    if (c === null) return null;
    taken[c] = 1;
    keyCells.push(c);
  }

  const [near, far] = G.guardStepsFromKey;
  const guards: Cell[] = [];
  for (let i = 0; i < cfg.guards; i++) {
    const fromKey = distances(keyCells[i]!, blocked);
    const c = place(
      (x) =>
        fromKey[x]! >= near &&
        fromKey[x]! <= far &&
        fromHero[x]! >= G.guardStepsFromHero &&
        // к двери должен вести не один-единственный подход
        manhattan(x, exit) > 1,
    );
    if (c === null) return null;
    taken[c] = 1;
    guards.push(c);
  }
  // спящие статуи — тоже препятствия, а выход закрыт, пока не собраны ключи
  const closed = blocked.slice();
  for (const g of guards) closed[g] = 1;
  closed[exit] = 1;
  if (!isOpenPlan(closed)) return null;

  // расстояния считаются так, будто хранители уже сошли с постаментов: иначе путь вдруг станет короче
  const awake: Cell[] = [];
  for (let i = 0; i < cfg.awake; i++) {
    const c = place(
      (x) =>
        fromHero[x]! >= G.statueStepsFromHero &&
        [...guards, ...awake].every((s) => manhattan(s, x) >= G.statueFromStatue),
    );
    if (c === null) return null;
    taken[c] = 1;
    awake.push(c);
  }

  const lost = place(
    (x) =>
      fromHero[x]! >= G.lostStepsFromHero &&
      keyCells.every((k) => manhattan(k, x) >= G.lostFromKey) &&
      [...guards, ...awake].every((s) => manhattan(s, x) >= G.lostFromStatue),
  );
  if (lost === null) return null;

  // что именно стоит в зале, решает тот же сид
  const kinds = shuffle(rng, STATUE_KINDS);
  const patterns = shuffle(rng, PATTERN_KINDS);
  const exhibits = shuffle(rng, EXHIBIT_KINDS);
  const statues: StatuePlace[] = [
    ...awake.map((cell) => ({ cell, pattern: null })),
    ...guards.map((cell, i) => ({ cell, pattern: patterns[i]! })),
  ].map((s, i) => ({ ...s, kind: kinds[i % kinds.length]! }));
  const keys: KeyPlace[] = keyCells.map((cell, i) => ({
    cell,
    pattern: patterns[i]!,
    guard: i < guards.length ? awake.length + i : null,
  }));
  return {
    seed,
    start,
    exit,
    columns: solid.slice(0, need.columns),
    showcases: solid
      .slice(need.columns)
      .map((cell, i) => ({ cell, exhibit: exhibits[i % exhibits.length]! })),
    keys,
    statues,
    lost: { cell: lost, kind: pick(rng, LOST_KINDS) },
  };
}

export interface Generated {
  hall: Hall;
  attempts: number;
}

/** Зал по сиду (план 5). Одинаковый сид — одинаковый зал */
export function generate(cfg: LevelConfig, seed: number): Generated {
  const rng = mulberry32(seed);
  const need: Need = { columns: cfg.columns, showcases: cfg.showcases };
  for (let total = 0; ;) {
    for (let i = 0; i < balance.levelGen.attempts; i++) {
      total++;
      const hall = attempt(cfg, need, rng, seed);
      if (hall) return { hall, attempts: total };
    }
    console.warn(`Зал уровня ${cfg.id} с сидом ${seed} не сошёлся: ставлю на колонну и витрину меньше`);
    need.columns = Math.max(0, need.columns - 1);
    need.showcases = Math.max(0, need.showcases - 1);
  }
}

export const generateLevel = (cfg: LevelConfig, seed: number): Hall => generate(cfg, seed).hall;
