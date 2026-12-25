import { describe, expect, it } from 'vitest';
import { readTap, startsAim, stepRadius, type TapField } from '../src/core/intent';

/** Клетка 44 px: герой посреди поля, одна статуя наискосок, другая через две клетки над ним */
const field: TapField = {
  hero: { x: 4, y: 5 },
  cols: 8,
  rows: 10,
  cellPx: 44,
  statues: [
    { id: 0, at: { x: 5, y: 6 } },
    { id: 1, at: { x: 4, y: 2 } },
    { id: 2, at: { x: 1, y: 5 } },
  ],
};
const tap = (x: number, y: number, f = field) => readTap(f, { x, y });

describe('что значит тап', () => {
  it('по герою — снять намерение', () => {
    expect(tap(4.1, 5.2)).toEqual({ kind: 'self' });
  });

  it('по соседней клетке — шаг, даже если её закрывает чужая голова', () => {
    expect(tap(4, 4)).toEqual({ kind: 'step', dir: 0 });
    expect(tap(5, 5)).toEqual({ kind: 'step', dir: 1 });
    // голова статуи из (5, 6) закрывает правую клетку
    expect(tap(5.1, 5.1)).toEqual({ kind: 'step', dir: 1 });
    expect(tap(4, 6)).toEqual({ kind: 'step', dir: 2 });
    expect(tap(3, 5)).toEqual({ kind: 'step', dir: 3 });
  });

  it('по соседней клетке, где стоит статуя, — захват', () => {
    const f = { ...field, statues: [{ id: 7, at: { x: 5, y: 5 } }] };
    expect(tap(5, 5, f)).toEqual({ kind: 'lock', id: 7 });
  });

  it('по фигуре вместе с головой — захват, в том числе наискосок от героя', () => {
    expect(tap(5, 6)).toEqual({ kind: 'lock', id: 0 });
    expect(tap(4, 2)).toEqual({ kind: 'lock', id: 1 });
    // голова: почти на полторы клетки выше ног
    expect(tap(4, 1.2)).toEqual({ kind: 'lock', id: 1 });
    expect(tap(4, 0.6)).toEqual({ kind: 'aim', angle: expect.any(Number) as number });
  });

  it('внутри круга шага — шаг туда, куда смещение больше; снаружи — луч', () => {
    expect(tap(3.3, 4.2)).toEqual({ kind: 'step', dir: 0 });
    expect(tap(2.7, 4.4)).toEqual({ kind: 'step', dir: 3 });
    const far = tap(7, 5);
    expect(far).toEqual({ kind: 'aim', angle: 0 });
    expect(startsAim(field, { x: 7, y: 5 })).toBe(true);
    expect(startsAim(field, { x: 5, y: 4.4 })).toBe(false);
  });

  it('круг шага не меньше 48 CSS px, какой бы мелкой ни была клетка', () => {
    expect(stepRadius(44)).toBe(1.5);
    expect(stepRadius(28) * 28).toBeCloseTo(48, 5);
  });
});
