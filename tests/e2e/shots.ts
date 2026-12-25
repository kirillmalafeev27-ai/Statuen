/**
 * Снимки экранов: `npx tsx tests/e2e/shots.ts <папка> <ширина>x<высота>[@dpr] <сцена…>`. Нужен запущенный
 * dev-сервер на порту 5199 (или PORT). Картинки для README — в JPEG:
 *
 *   JPG=1 npx tsx tests/e2e/shots.ts docs/screens 1280x720@1.5 menu halls danger won
 *   JPG=1 LEVEL=6 npx tsx tests/e2e/shots.ts docs/screens 390x844@2 halls play danger
 */
import { chromium, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import {
  aim,
  answer,
  fakeServer,
  openGame,
  roundIsOn,
  showQuestion,
  type FakeServer,
  type OpenOptions,
} from './helpers';
import { bestStage, stage } from './stage';
import { FORMATS, HARD, LISTENING } from './tasks';

const [out = 'shots', size = '390x844', ...names] = process.argv.slice(2);
const [box = '390x844', dpr = '1'] = size.split('@');
const [width, height] = box.split('x').map(Number) as [number, number];
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const rich = {
  levels: {
    1: { stars: 3, bestMs: 74_300 },
    2: { stars: 2, bestMs: 98_100 },
    3: { stars: 1, bestMs: 131_000 },
    4: { stars: 2, bestMs: 118_000 },
  },
  found: ['teddy', 'umbrella', 'glove', 'camera', 'backpack'],
};

const open = async (o: OpenOptions = {}): Promise<{ page: Page; shot: (name: string) => Promise<void> }> => {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: Number(dpr),
    baseURL: `http://localhost:${process.env.PORT ?? 5199}`,
    hasTouch: width < 600,
  });
  const page = await context.newPage();
  const errors = await openGame(page, o);
  return {
    page,
    shot: async (name) => {
      await page.screenshot(
        process.env.JPG
          ? { path: `${out}/${name}-${box}.jpg`, type: 'jpeg', quality: 84 }
          : { path: `${out}/${name}-${box}.png` },
      );
      errors.splice(0).forEach((e) => console.log(`${name}: ${e}`));
    },
  };
};
const click = (page: Page, name: string): Promise<void> => page.getByRole('button', { name }).first().click();

const play = async (page: Page, level: number): Promise<void> => {
  await page.evaluate((id) => void window.__statuen.play(id), level);
  await page.waitForSelector('.intro');
};

/** Игра с сервером, у которого есть ключ; `hold` — задания ещё сочиняются */
const served = async (hold: boolean, o: OpenOptions = {}): Promise<{ page: Page; server: FakeServer }> => {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: Number(dpr),
    baseURL: `http://localhost:${process.env.PORT ?? 5199}`,
    hasTouch: width < 600,
  });
  const page = await context.newPage();
  const server = await fakeServer(page, { ready: true, hold });
  await openGame(page, { served: true, progress: rich, ...o });
  await page.waitForTimeout(900);
  return { page, server };
};
const quiz = {
  level: 'B1',
  lexicalTopic: null,
  grammarTopics: ['Dativ', 'Perfekt', 'Relativsätze'],
  wortstellung: true,
  listening: false,
} as const;

