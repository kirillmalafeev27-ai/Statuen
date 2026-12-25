import { balance } from '../src/config/balance';
import type { LevelConfig } from '../src/config/levels';
import { LateTable, answerSec } from '../src/core/answers';
import { botAim, botPlan, type BotKind } from '../src/core/bots';
import type { GameEvent, TouchCause } from '../src/core/events';
import { generateLevel } from '../src/core/levelGen';
import { mulberry32 } from '../src/core/rng';
import { starsOf } from '../src/core/rules';
import { createState, isOver, reduce, type Action, type GameState } from '../src/core/state';

export interface SimOptions {
  /** доля верных ответов */
  p: number;
  medianSec: number;
  seed?: number;
  /** разброс времени ответа; без него — как у вопросов банка */
  sigma?: number;
  /** сколько висит показ ошибки, с */
  wrongSec?: number;
  /** запас темпа: во сколько раз раунд медленнее настоящей медианы */
  allowance?: number;
}

export interface SimReport {
  win: number;
  two: number;
  three: number;
  causes: Record<TouchCause, number>;
  steps: number;
  blinks: number;
  /** доля времени, когда в луче все бодрствующие статуи */
  allLit: number;
  seconds: number;
}

const tables = new Map<string, LateTable>();
function tableFor(o: SimOptions, unitSec: number): LateTable {
  const key = [o.p, o.medianSec, o.sigma, o.wrongSec, unitSec].join('|');
  let t = tables.get(key);
  if (!t) tables.set(key, (t = new LateTable({ ...o }, unitSec)));
  return t;
}

export interface RunResult {
  state: GameState;
  allLitA: number;
}

/** Один раунд ботом на настоящем движке правил */
export function runOnce(cfg: LevelConfig, bot: BotKind, opt: SimOptions, seed: number): RunResult {
  const rng = mulberry32(seed ^ 0x1234567);
  const { medianSec, p, allowance = 1, wrongSec = balance.sim.wrongSec } = opt;
  let state = createState(cfg, generateLevel(cfg, seed), { tMedSec: medianSec * allowance, accuracy: p });
  const table = tableFor(opt, state.unitSec);
  const { replanSec, glanceSec, swapSec } = balance.sim;

  let now = 0;
  let allLitA = 0;
  let glanceAt = Infinity;
  let replanAt = 0;
  /** бот придерживает верный ответ: шагать пока опаснее, чем стоять */
  let holding: number | null = null;

  const act = (a: Action): readonly GameEvent[] => {
    const before = state;
    const r = reduce(state, a);
    state = r.state;
    for (const e of r.events) {
      if (e.type === 'STEPPED') aim();
      else if ((e.type === 'DANGER' || e.type === 'RIM') && e.level !== 'calm')
        glanceAt = Math.min(glanceAt, now + glanceSec);
      if (e.type === 'STATUE_STEP' || e.type === 'STEPPED' || e.type === 'AWAKE' || e.type === 'WAKING')
        replanAt = now;
    }
    if (a.type === 'TICK' && before.statues.every((st) => st.asleep || st.lit))
      allLitA += state.time - before.time;
    return r.events;
  };
  const aim = (): void => {
    if (!isOver(state)) act({ type: 'AIM_DIR', angle: botAim(state, bot, table) });
  };
  /** Шаг или решение постоять */
  const replan = (): void => {
    replanAt = now + replanSec;
    const { dir } = botPlan(state, bot, table);
    if (holding !== null) {
      if (dir === null) return;
      const timeMs = holding;
      holding = null;
      act({ type: 'SET_INTENT', dir });
      act({ type: 'ANSWER', correct: true, timeMs });
      nextQuestion(swapSec);
      return;
    }
    if (dir === null) act({ type: 'CLEAR_INTENT' });
    else act({ type: 'SET_INTENT', dir });
  };

  let answerAt = 0;
  let answerMs = 0;
  const nextQuestion = (after: number): void => {
    const sec = answerSec(rng, medianSec, opt.sigma);
    answerAt = now + after + sec;
    answerMs = sec * 1000;
  };

  aim();
  nextQuestion(0);
  while (!isOver(state) && now < 3600) {
    if (replanAt <= now) replan();
    if (isOver(state)) break;
    const until = Math.min(holding === null ? answerAt : Infinity, replanAt, glanceAt, now + 0.5);
    const dt = Math.max(0, until - now);
    now = until;
    act({ type: 'TICK', dt: dt * 1000 });
    if (isOver(state)) break;
    if (glanceAt <= now) {
      glanceAt = Infinity;
      aim();
    }
    if (holding === null && answerAt <= now) {
      const correct = rng() < p;
      if (!correct) {
        act({ type: 'ANSWER', correct, timeMs: answerMs });
        nextQuestion(wrongSec + swapSec);
      } else {
        holding = answerMs;
        replan();
      }
    }
  }
  return { state, allLitA };
}

/** Суммы по куску раундов: их складывают из разных процессов */
export interface SimSum {
  runs: number;
  win: number;
  two: number;
  three: number;
  dark: number;
  blink: number;
  steps: number;
  blinks: number;
  allLit: number;
  seconds: number;
}

export function sumRuns(cfg: LevelConfig, bot: BotKind, opt: SimOptions, from: number, to: number): SimSum {
  const sum: SimSum = {
    runs: to - from,
    win: 0,
    two: 0,
    three: 0,
    dark: 0,
    blink: 0,
    steps: 0,
    blinks: 0,
    allLit: 0,
    seconds: 0,
  };
  for (let i = from; i < to; i++) {
    const { state: s, allLitA } = runOnce(cfg, bot, opt, ((opt.seed ?? 1) * 1_000_003 + i * 7919) | 0);
    const stars = starsOf(s);
    if (stars >= 1) sum.win++;
    if (stars >= 2) sum.two++;
    if (stars >= 3) sum.three++;
    if (s.caught) sum[s.caught.cause]++;
    sum.steps += s.stats.steps;
    sum.blinks += s.stats.blinks;
    sum.allLit += allLitA / Math.max(1e-6, s.time);
    sum.seconds += s.time * s.unitSec;
  }
  return sum;
}

export function addSums(a: SimSum, b: SimSum): SimSum {
  const out = { ...a };
  for (const k of Object.keys(b) as (keyof SimSum)[]) out[k] += b[k];
  return out;
}

export function reportOf(s: SimSum): SimReport {
  const n = s.runs;
  return {
    win: s.win / n,
    two: s.two / n,
    three: s.three / n,
    causes: { dark: s.dark / n, blink: s.blink / n },
    steps: s.steps / n,
    blinks: s.blinks / n,
    allLit: s.allLit / n,
    seconds: s.seconds / n,
  };
}

export const runMany = (cfg: LevelConfig, bot: BotKind, opt: SimOptions & { runs: number }): SimReport =>
  reportOf(sumRuns(cfg, bot, opt, 0, opt.runs));

/** Чем задания генератора отличаются от вопросов банка для часов: думают дольше и неровнее */
export const taskSide = (
  medianSec: number,
): Pick<SimOptions, 'medianSec' | 'sigma' | 'wrongSec' | 'allowance'> => ({
  medianSec,
  sigma: balance.sim.sigmaTask,
  wrongSec: balance.question.wrongTaskMs / 1000,
  allowance: balance.paceTask.allowance,
});
