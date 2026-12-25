import { describe, expect, it } from 'vitest';
import { balance } from '../src/config/balance';
import { LateTable } from '../src/core/answers';
import { byDanger, dangerRatio, levelOf, timeToTouch } from '../src/core/danger';
import { aim, away, run, stateOf } from './helpers';

const HALL = `
  .......E
  ........
  ........
  ........
  ........
  ........
  ........
  ........
  S.......
  H...S..1`;

describe('глаза', () => {
  it('пороги: 0,40 и 0,75', () => {
    expect([0, 0.39, 0.4, 0.75, 0.76, 9].map(levelOf)).toEqual([
      'calm',
      'calm',
      'warn',
      'warn',
      'danger',
      'danger',
    ]);
  });

  it('считают, успеет ли статуя раньше ответа', () => {
    const s = run(stateOf(HALL, { awake: 2 }), away, 1).state;
    // статуя 1 в четырёх шагах: 4 × 3 − 1; ученику с 80 % верных нужно 1 / 0,8 единицы
    expect(timeToTouch(s, 1)).toBeCloseTo(11, 5);
    expect(dangerRatio(s, 1)).toBeCloseTo(1.25 / 11, 5);
    expect(s.statues[1]!.danger).toBe('calm');
    expect(timeToTouch(s, 0)).toBeCloseTo(2, 5);
    expect(s.statues[0]!.danger).toBe('warn');
    expect(run(s, 0.5).state.statues[0]!.danger).toBe('danger');
    expect(byDanger(s)).toEqual([0, 1]);
  });

  it('в луче гаснут, а о том, что опасность миновала, говорит событие', () => {
    const s = run(stateOf(HALL, { awake: 2 }), away, 1.6).state;
    expect(s.statues[0]!.danger).toBe('danger');
    const { state, events } = run(s, aim(-90));
    expect(state.statues[0]!.danger).toBe('calm');
    expect(events).toContainEqual({ type: 'ESCAPED_DANGER', id: 0 });
  });

  it('край луча желтеет и краснеет, когда освещённая статуя вплотную, а фонарь садится', () => {
    const s = run(stateOf(HALL, { awake: 2, statueStepA: 50 }), aim(-90)).state;
    expect(s.rim).toBe('calm');
    expect(run(s, 1).state.rim).toBe('warn');
    expect(run(s, 2.4).state.rim).toBe('danger');
    // отвернулся — край спокоен: вплотную стоит уже не освещённая
    expect(run(s, 2.4, aim(0)).state.rim).toBe('calm');
  });

  it('пороги сходятся с моделью ответа: на жёлтой границе не успевает меньше 10 %, на красной — больше 25 %', () => {
    const red: number[] = [];
    for (const p of [0.65, 0.8, 0.9])
      for (const medianSec of [3, 5, 8]) {
        const unit = medianSec + balance.pace.unitOverheadSec;
        const table = new LateTable({ medianSec, p }, unit, 60_000);
        const at = (r: number): number => table.late(1 / p / r);
        expect(at(balance.danger.warnFrom)).toBeLessThan(0.1);
        red.push(at(balance.danger.dangerFrom));
      }
    expect(red.reduce((a, b) => a + b) / red.length).toBeGreaterThan(0.25);
    expect(Math.min(...red)).toBeGreaterThan(0.23);
    expect(Math.max(...red)).toBeLessThan(0.33);
  });
});
