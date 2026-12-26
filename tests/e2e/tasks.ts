/** Задания генератора для сквозных тестов: по образцу на каждый формат и трудные случаи для вёрстки */
import { EXERCISE_FORMATS } from '../../server/generation/exerciseFormats';
import type { Question } from '../../src/shared/questions/types';
import { typeset } from '../../src/shared/questions/typeset';
import { LIVE as RECORDED } from '../live';

const task = (id: string, q: Partial<Question> & { prompt: string; options: string[] }): Question => ({
  id,
  promptLang: 'de',
  optionsLang: 'de',
  correctIndex: 0,
  instruction: 'Выбери правильный вариант.',
  format: id,
  ...q,
  prompt: typeset(q.prompt, q.promptLang ?? 'de'),
});

/** Девять форматов — примеры из самих промптов: ровно такие задания и просят у модели */
export const FORMATS: Question[] = Object.entries(EXERCISE_FORMATS).map(([id, { example: e }]) =>
  task(id, { prompt: e.display, instruction: e.text, options: e.options, correctIndex: e.correct }),
);

export const LISTENING: Question = task('audio', {
  prompt: 'Немецкая фраза звучит вслух. Выбери точный перевод.',
  promptLang: 'ru',
  instruction: 'Прослушай немецкое предложение и выбери точный русский перевод.',
  audioText: 'Der alte Nachtwächter macht im Museum jeden Abend um zehn Uhr das Licht aus.',
  options: [
    'Старый ночной сторож каждый вечер в десять часов выключает в музее свет.',
    'Старый ночной сторож каждый вечер в десять часов включает в музее свет.',
    'Старый ночной сторож каждое утро в десять часов выключает в музее свет.',
    'Новый ночной сторож каждый вечер в десять часов закрывает в музее окна.',
  ],
  optionsLang: 'ru',
});

export const HARD: Question[] = [
  task('verbindung-c1', {
    format: 'verbindung',
    instruction: 'Соедини два предложения в одно.',
    prompt:
      'Verbinde mit einer Doppelkonjunktion: "Der Nachtwächter hatte die ganze Woche nicht geschlafen." + "Er brachte trotzdem jeden Schlüssel pünktlich zurück."',
    options: [
      'Obwohl der Nachtwächter die ganze Woche nicht geschlafen hatte, brachte er jeden Schlüssel pünktlich zurück.',
      'Obwohl der Nachtwächter hatte die ganze Woche nicht geschlafen, brachte er jeden Schlüssel pünktlich zurück.',
      'Obwohl der Nachtwächter die ganze Woche nicht geschlafen hatte, er brachte jeden Schlüssel pünktlich zurück.',
      'Trotzdem der Nachtwächter die ganze Woche nicht geschlafen hatte, brachte er jeden Schlüssel pünktlich zurück.',
    ],
  }),
  task('dialog-drei', {
    format: 'dialog',
    instruction: 'Прочитай ситуацию и выбери подходящий вариант.',
    prompt:
      '— Entschuldigung, darf man hier im Saal fotografieren?\n— Tut mir leid, hier ist das leider nicht erlaubt.\n— Schade, dann ___ ich mir eben eine Postkarte kaufen.',
    options: ['muss', 'darf', 'will', 'kann'],
  }),
  task('komposita', {
    format: 'luecke',
    prompt: 'Der ___ hat gestern Abend die Geschwindigkeitsbegrenzung überschritten.',
    options: [
      'Donaudampfschifffahrtsgesellschaftskapitän',
      'Straßenbahnhaltestellenverkäufer',
      'Eisenbahnverkehrsunternehmer',
      'Bundesverfassungsgerichtspräsident',
    ],
  }),
  task('uebersetzung', {
    instruction: 'Как сказать это по-немецки?',
    prompt: 'Я горжусь своим рисунком.',
    promptLang: 'ru',
    options: [
      'Ich bin stolz auf mein Bild.',
      'Ich bin stolz über mein Bild.',
      'Ich bin stolz mit meinem Bild.',
      'Ich bin stolz an meinem Bild.',
    ],
  }),
  task('kurz', { format: 'luecke', prompt: 'Ich ___ müde.', options: ['bin', 'bist', 'ist', 'sind'] }),
  task('zwei', { format: 'luecke', prompt: 'Das Museum ___ um acht.', options: ['öffnet', 'öffnen'] }),
  LISTENING,
];

/** Настоящие ответы модели: такой длины и формы задания приходят в игре */
export const LIVE: Question[] = Object.entries(RECORDED).flatMap(([name, list]) =>
  list.map((t, i) =>
    task(`${name}-${i + 1}`, {
      format: t.format ?? 'audio',
      instruction: t.text,
      prompt: t.display,
      options: t.options.map((o) => typeset(o, t.audioText ? 'ru' : 'de')),
      correctIndex: t.correct,
      ...(t.audioText ? { audioText: t.audioText, promptLang: 'ru', optionsLang: 'ru' } : {}),
    }),
  ),
);
