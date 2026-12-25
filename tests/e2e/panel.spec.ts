import { expect, test } from '@playwright/test';
import bank from '../../src/shared/questions/bank.de.json' with { type: 'json' };
import type { Question } from '../../src/shared/questions/types';
import { openGame, showQuestion, spills, startRound } from './helpers';

const LONG = 'Donaudampfschifffahrtsgesellschaftskapitän';
const make = (id: string, prompt: string, options: string[]): Question => ({
  id,
  prompt,
  promptLang: 'de',
  options,
  optionsLang: 'de',
  correctIndex: 0,
});
/** вопросы, на которых вёрстка обычно ломается */
const hard = [
  make('two', 'die Taschenlampe', ['фонарик', 'фуражка']),
  make('three', '___ Tisch', ['der', 'die', 'das']),
  make('four', 'du ___ (schlafen)', ['schläfst', 'schlafst', 'schläft', 'schlafen']),
  make('long-prompt', `der ___ (${LONG})`, ['der', 'die', 'das']),
  make('long-options', 'капитан', [
    `der ${LONG}`,
    'die Geschwindigkeitsbegrenzung',
    'das Bundesverfassungsgericht',
    'die Straßenbahnhaltestelle',
  ]),
  make('long-both', `Wie heißt der ${LONG}, der gestern Nacht im Museum ___ (sehen) wurde?`, [
    'gesehen',
    'die Geschwindigkeitsbegrenzung',
  ]),
];

for (const [w, h] of [
  [360, 640],
  [390, 844],
  [844, 390],
  [1280, 720],
] as const)
  test(`любой вопрос помещается на карточки, ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await openGame(page);
    await startRound(page);
    const bad: string[] = [];
    for (const q of [...hard, ...(bank as Question[])]) {
      await showQuestion(page, q);
      bad.push(...(await spills(page)).map((s) => `${q.id} ${s}`));
    }
    expect(bad).toEqual([]);

    // язык размечен, длинное слово переносится, капса нет
    await showQuestion(page, hard[4]!);
    const bar = page.locator('.bar__text').first();
    await expect(bar).toHaveAttribute('lang', 'de');
    expect(await bar.evaluate((n) => getComputedStyle(n).textTransform)).toBe('none');
    await expect(page.getByRole('button', { name: `Вариант 1: der ${LONG}` })).toBeVisible();
    await expect(page.locator('.question__board')).toHaveAttribute('role', 'group');
    await page.screenshot({ path: `tests/e2e/.shots/long-${w}x${h}.png` });
    expect(errors).toEqual([]);
  });

/** Контраст по WCAG между двумя цветами `rgb(…)` */
const contrast = (a: string, b: string): number => {
  const lum = (c: string): number => {
    const [r, g, bl] = c.match(/[\d.]+/g)!.map((v) => {
      const u = Number(v) / 255;
      return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

test('слова в панели читаются: контраст не ниже AA во всех состояниях', async ({ page }) => {
  await openGame(page);
  await startRound(page);
  await showQuestion(page, hard[2]!);
  // цвет букв — из стиля, цвет бумаги — самый частый на настоящем кадре вокруг букв
  const measure = async (list: Record<string, string>): Promise<Record<string, number>> => {
    const png = (await page.screenshot({ scale: 'css' })).toString('base64');
    const found = await page.evaluate(
      async ([data, wanted]) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [image.width, image.height];
        const ctx = c.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        return Object.entries(wanted).map(([what, selector]) => {
          const node = document.querySelector(selector)!;
          const r = node.getBoundingClientRect();
          const { data: px } = ctx.getImageData(r.x, r.y, Math.max(1, r.width), Math.max(1, r.height));
          const seen = new Map<string, number>();
          for (let i = 0; i < px.length; i += 4) {
            const key = `rgb(${px[i]! & 0xf8},${px[i + 1]! & 0xf8},${px[i + 2]! & 0xf8})`;
            seen.set(key, (seen.get(key) ?? 0) + 1);
          }
          return [what, getComputedStyle(node).color, [...seen].sort((a, b) => b[1] - a[1])[0]![0]] as const;
        });
      },
      [png, list] as const,
    );
    return Object.fromEntries(found.map(([what, ink, paper]) => [what, contrast(ink, paper)]));
  };
  await page.waitForTimeout(500);
  const calm = await measure({
    шапка: '.question__does',
    задание: '.question__prompt',
    вариант: '.bar__text',
  });
  // после ошибки вопрос висит секунду — на время снимка часы игры стоят
  const wrong = await page.evaluate(() => {
    Object.assign(window.__dev.balance.question, { wrongFeedbackMs: 8000 });
    return (window.__statuen.panel.current!.correctIndex + 1) % 4;
  });
  await page.locator('.bar').nth(wrong).click();
  await page.waitForTimeout(500);
  const all = {
    ...calm,
    ...(await measure({ верный: '.bar--good .bar__text', неверный: '.bar--bad .bar__text' })),
  };
  for (const [what, ratio] of Object.entries(all)) expect(ratio, what).toBeGreaterThanOrEqual(4.5);
});
