import { expect, test, type Page } from '@playwright/test';
import type { QuizConfig } from '../../src/shared/questions/topics';
import {
  aim,
  answer,
  crowded,
  fakeServer,
  haltClocks,
  misfits,
  openGame,
  outside,
  pulses,
  roundIsOn,
  showQuestion,
  snapshot,
  spills,
  torn,
  watchSign,
} from './helpers';
import { FORMATS, HARD, LIVE } from './tasks';

const B1: QuizConfig = {
  level: 'B1',
  lexicalTopic: null,
  grammarTopics: ['Dativ', 'Perfekt'],
  wortstellung: false,
  listening: false,
};
const kinds = (page: Page): Promise<string> =>
  page.evaluate(() => (window.__statuen.panel.current?.instruction ? 'task' : 'bank'));

/** «Играть» и титр — без ожидания первого вопроса */
async function enter(page: Page): Promise<void> {
  await page.click('.menu .btn--big');
  await page.waitForSelector('.intro');
  await expect.poll(() => misfits(page, '.question')).toEqual([]);
  await page.click('.intro');
}

/** Полсекунды тона: «запись» фразы */
function tone(): Buffer {
  const rate = 8000;
  const n = rate / 2;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 3) * 6000), 44 + i * 2);
  return b;
}

test('первое «Играть» предлагает темы: они висят картинами и доходят до вопросов', async ({ page }) => {
  const server = await fakeServer(page, { ready: true });
  const errors = await openGame(page, { served: true });
  await expect(page.locator('.menu:not(.is-leaving) .ticket')).toContainText('Встроенный набор');

  await page.click('.menu .btn--big');
  const screen = page.getByRole('dialog', { name: 'Вопросы' });
  await expect(screen).toBeVisible();
  const go = page.getByRole('button', { name: 'В музей!' });
  await expect(go).toBeDisabled();
  await expect(page.locator('.gallery__spare')).toBeVisible();

  await page.getByRole('radio', { name: /^B1/ }).click();
  await page.getByRole('button', { name: 'Perfekt', exact: true }).click();
  await page.getByRole('button', { name: 'Падежи, артикли, местоимения' }).click();
  await page.getByRole('button', { name: 'Dativ', exact: true }).click();
  await expect(page.locator('.canvas__label')).toHaveText(['Perfekt', 'Dativ']);
  await expect(page.locator('.gallery__spare')).toBeHidden();
  // порядок слов открылся вместе с грамматикой, аудирование — само по себе
  await page.getByRole('radiogroup', { name: 'Порядок слов' }).getByRole('radio', { name: 'Да' }).click();
  await page.getByRole('radiogroup', { name: 'Аудирование' }).getByRole('radio', { name: 'Да' }).click();
  await expect(page.locator('.canvas')).toHaveCount(4);
  // тап по картине снимает тему
  await page.getByRole('button', { name: 'Снять: Аудирование' }).click();
  await expect(page.locator('.canvas')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Perfekt', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await go.click();
  await page.waitForSelector('.intro');
  await page.click('.intro');
  await roundIsOn(page);
  expect(await kinds(page)).toBe('task');
  await expect(page.locator('.question__how')).toHaveText('Выбери правильный вариант.');
  await expect(page.locator('.question__prompt .gap')).toBeVisible();
  expect(server.asked.map((b) => [b.level, b.grammarTopic, b.isWortstellung])).toEqual([
    ['B1', 'Perfekt', false],
    ['B1', 'Dativ', false],
    ['B1', 'Perfekt', true],
  ]);
  // ответ встаёт в пропуск, и сторож шагает, как всегда
  await aim(page);
  const shown = await watchSign(page);
  await answer(page, true);
  await expect.poll(shown).toContainEqual(expect.objectContaining({ filled: ['macht'] }));
  await expect.poll(async () => (await snapshot(page)).steps).toBe(1);

  // выбор запомнился: в меню — билет с темами
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'В меню' }).click();
  await expect(page.locator('.menu:not(.is-leaving) .ticket')).toContainText('B1 · Perfekt, Dativ', {
    timeout: 30_000,
  });
  await page.reload();
  await expect(page.locator('.menu:not(.is-leaving) .ticket')).toContainText('B1 · Perfekt, Dativ', {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test('с клавиатуры и без лишнего движения: темы выбраны, стена стоит, фокус не теряется', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const server = await fakeServer(page, { ready: true, hold: true });
  const errors = await openGame(page, { served: true });
  await page.keyboard.press('Tab');
  await page.locator('.menu:not(.is-leaving) .ticket').focus();
  await page.keyboard.press('Enter');
  // «Готово» ещё недоступна, поэтому фокус получает сам экран: его название прочтут вслух
  await expect(page.getByRole('dialog', { name: 'Вопросы' })).toBeFocused();
  await page.getByRole('button', { name: 'Падежи, артикли, местоимения' }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Artikel', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.canvas__label')).toHaveText(['Artikel']);
  expect(await pulses(page)).toEqual([]);
  await page.getByRole('button', { name: 'Готово' }).focus();
  await page.keyboard.press('Enter');

  const play = page.getByRole('button', { name: 'Играть' });
  await expect(play).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.intro');
  await page.keyboard.press('Enter');
  await expect(page.locator('.brew .canvas__label')).toHaveText(['Artikel']);
  expect(await pulses(page)).toEqual([]);
  await expect(page.locator('.brew')).toBeFocused();
  // дождаться заданий можно и не сидя здесь: Esc возвращает в меню
  await page.keyboard.press('Escape');
  await expect(play).toBeFocused({ timeout: 30_000 });
  server.release();
  expect(errors).toEqual([]);
});

test('ключа на сервере нет: играем сразу, а экран тем честно об этом говорит', async ({ page }) => {
  await fakeServer(page, { ready: false });
  const errors = await openGame(page, { served: true });
  await page.click('.ticket');
  await expect(page.locator('.topics__note')).toContainText('не задан ключ');
  await page.keyboard.press('Escape');
  await expect(page.locator('.topics__card')).toBeHidden();
  await enter(page);
  await roundIsOn(page);
  expect(await kinds(page)).toBe('bank');
  expect(errors).toEqual([]);
});

test('простой хостинг без API: билета в меню нет, игра идёт на встроенных вопросах', async ({ page }) => {
  await fakeServer(page, { missing: true });
  const errors = await openGame(page, { served: true, quiz: B1 });
  await expect(page.locator('.menu:not(.is-leaving) .ticket')).toHaveCount(0);
  await expect(page.locator('.menu__share')).toBeHidden();
  await enter(page);
  await roundIsOn(page);
  expect(await kinds(page)).toBe('bank');
  // о ненайденном адресе браузер пишет сам
  expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
});

test('пока задания сочиняются, время стоит; надоело ждать — есть встроенные', async ({ page }) => {
  const server = await fakeServer(page, { ready: true, hold: true });
  const errors = await openGame(page, { served: true, quiz: B1 });
  await enter(page);
  await expect(page.locator('.brew__title')).toHaveText('Готовлю вопросы…');
  await expect(page.locator('.brew .canvas__label')).toHaveText(['Dativ', 'Perfekt']);
  const still = (): Promise<[string, number]> =>
    page.evaluate(() => [window.__statuen.mode, window.__statuen.round!.state.time]);
  expect(await still()).toEqual(['intro', 0]);
  await page.waitForTimeout(700);
  expect(await still()).toEqual(['intro', 0]);
  await page.getByRole('button', { name: 'Встроенные вопросы' }).click();
  await roundIsOn(page);
  expect(await kinds(page)).toBe('bank');
  // задания подоспели посреди раунда — он всё равно доиграет на одном виде вопросов
  server.release();
  await aim(page);
  await answer(page, true);
  await expect.poll(async () => (await snapshot(page)).steps).toBe(1);
  await page.waitForFunction(() => window.__statuen.panel.current && !window.__statuen.panel.isAnswered);
  expect(await kinds(page)).toBe('bank');
  expect(errors).toEqual([]);
});

test('задания пришли — ожидание само кончается, и раунд пошёл', async ({ page }) => {
  const server = await fakeServer(page, { ready: true, hold: true });
  const errors = await openGame(page, { served: true, quiz: B1 });
  await enter(page);
  await expect(page.locator('.brew')).toBeVisible();
  server.release();
  await roundIsOn(page);
  await expect(page.locator('.brew')).toHaveCount(0);
  expect(await kinds(page)).toBe('task');
  // единица времени — по меркам заданий, а не слов
  expect(await page.evaluate(() => window.__statuen.round!.state.unitSec)).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});

test('аудирование: фраза звучит, а текстом видна только после ответа', async ({ page }) => {
  await fakeServer(page, { ready: true, voice: tone() });
  const quiz = { ...B1, grammarTopics: [], listening: true };
  const errors = await openGame(page, { served: true, quiz });
  await page.evaluate(() => {
    const { mixer } = window.__statuen.sound;
    const say = mixer.say.bind(mixer);
    const heard = ((window as unknown as { heard: number[] }).heard = [] as number[]);
    mixer.say = (buffer, end) => (heard.push(buffer.duration), say(buffer, end));
  });
  const heard = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { heard: number[] }).heard.length);
  await enter(page);
  await roundIsOn(page);
  await expect.poll(heard).toBe(1);
  await expect(page.locator('.question__prompt')).toBeHidden();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Слушать' }).click();
  await expect.poll(heard).toBe(2);
  await page.keyboard.press('l');
  await expect.poll(heard).toBe(3);
  await aim(page);
  const shown = await watchSign(page);
  await answer(page, true);
  const phrase = /^Das Museum Nummer \d+ schließt heute später\.$/;
  await expect.poll(shown).toContainEqual({ text: expect.stringMatching(phrase), filled: [] });
  expect(errors).toEqual([]);
});

