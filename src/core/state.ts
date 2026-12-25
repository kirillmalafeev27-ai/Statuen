import { balance } from '../config/balance';
import type { LevelConfig } from '../config/levels';
import { isLit, type BeamInput } from './beam';
import { dangerLevel, rimLevel } from './danger';
import type { DangerLevel, DenyReason, GameEvent, LampLevel, TouchCause } from './events';
import {
  dirVector,
  manhattan,
  neighbor,
  ptOf,
  xOf,
  yOf,
  type Cell,
  type Dir,
  type Hall,
  type PatternKind,
  type Pt,
  type StatueKind,
} from './hall';
import { chargeOf, lampLevel } from './lamp';
import { starsOf } from './rules';
import { nextStep } from './statues';

export type BeamAim = { mode: 'lock'; id: number } | { mode: 'dir' };

export interface StatueState {
  id: number;
  kind: StatueKind;
  cell: Cell;
  /** постамент, с которого статуя ещё не сошла; null — уже на полу */
  pedestal: Cell | null;
  pattern: PatternKind | null;
  asleep: boolean;
  /** когда проснётся, A; null — будить некому или уже не спит */
  wakeAt: number | null;
  /** накопленное в темноте время, A */
  clock: number;
  /** центр её клетки в луче */
  lit: boolean;
  danger: DangerLevel;
  /** сколько шагов оставалось до героя после её последнего шага: по этому числу выбрана поза */
  reach: number;
  /** сколько раз шагнула */
  moves: number;
}

export interface KeyState {
  cell: Cell;
  pattern: PatternKind;
  guard: number | null;
  taken: boolean;
}

export interface Stats {
  correct: number;
  wrong: number;
  answerMs: number[];
  steps: number;
  blinks: number;
  /** ближе всего подошла статуя, шагов */
  closest: number;
  /** номера витрин, побывавших в луче, по порядку */
  exhibits: number[];
}

/** Состояние раунда — чистые данные: одинаковые сид и действия дают одинаковый раунд (план 13.3) */
export interface GameState {
  config: LevelConfig;
  hall: Hall;
  /** единица времени A, с */
  unitSec: number;
  accuracy: number;
  /** часы раунда, A */
  time: number;
  status: 'play' | 'won' | 'petrified';
  paused: boolean;
  hero: { cell: Cell; intent: Dir | null; ready: boolean; facing: Dir };
  aim: BeamAim;
  /** куда светит луч, рад, в координатах зала */
  angle: number;
  statues: readonly StatueState[];
  /** сколько осталось до мигания, A */
  lamp: number;
  lampLevel: LampLevel;
  rim: DangerLevel;
  keys: readonly KeyState[];
  lostFound: boolean;
  caught: { id: number; cause: TouchCause } | null;
  stats: Stats;
}

export type Action =
  | { type: 'TICK'; dt: number }
  | { type: 'ANSWER'; correct: boolean; timeMs: number }
  | { type: 'SET_INTENT'; dir: Dir }
  | { type: 'CLEAR_INTENT' }
  | { type: 'AIM_LOCK'; id: number }
  | { type: 'AIM_DIR'; angle: number }
  | { type: 'PAUSE' }
  | { type: 'RESUME' };

export interface RoundPace {
  tMedSec: number;
  accuracy: number;
}

export interface Reduced {
  state: GameState;
  events: GameEvent[];
}

const columnsCache = new WeakMap<Hall, readonly Pt[]>();
/** Колонны как точки: список один на зал, луч считается каждый кадр */
export function columnPts(hall: Hall): readonly Pt[] {
  let list = columnsCache.get(hall);
  if (!list) columnsCache.set(hall, (list = hall.columns.map(ptOf)));
  return list;
}

/** Луч состояния — единственный источник для логики, картинки, подсказок и ботов (план 13.3.7) */
export function beamInput(s: GameState, angle = s.angle, origin: Pt = ptOf(s.hero.cell)): BeamInput {
  return {
    origin,
    dir: angle,
    half: (s.config.beamDeg * Math.PI) / 360,
    range: balance.beam.rangeCells,
    columns: columnPts(s.hall),
    w: balance.hall.cols,
    h: balance.hall.rows,
  };
}

export const isOver = (s: GameState): boolean => s.status !== 'play';
export const keysLeft = (s: Pick<GameState, 'keys'>): number => s.keys.filter((k) => !k.taken).length;

