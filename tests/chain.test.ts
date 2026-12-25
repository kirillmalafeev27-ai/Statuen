import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { FetchLike } from '../server/ai.ts';
import { QuizService, createQuizHandler } from '../server/api.ts';
import { mulberry32 } from '../src/core/rng';
import { AiQuestionProvider } from '../src/shared/questions/AiQuestionProvider';
import { LocalBankProvider } from '../src/shared/questions/LocalBankProvider';
import bank from '../src/shared/questions/bank.de.json';
import { httpApi } from '../src/shared/questions/quizApi';
import type { QuizConfig } from '../src/shared/questions/topics';
import { kindOf, type Question } from '../src/shared/questions/types';

/**
 * Вся дорога задания: темы → сервер игры → модель → разбор и проверка → вопрос. Подставные здесь только
 * модель и голос, а HTTP настоящий в оба конца: адреса, поля и коды ошибок обязаны сойтись.
 */

const SASCHA = 'Wortschatz für Sascha und Präpositionen';
const DATIV: QuizConfig = {
  level: 'A2',
  lexicalTopic: 'Kunst und Museum',
  grammarTopics: ['Dativ'],
  wortstellung: false,
  listening: false,
};

/** Ответ модели, как его просит промпт. Последнее задание — брак: голые артикли вместо именной группы */
const ANSWER = `AUFGABEN
1. Format: luecke
Anweisung: Выбери правильный вариант.
Aufgabe: Nach der Führung dankt die Klasse ___ für die Geschichten.
A) den alten Museumsführer
B) dem alten Museumsführer
C) der alte Museumsführer
D) des alten Museumsführers

2. Format: fehlerkorrektur
Anweisung: В предложении одна ошибка. Выбери исправленный вариант.
Aufgabe: Der Wächter hilft den neuen Besucher an der Garderobe.
A) Der Wächter hilft der neue Besucher an der Garderobe.
B) Der Wächter hilft den neuen Besucher an der Garderobe.
C) Der Wächter hilft dem neuen Besucher an der Garderobe.
D) Der Wächter hilft des neuen Besuchers an der Garderobe.

3. Format: dialog
Anweisung: Прочитай ситуацию и выбери подходящий вариант.
Aufgabe: — Wem gehört dieser alte Schlüssel?
— Ich glaube, er gehört ___ .
A) unserem Wächter
B) unseren Wächter
C) unser Wächter
D) unseres Wächters

4. Format: luecke
Anweisung: Выбери правильный вариант.
Aufgabe: Die Statue gehört ___ Stadt.
A) der
B) die
C) dem
D) den

LÖSUNGEN
1: B = dem alten Museumsführer
2: C = Der Wächter hilft dem neuen Besucher an der Garderobe.
3: A = unserem Wächter
4: A = der`;
const AUDIO = JSON.stringify([
  {
    audioText: 'Der Wächter macht um neun Uhr alle Lampen aus.',
    options: [
      'Сторож в девять часов включает все лампы.',
      'Сторож в девять часов выключает все лампы.',
      'Сторож в девять часов проверяет все лампы.',
      'Сторож в десять часов выключает все лампы.',
    ],
    correct: 1,
  },
]);

const open: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((close) => close()));
});
async function listen(handler: (req: IncomingMessage, res: ServerResponse) => unknown): Promise<string> {
  const server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  open.push(
    () =>
      new Promise((r) => {
        server.close(() => r());
        server.closeAllConnections();
      }),
  );
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

interface Asked {
  path: string;
  key: string | undefined;
  model: string;
  prompt: string;
}

/** Поднять модель, голос и сервер игры и подключить к нему игру */
async function world(o: { env?: Record<string, string>; broken?: boolean } = {}) {
  const asked: Asked[] = [];
  const said: string[] = [];
  const outside = await listen(async (req, res) => {
    let raw = '';
    for await (const part of req) raw += String(part);
    const body = JSON.parse(raw) as { model: string; text: string; messages: { content: string }[] };
    if (req.url?.startsWith('/v1/text-to-speech/')) {
      said.push(body.text);
      res.setHeader('Content-Type', 'audio/mpeg');
      return res.end(Buffer.from([1, 2, 3]));
    }
    const prompt = body.messages.at(-1)!.content;
    asked.push({ path: req.url ?? '', key: req.headers.authorization, model: body.model, prompt });
    if (o.broken) return res.writeHead(500).end('kaputt');
    const content = prompt.includes('listening') ? AUDIO : ANSWER;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }));
  });
  // адрес озвучки в сервере один на всех — уводим к себе только её
  const reroute: FetchLike = (url, init) => fetch(url.replace('https://api.elevenlabs.io', outside), init);
  const service = new QuizService({
    env: o.env ?? {
      AITUNNEL_API_KEY: 'test-key',
      AI_BASE_URL: `${outside}/v1`,
      AI_MODELS: 'first,second',
      ELEVENLABS_API_KEY: 'voice-key',
    },
    fetch: reroute,
    log: { log: () => undefined, warn: () => undefined },
  });
  const handler = createQuizHandler(service);
  const game = await listen((req, res) => handler(req, res));
  const api = httpApi({ baseUrl: `${game}/`, fetch });
  const questions = new AiQuestionProvider({
    api,
    fallback: new LocalBankProvider(bank as Question[], mulberry32(1)),
    rng: mulberry32(2),
    patience: { firstMs: 5000, nextMs: 5000 },
  });
  return { api, questions, asked, said };
}