const scenes: Record<string, () => Promise<void>> = {
  async menu() {
    const { page, shot } = await open({ progress: rich });
    await page.waitForTimeout(1500);
    await shot('menu');
  },
  async halls() {
    const { page, shot } = await open({ progress: rich });
    await click(page, 'Залы');
    await page.waitForTimeout(1300);
    await shot('halls');
  },
  async settings() {
    const { page, shot } = await open();
    await click(page, 'Настройки');
    await page.waitForTimeout(900);
    await shot('settings');
  },
  async topics() {
    const { page } = await served(true);
    await page.screenshot({ path: `${out}/menu-ticket-${box}.png` });
    await page.click('.ticket');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/topics-${box}.png` });
  },
  async brew() {
    const { page } = await served(true, { quiz: { ...quiz, grammarTopics: [...quiz.grammarTopics] } });
    await play(page, 4);
    await page.click('.intro');
    await page.waitForSelector('.brew');
    await page.waitForTimeout(1400);
    await page.screenshot({ path: `${out}/brew-${box}.png` });
  },
  async tasks() {
    const { page } = await served(false, { quiz: { ...quiz, grammarTopics: [...quiz.grammarTopics] } });
    await play(page, 4);
    await page.click('.intro');
    await roundIsOn(page);
    await aim(page);
    const wanted = ['dialog', 'wortstellung', 'verbindung', 'luecke'];
    const list = [...FORMATS.filter((q) => wanted.includes(q.id)), HARD[0]!, HARD[2]!, LISTENING];
    for (const q of list) {
      await showQuestion(page, q);
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${out}/task-${q.id}-${box}.png` });
    }
  },
  async error() {
    const { page } = await open({ progress: rich });
    await page.evaluate(() => {
      const gl = document.querySelector('canvas')!.getContext('webgl');
      gl!.getExtension('WEBGL_lose_context')!.loseContext();
    });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/error-${box}.png` });
  },
  async intro() {
    const { page, shot } = await open({ progress: rich });
    await play(page, 4);
    await page.waitForTimeout(1300);
    await shot('intro');
  },
  async play() {
    const { page, shot } = await open({ progress: rich, seed: 5 });
    await play(page, 3);
    await page.click('.intro');
    await roundIsOn(page);
    for (let i = 0; i < 6; i++) {
      if (!(await aim(page))) break;
      await answer(page, true);
    }
    await aim(page);
    await page.waitForTimeout(700);
    await shot('play');
  },
  async pause() {
    const { page, shot } = await open({ progress: rich, seed: 5 });
    await play(page, 3);
    await page.click('.intro');
    await roundIsOn(page);
    await page.keyboard.press('p');
    await page.waitForTimeout(700);
    await shot('pause');
  },
  /** Статуя вплотную, глаза красные, двое других в луче: `LEVEL` и `SEED` выбирают зал */
  async danger() {
    const level = Number(process.env.LEVEL ?? 5);
    const seed = Number(process.env.SEED ?? 11);
    const { page, shot } = await open({ progress: rich, seed });
    await play(page, level);
    await page.click('.intro');
    await roundIsOn(page);
    await stage(page, bestStage(level, seed, width / height >= 1.2));
    await page.waitForTimeout(1100);
    await shot('danger');
  },
  async lesson() {
    const { page, shot } = await open({ fresh: true });
    await play(page, 1);
    await page.click('.intro');
    await page.waitForSelector('.lesson');
    await page.waitForTimeout(900);
    await shot('lesson');
  },
  async won() {
    const { page, shot } = await open({ progress: { levels: {} } });
    await play(page, 1);
    await page.click('.intro');
    await roundIsOn(page);
    // финал длится, пока его не снимут
    await page.evaluate(() => Object.assign(window.__dev.balance.anim, { finaleMs: 6e4, photoWonMs: 6e4 }));
    for (let i = 0; i < 60; i++) {
      if (await page.evaluate(() => window.__statuen.round!.over)) break;
      await aim(page);
      await answer(page, true);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1000);
    await shot('morning');
    await page.mouse.click(20, height - 20);
    await page.waitForSelector('.results', { timeout: 30_000 });
    await page.waitForTimeout(2600);
    await shot('won');
  },
  async lost() {
    const { page, shot } = await open({ progress: rich, seed: 11 });
    await play(page, 5);
    await page.click('.intro');
    await roundIsOn(page);
    for (let i = 0; i < 3; i++) {
      await aim(page);
      await answer(page, true);
    }
    await page.evaluate(() => window.__statuen.round!.patch((s) => ({ ...s, unitSec: 0.5 })));
    await page.waitForFunction(() => window.__statuen.round!.over, null, { timeout: 60_000 });
    await page.waitForTimeout(1300);
    await shot('finale-lost');
    await page.waitForSelector('.results', { timeout: 30_000 });
    await page.waitForTimeout(2600);
    await shot('lost');
  },
};

for (const name of names.length ? names : Object.keys(scenes)) {
  try {
    await scenes[name]!();
    console.log(`ok ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}: ${String(e).slice(0, 600)}`);
  }
}
await browser.close();