export function createState(config: LevelConfig, hall: Hall, pace: RoundPace): GameState {
  const statues = hall.statues.map((p, id): StatueState => ({
    id,
    kind: p.kind,
    cell: p.cell,
    pedestal: p.pattern ? p.cell : null,
    pattern: p.pattern,
    asleep: p.pattern !== null,
    wakeAt: null,
    clock: 0,
    lit: false,
    danger: 'calm',
    reach: Infinity,
    moves: 0,
  }));
  const state: GameState = {
    config,
    hall,
    unitSec: pace.tMedSec + balance.pace.unitOverheadSec,
    accuracy: pace.accuracy,
    time: 0,
    status: 'play',
    paused: false,
    hero: { cell: hall.start, intent: null, ready: false, facing: 0 },
    aim: { mode: 'dir' },
    angle: -Math.PI / 2,
    statues,
    lamp: config.lampA,
    lampLevel: 'full',
    rim: 'calm',
    keys: hall.keys.map((k) => ({ ...k, taken: false })),
    lostFound: false,
    caught: null,
    stats: {
      correct: 0,
      wrong: 0,
      answerMs: [],
      steps: 0,
      blinks: 0,
      closest: Infinity,
      exhibits: [],
    },
  };
  for (const st of statues) st.reach = nextStep(state, st.id).steps;
  // луч с самого начала держит ближайшую бродячую статую (план 2.2.6)
  const near = statues.filter((st) => !st.asleep).sort((a, b) => a.reach - b.reach)[0];
  if (near) state.aim = { mode: 'lock', id: near.id };
  return settle(state, []);
}

/** Что мешает герою шагнуть; null — путь свободен */
export function blockedBy(s: GameState, dir: Dir): DenyReason | null {
  const to = neighbor(s.hero.cell, dir);
  if (to === null) return 'wall';
  if (s.hall.columns.includes(to)) return 'column';
  if (s.hall.showcases.some((c) => c.cell === to)) return 'showcase';
  if (s.statues.some((st) => st.cell === to)) return 'statue';
  if (to === s.hall.exit && keysLeft(s) > 0) return 'exitLocked';
  return null;
}

/** Угол от героя на статую */
export function angleTo(s: GameState, cell: Cell): number {
  return Math.atan2(yOf(cell) - yOf(s.hero.cell), xOf(cell) - xOf(s.hero.cell));
}

/**
 * Привести состояние в порядок после любого изменения: довернуть захват, пересчитать, кто в луче,
 * глаза, край луча и витрины. Всё, что изменилось, становится событиями.
 */
function settle(s: GameState, events: GameEvent[]): GameState {
  let { angle, statues, stats } = s;
  if (s.aim.mode === 'lock') angle = angleTo(s, s.statues[s.aim.id]!.cell);
  const beam = beamInput(s, angle);

  statues = statues.map((st) => {
    const lit = isLit(beam, ptOf(st.cell));
    if (lit === st.lit) return st;
    if (!st.asleep) events.push({ type: lit ? 'LIT' : 'UNLIT', id: st.id });
    return { ...st, lit };
  });

  const fresh: number[] = [];
  s.hall.showcases.forEach((c, i) => {
    if (!stats.exhibits.includes(i) && isLit(beam, ptOf(c.cell))) fresh.push(i);
  });
  if (fresh.length) {
    stats = { ...stats, exhibits: [...stats.exhibits, ...fresh] };
    for (const id of fresh) events.push({ type: 'EXHIBIT_LIT', id });
  }

  const next = { ...s, angle, statues, stats };
  return watch(next, events);
}

/** Глаза, край луча и заряд меняются и сами по себе, просто от времени */
function watch(s: GameState, events: GameEvent[]): GameState {
  let { stats } = s;
  const statues = s.statues.map((st) => {
    const danger = dangerLevel(s, st.id);
    if (!st.asleep) {
      const near = manhattan(st.cell, s.hero.cell);
      if (near < stats.closest) {
        stats = { ...stats, closest: near };
      }
    }
    if (danger === st.danger) return st;
    events.push({ type: 'DANGER', id: st.id, level: danger });
    if (st.danger === 'danger') events.push({ type: 'ESCAPED_DANGER', id: st.id });
    return { ...st, danger };
  });
  const lamp = lampLevel(chargeOf(s));
  if (lamp !== s.lampLevel) events.push({ type: 'LAMP', level: lamp });
  const next = { ...s, statues, stats, lampLevel: lamp };
  const rim = rimLevel(next);
  if (rim !== s.rim) events.push({ type: 'RIM', level: rim });
  return { ...next, rim };
}

