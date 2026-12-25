import { describe, expect, it } from 'vitest';
import { balance } from '../src/config/balance';
import { layoutFor, type Rect, type SpanOf } from '../src/shared/layout';
import { scaleFor } from '../src/ui/scale';

const { cols, rows } = balance.hall;
const v = balance.view;
/** то же, что меряет сцена: зал вместе со стенами (`worldSize` в GameScene) */
const span: SpanOf = (wide, compact) => {
  const [c, r] = wide ? [rows, cols] : [cols, rows];
  return {
    w: v.sideCells + c + (wide ? v.doorCells : v.sideCells),
    h: (compact ? v.wallCellsLow : v.wallCells) + 0.14 + r + v.frontCells,
  };
};
const none = { top: 0, right: 0, bottom: 0, left: 0 };
const cellOf = (field: Rect, wide: boolean, compact: boolean): number => {
  const s = span(wide, compact);
  return Math.min(field.w / s.w, field.h / s.h);
};
const apart = (a: Rect, b: Rect): boolean =>
  a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;

const SIZES = [
  ['старый телефон 360×640', 360, 640, 31, 200],
  ['маленький телефон 375×667', 375, 667, 33, 205],
  ['узкий телефон 360×800', 360, 800, 37, 260],
  ['телефон 390×844', 390, 844, 41, 260],
  ['большой телефон 430×932', 430, 932, 46, 260],
  ['планшет 768×1024', 768, 1024, 52, 262],
  ['ноутбук 1280×720', 1280, 720, 60, 340],
  ['монитор 1920×1080', 1920, 1080, 90, 400],
  ['телефон боком 844×390', 844, 390, 36, 330],
] as const;

describe.each(SIZES)('раскладка: %s (план 11.1)', (_, w, h, minCell, minPanel) => {
  const l = layoutFor(w, h, none, span);

  it('портрет или ландшафт — по порогу 1.2', () => {
    expect(l.landscape).toBe(w / h >= 1.2);
    expect(l.wide).toBe(l.landscape);
  });

  it('панели не заходят друг на друга и не вылезают за экран', () => {
    expect(apart(l.hud, l.question)).toBe(true);
    expect(apart(l.hud, l.field)).toBe(true);
    expect(apart(l.field, l.question)).toBe(true);
    for (const r of [l.hud, l.field, l.question]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(w + 0.5);
      expect(r.y + r.h).toBeLessThanOrEqual(h + 0.5);
    }
  });

  it('клетка видна и под пальцем, вопросу хватает места', () => {
    expect(cellOf(l.field, l.wide, l.compact)).toBeGreaterThanOrEqual(minCell);
    expect(l.landscape ? l.question.w : l.question.h).toBeGreaterThanOrEqual(minPanel);
  });
});

describe('вырез и полоса жестов', () => {
  it('ничего не лезет под них', () => {
    const l = layoutFor(390, 844, { top: 47, right: 0, bottom: 34, left: 0 }, span);
    expect(l.hud.y).toBeGreaterThanOrEqual(47);
    expect(l.question.y + l.question.h).toBeLessThanOrEqual(844 - 34);
    const side = layoutFor(844, 390, { top: 0, right: 47, bottom: 21, left: 47 }, span);
    expect(side.field.x).toBeGreaterThanOrEqual(47);
    expect(side.question.x + side.question.w).toBeLessThanOrEqual(844 - 47);
    expect(side.field.y + side.field.h).toBeLessThanOrEqual(390 - 21);
  });
});

describe('раскладка под длинные задания', () => {
  const sizes = [
    ['360×640', 360, 640, 26, 270],
    ['390×664', 390, 664, 28, 280],
    // зал лежит, и клетку чуть теснит ниша с дверью
    ['360×800', 360, 800, 31.8, 340],
    ['390×844', 390, 844, 34.5, 355],
    ['768×1024', 768, 1024, 42, 400],
    ['844×390', 844, 390, 32, 330],
    ['1280×800', 1280, 800, 60, 480],
  ] as const;

  it.each(sizes)('%s: панель крупнее, клетка мельчает в меру', (_, w, h, minCell, minPanel) => {
    const l = layoutFor(w, h, none, span, { task: true });
    expect(cellOf(l.field, l.wide, l.compact)).toBeGreaterThanOrEqual(minCell);
    expect(l.landscape ? l.question.w : l.question.h).toBeGreaterThanOrEqual(minPanel);
    expect(apart(l.field, l.question)).toBe(true);
    expect(apart(l.hud, l.question)).toBe(true);
    expect(l.question.y + l.question.h).toBeLessThanOrEqual(h + 0.5);
  });

  it('зал ложится на бок, только если клетки от этого не мельче', () => {
    for (const [, w, h] of sizes) {
      const free = layoutFor(w, h, none, span, { task: true });
      if (free.landscape) continue;
      const [standing, lying] = [false, true].map((wide) => {
        const l = layoutFor(w, h, none, span, { task: true, wide });
        return cellOf(l.field, l.wide, l.compact);
      }) as [number, number];
      expect(cellOf(free.field, free.wide, free.compact)).toBeCloseTo(Math.max(standing, lying), 0);
      // короткие вопросы — зал стоит всегда
      expect(layoutFor(w, h, none, span).wide).toBe(false);
    }
  });

  it('посреди раунда зал не переворачивается, даже если высота чуть изменилась', () => {
    for (const wide of [true, false])
      expect(layoutFor(390, 720, none, span, { task: true, wide }).wide).toBe(wide);
  });
});

describe('просторный экран: весь интерфейс крупнее', () => {
  it.each([
    [390, 844, 1],
    [844, 390, 1],
    [768, 1024, 1],
    [1280, 720, 1],
    [1024, 1366, 4 / 3],
    [1920, 1080, 1.5],
    [2560, 1440, 2],
    // окно низкое и широкое: увеличивать нечем
    [1920, 640, 1],
  ])('%i×%i — в %f раза', (w, h, k) => {
    expect(scaleFor(w, h)).toBeCloseTo(k, 3);
  });
  it('на 1920×1080 раскладка та же, что на 1280×720', () => {
    const k = scaleFor(1920, 1080);
    expect(layoutFor(1920 / k, 1080 / k, none, span)).toEqual(layoutFor(1280, 720, none, span));
  });
});
