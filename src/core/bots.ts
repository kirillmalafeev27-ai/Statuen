import { balance } from '../config/balance';
import type { LateTable } from './answers';
import { inSight, wrapAngle } from './beam';
import {
  CELLS,
  DIRS,
  angleOf,
  around,
  dirBetween,
  manhattan,
  neighbor,
  ptOf,
  solidMap,
  type Cell,
  type Dir,
  type Hall,
} from './hall';
import { distances } from './path';
import { blockedBy, columnPts, keysLeft, type GameState } from './state';
import { crowdOf, movesOf, type Crowd } from './statues';

/** Четыре бота из плана 14.3 */
export type BotKind = 'careful' | 'noLost' | 'nearest' | 'ahead';
export const BOTS: readonly BotKind[] = ['careful', 'noLost', 'nearest', 'ahead'];

const S = balance.sim;

export interface BotPlan {
  /** куда шагнуть; null — лучше постоять */
  dir: Dir | null;
  /** цель и путь к ней — для отладочной панели */
  goal: Cell;
  path: Cell[];
}

// ─────────────────────────── цель ───────────────────────────

const stepsMemo = new WeakMap<Hall, Map<number, Int16Array>>();

/**
 * Шаги до всех клеток для героя: статуи ещё сойдут, поэтому их обходит только цена пути. Зависит
 * только от того, кто спит и открыта ли дверь, — посчитанное запоминается.
 */
function heroSteps(s: GameState, from: Cell): Int16Array {
  let known = stepsMemo.get(s.hall);
  if (!known) stepsMemo.set(s.hall, (known = new Map()));
  const locked = keysLeft(s) > 0;
  let key = from * 2 + (locked ? 1 : 0);
  for (const st of s.statues) key = key * 2 + (st.asleep ? 1 : 0);
  let steps = known.get(key);
  if (!steps) {
    const m = solidMap(s.hall);
    for (const st of s.statues) if (st.asleep) m[st.cell] = 1;
    if (locked) m[s.hall.exit] = 1;
    known.set(key, (steps = distances(from, m)));
  }
  return steps;
}

/**
 * Порядок ключей: перебор всех, сумма длин переходов. Каждый переход дороже, когда за героем уже
 * идёт больше статуй, — поэтому ключи с хранителями выгодно оставить на потом.
 */
function firstKey(s: GameState): Cell {
  const left = s.keys.filter((k) => !k.taken);
  const awakeNow = s.statues.filter((st) => !st.asleep || st.wakeAt !== null).length;
  const cache = new Map<Cell, Int16Array>();
  const steps = (a: Cell, b: Cell): number => {
    let d = cache.get(a);
    if (!d) cache.set(a, (d = heroSteps(s, a)));
    return d[b]! < 0 ? 50 : d[b]!;
  };
  let best = left[0]!.cell;
  let bestCost = Infinity;
  const go = (at: Cell, rest: typeof left, awake: number, cost: number, first: Cell | null): void => {
    if (cost >= bestCost) return;
    const k = 1 + S.orderPenalty * awake;
    if (!rest.length) {
      // до двери: пока ключи не собраны, она закрыта, поэтому считаем по прямой сетке
      const total = cost + k * manhattan(at, s.hall.exit);
      if (total < bestCost) {
        bestCost = total;
        best = first!;
      }
      return;
    }
    for (const key of rest)
      go(
        key.cell,
        rest.filter((x) => x !== key),
        awake + (key.guard !== null && s.statues[key.guard]!.asleep ? 1 : 0),
        cost + k * steps(at, key.cell),
        first ?? key.cell,
      );
  };
  go(s.hero.cell, left, awakeNow, 0, null);
  return best;
}

function nearestKey(s: GameState): Cell {
  const d = heroSteps(s, s.hero.cell);
  const reach = (c: Cell): number => (d[c]! < 0 ? 99 : d[c]!);
  return s.keys.filter((k) => !k.taken).sort((a, b) => reach(a.cell) - reach(b.cell))[0]!.cell;
}

