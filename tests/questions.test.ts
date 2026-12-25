import { describe, expect, it } from 'vitest';
import { balance } from '../src/config/balance';
import { mulberry32 } from '../src/core/rng';
import bank from '../src/shared/questions/bank.de.json';
import { LocalBankProvider, mix } from '../src/shared/questions/LocalBankProvider';
import { QuestionFeed } from '../src/shared/questions/QuestionFeed';
import type { Question } from '../src/shared/questions/types';

const questions = bank as Question[];

describe('банк вопросов (план 12.1)', () => {
  it('не меньше 60 вопросов, и у всех разные id', () => {
    expect(questions.length).toBeGreaterThanOrEqual(60);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    // один и тот же вопрос под двумя номерами — тоже повтор
    expect(new Set(questions.map((q) => q.prompt)).size).toBe(questions.length);
  });

  it('пять тем плана — артикли, перевод, спряжение, предлоги, множественное число — и падежи', () => {
    const themes = new Set(questions.map((q) => q.id.split('-')[0]));
    expect([...themes].sort()).toEqual(['art', 'kas', 'pl', 'prep', 'tr', 'verb']);
  });

  it.each(questions.map((q) => [q.id, q] as const))(
    '%s: от 2 до 4 разных вариантов, верный среди них',
    (_, q) => {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options[q.correctIndex]).toBeDefined();
      expect(['de', 'ru']).toContain(q.promptLang);
      expect(['de', 'ru']).toContain(q.optionsLang);
      // немецкий никогда не набирается капсом: заглавные буквы — часть того, что учат (план 11.2.3)
      for (const s of [q.prompt, ...q.options]) expect(s === s.toUpperCase() && s.length > 1).toBe(false);
    },
  );

  it('есть вопросы с двумя, тремя и четырьмя вариантами', () => {
    expect(new Set(questions.map((q) => q.options.length))).toEqual(new Set([2, 3, 4]));
  });
});

/** Слово в пропуске по падежам: именительный, винительный, дательный, родительный */
const FORMS = {
  der: ['der', 'den', 'dem', 'des'],
  die: ['die', 'die', 'der', 'der'],
  das: ['das', 'das', 'dem', 'des'],
  ein: ['ein', 'einen', 'einem', 'eines'],
  mein: ['mein', 'meinen', 'meinem', 'meines'],
};
const [NOM, AKK, DAT, GEN] = [0, 1, 2, 3];

describe('встроенные задания на падежи', () => {
  /** Какое слово пропущено и какой падеж требует предложение */
  const KASUS: Record<string, [word: keyof typeof FORMS, kasus: number]> = {
    'kas-001': ['der', NOM], // schlafen: рядом может быть только подлежащее
    'kas-002': ['mein', NOM], // подлежащее после глагола
    'kas-003': ['der', AKK], // sehen
    'kas-004': ['ein', AKK], // suchen
    'kas-005': ['der', AKK], // anrufen: по-русски — дательный
    'kas-006': ['der', DAT], // helfen
    'kas-007': ['die', DAT], // gehören
    'kas-008': ['das', DAT], // zeigen: кому
    'kas-009': ['der', GEN], // чья лампа
    'kas-010': ['die', GEN], // чья тень
    'kas-011': ['der', AKK], // stellen auf: куда
    'kas-012': ['der', DAT], // stehen auf: где
  };
  const kasus = questions.filter((q) => q.id.startsWith('kas-'));

  it('есть все четыре падежа и пара «куда — где»', () => {
    expect(kasus.map((q) => q.id)).toEqual(Object.keys(KASUS));
    expect(new Set(Object.values(KASUS).map(([, k]) => k))).toEqual(new Set([NOM, AKK, DAT, GEN]));
  });

  it.each(kasus.map((q) => [q.prompt, q] as const))('%s: подходит ровно одна форма', (_, q) => {
    const [word, need] = KASUS[q.id]!;
    const right = FORMS[word][need]!;
    const shown = q.options.map((o) => o.toLowerCase());
    expect(shown[q.correctIndex]).toBe(right);
    expect(shown.filter((o) => o === right)).toHaveLength(1);
    // неверные — тоже настоящие формы, и среди них есть другой падеж того же слова
    const article =
      word === 'ein' || word === 'mein' ? FORMS[word] : [...FORMS.der, ...FORMS.die, ...FORMS.das];
    for (const o of shown) expect(article).toContain(o);
    expect(shown.some((o) => o !== right && FORMS[word].includes(o))).toBe(true);
  });
});

