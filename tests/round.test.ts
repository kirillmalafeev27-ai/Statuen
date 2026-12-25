import { describe, expect, it } from 'vitest';
import { cellAt, manhattan } from '../src/core/hall';
import { suggestPath } from '../src/core/path';
import { intentPrize, reduce } from '../src/core/state';
import { generateLevel } from '../src/core/levelGen';
import { levels } from '../src/config/levels';
import { mulberry32 } from '../src/core/rng';
import { createState, isOver, type Action } from '../src/core/state';
import { aim, away, go, lock, right, run, stateOf, types, wrong } from './helpers';

const EMPTY = `
  .......E
  ........
  ........
  ........
  ........
  ........
  ........
  ..#.....
  ..H.o...
  S......1`;

describe('шаг и намерение', () => {
  it('верный ответ — один шаг туда, куда показано; дальше намерение остаётся', () => {
    const s = run(stateOf(EMPTY), go(1), right).state;
    expect(s.hero.cell).toBe(cellAt(3, 8));
    // справа витрина: намерение снялось
    expect(s.hero.intent).toBeNull();
    const up = run(s, go(0), right).state;
    expect(up.hero.cell).toBe(cellAt(3, 7));
    expect(up.hero.intent).toBe(0);
    expect(run(up, right).state.hero.cell).toBe(cellAt(3, 6));
  });

  it('неверный ответ героя не двигает', () => {
    const s = run(stateOf(EMPTY), go(1), wrong).state;
    expect(s.hero.cell).toBe(cellAt(2, 8));
    expect(s.hero.intent).toBe(1);
    expect(s.stats).toMatchObject({ correct: 0, wrong: 1, steps: 0 });
  });

  it('ответ без намерения копится, но не больше одного; намерение исполняет его сразу', () => {
    const s = run(stateOf(EMPTY), right, right, right).state;
    expect(s.hero).toMatchObject({ ready: true, cell: cellAt(2, 8) });
    const { state, events } = run(s, go(1));
    expect(state.hero).toMatchObject({ ready: false, cell: cellAt(3, 8) });
    expect(types(events)).toContain('STEPPED');
    // второй шаг уже ждёт ответа
    expect(run(state, go(0)).state.hero.cell).toBe(cellAt(3, 8));
  });

  it('отказывает со словом почему', () => {
    const s = stateOf(EMPTY);
    expect(run(s, go(0)).events).toEqual([{ type: 'DENIED', reason: 'column', dir: 0 }]);
    const beside = run(s, go(1), right).state;
    expect(run(beside, go(1)).events).toEqual([{ type: 'DENIED', reason: 'showcase', dir: 1 }]);
    const corner = stateOf(`
      .......E
      ........
      ........
      ........
      ........
      ........
      ........
      ........
      ........
      HS.....1`);
    expect(run(corner, go(3)).events).toEqual([{ type: 'DENIED', reason: 'wall', dir: 3 }]);
    expect(run(corner, go(1)).events).toEqual([{ type: 'DENIED', reason: 'statue', dir: 1 }]);
  });

  it('клетку намерения заняла статуя: действие ждёт, намерение снимается (план 2.5.9)', () => {
    const s = run(
      stateOf(`
      .......E
      ........
      ........
      ........
      ........
      ........
      ........
      ........
      ........
      H.S....1`),
      away,
      go(1),
      3.01,
    ).state;
    expect(s.statues[0]!.cell).toBe(cellAt(1, 9));
    const { state } = run(s, right);
    expect(state.hero).toMatchObject({ cell: cellAt(0, 9), ready: true, intent: null });
  });

  it('снимается по просьбе', () => {
    expect(run(stateOf(EMPTY), go(1), { type: 'CLEAR_INTENT' }).state.hero.intent).toBeNull();
  });
});

describe('луч', () => {
  it('в начале держит ближайшую бродячую статую', () => {
    const s = stateOf(EMPTY);
    expect(s.aim).toEqual({ mode: 'lock', id: 0 });
    expect(s.statues[0]!.lit).toBe(true);
  });

  it('захват остаётся на статуе, когда герой шагает; направление — нет', () => {
    const locked = run(stateOf(EMPTY), lock(0), go(1), right).state;
    expect(locked.angle).toBeCloseTo(Math.atan2(1, -3), 5);
    const free = run(stateOf(EMPTY), aim(-45), go(1), right).state;
    expect(free.angle).toBeCloseTo(-Math.PI / 4, 5);
  });

  it('поворачивается бесплатно, а на паузе — никак', () => {
    const s = stateOf(EMPTY);
    const turned = run(s, aim(30)).state;
    expect(turned.time).toBe(s.time);
    expect(turned.lamp).toBe(s.lamp);
    const paused = run(s, { type: 'PAUSE' }).state;
    const { state } = run(paused, aim(30), go(1), right, 10);
    expect(state).toEqual(paused);
    expect(run(state, { type: 'RESUME' }, aim(30)).state.angle).toBeCloseTo(Math.PI / 6, 5);
  });

  it('сообщает, кого поймал и кого отпустил', () => {
    const s = stateOf(EMPTY);
    expect(run(s, aim(0)).events).toContainEqual({ type: 'UNLIT', id: 0 });
    expect(run(s, aim(0), lock(0)).events).toContainEqual({ type: 'LIT', id: 0 });
    // витрина справа попала в луч впервые — и только один раз
    const seen = run(s, aim(0), aim(90), aim(0));
    expect(seen.events.filter((e) => e.type === 'EXHIBIT_LIT')).toEqual([{ type: 'EXHIBIT_LIT', id: 0 }]);
    expect(seen.state.stats.exhibits).toEqual([0]);
  });
});