test('без звука аудирование становится чтением', async ({ page }) => {
  await fakeServer(page, { ready: true });
  const quiz = { ...B1, grammarTopics: [], listening: true };
  const errors = await openGame(page, { served: true, quiz, settings: { muted: true } });
  await enter(page);
  await roundIsOn(page);
  await expect(page.locator('.question__prompt')).toHaveText(/^Das Museum Nummer \d+/);
  await expect(page.locator('.question__how')).toHaveText('Прочитай предложение и выбери точный перевод.');
  await expect(page.getByRole('button', { name: 'Слушать' })).toBeHidden();
  expect(errors).toEqual([]);
});

test('страница в Claude: задания сочиняет он сам, и только когда попросили', async ({ page }) => {
  const calls: string[] = [];
  await page.exposeFunction('sampled', (prompt: string) => {
    calls.push(prompt);
    const tasks = Array.from({ length: 10 }, (_, i) => {
      const day = i + 1;
      return `${day}. Format: satzvarianten
Anweisung: Выбери грамматически правильный вариант.
Aufgabe: Situation ${day}: Das Museum öffnet um sechs. (vorhaben – früh aufstehen)
A) Er hat vor, am ${day}. Mai früh aufzustehen.
B) Er hat vor, am ${day}. Mai früh zu aufstehen.
C) Er hat vor, am ${day}. Mai früh aufstehen zu.
D) Er hat vor, am ${day}. Mai früh aufstehen.`;
    });
    const keys = tasks.map((_, i) => `${i + 1}: A = Er hat vor, am ${i + 1}. Mai früh aufzustehen.`);
    return `AUFGABEN\n${tasks.join('\n\n')}\n\nLÖSUNGEN\n${keys.join('\n')}`;
  });
  await page.addInitScript(() => {
    const w = window as unknown as { claude: unknown; sampled: (p: string) => Promise<string> };
    w.claude = {
      use: (name: string) =>
        Promise.resolve(
          name === 'sample' ? async (p: string) => ({ text: await w.sampled(p), truncated: false }) : null,
        ),
    };
  });
  const errors = await openGame(page, { quiz: { ...B1, grammarTopics: ['Infinitiv mit zu'] } });
  await expect(page.locator('.menu:not(.is-leaving) .ticket')).toContainText('Infinitiv mit zu');
  await page.waitForTimeout(500);
  expect(calls).toHaveLength(0);
  await page.click('.ticket');
  await expect(page.locator('.topics__note')).toContainText('Задания сочинит Claude');
  await page.keyboard.press('Escape');
  await enter(page);
  await roundIsOn(page);
  expect(calls.length).toBeGreaterThan(0);
  expect(calls[0]).toContain('Infinitiv mit zu');
  await expect(page.locator('.question__prompt')).toContainText('Das Museum öffnet um sechs');
  expect(errors).toEqual([]);
});

