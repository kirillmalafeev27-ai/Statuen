import { describe, expect, it } from 'vitest';
import { balance } from '../src/config/balance';
import { levels } from '../src/config/levels';
import { CELLS, around, manhattan, solidMap, yOf, type Hall } from '../src/core/hall';
import { generate, isOpenPlan } from '../src/core/levelGen';
import { distances } from '../src/core/path';

/** Проверка узких мест в лоб: закрыть каждую клетку по очереди и обойти остальное */
function hasNarrowPlace(blocked: Uint8Array): boolean {
  const cells = [...Array(CELLS).keys()].filter((c) => !blocked[c]);
  for (const shut of [-1, ...cells]) {
    const m = blocked.slice();
    if (shut >= 0) m[shut] = 1;
    const from = cells.find((c) => c !== shut)!;
    const d = distances(from, m);
    if (cells.some((c) => c !== shut && d[c]! < 0)) return true;
  }
  return false;
}

function asleepMap(h: Hall): Uint8Array {
  const m = solidMap(h);
  for (const s of h.statues) if (s.pattern) m[s.cell] = 1;
  return m;
}

const G = balance.levelGen;
const SEEDS = 1000;

describe('генератор залов', () => {
  it('быстрая проверка узких мест совпадает с проверкой в лоб', () => {
    let open = 0;
    for (let n = 0; n < 400; n++) {
      const m = new Uint8Array(CELLS);
      for (let i = 0; i < 14; i++) m[(n * 7919 + i * i * 104729 + i * 31) % CELLS] = 1;
      expect(isOpenPlan(m)).toBe(!hasNarrowPlace(m));
      if (isOpenPlan(m)) open++;
    }
    expect(open).toBeGreaterThan(5);
  });

  it.each(levels.map((l) => [l.id, l] as const))('уровень %i: 1000 залов без узких мест', (_, cfg) => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { hall: h } = generate(cfg, seed * 7919);
      const solid = solidMap(h);
      const shut = asleepMap(h);
      // закрытая дверь — тоже препятствие, поэтому проверяем оба зала: с ней и без неё
      expect(isOpenPlan(shut)).toBe(true);
      const doorShut = shut.slice();
      doorShut[h.exit] = 1;
      expect(isOpenPlan(doorShut)).toBe(true);
      if (seed <= 20) expect(hasNarrowPlace(shut)).toBe(false);

      expect(h.columns).toHaveLength(cfg.columns);
      expect(h.showcases).toHaveLength(cfg.showcases);
      expect(h.keys).toHaveLength(cfg.keys);
      expect(h.statues.filter((s) => s.pattern === null)).toHaveLength(cfg.awake);
      expect(h.statues.filter((s) => s.pattern !== null)).toHaveLength(cfg.guards);
      expect(yOf(h.start)).toBe(balance.hall.rows - 1);
      expect(yOf(h.exit)).toBe(0);
      const all = [
        h.start,
        h.exit,
        h.lost.cell,
        ...h.columns,
        ...h.showcases.map((s) => s.cell),
        ...h.keys.map((k) => k.cell),
        ...h.statues.map((s) => s.cell),
      ];
      expect(new Set(all).size).toBe(all.length);

      const fromHero = distances(h.start, solid);
      for (const c of around(h.exit)) if (c >= 0) expect(shut[c]).toBe(0);
      h.keys.forEach((k, i) => {
        expect(fromHero[k.cell]).toBeGreaterThanOrEqual(G.keyStepsFromHero);
        expect(manhattan(k.cell, h.exit)).toBeGreaterThan(1);
        for (const other of h.keys.slice(i + 1))
          expect(manhattan(k.cell, other.cell)).toBeGreaterThanOrEqual(G.keyFromKey);
        if (k.guard === null) return;
        const g = h.statues[k.guard]!;
        // узор на бирке — как на постаменте
        expect(g.pattern).toBe(k.pattern);
        const away = distances(k.cell, solid)[g.cell]!;
        expect(away).toBeGreaterThanOrEqual(G.guardStepsFromKey[0]);
        expect(away).toBeLessThanOrEqual(G.guardStepsFromKey[1]);
      });
      for (const s of h.statues)
        expect(fromHero[s.cell]).toBeGreaterThanOrEqual(
          s.pattern ? G.guardStepsFromHero : G.statueStepsFromHero,
        );
      expect(fromHero[h.lost.cell]).toBeGreaterThanOrEqual(G.lostStepsFromHero);
    }
  });

  it('один сид — один зал', () => {
    const cfg = levels[5]!;
    expect(generate(cfg, 12345)).toEqual(generate(cfg, 12345));
    expect(generate(cfg, 12345).hall).not.toEqual(generate(cfg, 54321).hall);
  });
});
