import { expect, type Page } from '@playwright/test';
import type { DevTools } from '../../src/app/debug';
import type { LessonId } from '../../src/app/progress';
import type { QuizConfig } from '../../src/shared/questions/topics';
import type { Question } from '../../src/shared/questions/types';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Window extends DevTools {}
}

export const ALL_LESSONS: LessonId[] = ['start', 'step', 'yellow', 'both', 'lamp', 'column', 'guard', 'lost'];

export interface OpenOptions {
  level?: number;
  seed?: number;
  /** с чистого листа: ни звёзд, ни пройденных подсказок */
  fresh?: boolean;
  settings?: Record<string, unknown>;
  /** что уже пройдено и найдено */
  progress?: Record<string, unknown>;
  /** что выбрано в «Вопросах»; по умолчанию игрок ещё ничего не решал */
  quiz?: QuizConfig;
  /** сервер вопросов тест уже поставил сам */
  served?: boolean;
}

/** Ошибки страницы собираются с самого начала: в консоли должно быть пусто */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  page.on('console', (m) => {
    // драйвер без видеокарты жалуется на чтение кадра — к игре это не относится
    const noise = /GPU stall|swiftshader|GL Driver Message/i.test(m.text());
    if (m.type() === 'error' || (m.type() === 'warning' && !noise)) errors.push(m.text());
  });
  return errors;
}

/** Блок заданий, как его отдаёт сервер: темы и номера видны в тексте */
let made = 0;
const block = (body: { grammarTopic?: string | null }, audio: boolean): unknown[] =>
  Array.from({ length: 10 }, () => {
    const n = ++made;
    return audio
      ? {
          text: 'Прослушай немецкое предложение и выбери точный русский перевод.',
          display: 'Немецкая фраза звучит вслух.',
          audioText: `Das Museum Nummer ${n} schließt heute später.`,
          options: ['позже', 'раньше', 'завтра', 'вчера'].map((w) => `Музей ${n} сегодня закроется ${w}.`),
          correct: 0,
        }
      : {
          format: 'luecke',
          text: 'Выбери правильный вариант.',
          display: `${body.grammarTopic} ${n}: Der Wächter ___ um acht Uhr das Licht an.`,
          options: ['macht', 'macht es', 'machen', 'gemacht'],
          correct: 0,
        };
  });

export interface FakeServer {
  /** что просили у генератора */
  asked: Record<string, unknown>[];
  /** отпустить задержанные ответы */
  release: () => void;
}
/**
 * Сервер вопросов понарошку: настоящий зависел бы от ключа в окружении. `ready` — есть ли ключ,
 * `hold` — задания «сочиняются», пока их не отпустят, `voice` — запись фразы для аудирования.
 */
export async function fakeServer(
  page: Page,
  o: { ready?: boolean; hold?: boolean; voice?: Buffer; missing?: boolean } = {},
): Promise<FakeServer> {
  const asked: Record<string, unknown>[] = [];
  let release: () => void = () => undefined;
  const gate = o.hold ? new Promise<void>((r) => (release = r)) : Promise.resolve();
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (o.missing) return route.fulfill({ status: 404, body: '' });
    if (url.endsWith('/status'))
      return route.fulfill({ json: { ok: true, generationConfigured: o.ready ?? false } });
    if (url.endsWith('/tts'))
      return o.voice
        ? route.fulfill({ contentType: 'audio/wav', body: o.voice })
        : route.fulfill({ status: 503, json: { error: 'нет ключа' } });
    const body = route.request().postDataJSON() as { grammarTopic?: string | null };
    asked.push(body);
    await gate;
    // страница могла уже закрыться
    await route
      .fulfill(
        o.ready
          ? { json: { questions: block(body, url.includes('audio')) } }
          : { status: 503, json: { error: 'нет ключа' } },
      )
      .catch(() => undefined);
  });
  return { asked, release: () => release() };
}

/** Открыть игру и дождаться меню. Без `fakeServer` генерации «нет»: вопросы — встроенные */
export async function openGame(page: Page, o: OpenOptions = {}): Promise<string[]> {
  const errors = watchErrors(page);
  if (!o.served) await fakeServer(page);
  await page.addInitScript(
    ([fresh, lessons, settings, quiz, progress]) => {
      if (localStorage.getItem('test:seeded')) return;
      localStorage.setItem('test:seeded', '1');
      if (!fresh)
        localStorage.setItem(
          'statues:progress',
          JSON.stringify({
            levels: { 1: { stars: 1, bestMs: null } },
            streak: 0,
            bestStreak: 0,
            found: [],
            lessons,
            ...progress,
          }),
        );
      if (settings) localStorage.setItem('statues:settings', JSON.stringify(settings));
      if (quiz) localStorage.setItem('statues:quiz', JSON.stringify({ chosen: true, config: quiz }));
    },
    [o.fresh ?? false, ALL_LESSONS, o.settings ?? null, o.quiz ?? null, o.progress ?? {}] as const,
  );
  await page.goto(`/?seed=${o.seed ?? 3}&level=${o.level ?? 1}`);
  await page.waitForSelector('.menu .btn--big', { timeout: 60_000 });
  await expect(page.locator('.loading')).toHaveCount(0);
  return errors;
}

