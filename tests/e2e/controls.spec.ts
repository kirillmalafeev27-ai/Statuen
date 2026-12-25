import { expect, test, type Page } from '@playwright/test';
import {
  ALL_LESSONS,
  aim,
  answer,
  openGame,
  planOf,
  pointOf,
  roundIsOn,
  snapshot,
  startRound,
  tapCell,
} from './helpers';

const right = (page: Page): Promise<number> =>
  page.evaluate(() => window.__statuen.panel.current!.correctIndex);

test('вся игра — с клавиатуры', async ({ page }) => {
  const errors = await openGame(page, { fresh: true });
  await page.keyboard.press('Enter');
  await page.waitForSelector('.intro');
  await page.keyboard.press('Enter');

  // первая подсказка сторожа останавливает раунд
  await page.waitForSelector('.lesson');
  expect((await snapshot(page)).paused).toBe(true);
  await expect(page.locator('.lesson .btn')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.lesson')).toHaveCount(0);
  expect((await snapshot(page)).paused).toBe(false);

  // Tab перебирает статуй, E и Q поворачивают луч
  const aimOf = async (): Promise<{ mode: string; id?: number }> => JSON.parse((await snapshot(page)).aim);
  await page.keyboard.press('Tab');
  // после первого поворота луча — вторая подсказка: куда шагать
  await page.waitForSelector('.lesson');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lesson')).toHaveCount(0);
  // остальные подсказки ждут своего повода — здесь они ни к чему
  await page.evaluate((all) => all.forEach((l) => window.__statuen.progress.learn(l)), ALL_LESSONS);
  const first = await aimOf();
  expect(first.mode).toBe('lock');
  await page.keyboard.press('Tab');
  const second = await aimOf();
  expect(second.mode).toBe('lock');
  expect(second.id).not.toBe(first.id);
  const { angle } = await snapshot(page);
  await page.keyboard.press('e');
  expect((await snapshot(page)).angle - angle).toBeCloseTo(Math.PI / 12, 2);
  expect((await aimOf()).mode).toBe('dir');
  await page.keyboard.press('q');
  expect((await snapshot(page)).angle).toBeCloseTo(angle, 2);

  // стрелка выбирает клетку, пробел отменяет, буквы WASD работают так же
  const plan = await planOf(page);
  const [arrow, letter] = [
    ['ArrowUp', 'w'],
    ['ArrowRight', 'd'],
    ['ArrowDown', 's'],
    ['ArrowLeft', 'a'],
  ][plan.dir!]!;
  await page.keyboard.press(arrow!);
  expect((await snapshot(page)).intent).toBe(plan.dir);
  await page.keyboard.press('Space');
  expect((await snapshot(page)).intent).toBeNull();
  await page.keyboard.press(letter!);
  expect((await snapshot(page)).intent).toBe(plan.dir);

  // цифра отвечает, сторож шагает
  await page.waitForTimeout(150);
  await page.keyboard.press(String((await right(page)) + 1));
  await expect.poll(async () => (await snapshot(page)).steps).toBe(1);

  // P — пауза, Tab ходит по кнопкам, Esc — дальше
  await page.keyboard.press('p');
  await page.waitForSelector('.pause');
  await expect(page.locator('.pause').getByRole('button', { name: 'Дальше' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Заново' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause')).toHaveCount(0);
  expect((await snapshot(page)).paused).toBe(false);
  expect(errors).toEqual([]);
});

test('касания: шаг, захват, луч в точку, протяжка и «стой»', async ({ page }) => {
  const errors = await openGame(page, { level: 1 });
  await startRound(page);
  const state = await snapshot(page);
  const plan = await planOf(page);

  // соседняя клетка — намерение; луч при этом не двигается
  await tapCell(page, plan.cell!);
  expect(await snapshot(page)).toMatchObject({ intent: plan.dir, aim: state.aim });
  // сам сторож — «стой»
  await tapCell(page, state.cell);
  expect((await snapshot(page)).intent).toBeNull();

  // статуя — захват, даже если тапнуть по голове: она выше своей клетки
  const target = await page.evaluate(() => {
    const { statues } = window.__statuen.round!.state;
    const lock = window.__statuen.round!.state.aim;
    const s = statues.find((x) => !x.asleep && !(lock.mode === 'lock' && lock.id === x.id))!;
    return { id: s.id, cell: s.cell };
  });
  const head = await pointOf(page, target.cell, { x: 0, y: -0.7 });
  await page.mouse.click(head.x, head.y);
  expect(JSON.parse((await snapshot(page)).aim)).toEqual({ mode: 'lock', id: target.id });

  // пустой пол далеко от сторожа — луч в эту точку; палец поехал — луч едет следом
  const far = await page.evaluate(() => {
    const { hero, statues, hall } = window.__statuen.round!.state;
    const busy = new Set([
      ...statues.map((s) => s.cell),
      ...statues.map((s) => s.cell - 8),
      ...hall.columns,
      ...hall.showcases.map((s) => s.cell),
    ]);
    const xy = (c: number): [number, number] => [c % 8, Math.floor(c / 8)];
    const [hx, hy] = xy(hero.cell);
    const free = [...Array(80).keys()].filter((c) => {
      const [x, y] = xy(c);
      return (
        !busy.has(c) &&
        Math.hypot(x - hx, y - hy) >= 3 &&
        statues.every((s) => s.asleep || Math.hypot(xy(s.cell)[0] - x, xy(s.cell)[1] - y) > 1.6)
      );
    });
    return { a: free[0]!, b: free[free.length - 1]!, hero: hero.cell };
  });
  const angleTo = (c: number): number =>
    Math.atan2(Math.floor(c / 8) - Math.floor(far.hero / 8), (c % 8) - (far.hero % 8));
  const [a, b] = [await pointOf(page, far.a), await pointOf(page, far.b)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  const near = (x: number, y: number): number => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  expect(near((await snapshot(page)).angle, angleTo(far.a))).toBeLessThan(0.06);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 });
  expect(near((await snapshot(page)).angle, angleTo(far.b))).toBeLessThan(0.06);
  await page.mouse.up();
  await page.mouse.move(a.x, a.y);
  expect(near((await snapshot(page)).angle, angleTo(far.b))).toBeLessThan(0.06);
  // ноги при этом стояли: шаг и свет не зависят друг от друга
  expect(await snapshot(page)).toMatchObject({ cell: state.cell, intent: null });
  expect(errors).toEqual([]);
});

test('двойной тап отвечает один раз, а на паузе вопрос не виден и время стоит', async ({ page }) => {
  const errors = await openGame(page);
  await startRound(page);
  await aim(page);
  await page.waitForTimeout(200);
  const first = await snapshot(page);
  await page
    .locator('.bar')
    .nth(await right(page))
    .dblclick();
  await expect.poll(async () => (await snapshot(page)).question).not.toBe(first.question);
  expect(await snapshot(page)).toMatchObject({ correct: 1, wrong: 0, steps: 1 });

  // окно потеряло фокус — игра сама встаёт на паузу
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForSelector('.pause');
  await expect(page.locator('.question')).toHaveClass(/is-blurred/);
  const text = page.locator('.question__body');
  await expect.poll(() => text.evaluate((n) => getComputedStyle(n).filter)).toContain('blur');
  const paused = await snapshot(page);
  await page.keyboard.press('1');
  await page.keyboard.press('e');
  await page.waitForTimeout(700);
  expect(await snapshot(page)).toEqual(paused);

  await page.locator('.pause').getByRole('button', { name: 'Дальше' }).click();
  await expect.poll(async () => (await snapshot(page)).time).toBeGreaterThan(paused.time);
  expect(errors).toEqual([]);
});

test('верный ответ без клетки: действие ждёт тапа, вторым не накопить', async ({ page }) => {
  await openGame(page);
  await startRound(page);
  await answer(page, true);
  await expect(page.locator('.question__does')).toHaveText('Готов! Покажи, куда шагнуть');
  await expect(page.locator('.question')).toHaveClass(/is-idle/);
  await expect(page.locator('.bar').first()).toBeDisabled();
  const { cell } = await planOf(page);
  await tapCell(page, cell!);
  await expect.poll(async () => (await snapshot(page)).steps).toBe(1);
  await expect(page.locator('.question')).not.toHaveClass(/is-idle/);
  await answer(page, false);
  expect(await snapshot(page)).toMatchObject({ correct: 1, wrong: 1, steps: 1 });
});

test('помощь с лучом: у кого пожелтели глаза, того и поймает', async ({ page }) => {
  const errors = await openGame(page, { level: 2, seed: 4, settings: { assist: true } });
  await startRound(page);
  // отвернуться от всех и подождать
  await page.evaluate(() => {
    const { round } = window.__statuen;
    round!.act({ type: 'AIM_DIR', angle: Math.PI / 2 });
    round!.patch((s) => ({ ...s, unitSec: 0.35 }));
  });
  await page.waitForFunction(() => window.__statuen.round!.state.aim.mode === 'lock', null, {
    timeout: 30_000,
  });
  expect(errors).toEqual([]);
});

test('поворот экрана посреди раунда: зал поворачивается, раунд продолжается', async ({ page }) => {
  const errors = await openGame(page);
  await startRound(page);
  for (let i = 0; i < 2; i++) {
    await aim(page);
    await answer(page, true);
  }
  await aim(page);
  const before = await snapshot(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(
    () => window.__statuen.layout.landscape && !window.__statuen.round!.state.paused,
  );
  await roundIsOn(page);
  const after = await snapshot(page);
  expect(after).toMatchObject({
    cell: before.cell,
    steps: before.steps,
    correct: before.correct,
    intent: before.intent,
    angle: before.angle,
  });

  // те же клетки под пальцем, те же правила
  expect(await aim(page)).toBe(true);
  await answer(page, true);
  await expect.poll(async () => (await snapshot(page)).steps).toBe(before.steps + 1);

  // обратно — на паузе: пауза остаётся, время стоит
  await page.keyboard.press('p');
  await page.waitForSelector('.pause');
  const paused = await snapshot(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !window.__statuen.layout.landscape);
  await expect(page.locator('.pause').getByRole('button', { name: 'Дальше' })).toBeVisible();
  expect(await snapshot(page)).toEqual(paused);
  expect(errors).toEqual([]);
});