const SIZES = [
  [360, 640],
  [390, 844],
  [844, 390],
  [1280, 800],
] as const;

for (const [w, h] of [...SIZES, [667, 375] as const])
  test(`меню с билетом и экран тем помещаются, бумага — по мерке, ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await fakeServer(page, { ready: true });
    const errors = await openGame(page, { served: true });
    await page.waitForTimeout(900);
    // на странице Claude в ряду есть ещё одна кнопка: место должно хватить и ей
    await page.evaluate(() => document.querySelector('.menu__share')!.removeAttribute('hidden'));
    await expect(page.locator('.menu__share')).toBeVisible();
    expect(await outside(page, '.menu')).toEqual([]);
    await page.click('.menu .btn--big');
    await page.waitForFunction(() => {
      const root = document.querySelector<HTMLElement>('.topics');
      return root && root.style.visibility !== 'hidden';
    });
    /** Что вылезло из карточки */
    const spilt = (): Promise<string[]> =>
      page.evaluate(() => {
        const out: string[] = [];
        const card = document.querySelector<HTMLElement>('.topics__card')!;
        const { left, right, top, bottom } = card.getBoundingClientRect();
        if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) out.push('афиша за экраном');
        // листать можно папки и стену, остальное видно целиком
        for (const n of card.querySelectorAll<HTMLElement>(
          '.topics__head, .gallery, .topics__level, .topics__foot, .topics__foot .btn, .topics__note',
        )) {
          const r = n.getBoundingClientRect();
          if (r.width === 0) continue;
          if (r.left < left + 4 || r.right > right - 4 || r.top < top + 4 || r.bottom > bottom - 4)
            out.push(`${n.className}: вылез за афишу`);
        }
        // слова на кнопке меряются сами по себе
        for (const n of card.querySelectorAll<HTMLElement>('.topics__foot .btn .cut__face > span')) {
          const r = n.getBoundingClientRect();
          const b = n.closest('.btn')!.getBoundingClientRect();
          if (r.width === 0) continue;
          if (r.left < b.left + 4 || r.right > b.right - 4)
            out.push(`«${n.textContent}» не помещается на кнопку`);
        }
        return out;
      });
    const wrong = async (): Promise<string[]> => [
      ...(await spilt()),
      ...(await misfits(page, '.topics__card')),
    ];
    await expect.poll(wrong, { timeout: 8000 }).toEqual([]);
    // подпись появилась при открытом экране — бумага перерезана
    await page.evaluate(() => {
      const note = document.querySelector<HTMLElement>('.topics__note')!;
      note.textContent = 'Подпись, которая пришла позже и заняла две строки: бумаге пора сменить размер.';
      note.hidden = false;
    });
    await expect.poll(wrong, { timeout: 8000 }).toEqual([]);
    expect(errors).toEqual([]);
  });

/** Окна телефонов, у которых часть высоты заняли панели браузера, и сколько заданий там приходится листать */
const TIGHT = [
  [390, 664, 0],
  [667, 375, 1],
  [375, 553, 3],
] as const;

for (const [w, h, mayScroll] of [...SIZES.map(([w, h]) => [w, h, 0] as const), ...TIGHT])
  test(`задания помещаются на карточки, и живые тоже, ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await fakeServer(page, { ready: true });
    const errors = await openGame(page, { served: true, quiz: B1 });
    await enter(page);
    await roundIsOn(page);
    await haltClocks(page);
    const bad: string[] = [];
    const long: string[] = [];
    for (const q of [...FORMATS, ...HARD, ...LIVE]) {
      await showQuestion(page, q);
      for (const s of [...(await spills(page, 11)), ...(await crowded(page))]) bad.push(`${q.id} ${s}`);
      // сорок букв подряд целиком не встанут и на телефон боком
      for (const word of await torn(page)) if (word.length < 40) bad.push(`${q.id}: разорвано «${word}»`);
      const { bar, sheet, line } = await page.evaluate(() => {
        const of = (s: string): Element => document.querySelector(s)!;
        return {
          bar: of('.bar:not([hidden])').getBoundingClientRect().height,
          sheet: of('.question__sheet').clientHeight,
          line: parseFloat(getComputedStyle(of('.question__prompt')).lineHeight),
        };
      });
      if (bar < 33.5) bad.push(`${q.id}: карточка ${bar}`);
      // самое длинное на самом тесном листается, но две строки видно и так
      if (await page.locator('.question__sheet.is-long').count()) {
        long.push(q.id);
        if (sheet < line * 2) bad.push(`${q.id}: видно ${sheet} px задания, строка — ${line}`);
      }
    }
    expect(long.length, `листать: ${long.join(', ')}`).toBeLessThanOrEqual(mayScroll);
    expect(bad).toEqual([]);
    await showQuestion(
      page,
      FORMATS.find((q) => q.format === 'dialog')!,
    );
    await expect.poll(() => misfits(page, '.question')).toEqual([]);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `tests/e2e/.shots/task-${w}x${h}.png` });
    // ответ встал в пропуск, а реплики остались каждая на своей строке. Клетка не выбрана — вопрос не уйдёт
    const lines = page.locator('.question__prompt.is-lines .question__line');
    await expect(lines).toHaveCount(2);
    await answer(page, true);
    await expect(page.locator('.question__prompt .gap--filled')).toHaveText('musst');
    await expect(lines).toHaveCount(2);
    expect(await spills(page, 11)).toEqual([]);
    await page.screenshot({ path: `tests/e2e/.shots/task-done-${w}x${h}.png` });
    expect(errors).toEqual([]);
  });
