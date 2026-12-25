import { expect, test, type Page } from '@playwright/test';
import { aim, answer, hurry, openGame, pulses, startRound } from './helpers';

declare global {
  interface Window {
    /** все положения камеры, какие были */
    cameraAt: Set<string>;
  }
}

const watchCamera = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const cam = window.__statuen.stage!.scene.cameras.main;
    window.cameraAt = new Set();
    const look = (): void => {
      const s = cam.shakeEffect as unknown as { isRunning: boolean; _offsetX: number; _offsetY: number };
      const shaken = s.isRunning ? [s._offsetX, s._offsetY] : [0, 0];
      window.cameraAt.add([cam.scrollX, cam.scrollY, cam.zoom, ...shaken].map((v) => v.toFixed(3)).join(' '));
      requestAnimationFrame(look);
    };
    look();
  });
const positions = (page: Page): Promise<number> => page.evaluate(() => window.cameraAt.size);

for (const calm of [true, false])
  test(
    calm ? '«меньше движения»: камера стоит, ничего не пульсирует' : 'обычно камера вздрагивает',
    async ({ page }) => {
      // режим берётся из системы сам, без похода в настройки
      await page.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' });
      const errors = await openGame(page, { level: 2, seed: 4 });
      await expect(page.locator('.statuen')).toHaveClass(calm ? /is-calm/ : /^statuen(?!.*is-calm)/);
      if (calm) expect(await pulses(page)).toEqual([]);
      await startRound(page);
      await page.waitForTimeout(400);
      await watchCamera(page);
      await aim(page);
      await answer(page, true);
      await page.waitForTimeout(900);
      if (calm) expect(await pulses(page)).toEqual([]);

      await hurry(page);
      await expect(page.locator('.results')).toBeVisible({ timeout: 60_000 });
      if (calm) expect(await positions(page)).toBe(1);
      else expect(await positions(page)).toBeGreaterThan(3);
      if (calm) expect(await pulses(page)).toEqual([]);
      expect(errors).toEqual([]);
    },
  );

test('настройки применяются сразу и переживают перезагрузку', async ({ page }) => {
  const errors = await openGame(page);
  await page.getByRole('button', { name: 'Настройки' }).click();
  const choose = (group: string, name: string): Promise<void> =>
    page.getByRole('radiogroup', { name: group }).getByRole('radio', { name }).click();

  await choose('Меньше движения', 'Да');
  await expect(page.locator('.statuen')).toHaveClass(/is-calm/);
  await choose('Без звука', 'Да');
  await choose('Подсказки на полу', 'Нет');
  await choose('Помощь с лучом', 'Да');
  await choose('Слова-титры', 'Русский');
  await page.getByRole('slider', { name: 'Звуки' }).fill('30');
  const chosen = { calm: true, muted: true, hints: false, assist: true, words: 'ru', effects: 0.3 };
  expect(await page.evaluate(() => window.__statuen.settings.now)).toMatchObject(chosen);
  // переключатель перерисовал экран: прежний ещё уходит, и кнопок на миг две
  await page.locator('.settings:not(.is-leaving)').getByRole('button', { name: 'Готово' }).click();
  await expect(page.locator('.menu:not(.is-leaving)')).toBeVisible();

  await page.reload();
  await page.waitForSelector('.menu .btn--big', { timeout: 60_000 });
  expect(await page.evaluate(() => window.__statuen.settings.now)).toMatchObject(chosen);
  await expect(page.locator('.statuen')).toHaveClass(/is-calm/);
  expect(errors).toEqual([]);
});

test('мигание — тень, а не вспышка: погасло один раз и ненадолго', async ({ page }) => {
  const errors = await openGame(page, { level: 2, seed: 4 });
  await startRound(page);
  await aim(page);
  // яркость фонаря по кадрам, пока он садится до нуля и мигает
  const dips = await page.evaluate(async () => {
    const round = window.__statuen.round!;
    const { beam } = window.__statuen.stage!.scene as unknown as { beam: { power: number } };
    round.patch((s) => ({ ...s, lamp: 0.02 }));
    const dark: number[] = [];
    let was = 1;
    let blinks = 0;
    const from = performance.now();
    while (performance.now() - from < 2600) {
      await new Promise(requestAnimationFrame);
      const lit = beam.power > 0.5 ? 1 : 0;
      if (was && !lit) dark.push(performance.now());
      if (!was && lit) blinks++;
      was = lit;
    }
    return { dark: dark.length, blinks, counted: round.state.stats.blinks };
  });
  expect(dips).toEqual({ dark: 1, blinks: 1, counted: 1 });
  expect(errors).toEqual([]);
});
