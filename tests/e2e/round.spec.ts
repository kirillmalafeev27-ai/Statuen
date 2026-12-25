import { expect, test } from '@playwright/test';
import { aim, answer, nearExit, openGame, snapshot, startRound } from './helpers';

test('пройти вестибюль: ключи, выход, утро, итоги', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await openGame(page, { level: 1 });
  await startRound(page);

  // один раз ошибиться: сторож стоит, верный вариант подсвечен, вопрос сменяется сам
  await aim(page);
  const before = await snapshot(page);
  await answer(page, false);
  await expect(page.locator('.bar--bad')).toHaveCount(1);
  await expect(page.locator('.bar--good')).toHaveCount(1);
  await expect(page.locator('.question__oops')).toBeVisible();
  expect(await snapshot(page)).toMatchObject({ cell: before.cell, wrong: 1, steps: 0 });
  // выбранная клетка после ошибки остаётся (план 2.2.6)
  expect((await snapshot(page)).intent).toBe(before.intent);

  let turns = 0;
  while (!(await page.evaluate(() => window.__statuen.round!.over))) {
    await aim(page);
    const was = await snapshot(page);
    await answer(page, true);
    const now = await snapshot(page);
    expect(now.correct).toBe(was.correct + 1);
    if (was.intent !== null) expect(now.steps).toBe(was.steps + 1);
    expect(++turns).toBeLessThan(60);
  }
  await expect(page.locator('.results')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.results')).toContainText('Смена окончена!');
  await expect(page.locator('.results')).toContainText('Die Eingangshalle');
  await expect(page.locator('.photo__shot img')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Дальше' })).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('statues:progress')!));
  expect(saved.levels['1'].stars).toBeGreaterThanOrEqual(1);
  expect(saved.levels['1'].bestMs).toBeGreaterThan(0);
  const pace = await page.evaluate(() => JSON.parse(localStorage.getItem('series:pace')!));
  expect(pace.marks.filter((m: boolean) => !m)).toHaveLength(1);

  // «Дальше» — сразу в следующий зал
  await page.getByRole('button', { name: 'Дальше' }).click();
  await expect(page.locator('.intro')).toContainText('Der Vasensaal', { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('финал пропустили касанием: снимок всё равно утренний, а итоги на низком экране не листаются', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await openGame(page, { level: 1 });
  await startRound(page);
  await nearExit(page);
  await answer(page, true);
  await page.waitForTimeout(300);
  await page.mouse.click(30, 330);
  await expect(page.locator('.photo__shot img')).toBeVisible();
  const light = await page.locator('.photo__shot img').evaluate((img: HTMLImageElement) => {
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 20 });
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 32, 20);
    const { data } = ctx.getImageData(0, 0, 32, 20);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i]! + data[i + 1]! + data[i + 2]!;
    return sum / (32 * 20 * 3 * 255);
  });
  // ночью зал темнее 0.2
  expect(light).toBeGreaterThan(0.4);
  const over = await page.locator('.results').evaluate((n) => n.scrollHeight - n.clientHeight);
  expect(over).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('статуя дошла: сторож каменеет, итоги называют её по-немецки, «Ещё раз» начинает сначала', async ({
  page,
}) => {
  const errors = await openGame(page, { level: 2, seed: 4 });
  await startRound(page);
  await aim(page);
  await answer(page, true);
  // часы раунда бегут быстрее: ждать настоящую статую полминуты незачем
  await page.evaluate(() => window.__statuen.round!.patch((s) => ({ ...s, unitSec: 0.25 })));
  await expect(page.locator('.results')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.results')).toContainText('Новый экспонат музея');
  const caught = await page.evaluate(() => window.__statuen.round!.state.caught);
  expect(caught).not.toBeNull();
  await expect(page.locator('.photo__caption')).toContainText(/Поймал[аи]?:\s*(der|die|das) /);
  await expect(page.getByRole('button', { name: 'Дальше' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Ещё раз' }).click();
  await page.waitForSelector('.intro');
  expect(await snapshot(page)).toMatchObject({ steps: 0, correct: 0, time: 0, keys: 0 });
  expect(errors).toEqual([]);
});

test('ключ с узором будит хранителя с тем же узором, а дверь открывают все ключи', async ({ page }) => {
  const errors = await openGame(page, { level: 3, seed: 5 });
  await startRound(page);
  const twins = await page.evaluate(() => {
    const { keys, statues } = window.__statuen.round!.state.hall;
    return keys.map((k) => [k.pattern, k.guard === null ? null : statues[k.guard]!.pattern]);
  });
  const paired = twins.filter(([, guard]) => guard !== null);
  expect(paired.length).toBeGreaterThan(0);
  for (const [key, guard] of paired) expect(key).toBe(guard);

  // встать на ключ с хранителем: спящий просыпается через единицу времени и сходит с постамента
  const woke = await page.evaluate(async () => {
    const round = window.__statuen.round!;
    const i = round.state.keys.findIndex((k) => k.guard !== null);
    const { guard, cell } = round.state.keys[i]!;
    const near = [cell - 8, cell + 8, cell - 1, cell + 1].find(
      (c) =>
        c >= 0 &&
        c < 80 &&
        Math.abs((c % 8) - (cell % 8)) <= 1 &&
        !round.state.hall.columns.includes(c) &&
        !round.state.hall.showcases.some((s) => s.cell === c) &&
        !round.state.statues.some((s) => s.cell === c),
    )!;
    round.patch((s) => ({ ...s, hero: { ...s.hero, cell: near } }));
    const dir = [near - 8, near + 1, near + 8, near - 1].indexOf(cell) as 0 | 1 | 2 | 3;
    round.act({ type: 'SET_INTENT', dir });
    const asleep = round.state.statues[guard!]!.asleep;
    round.act({ type: 'ANSWER', correct: true, timeMs: 900 });
    const taken = round.state.keys[i]!.taken;
    const still = round.state.statues[guard!]!.asleep;
    round.patch((s) => ({ ...s, unitSec: 0.3 }));
    const from = performance.now();
    while (round.state.statues[guard!]!.asleep && performance.now() - from < 8000)
      await new Promise((r) => setTimeout(r, 50));
    return { asleep, taken, still, awake: !round.state.statues[guard!]!.asleep };
  });
  expect(woke).toEqual({ asleep: true, taken: true, still: true, awake: true });
  expect(errors).toEqual([]);
});