describe('ключи, пропажа, выход и звёзды', () => {
  const RUN = `
    ........
    ........
    ........
    ........
    ........
    ........
    E.......
    1.......
    L.......
    H.......`;
  const quiet = { awake: 0, lampA: 50 };

  it('дверь закрыта, пока не собраны все ключи', () => {
    const shut = stateOf(
      `
      ........
      ........
      ........
      ........
      ........
      ........
      ........
      ........
      E.......
      H......1`,
      quiet,
    );
    expect(run(shut, go(0)).events).toEqual([{ type: 'DENIED', reason: 'exitLocked', dir: 0 }]);
  });

  it('вышел с пропажей и без миганий — три звезды', () => {
    const { state, events } = run(stateOf(RUN, quiet), go(0), right, right, right);
    expect(types(events).filter((t) => ['LOST_FOUND', 'KEY', 'EXIT_OPEN', 'WON'].includes(t))).toEqual([
      'LOST_FOUND',
      'KEY',
      'EXIT_OPEN',
      'WON',
    ]);
    expect(state.status).toBe('won');
    expect(events.at(-1)).toEqual({ type: 'WON', stars: 3 });
  });

  it('мигание стоит третьей звезды, а без пропажи звезда одна', () => {
    const blinked = run(stateOf(RUN, { awake: 0, lampA: 2 }), go(0), 2.1, right, right, right);
    expect(blinked.events.at(-1)).toEqual({ type: 'WON', stars: 2 });
    const plain = run(stateOf(RUN.replace('L', '.'), quiet), go(0), right, right, right);
    expect(plain.events.at(-1)).toEqual({ type: 'WON', stars: 1 });
  });

  it('шапка знает, что лежит на следующей клетке', () => {
    const s = run(stateOf(RUN, quiet), go(0)).state;
    expect(intentPrize(s)).toBe('lost');
    const next = run(s, right).state;
    expect(intentPrize(next)).toBe('key');
    expect(intentPrize(run(next, right).state)).toBe('exit');
  });

  it('отпечатки ведут к ближайшему ключу, а потом к двери', () => {
    const s = stateOf(RUN, quiet);
    expect(suggestPath(s)).toEqual([cellAt(0, 8), cellAt(0, 7)]);
    expect(suggestPath(run(s, go(0), right, right).state)).toEqual([cellAt(0, 6)]);
  });
});

describe('журнал действий', () => {
  it('одинаковые сид и действия дают одинаковый раунд', () => {
    const play = (): unknown[] => {
      const rng = mulberry32(5);
      const cfg = levels[3]!;
      let s = createState(cfg, generateLevel(cfg, 77), { tMedSec: 5, accuracy: 0.8 });
      const log: unknown[] = [];
      for (let i = 0; i < 400 && !isOver(s); i++) {
        const roll = rng();
        const a: Action =
          roll < 0.6
            ? { type: 'TICK', dt: rng() * 900 }
            : roll < 0.75
              ? { type: 'ANSWER', correct: rng() < 0.8, timeMs: 3000 }
              : roll < 0.9
                ? { type: 'SET_INTENT', dir: Math.floor(rng() * 4) as 0 | 1 | 2 | 3 }
                : { type: 'AIM_LOCK', id: Math.floor(rng() * s.statues.length) };
        const r = reduce(s, a);
        s = r.state;
        log.push(...r.events);
        // что бы ни случилось: статуи не наступают на ключи, на выход и друг на друга
        const cells = s.statues.map((x) => x.cell);
        expect(new Set(cells).size).toBe(cells.length);
        for (const k of s.keys) if (!k.taken) expect(cells).not.toContain(k.cell);
        expect(cells).not.toContain(s.hall.exit);
        expect(s.stats.closest).toBeLessThanOrEqual(
          Math.min(...s.statues.filter((x) => !x.asleep).map((x) => manhattan(x.cell, s.hero.cell))),
        );
      }
      return [...log, s];
    };
    expect(play()).toEqual(play());
  });
});
