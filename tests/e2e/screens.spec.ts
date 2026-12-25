import { expect, test } from '@playwright/test';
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
      await page.getByRole('button', { name: 'Готово' }).click();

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
