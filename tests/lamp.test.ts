import { describe, expect, it } from 'vitest';
import { cellAt } from '../src/core/hall';
import { chargeOf, dimming, lampLevel } from '../src/core/lamp';
import { aim, away, run, right, stateOf, types, wrong } from './helpers';

const HALL = `
  .......E
  ........
  ........
  ........
  ....S...
  ........
  ........
  ........
  ........
  H...S...`;

describe('фонарь', () => {
  it('садится за заряд уровня и мигает: шагают только те, кто был в луче, — каждая на одну клетку', () => {
    const s = run(stateOf(HALL, { awake: 2, statueStepA: 100 }), aim(0), 3.99).state;
    expect(s.statues.map((x) => x.lit)).toEqual([false, true]);
    const { state, events } = run(s, 0.02);
    expect(events).toContainEqual({ type: 'BLINK', ids: [1] });
    expect(state.statues[0]!.cell).toBe(cellAt(4, 4));
    expect(state.statues[1]!.cell).toBe(cellAt(3, 9));
    expect(state.stats.blinks).toBe(1);
    // сразу после мигания фонарь снова полный
    expect(state.lamp).toBeCloseTo(3.99, 2);
  });

  it('мигание обнуляет счётчик шагнувшей и не трогает тех, кто в темноте', () => {
    let s = run(stateOf(HALL, { awake: 2, statueStepA: 5 }), away, 2).state;
    s = run(s, aim(0), 2.01).state;
    expect(s.stats.blinks).toBe(1);
    expect(s.statues[1]!.clock).toBe(0);
    expect(s.statues[0]!.clock).toBeCloseTo(4.01, 3);
  });

  it('мигание вплотную — касание', () => {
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
      HS......`),
      aim(0),
      3.9,
    ).state;
    expect(s.status).toBe('play');
    expect(s.rim).toBe('danger');
    expect(run(s, 0.2).state.caught).toEqual({ id: 0, cause: 'blink' });
  });

  it('верный ответ подкручивает в момент клика, даже если шагать некуда; неверный — нет', () => {
    const s = run(stateOf(HALL), aim(0), 3).state;
    expect(chargeOf(s)).toBeCloseTo(0.25, 5);
    const bad = run(s, wrong);
    expect(chargeOf(bad.state)).toBeCloseTo(0.25, 5);
    expect(types(bad.events)).toEqual(['ANSWERED']);
    const good = run(s, right);
    expect(chargeOf(good.state)).toBe(1);
    expect(good.state.hero.ready).toBe(true);
    expect(types(good.events)).toContain('CHARGED');
  });

  it('говорит о своём состоянии по границам из плана 8.4', () => {
    expect([1, 0.61, 0.59, 0.31, 0.29, 0].map(lampLevel)).toEqual([
      'full',
      'full',
      'dim',
      'dim',
      'low',
      'low',
    ]);
    expect(dimming(1)).toBe(0);
    expect(dimming(0.6)).toBeCloseTo(0, 5);
    expect(dimming(0.3)).toBeCloseTo(0.25, 5);
    expect(dimming(0)).toBeCloseTo(0.4, 5);
    const { events } = run(stateOf(HALL), aim(0), 1.7, 1.2);
    expect(events.filter((e) => e.type === 'LAMP').map((e) => e.type === 'LAMP' && e.level)).toEqual([
      'dim',
      'low',
    ]);
  });
});
