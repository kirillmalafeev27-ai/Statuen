import { expect, test } from '@playwright/test';
import type { HallTools } from '../../src/app/hall';
import { aim, answer, openGame, startRound, watchErrors } from './helpers';

declare global {
  interface Window {
    __hall: HallTools;
  }
}

/** Самые малые контрасты из плана 8.5.2 */
const LEAST = {
  statueToFloor: 4,
  statueToColumn: 2.5,
  beamToFloor: 6,
  inkToBeam: 4.5,
  eyesCalm: 4.5,
  eyesWarn: 4.5,
  eyesDanger: 4.5,
  keyToFloor: 5,
  lostToFloor: 5,
} as const;

/** Телефон и ноутбук — вестибюль; остальные залы — по одному разу: у каждого свой сумрак и свой пол */
const VIEWS = [
  ['foyer', 'телефон', { width: 390, height: 700 }, 2],
  ['foyer', 'ноутбук', { width: 1280, height: 720 }, 1],
  ...(['vases', 'knights', 'masks', 'stars', 'throne', 'depot'] as const).map(
    (hall) => [hall, 'окно', { width: 960, height: 640 }, 1] as const,
  ),
] as const;

for (const [hall, name, viewport, deviceScaleFactor] of VIEWS)
  test.describe(`${hall}, ${name}`, () => {
    test.use({ viewport, deviceScaleFactor });
    test('контрасты по настоящему кадру, картинка согласна с правилами', async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(`/?scene=hall&hall=${hall}`);
      await expect(page).toHaveTitle(/^ready/, { timeout: 60_000 });

      // светлые на картинке — ровно те, кто в луче по правилам
      const { drawn, rules } = await page.evaluate(() => window.__hall.agreement());
      expect(drawn).toEqual(rules);
      expect(drawn).toEqual([0, 1]);

      const contrasts = await page.evaluate(() => window.__hall.contrasts());
      for (const [what, least] of Object.entries(LEAST))
        expect(contrasts[what as keyof typeof LEAST], what).toBeGreaterThanOrEqual(least);
      expect(errors).toEqual([]);
    });
  });

test('статуя в луче за две секунды не меняет ни одного пикселя', async ({ page }) => {
  await page.goto('/?scene=hall&live=1');
  await expect(page).toHaveTitle(/^ready/, { timeout: 60_000 });
  expect(await page.evaluate(() => window.__hall.stillness(2000))).toBe(0);
});

test('в игре светлая картинка всегда у тех, кто в луче', async ({ page }) => {
  const errors = await openGame(page, { level: 3, seed: 5 });
  await startRound(page);
  for (let i = 0; i < 8; i++) {
    if (!(await aim(page))) break;
    await answer(page, true);
    const wrong = await page.evaluate(() => {
      const { stage, round } = window.__statuen;
      if (round!.over) return [];
      return stage!.scene.drawn.statues.filter((d) => {
        const s = round!.state.statues[d.id]!;
        return d.lit !== s.lit || d.cell !== s.cell;
      });
    });
    expect(wrong).toEqual([]);
  }
  expect(errors).toEqual([]);
});