const patch = (s: GameState, id: number, change: Partial<StatueState>): GameState => ({
  ...s,
  statues: s.statues.map((st) => (st.id === id ? { ...st, ...change } : st)),
});

/** Один шаг статуи. Счётчик обнуляется в любом случае: и если шагнула, и если ждёт в очереди */
function statueStep(s: GameState, id: number, cause: TouchCause, events: GameEvent[]): GameState {
  const { next } = nextStep(s, id);
  if (next === s.hero.cell) {
    events.push({ type: 'PETRIFIED', id, reason: cause });
    return { ...patch(s, id, { clock: 0 }), status: 'petrified', caught: { id, cause } };
  }
  if (next === null) return patch(s, id, { clock: 0 });
  const from = s.statues[id]!.cell;
  const moved = patch(s, id, { cell: next, clock: 0, pedestal: null, moves: s.statues[id]!.moves + 1 });
  const { steps } = nextStep(moved, id);
  events.push({ type: 'STATUE_STEP', id, from, to: next, steps });
  if (steps === 1) events.push({ type: 'CLOSE', id });
  return patch(moved, id, { reach: steps });
}

function blink(s: GameState, events: GameEvent[]): GameState {
  const ids = s.statues.filter((st) => st.lit && !st.asleep).map((st) => st.id);
  events.push({ type: 'BLINK', ids });
  let next: GameState = {
    ...s,
    lamp: s.config.lampA,
    stats: { ...s.stats, blinks: s.stats.blinks + 1 },
  };
  for (const id of ids) {
    next = statueStep(next, id, 'blink', events);
    if (next.status !== 'play') break;
  }
  return next;
}

/** Меньше этого — уже наступило: защита от хвостов сложения дробей */
const TINY = 1e-9;

/**
 * Время идёт от события к событию, поэтому итог не зависит от того, какими кадрами его нарезали.
 * Порядок (план 13.3.3): пробуждения → шаги статуй по номерам → фонарь и мигание.
 */
function tick(start: GameState, dtA: number, events: GameEvent[]): GameState {
  let s = start;
  let left = dtA;
  const { statueStepA } = s.config;
  while (s.status === 'play') {
    let t = Math.min(left, s.lamp);
    for (const st of s.statues) {
      if (st.asleep) {
        if (st.wakeAt !== null) t = Math.min(t, st.wakeAt - s.time);
      } else if (!st.lit) t = Math.min(t, statueStepA - st.clock);
    }
    t = Math.max(0, t);
    left -= t;
    s = {
      ...s,
      time: s.time + t,
      lamp: s.lamp - t,
      statues: s.statues.map((st) => (st.asleep || st.lit ? st : { ...st, clock: st.clock + t })),
    };

    let due = false;
    for (const st of s.statues) {
      if (!st.asleep || st.wakeAt === null || st.wakeAt - s.time > TINY) continue;
      due = true;
      s = patch(s, st.id, { asleep: false, wakeAt: null, clock: 0 });
      events.push({ type: 'AWAKE', id: st.id });
    }
    if (due) s = settle(s, events);

    for (const { id } of s.statues) {
      const st = s.statues[id]!;
      if (st.asleep || st.lit || statueStepA - st.clock > TINY) continue;
      due = true;
      s = statueStep(s, id, 'dark', events);
      if (s.status !== 'play') return s;
      s = settle(s, events);
    }

    if (s.lamp <= TINY) {
      due = true;
      s = blink(s, events);
      if (s.status !== 'play') return s;
      s = settle(s, events);
    }
    if (!due && left <= TINY) break;
  }
  return watch(s, events);
}