/** Нажать «Играть», пропустить титр и дождаться первого вопроса */
export async function startRound(page: Page): Promise<void> {
  await page.click('.menu .btn--big');
  await page.waitForSelector('.intro');
  await page.click('.intro');
  await roundIsOn(page);
}

export const roundIsOn = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => {
    const app = window.__statuen;
    return app.mode === 'play' && !!app.panel.current && !document.querySelector('.intro');
  });

export interface Snapshot {
  mode: string;
  time: number;
  paused: boolean;
  cell: number;
  intent: number | null;
  ready: boolean;
  aim: string;
  angle: number;
  lamp: number;
  statues: string;
  keys: number;
  steps: number;
  correct: number;
  wrong: number;
  question: string | null;
}

export const snapshot = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => {
    const { round, mode, panel } = window.__statuen;
    const s = round!.state;
    return {
      mode,
      time: s.time,
      paused: s.paused,
      cell: s.hero.cell,
      intent: s.hero.intent,
      ready: s.hero.ready,
      aim: JSON.stringify(s.aim),
      angle: s.angle,
      lamp: s.lamp,
      statues: JSON.stringify(s.statues.map((st) => [st.cell, st.asleep])),
      keys: s.keys.filter((k) => k.taken).length,
      steps: s.stats.steps,
      correct: s.stats.correct,
      wrong: s.stats.wrong,
      question: panel.current?.id ?? null,
    };
  });

/** Точка на экране: середина клетки или место в долях от неё */
export async function pointOf(
  page: Page,
  cell: number,
  shift: { x: number; y: number } = { x: 0, y: 0 },
): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([c, dx, dy]) => {
      const r = window.__statuen.stage!.scene.cellRect(c);
      const { root } = window.__statuen;
      const o = root.getBoundingClientRect();
      // на просторном экране раскладка растянута
      const k = o.width / root.offsetWidth;
      return { x: o.x + (r.x + r.w * (0.5 + dx)) * k, y: o.y + (r.y + r.h * (0.5 + dy)) * k };
    },
    [cell, shift.x, shift.y] as const,
  );
}

/** Клик по середине клетки поля — как пальцем */
export async function tapCell(page: Page, cell: number): Promise<void> {
  const p = await pointOf(page, cell);
  await page.mouse.click(p.x, p.y);
}

/** Дождаться живого вопроса и нажать верный или неверный вариант */
export async function answer(page: Page, right: boolean): Promise<void> {
  await page.waitForFunction(() => {
    const { panel, round } = window.__statuen;
    return panel.current && !panel.isAnswered && !round?.state.hero.ready;
  });
  // свежий вопрос защищён от двойного тапа
  await page.waitForTimeout(160);
  const i = await page.evaluate((ok) => {
    const q = window.__statuen.panel.current!;
    return ok ? q.correctIndex : (q.correctIndex + 1) % q.options.length;
  }, right);
  await page.locator('.bar').nth(i).click();
}

/** Остановить статуй и фонарь: ходы проверяются спокойно, без гонки с часами */
export const haltClocks = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const { balance } = window.__dev;
    Object.assign(balance, { maxFrameMs: 0 });
  });

/** Что сделал бы внимательный игрок */
export const planOf = (
  page: Page,
): Promise<{ dir: number | null; cell: number | null; aim: number; path: number[] }> =>
  page.evaluate(() => {
    const s = window.__statuen.round!.state;
    const { dir, aim, path } = window.__dev.plan(s);
    const { cell } = s.hero;
    const d = [-8, 1, 8, -1];
    return { dir, cell: dir === null ? null : cell + d[dir]!, aim, path };
  });

/** Ход внимательного игрока: луч и клетка выбираются касаниями. false — ходить некуда */
export async function aim(page: Page): Promise<boolean> {
  const plan = await planOf(page);
  if (plan.cell === null) return false;
  await tapCell(page, plan.cell);
  await page.evaluate((a) => window.__statuen.round!.act({ type: 'AIM_DIR', angle: a }), plan.aim);
  return true;
}

/**
 * Последний шаг раунда: ключи и пропажа собраны, сторож стоит перед дверью. Числа в итогах — как у
 * обычного раунда, а ждать его целиком не нужно.
 */