export function goalOf(s: GameState, bot: BotKind): Cell {
  const lost = s.hall.lost.cell;
  const main =
    keysLeft(s) === 0 ? s.hall.exit : bot === 'careful' || bot === 'noLost' ? firstKey(s) : nearestKey(s);
  if (bot !== 'careful' || s.lostFound) return main;
  const fromHere = heroSteps(s, s.hero.cell);
  const fromLost = heroSteps(s, lost);
  if (fromHere[lost]! < 0 || fromLost[main]! < 0) return main;
  const detour = fromHere[lost]! + fromLost[main]! - fromHere[main]!;
  return detour <= S.lostDetour ? lost : main;
}

// ─────────────────────────── путь ───────────────────────────

/** Цена клетки: чем ближе бодрствующая статуя, тем дороже (план 14.3) */
function cellCosts(s: GameState): Float64Array {
  const cost = new Float64Array(CELLS).fill(1);
  const solid = solidMap(s.hall);
  for (const st of s.statues) {
    if (st.asleep) {
      cost[st.cell]! += S.sleeperCost;
      continue;
    }
    for (let c = 0; c < CELLS; c++) {
      const near = manhattan(c, st.cell);
      if (near < S.nearCost.length) cost[c]! += S.nearCost[near]!;
    }
  }
  for (let c = 0; c < CELLS; c++) if (solid[c]) cost[c] = Infinity;
  if (keysLeft(s) > 0) cost[s.hall.exit] = Infinity;
  return cost;
}

const waves = new Int16Array(CELLS);
const waiting = new Uint8Array(CELLS);

/** Цена дойти до цели из каждой клетки. Свою клетку платит тот, кто в неё входит */
function costsTo(goal: Cell, cost: Float64Array): Float64Array {
  const total = new Float64Array(CELLS).fill(Infinity);
  total[goal] = 0;
  waves[0] = goal;
  // очередь по кругу: клетка возвращается в неё, если к ней нашёлся путь дешевле
  for (let head = 0, size = 1; size > 0;) {
    const c = waves[head]!;
    head = (head + 1) % CELLS;
    size--;
    waiting[c] = 0;
    const next = total[c]! + cost[c]!;
    for (const n of around(c)) {
      if (n < 0 || next >= total[n]!) continue;
      total[n] = next;
      if (waiting[n]) continue;
      waiting[n] = 1;
      waves[(head + size++) % CELLS] = n;
    }
  }
  return total;
}

// ─────────────────────────── луч и риск ───────────────────────────

interface Foe {
  /** угол на статую из клетки героя и видно ли её вообще */
  angle: number;
  inReach: boolean;
  steps: number;
  /** коснётся через столько единиц, если останется в темноте */
  dark: number;
}

function foesAt(s: GameState, hero: Cell, crowd: Crowd): Foe[] {
  const o = ptOf(hero);
  const cols = columnPts(s.hall);
  const { statueStepA } = s.config;
  const moves = movesOf(crowd, hero);
  return s.statues
    .filter((st) => !st.asleep || st.wakeAt !== null)
    .map((st) => {
      const p = ptOf(st.cell);
      const { steps } = moves[st.id]!;
      const wait = st.wakeAt === null ? 0 : Math.max(0, st.wakeAt - s.time);
      return {
        angle: Math.atan2(p.y - o.y, p.x - o.x),
        inReach: Math.hypot(p.x - o.x, p.y - o.y) <= balance.beam.rangeCells && inSight(o, p, cols),
        steps,
        dark: wait + steps * statueStepA - st.clock,
      };
    });
}

/** Когда первая статуя коснётся героя при таком повороте луча, A. `lamp` — сколько осталось до мигания */
function touchTime(
  s: GameState,
  foes: readonly Foe[],
  angle: number,
  lamp: number,
): { t: number; close: number } {
  const half = (s.config.beamDeg * Math.PI) / 360;
  let t = Infinity;
  let close = 0;
  for (const f of foes) {
    const lit = f.inReach && Math.abs(wrapAngle(f.angle - angle)) <= half;
    // каждое мигание — один шаг освещённой статуи
    t = Math.min(t, lit ? lamp + (f.steps - 1) * s.config.lampA : f.dark);
    if (!lit) close += 1 / Math.max(0.2, f.dark);
  }
  return { t, close };
}