function heroStep(s: GameState, dir: Dir, events: GameEvent[]): GameState {
  const from = s.hero.cell;
  const cell = neighbor(from, dir)!;
  let next: GameState = {
    ...s,
    hero: { cell, intent: null, ready: false, facing: dir },
    stats: { ...s.stats, steps: s.stats.steps + 1 },
  };
  if (s.hero.ready) events.push({ type: 'READY', on: false });
  events.push({ type: 'STEPPED', from, cell, dir });

  const index = s.keys.findIndex((k) => !k.taken && k.cell === cell);
  if (index >= 0) {
    next = { ...next, keys: s.keys.map((k, i) => (i === index ? { ...k, taken: true } : k)) };
    const left = keysLeft(next);
    events.push({ type: 'KEY', index, left, cell });
    const { guard } = s.keys[index]!;
    if (guard !== null && s.statues[guard]!.asleep) {
      next = patch(next, guard, { wakeAt: s.time + balance.statue.guardWakeA });
      events.push({ type: 'WAKING', id: guard });
    }
    if (left === 0) events.push({ type: 'EXIT_OPEN' });
  }
  if (!s.lostFound && s.hall.lost.cell === cell) {
    next = { ...next, lostFound: true };
    events.push({ type: 'LOST_FOUND', item: s.hall.lost.kind, cell });
  }
  if (cell === s.hall.exit) {
    next = { ...next, status: 'won' };
    events.push({ type: 'WON', stars: starsOf(next) });
    return next;
  }
  // прямо можно идти, не касаясь поля (план 2.5.4)
  if (blockedBy(next, dir) === null) next = { ...next, hero: { ...next.hero, intent: dir } };
  events.push({ type: 'INTENT' });
  return settle(next, events);
}

export function reduce(s: GameState, a: Action): Reduced {
  const events: GameEvent[] = [];
  const done = (state: GameState): Reduced => ({ state, events });
  if (s.status !== 'play') return done(s);
  if (a.type === 'PAUSE') return done(s.paused ? s : { ...s, paused: true });
  if (a.type === 'RESUME') return done(s.paused ? { ...s, paused: false } : s);
  // на паузе стоит всё, и луч тоже: иначе она станет бесплатным временем на раздумье (план 2.7.2)
  if (s.paused) return done(s);

  switch (a.type) {
    case 'TICK':
      return a.dt > 0 ? done(tick(s, a.dt / 1000 / s.unitSec, events)) : done(s);

    case 'ANSWER': {
      const { stats, hero } = s;
      let next: GameState = {
        ...s,
        stats: {
          ...stats,
          correct: stats.correct + (a.correct ? 1 : 0),
          wrong: stats.wrong + (a.correct ? 0 : 1),
          answerMs: [...stats.answerMs, a.timeMs],
        },
      };
      events.push({ type: 'ANSWERED', correct: a.correct });
      if (!a.correct) return done(next);
      next = { ...next, lamp: s.config.lampA };
      events.push({ type: 'CHARGED' });
      if (hero.intent !== null && blockedBy(next, hero.intent) === null)
        return done(heroStep(next, hero.intent, events));
      // шагать некуда: действие ждёт, но не больше одного (план 2.5.6, 2.5.9)
      if (hero.intent !== null) events.push({ type: 'INTENT' });
      if (!hero.ready) events.push({ type: 'READY', on: true });
      return done(watch({ ...next, hero: { ...hero, intent: null, ready: true } }, events));
    }

    case 'SET_INTENT': {
      const reason = blockedBy(s, a.dir);
      if (reason) {
        events.push({ type: 'DENIED', reason, dir: a.dir });
        return done(s);
      }
      if (s.hero.ready) return done(heroStep(s, a.dir, events));
      if (s.hero.intent === a.dir) return done(s);
      events.push({ type: 'INTENT' });
      return done({ ...s, hero: { ...s.hero, intent: a.dir } });
    }

    case 'CLEAR_INTENT':
      if (s.hero.intent === null) return done(s);
      events.push({ type: 'INTENT' });
      return done({ ...s, hero: { ...s.hero, intent: null } });

    case 'AIM_LOCK':
      if (!s.statues[a.id]) return done(s);
      events.push({ type: 'AIMED' });
      return done(settle({ ...s, aim: { mode: 'lock', id: a.id } }, events));

    case 'AIM_DIR':
      events.push({ type: 'AIMED' });
      return done(settle({ ...s, aim: { mode: 'dir' }, angle: a.angle }, events));
  }
}

/** Клетка, куда шагнёт герой; null — намерения нет */
export const intentCell = (s: GameState): Cell | null =>
  s.hero.intent === null ? null : neighbor(s.hero.cell, s.hero.intent);

/** Что лежит на клетке намерения — для шапки вопроса (план 2.5.5) */
export function intentPrize(s: GameState): 'key' | 'lost' | 'exit' | null {
  const to = intentCell(s);
  if (to === null) return null;
  if (to === s.hall.exit) return 'exit';
  if (s.keys.some((k) => !k.taken && k.cell === to)) return 'key';
  return !s.lostFound && s.hall.lost.cell === to ? 'lost' : null;
}

export const facingAngle = (d: Dir): number => {
  const v = dirVector(d);
  return Math.atan2(v.y, v.x);
};