export const nearExit = (page: Page, extra: { blinks?: number; steps?: number } = {}): Promise<void> =>
  page.evaluate((o) => {
    const round = window.__statuen.round!;
    round.patch((s) => ({
      ...s,
      hero: { ...s.hero, cell: s.hall.exit + 8, intent: null, ready: false, facing: 0 },
      keys: s.keys.map((k) => ({ ...k, taken: true })),
      lostFound: true,
      stats: {
        ...s.stats,
        steps: o.steps ?? 26,
        correct: o.steps ?? 26,
        wrong: 2,
        blinks: o.blinks ?? 0,
        closest: 2,
        answerMs: [2400, 3100, 2900],
        exhibits: [0, 1],
      },
    }));
    round.act({ type: 'SET_INTENT', dir: 0 });
  }, extra);

/** Показать свой вопрос вместо очередного */
export const showQuestion = (page: Page, q: Question): Promise<void> =>
  page.evaluate((x) => window.__statuen.panel.show(x), q);

/** Что вылезло за свою карточку: текст меряется настоящими строками, а не рамкой элемента */
export const spills = (page: Page, least = 12): Promise<string[]> =>
  page.evaluate((min) => {
    const out: string[] = [];
    const { current } = window.__statuen.panel;
    const check = (text: Element, box: Element, name: string): void => {
      const range = document.createRange();
      range.selectNodeContents(text);
      const b = box.getBoundingClientRect();
      for (const r of range.getClientRects())
        if (
          r.width > 0 &&
          (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 2 || r.bottom > b.bottom + 2)
        )
          out.push(
            `${name}: «${text.textContent}» ${Math.round(r.left)}…${Math.round(r.right)} из ${Math.round(b.left)}…${Math.round(b.right)}, ${Math.round(r.top)}…${Math.round(r.bottom)} из ${Math.round(b.top)}…${Math.round(b.bottom)}`,
          );
      const size = parseFloat(getComputedStyle(text).fontSize);
      if (size < min) out.push(`${name}: буквы ${size}px у «${text.textContent}»`);
    };
    const prompt = document.querySelector('.question__prompt')!;
    // материал, который листается, вылезает по праву
    const long = document.querySelector('.question__sheet.is-long');
    if (!long && !(prompt as HTMLElement).hidden)
      check(prompt, document.querySelector('.question__sign')!, 'задание');
    document.querySelectorAll<HTMLElement>('.bar').forEach((bar, i) => {
      if (bar.hidden || i >= (current?.options.length ?? 4)) return;
      check(bar.querySelector('.bar__text')!, bar.querySelector('.cut__face')!, `вариант ${i + 1}`);
    });
    return out;
  }, least);

/** Кнопки, которые вылезли за экран */
export const outside = (page: Page, scope: string): Promise<string[]> =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(`${s} button`)]
        .filter((b) => (b as HTMLElement).offsetParent !== null)
        .flatMap((b) => {
          const r = b.getBoundingClientRect();
          const ok = r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
          return ok || r.width === 0 ? [] : [`${b.className} ${JSON.stringify(r)}`];
        }),
    scope,
  );

/** Бесконечные анимации интерфейса: пульсация и покачивание */
export const pulses = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
      .map((a) => {
        const e = a.effect as KeyframeEffect | null;
        return `${(a as CSSAnimation).animationName ?? 'animate()'} на ${e?.target?.className}${e?.pseudoElement ?? ''}`;
      }),
  );

/** Бумага, вырезанная не под нынешний размер своего элемента */
export const misfits = (page: Page, root: string): Promise<string[]> =>
  page.evaluate((selector) => {
    const box = document.querySelector<HTMLElement>(selector)!;
    const dpr = Math.min(devicePixelRatio, 2);
    return [box, ...box.querySelectorAll<HTMLElement>('.has-paper')].flatMap((n) => {
      const paper = n.querySelector<HTMLCanvasElement>(':scope > canvas.paper');
      const [w, h] = [n.offsetWidth, n.offsetHeight];
      if (!paper || w < 2 || h < 2) return [];
      const want = `${Math.ceil((w + 28) * dpr)}×${Math.ceil((h + 28) * dpr)}`;
      const have = `${paper.width}×${paper.height}`;
      return want === have ? [] : [`${n.className}: бумага ${have}, а нужно ${want}`];
    });
  }, root);