describe('показ вопросов (план 12.2–12.3)', () => {
  it('варианты перемешаны, а верный не потерян', () => {
    const rng = mulberry32(5);
    const places = new Set<number>();
    for (const q of questions) {
      const m = mix(q, rng);
      expect(m.options[m.correctIndex]).toBe(q.options[q.correctIndex]);
      expect([...m.options].sort()).toEqual([...q.options].sort());
      places.add(m.correctIndex);
    }
    expect(places).toEqual(new Set([0, 1, 2, 3]));
  });

  it('вопрос не повторяется раньше чем через 10 показов', async () => {
    const p = new LocalBankProvider(questions, mulberry32(1));
    const ids: string[] = [];
    for (let i = 0; i < 400; i++) {
      const q = await p.next();
      p.report({ id: q.id, correct: true, timeMs: 1 });
      expect(ids.slice(-balance.question.noRepeatWithin)).not.toContain(q.id);
      ids.push(q.id);
    }
    expect(new Set(ids).size).toBe(questions.length);
  });

  it('ошибка возвращается через 4–6 вопросов', async () => {
    for (let seed = 1; seed <= 30; seed++) {
      const p = new LocalBankProvider(questions, mulberry32(seed));
      const first = await p.next();
      p.report({ id: first.id, correct: false, timeMs: 1 });
      let gap = 0;
      for (;;) {
        gap++;
        const q = await p.next();
        if (q.id === first.id) break;
        p.report({ id: q.id, correct: true, timeMs: 1 });
        expect(gap).toBeLessThan(10);
      }
      expect(gap).toBeGreaterThanOrEqual(balance.question.retryAfterMin);
      expect(gap).toBeLessThanOrEqual(balance.question.retryAfterMax);
    }
  });

  it('новый раунд начинается без старых ошибок', async () => {
    for (let seed = 1; seed <= 30; seed++) {
      const p = new LocalBankProvider(questions, mulberry32(seed));
      const wrong = await p.next();
      p.report({ id: wrong.id, correct: false, timeMs: 1 });
      p.newRound();
      for (let i = 0; i < balance.question.noRepeatWithin; i++)
        expect((await p.next()).id).not.toBe(wrong.id);
    }
  });

  it('крошечный банк не зависает', async () => {
    const p = new LocalBankProvider(questions.slice(0, 3), mulberry32(2));
    for (let i = 0; i < 40; i++) expect((await p.next()).id).toBeTruthy();
  });
});

describe('лента вопросов (план 12.4)', () => {
  const source = (next: () => Promise<Question>) => ({ next, report: () => undefined });

  it('следующий вопрос загружается, пока игрок отвечает', async () => {
    let asked = 0;
    const feed = new QuestionFeed(source(() => Promise.resolve(questions[asked++]!)));
    // до первого раунда источник не беспокоят
    expect(asked).toBe(0);
    expect(feed.ready).toBeNull();
    await feed.prime();
    expect(asked).toBe(1);
    expect(feed.ready?.id).toBe(questions[0]!.id);
    expect((await feed.take()).id).toBe(questions[0]!.id);
    await feed.prime();
    expect(asked).toBe(2);
    expect(feed.ready?.id).toBe(questions[1]!.id);
    expect((await feed.take()).id).toBe(questions[1]!.id);
  });

  it('темы сменились — заказанный вопрос не нужен, лишнего источник не отдаёт', async () => {
    let asked = 0;
    const open: ((q: Question) => void)[] = [];
    const feed = new QuestionFeed(
      source(() => {
        asked++;
        return new Promise<Question>((resolve) => open.push(resolve));
      }),
    );
    const seen: string[] = [];
    feed.onLoad = (q) => seen.push(q.id);
    void feed.prime();
    await Promise.resolve();
    void feed.take();
    feed.drop();
    const fresh = feed.take();
    await Promise.resolve();
    expect(asked).toBe(2);
    open[0]!(questions[0]!);
    open[1]!(questions[1]!);
    expect((await fresh).id).toBe(questions[1]!.id);
    await Promise.resolve();
    // после отмены заказан один вопрос вперёд, а не два
    expect(asked).toBe(3);
    expect(seen).toEqual([]);
  });

  it('две неудачи подряд — ещё не конец, третья — ошибка, но потом можно попробовать снова', async () => {
    let calls = 0;
    const flaky = new QuestionFeed(
      source(() => (++calls <= 2 ? Promise.reject(new Error('сеть')) : Promise.resolve(questions[0]!))),
    );
    expect((await flaky.take()).id).toBe(questions[0]!.id);
    // три попытки и уже начатая загрузка следующего
    expect(calls).toBe(4);

    let down = true;
    const feed = new QuestionFeed(
      source(() => (down ? Promise.reject(new Error('сеть')) : Promise.resolve(questions[3]!))),
    );
    await expect(feed.take()).rejects.toThrow('сеть');
    down = false;
    expect((await feed.take()).id).toBe(questions[3]!.id);
  });
});