describe('вся дорога задания', () => {
  it('тема доходит до модели, а от неё — только проверенные задания', async () => {
    const { api, questions, asked } = await world();
    expect(await api.status()).toEqual({ by: 'server', ready: true });
    questions.configure(DATIV);
    const got = [await questions.next(), await questions.next(), await questions.next()];
    const right = new Map(got.map((q) => [q.prompt, q.options[q.correctIndex]]));
    expect(right).toEqual(
      new Map([
        ['Nach der Führung dankt die Klasse ___ für die Geschichten.', 'dem alten Museumsführer'],
        [
          'Der Wächter hilft den neuen Besucher an der Garderobe.',
          'Der Wächter hilft dem neuen Besucher an der Garderobe.',
        ],
        ['— Wem gehört dieser alte Schlüssel?\n— Ich glaube, er gehört ___.', 'unserem Wächter'],
      ]),
    );
    for (const q of got) {
      expect(q).toMatchObject({ promptLang: 'de', optionsLang: 'de', topic: 'Dativ' });
      expect(q.instruction).toMatch(/[а-я]/);
      expect(q.options).toHaveLength(4);
    }

    const [first] = asked;
    expect(first).toMatchObject({ path: '/v1/chat/completions', key: 'Bearer test-key', model: 'first' });
    for (const part of ['GRAMMATIKTHEMA: Dativ', 'WORTSCHATZTHEMA: Kunst und Museum', 'NIVEAU A2'])
      expect(first!.prompt).toContain(part);
    // десять заданий игре и четыре про запас
    expect(first!.prompt).toContain('Schreibe jetzt die 14 Aufgaben.');
  });

  it('следующий блок просят без уже показанных заданий', async () => {
    const { questions, asked } = await world();
    questions.configure(DATIV);
    const shown = await questions.next();
    await questions.next();
    await expect.poll(() => asked.length).toBeGreaterThan(1);
    expect(asked[0]!.prompt).not.toContain(shown.prompt);
    expect(asked[1]!.prompt).toContain(shown.prompt.split('\n')[0]);
  });

  it('аудирование: фраза от модели, запись от голоса', async () => {
    const { api, questions, said } = await world();
    questions.configure({ ...DATIV, grammarTopics: [], listening: true });
    const q = await questions.next();
    expect(q).toMatchObject({ format: 'audio', promptLang: 'ru', optionsLang: 'ru' });
    expect(q.audioText).toBe('Der Wächter macht um neun Uhr alle Lampen aus.');
    expect(q.options[q.correctIndex]).toBe('Сторож в девять часов выключает все лампы.');
    expect(new Uint8Array((await api.speech!(q.audioText!))!)).toEqual(new Uint8Array([1, 2, 3]));
    expect(said).toEqual([q.audioText]);
  });

  it('ключа нет: свои наборы слов приходят, грамматику заменяет встроенный набор', async () => {
    const { api, questions, asked } = await world({ env: {} });
    expect(await api.status()).toEqual({ by: 'server', ready: false });
    questions.configure({ ...DATIV, grammarTopics: [SASCHA] });
    expect(kindOf(await questions.next())).toBe('task');
    questions.configure(DATIV);
    expect(kindOf(await questions.next())).toBe('bank');
    expect(questions.expects).toBe('bank');
    expect(asked).toEqual([]);
  });

  it('модель сломалась: пробуются все по очереди, а игра идёт на встроенных', async () => {
    const { questions, asked } = await world({ broken: true });
    questions.configure(DATIV);
    expect(kindOf(await questions.next())).toBe('bank');
    expect(asked.map((a) => a.model)).toEqual(['first', 'second']);
    expect(questions.lastError).toMatch(/502.*all models failed/);
  });
});