/** Слова задания и вариантов, разорванные переносом посреди себя (мягкий перенос — не разрыв) */
export const torn = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const out: string[] = [];
    for (const box of document.querySelectorAll('.question__prompt, .bar:not([hidden]) .bar__text')) {
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode())
        for (const { 0: word, index } of n.textContent!.matchAll(/[\p{L}]{2,}/gu)) {
          const range = document.createRange();
          range.setStart(n, index);
          range.setEnd(n, index + word.length);
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) out.push(word);
        }
    }
    return out;
  });

/**
 * Какие варианты касаются края карточки. Край вырезан неровно, поэтому берётся с самого холста: светлая
 * бумага внутри контура. Верх букв с выносом и низ «g» у Rubik — 0,19 и 0,04 кегля от краёв строки.
 */
export const crowded = (page: Page, least = 1): Promise<string[]> =>
  page.evaluate(async (min) => {
    const bars = [...document.querySelectorAll<HTMLElement>('.bar:not([hidden])')];
    const paper = (bar: HTMLElement): HTMLCanvasElement => bar.querySelector('.cut__face > canvas.paper')!;
    const root = document.querySelector<HTMLElement>('.statuen')!;
    const k = root.getBoundingClientRect().width / root.offsetWidth;
    // бумага перерезается к следующему кадру
    const stale = (bar: HTMLElement): boolean => {
      const { width } = paper(bar);
      const { width: shown } = paper(bar).getBoundingClientRect();
      const face = bar.querySelector<HTMLElement>('.cut__face')!;
      return Math.abs(paper(bar).height - ((face.offsetHeight + 28) * k * width) / shown) > 2;
    };
    for (let i = 0; i < 40 && bars.some(stale); i++) await new Promise((r) => setTimeout(r, 25));
    return bars.flatMap((bar) => {
      const text = bar.querySelector<HTMLElement>('.bar__text')!;
      const size = parseFloat(getComputedStyle(text).fontSize) * k;
      const range = document.createRange();
      range.selectNodeContents(text);
      const rects = [...range.getClientRects()].filter((r) => r.width > 1);
      const canvas = paper(bar);
      const box = canvas.getBoundingClientRect();
      const px = canvas.width / box.width;
      // читается копия: частое чтение самого холста игры браузер отмечает в консоли
      const copy = new OffscreenCanvas(canvas.width, canvas.height);
      const ctx = copy.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(canvas, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const light = (x: number, y: number): boolean => {
        const o = (Math.round((y - box.top) * px) * canvas.width + Math.round((x - box.left) * px)) * 4;
        return data[o + 3]! > 200 && data[o]! + data[o + 1]! + data[o + 2]! > 420;
      };
      /** сколько от точки до края бумаги по вертикали: вверх (−1) или вниз (1) */
      const room = (x: number, from: number, dir: 1 | -1): number => {
        const mid = (box.top + box.bottom) / 2;
        let edge = dir < 0 ? box.top : box.bottom - 1;
        while ((edge - mid) * dir > 0 && !light(x, edge)) edge -= dir / px;
        return (edge - from) * dir;
      };
      const gap = (r: DOMRect, dir: 1 | -1): number => {
        const from = dir < 0 ? r.top + 0.19 * size : r.bottom - 0.04 * size;
        let near = Infinity;
        for (let x = r.left; x < r.right; x += 3) near = Math.min(near, room(x, from, dir));
        return near;
      };
      const first = rects.reduce((a, r) => (r.top < a.top ? r : a));
      const last = rects.reduce((a, r) => (r.bottom > a.bottom ? r : a));
      const [up, down] = [gap(first, -1), gap(last, 1)];
      return Math.min(up, down) < min
        ? [`«${text.textContent}»: сверху ${up.toFixed(1)}, снизу ${down.toFixed(1)}`]
        : [];
    });
  }, least);

/** Что побывало в задании: после верного ответа оно видно всего долю секунды */
export async function watchSign(page: Page): Promise<() => Promise<{ text: string; filled: string[] }[]>> {
  await page.evaluate(() => {
    const prompt = document.querySelector<HTMLElement>('.question__prompt')!;
    const seen = ((window as unknown as { seen: unknown[] }).seen = [] as unknown[]);
    new MutationObserver(() => {
      const filled = [...prompt.querySelectorAll('.gap--filled')].map((g) => g.textContent);
      if (!prompt.hidden && prompt.textContent) seen.push({ text: prompt.textContent, filled });
    }).observe(prompt, { attributes: true, childList: true, characterData: true, subtree: true });
  });
  return () => page.evaluate(() => (window as unknown as { seen: never[] }).seen);
}

/** Довести раунд до касания, не дожидаясь статуй по-настоящему: они ходят в двадцать раз чаще */
export const hurry = (page: Page, unitSec = 0.25): Promise<void> =>
  page.evaluate((u) => window.__statuen.round!.patch((s) => ({ ...s, unitSec: u })), unitSec);