/** Направления, которые стоит примерить: на каждую статую и так, чтобы она попала на самый край */
function aimsFor(s: GameState, foes: readonly Foe[]): number[] {
  const edge = (s.config.beamDeg * Math.PI) / 360 - (S.aimMarginDeg * Math.PI) / 180;
  return foes.filter((f) => f.inReach).flatMap((f) => [f.angle, f.angle - edge, f.angle + edge]);
}

export interface BotAim {
  angle: number;
  /** вероятность, что кто-то коснётся раньше следующего верного ответа */
  risk: number;
}

function bestAim(s: GameState, foes: readonly Foe[], lamp: number, table: LateTable): BotAim {
  let best: BotAim & { close: number } = { angle: s.angle, risk: Infinity, close: Infinity };
  for (const angle of [s.angle, ...aimsFor(s, foes)]) {
    const { t, close } = touchTime(s, foes, angle, lamp);
    const risk = table.late(t);
    if (risk < best.risk - 1e-9 || (risk < best.risk + 1e-9 && close < best.close - 1e-9))
      best = { angle, risk, close };
  }
  return best;
}

function nearestAim(s: GameState, foes: readonly Foe[], lamp: number, table: LateTable): BotAim {
  const near = [...foes].sort((a, b) => a.dark - b.dark)[0];
  const angle = near ? near.angle : s.angle;
  return { angle, risk: table.late(touchTime(s, foes, angle, lamp).t) };
}

/** Куда светил бы бот, стоя на клетке `hero`; `step` — направление его шага */
function aimAt(
  s: GameState,
  bot: BotKind,
  hero: Cell,
  step: Dir | null,
  lamp: number,
  table: LateTable,
  crowd = crowdOf(s),
): BotAim {
  const foes = foesAt(s, hero, crowd);
  if (bot === 'careful' || bot === 'noLost') return bestAim(s, foes, lamp, table);
  if (bot === 'nearest') return nearestAim(s, foes, lamp, table);
  const angle = angleOf(step ?? s.hero.facing);
  return { angle, risk: table.late(touchTime(s, foes, angle, lamp).t) };
}

/** Прицел прямо сейчас — после своего шага или взгляда на поле */
export function botAim(s: GameState, bot: BotKind, table: LateTable): number {
  const dir = bot === 'ahead' ? (s.hero.intent ?? s.hero.facing) : null;
  return aimAt(s, bot, s.hero.cell, dir, s.lamp, table).angle;
}

// ─────────────────────────── шаг ───────────────────────────

/** Куда шагнуть после верного ответа: путь плюс риск при лучшем для той клетки прицеле (план 14.3) */
export function botPlan(s: GameState, bot: BotKind, table: LateTable): BotPlan {
  const goal = goalOf(s, bot);
  const cost = cellCosts(s);
  const total = costsTo(goal, cost);
  const crowd = crowdOf(s);
  // фонарь подкрутит сам ответ
  const lamp = s.config.lampA;
  let best: { dir: Dir | null; score: number } = {
    dir: null,
    // пока бот стоит и придерживает ответ, фонарь продолжает садиться
    score:
      total[s.hero.cell]! +
      S.stayCost +
      S.riskWeight * aimAt(s, bot, s.hero.cell, null, s.lamp, table, crowd).risk,
  };
  for (const dir of DIRS) {
    if (blockedBy(s, dir) !== null) continue;
    const to = neighbor(s.hero.cell, dir)!;
    // вход в открытую дверь — победа, риска там уже нет
    const risk = to === s.hall.exit ? 0 : aimAt(s, bot, to, dir, lamp, table, crowd).risk;
    const score = total[to]! + cost[to]! + S.riskWeight * risk;
    if (score < best.score - 1e-9) best = { dir, score };
  }
  const path: Cell[] = [];
  for (let c = s.hero.cell; c !== goal && path.length < CELLS;) {
    let next = -1;
    for (const n of around(c))
      if (
        n >= 0 &&
        total[n]! + cost[n]! < Infinity &&
        (next < 0 || total[n]! + cost[n]! < total[next]! + cost[next]!)
      )
        next = n;
    if (next < 0) break;
    path.push(next);
    c = next;
  }
  return { dir: best.dir, goal, path };
}

export const stepTo = (s: GameState, cell: Cell): Dir | null => dirBetween(s.hero.cell, cell);
