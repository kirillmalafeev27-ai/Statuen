import { expect, test, type Page } from '@playwright/test';
import { aim, answer, hurry, openGame, snapshot, startRound } from './helpers';

declare global {
  interface Window {
    /** созданные игрой AudioContext */
    contexts: AudioContext[];
    /** что сыграл микшер, без шума зала */
    played: string[];
    /** чем отозвался телефон */
    buzzed: number[];
  }
}

const countContexts = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    const Real = window.AudioContext;
    window.contexts = [];
    window.AudioContext = class extends Real {
      constructor(o?: AudioContextOptions) {
        super(o);
        window.contexts.push(this);
      }
    };
    window.buzzed = [];
    navigator.vibrate = (p) => (window.buzzed.push(Number(p)), true);
  });

/** Запоминать имена звуков; как они звучат, проверяет tests/audio.test.ts */
const listen = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const { mixer } = window.__statuen.sound;
    const play = mixer.play.bind(mixer);
    window.played = [];
    mixer.play = (name, o) => {
      if (o?.bus !== 'ambient') window.played.push(name);
      return play(name, o);
    };
  });
const heard = (page: Page): Promise<string[]> => page.evaluate(() => window.played);

test('до первого жеста тихо, потом у каждого события свой звук', async ({ page }) => {
  await countContexts(page);
  const errors = await openGame(page, { level: 2, seed: 4 });
  expect(await page.evaluate(() => window.contexts.length)).toBe(0);
  await startRound(page);
  expect(await page.evaluate(() => window.contexts.map((c) => c.state))).toEqual(['running']);

  await listen(page);
  await aim(page);
  expect(await heard(page)).toContain('tick');
  await answer(page, true);
  await expect.poll(() => heard(page)).toContain('step');
  expect(await heard(page)).toContain('right');
  await answer(page, false);
  expect(await heard(page)).toContain('wrong');

  // статуи крадутся: скрежет, шаг, два удара сердца, частое сердце, вибрация и каменная волна
  await page.evaluate(() => window.__statuen.round!.act({ type: 'AIM_DIR', angle: Math.PI / 2 }));
  await hurry(page, 0.6);
  await expect(page.locator('.results')).toBeVisible({ timeout: 45_000 });
  const all = await heard(page);
  for (const name of ['stone', 'heart', 'heartFast', 'petrify'])
    expect(
      all.some((n) => n.startsWith(name)),
      `${name} среди ${[...new Set(all)].join(', ')}`,
    ).toBe(true);
  expect(await page.evaluate(() => window.buzzed)).toContain(40);
  expect(errors).toEqual([]);
});

for (const [name, block] of [
  [
    'звука в браузере нет совсем',
    () => {
      Object.assign(window, { AudioContext: undefined, webkitAudioContext: undefined });
    },
  ],
  [
    'браузер не даёт включить звук',
    () => {
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        override get state(): AudioContextState {
          return 'suspended';
        }
        override resume(): Promise<void> {
          return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
        }
      };
    },
  ],
] as const)
  test(`${name}: игра идёт молча и без ошибок`, async ({ page }) => {
    await page.addInitScript(block);
    const errors = await openGame(page);
    await startRound(page);
    await aim(page);
    await answer(page, true);
    await expect.poll(async () => (await snapshot(page)).steps).toBe(1);
    expect(await page.evaluate(() => window.__statuen.sound.mixer.live)).toBe(false);
    expect(errors).toEqual([]);
  });
