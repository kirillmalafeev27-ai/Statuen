import { describe, expect, it } from 'vitest';
import { balance } from '../src/config/balance';
import { beamPolygon, isLit, type BeamInput } from '../src/core/beam';
import { cellAt, ptOf, type Pt } from '../src/core/hall';
import { mulberry32, randInt } from '../src/core/rng';

const { cols: w, rows: h } = balance.hall;

/** Точка внутри многоугольника: чётность пересечений */
function inside(poly: readonly Pt[], p: Pt): boolean {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
}

const beam = (over: Partial<BeamInput>): BeamInput => ({
  origin: { x: 4, y: 5 },
  dir: 0,
  half: Math.PI / 4,
  range: balance.beam.rangeCells,
  columns: [],
  w,
  h,
  ...over,
});

describe('луч', () => {
  it('на 10 000 случайных залов картинка и логика не расходятся ни разу (план 8.5.1)', () => {
    const rng = mulberry32(2024);
    let checked = 0;
    for (let n = 0; n < 10_000; n++) {
      const origin = { x: randInt(rng, 0, w - 1), y: randInt(rng, 0, h - 1) };
      const taken = new Set([cellAt(origin.x, origin.y)]);
      const columns: Pt[] = [];
      while (columns.length < 6) {
        const c = Math.floor(rng() * w * h);
        if (taken.has(c)) continue;
        taken.add(c);
        columns.push(ptOf(c));
      }
      const b = beam({
        origin,
        columns,
        dir: rng() * Math.PI * 2 - Math.PI,
        half: ((85 + rng() * 15) * Math.PI) / 360,
      });
      const poly = beamPolygon(b);
      for (let c = 0; c < w * h; c++) {
        if (taken.has(c)) continue;
        checked++;
        if (isLit(b, ptOf(c)) !== inside(poly, ptOf(c)))
          throw new Error(`зал ${n}, клетка ${c}: логика ${isLit(b, ptOf(c))}, картинка — наоборот`);
      }
    }
    expect(checked).toBeGreaterThan(700_000);
  });

  it('достаёт на пять клеток, но не дальше', () => {
    const b = beam({ origin: { x: 1, y: 5 } });
    expect(isLit(b, { x: 6, y: 5 })).toBe(true);
    expect(isLit(b, { x: 7, y: 5 })).toBe(false);
  });

  it('шириной с угол уровня', () => {
    const at = (deg: number): Pt => ({
      x: 4 + 3 * Math.cos((deg * Math.PI) / 180),
      y: 5 + 3 * Math.sin((deg * Math.PI) / 180),
    });
    expect(isLit(beam({}), at(44))).toBe(true);
    expect(isLit(beam({}), at(-44))).toBe(true);
    expect(isLit(beam({}), at(46))).toBe(false);
    expect(isLit(beam({}), at(180))).toBe(false);
  });

  it('за колонной — тень, а сама колонна освещена', () => {
    const column = { x: 6, y: 5 };
    const b = beam({ columns: [column] });
    expect(isLit(b, { x: 7, y: 5 })).toBe(false);
    expect(isLit(b, { x: 5, y: 5 })).toBe(true);
    // колонна не загораживает саму себя (план 8.3.3)
    expect(isLit({ ...b, columns: [] }, column)).toBe(true);
  });

  it('клетка героя освещена всегда', () => {
    expect(isLit(beam({ dir: 2 }), { x: 4, y: 5 })).toBe(true);
  });
});
