import { expect, test, type Page } from '@playwright/test';
import { aim, answer, openGame, outside, startRound } from './helpers';

/** Самые малые клетка и карточка ответа, CSS px (план 11.1) */
const SIZES = [
  { w: 360, h: 640, cell: 28, bar: 40, touch: true },
  { w: 390, h: 844, cell: 41, bar: 56, touch: true },
  { w: 768, h: 1024, cell: 50, bar: 56, touch: true },
  { w: 1280, h: 720, cell: 60, bar: 56, touch: false },
  { w: 1920, h: 1080, cell: 60, bar: 56, touch: false },
];

for (const { w, h, cell, bar, touch } of SIZES)
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });

    test('экраны и раунд помещаются, карточки — под палец', async ({ page }) => {
      const errors = await openGame(page, {
        level: 2,
        progress: { found: ['umbrella', 'cap'], levels: { 1: { stars: 3, bestMs: 61_000 } } },
      });
      await page.waitForTimeout(900);
      expect(await outside(page, '.menu')).toEqual([]);

      // настройки и залы: всё видно, листается только ряд афиш
      await page.getByRole('button', { name: 'Настройки' }).click();
      await expect(page.locator('.settings')).toBeVisible();
      await page.waitForTimeout(300);
      expect(await outside(page, '.settings')).toEqual([]);
      await page.locator('.settings:not(.is-leaving)').getByRole('button', { name: 'Готово' }).click();

      await startRound(page);
      for (let i = 0; i < 2; i++) {
        await aim(page);
        await answer(page, true);
      }
      await aim(page);
      await page.waitForTimeout(500);
      expect(await outside(page, '.statuen')).toEqual([]);
      const m = await page.evaluate(() => {
        const app = window.__statuen;
        const bars = [...document.querySelectorAll<HTMLElement>('.bar')].filter((b) => !b.hidden);
        const key = document.querySelector('.bar__key')!;
        const c = app.stage!.scene.cellRect(0);
        return {
          cell: Math.min(c.w, c.h),
          bar: Math.min(...bars.map((b) => b.getBoundingClientRect().height)),
          key: getComputedStyle(key).display !== 'none',
          landscape: app.layout.landscape,
        };
      });
      expect(m.cell).toBeGreaterThanOrEqual(cell);
      expect(m.bar).toBeGreaterThanOrEqual(bar);
      expect(m.landscape).toBe(w / h >= 1.2);
      // подсказки клавиш — только там, где есть клавиатура (план 11.2.5)
      expect(m.key).toBe(!touch);
      expect(errors).toEqual([]);
    });
  });

/** Стена с афишами: кто в луче, чьи середины накрыл круг и рисуется ли сцена под стеной */
const wall = (page: Page): Promise<{ lit: string[]; covered: string[]; drawing: boolean }> =>
  page.evaluate(() => {
    const id = (p: Element): string => p.getAttribute('data-hall')!;
    const posters = [...document.querySelectorAll<HTMLElement>('.poster')];
    return {
      lit: posters.filter((p) => p.classList.contains('is-lit')).map(id),
      covered: posters
        .filter((p) => {
          const own = p.querySelector<HTMLElement>('.poster__lit');
          const m = /circle\(([\d.]+)px at (-?[\d.]+)px (-?[\d.]+)px\)/.exec(own?.style.clipPath ?? '');
          if (!m) return false;
          const [r, x, y] = m.slice(1).map(Number) as [number, number, number];
          return Math.hypot(x - p.offsetWidth / 2, y - p.offsetHeight / 2) < r * 0.5;
        })
        .map(id),
      drawing: window.__statuen.stage!.game.loop.running,
    };
  });
const levels = {
  1: { stars: 3, bestMs: 61_000 },
  2: { stars: 1, bestMs: 80_000 },
  3: { stars: 1, bestMs: null },
};

test('афиши: луч ходит за мышью и стрелками, закрытые залы в темноте', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await openGame(page, { progress: { levels } });
  await page.getByRole('button', { name: 'Залы' }).click();
  await page.waitForTimeout(900);
  expect(await outside(page, '.halls')).toEqual([]);
  expect(await wall(page)).toEqual({ lit: ['4'], covered: ['4'], drawing: false });
  await page.locator('.poster').nth(1).hover();
  expect(await wall(page)).toMatchObject({ lit: ['2'], covered: ['2'] });
  await page.keyboard.press('ArrowRight');
  expect(await wall(page)).toMatchObject({ lit: ['3'], covered: ['3'] });
  // дальше четвёртого залы закрыты
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  expect(await wall(page)).toMatchObject({ lit: ['4'], covered: ['4'] });
  await expect(page.locator('.poster:disabled')).toHaveCount(3);
  // назад в меню: сцена снова живая
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu:not(.is-leaving)')).toBeVisible();
  expect(await page.evaluate(() => window.__statuen.stage!.game.loop.running)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('афиши на телефоне', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('круг света стоит, афиши едут сквозь него; тап ведёт в зал', async ({ page }) => {
    const errors = await openGame(page, { progress: { levels } });
    await page.getByRole('button', { name: 'Залы' }).tap();
    await page.waitForTimeout(900);
    expect(await wall(page)).toEqual({ lit: ['4'], covered: ['4'], drawing: false });
    // пролистать на две афиши назад
    await page.locator('.halls__rail').evaluate((rail) => {
      const [a, b] = rail.querySelectorAll<HTMLElement>('.poster');
      rail.scrollBy({ left: 2 * (a!.offsetLeft - b!.offsetLeft) });
    });
    await expect.poll(() => wall(page)).toMatchObject({ lit: ['2'], covered: ['2'] });
    await page.locator('.poster').nth(1).tap();
    await expect(page.locator('.intro')).toContainText('Der Vasensaal', { timeout: 30_000 });
    expect(await page.evaluate(() => window.__statuen.stage!.game.loop.running)).toBe(true);
    expect(errors).toEqual([]);
  });
});
