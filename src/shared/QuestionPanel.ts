import { balance } from '../config/balance';
import { button, cutButton, el, icon } from '../ui/dom';
import { dress } from '../ui/paper';
import { Peeker } from '../ui/Peeker';
import type { Question } from './questions/types';
import { bricksOf, fillGaps, isLongOptions, promptLines } from './taskText';

export interface PanelStrings {
  label: string;
  option: (n: number, text: string) => string;
  correct: string;
  wrong: (right: string) => string;
  wait: string;
  /** аудирование: кнопка и что делать, если голоса нет */
  listen: string;
  read: string;
}

export interface Answer {
  question: Question;
  index: number;
  correct: boolean;
  timeMs: number;
}

export type PanelTone = 'step' | 'free' | 'ready';

const MAX = 4;
/** столько букв — ещё слово, а не фраза */
const BRIEF = 18;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const clampTo = (v: number, lo: number, hi: number): number => Math.round(clamp(v, lo, hi));
const LOOKS = ['bar--in', 'bar--good', 'bar--bad', 'bar--dim'];

interface Bar {
  root: HTMLButtonElement;
  face: HTMLElement;
  text: HTMLElement;
}

/**
 * Раскладка заданий генератора: в каких пределах гуляет высота карточки, в долях панели. Из них берутся
 * три высоты, и каждое задание выбирает свою.
 */
const CUTS = {
  stack: { rows: 4, least: 0.118, most: 0.2 },
  grid: { rows: 2, least: 0.155, most: 0.25 },
  /** карточка — под палец, полоса задания — хотя бы под три строки */
  minBar: 34,
  minSign: 58,
} as const;
/** Удобный размер букв: материал и варианты сравниваются с ним, чтобы не ущемить ни тех, ни других */
const COZY = { sheet: 17, bars: 15, line: 14, body: 283 } as const;

/**
 * Панель вопроса — общая для серии (план 11.2). Сама решает только вид и часы: сколько игрок думал
 * с момента, когда вопрос стал активным. Что значит ответ, решает игра.
 */
export class QuestionPanel {
  readonly root: HTMLElement;
  /** статуя, которая выглядывает из-за панели */
  readonly peeker = new Peeker();
  private readonly board: HTMLElement;
  private readonly plaque: HTMLElement;
  private readonly plaqueText: HTMLElement;
  private readonly plaqueIcon: HTMLElement;
  private readonly plaqueRest: HTMLElement;
  private readonly body: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly sheet: HTMLElement;
  /** что сделать: у заданий генератора своя инструкция */
  private readonly how: HTMLElement;
  private readonly promptText: HTMLElement;
  private readonly listen: HTMLButtonElement;
  private readonly grid: HTMLElement;
  private readonly bars: Bar[] = [];
  private readonly live: HTMLElement;
  private question: Question | null = null;
  private answered = true;
  private shownAt = 0;
  private thinking = 0;
  private since: number | null = null;
  private paused = false;
  private idle = false;
  /** раунд идёт на заданиях генератора: целые предложения и инструкция */
  private tasks = false;
  /** попросили произнести фразу ещё раз */
  onListen: () => void = () => undefined;

  constructor(
    private readonly strings: PanelStrings,
    private readonly onAnswer: (a: Answer) => void,
  ) {
    this.plaqueIcon = el('span', { class: 'question__icon' });
    this.plaqueText = el('span', { class: 'question__does' });
    this.plaqueRest = el('span', { class: 'question__rest' });
    this.plaque = el(
      'div',
      { class: 'question__plaque', paper: 'header' },
      this.plaqueText,
      this.plaqueIcon,
      this.plaqueRest,
    );
    this.how = el('p', { class: 'question__how', attrs: { hidden: '' } });
    this.promptText = el('p', { class: 'question__prompt' });
    this.listen = button(
      {
        class: 'question__listen',
        paper: 'gold',
        onClick: () => this.onListen(),
        attrs: { hidden: '' },
      },
      icon('sound'),
      el('span', { text: strings.listen }),
    );
    this.sheet = el('div', { class: 'question__sheet' }, this.listen, this.how, this.promptText);
    this.prompt = el('div', { class: 'question__sign', paper: 'prompt' }, this.sheet);
    this.grid = el('div', { class: 'question__options' });
    for (let i = 0; i < MAX; i++) {
      const text = el('span', { class: 'bar__text' });
      const root = cutButton(
        { class: 'bar', face: 'card', onClick: () => this.press(i) },
        el('kbd', { class: 'bar__key', paper: 'key', text: String(i + 1) }),
        text,
      );
      this.bars.push({ root, face: root.face, text });
      this.grid.append(root);
    }
    this.live = el('p', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.body = el('div', { class: 'question__body' }, this.prompt, this.grid);
    this.board = el(
      'section',
      { class: 'question__board', paper: 'panel', attrs: { role: 'group', 'aria-label': strings.label } },
      el('header', { class: 'question__head' }, this.plaque),
      this.body,
      this.live,
    );
    this.root = el('div', { class: 'question' }, this.peeker.root, this.board);
    this.wait();
  }

  /** Раскладка раунда: короткие вопросы банка или задания с предложениями */
  setTasks(on: boolean): void {
    if (this.tasks === on) return;
    this.tasks = on;
    this.root.classList.toggle('is-task', on);
    this.root.classList.remove('is-wordy', 'is-chatty');
    this.grid.style.removeProperty('--bar');
    delete this.grid.dataset.shape;
    // размеры, подобранные для прошлой раскладки
    for (const text of [this.promptText, ...this.bars.map((b) => b.text)])
      text.style.fontSize = text.style.whiteSpace = text.style.overflowWrap = '';
  }

  /** Вместо вопроса — «Приготовься…» */
  wait(text = this.strings.wait): void {
    this.mark = '';
    this.question = null;
    this.answered = true;
    this.since = null;
    this.write(text, 'ru');
    this.how.hidden = this.listen.hidden = true;
    this.root.dataset.state = 'wait';
    for (const b of this.bars) {
      b.root.hidden = false;
      b.root.disabled = true;
      b.text.textContent = '';
      this.plain(b);
      b.root.removeAttribute('aria-label');
    }
    this.grid.dataset.count = '4';
    this.fit();
  }

  /** Карточка снова чистая */
  private plain(b: Bar): void {
    b.root.classList.remove(...LOOKS);
    dress(b.face, 'card');
  }

  show(q: Question): void {
    this.question = q;
    this.answered = false;
    this.root.dataset.state = 'ask';
    this.how.textContent = q.instruction ?? '';
    this.how.hidden = !q.instruction;
    this.listen.hidden = !q.audioText;
    // фразу для аудирования не показываем, пока её можно услышать
    this.write(q.audioText ? '' : q.prompt, q.promptLang, q.format);
    const count = String(q.options.length);
    const short = q.options.every((o) => o.length <= 7);
    this.grid.dataset.count = count;
    this.grid.dataset.short = String(short);
    for (const b of this.bars) this.plain(b);
    // появление играется заново на каждом вопросе
    void this.grid.offsetWidth;
    this.bars.forEach((b, i) => {
      const option = q.options[i];
      b.root.hidden = option === undefined;
      b.root.classList.add('bar--in');
      b.root.disabled = false;
      if (option === undefined) return;
      b.text.textContent = option;
      b.text.lang = q.optionsLang;
      b.root.setAttribute('aria-label', this.strings.option(i + 1, option));
    });
    this.fit();
    this.shownAt = performance.now();
    this.thinking = 0;
    this.since = this.paused || this.idle ? null : this.shownAt;
    this.sync();
  }

  /** Материал: реплики — каждая со своей строки, пропуск — черта, части предложения — ярлычки */
  private write(text: string, lang: string, format?: string, answer?: string): void {
    const box = this.promptText;
    const filled = answer === undefined ? null : fillGaps(text, answer);
    const bricks = format === 'wortstellung' && !answer ? bricksOf(text) : null;
    let parts: { text: string; filled: boolean }[][];
    if (filled) parts = [filled];
    else parts = promptLines(text).map((line) => [{ text: line, filled: false }]);
    if (bricks) {
      box.replaceChildren(
        ...(bricks.lead ? [el('span', { class: 'question__line', text: bricks.lead })] : []),
        ...bricks.list.map((b) => el('span', { class: 'brick', text: b })),
      );
    } else
      box.replaceChildren(
        ...parts.map((line) =>
          el(
            'span',
            { class: 'question__line' },
            ...line.flatMap((p) =>
              p.filled
                ? [el('mark', { class: 'gap gap--filled', text: p.text })]
                : p.text
                    .split(/(_{2,})/)
                    .map((t) => (/^_{2,}$/.test(t) ? el('span', { class: 'gap', text: '_____' }) : t)),
            ),
          ),
        ),
      );
    box.lang = lang;
    box.hidden = text === '';
    box.classList.toggle('is-lines', !bricks && parts.length > 1);
    box.classList.toggle('is-bricks', bricks !== null);
  }

  /** Показать фразу текстом: ответ дан или услышать её нельзя. `mute` — голоса не будет совсем */
  reveal(mute = false): void {
    const q = this.question;
    if (!q?.audioText) return;
    if (!this.answered) this.how.textContent = this.strings.read;
    this.listen.hidden = mute || this.answered;
    this.how.hidden = this.answered;
    this.write(q.audioText, 'de');
    this.fitSheet();
  }

  /** Фраза звучит: значок дышит */
  setSpeaking(on: boolean): void {
    this.listen.classList.toggle('is-speaking', on);
  }
  /** Браузер ждёт тапа, чтобы заговорить: кнопка зовёт */
  callToListen(): void {
    this.listen.classList.remove('is-calling');
    void this.listen.offsetWidth;
    this.listen.classList.add('is-calling');
  }

  /**
   * Подогнать шрифт: длинные немецкие слова не должны ломать вёрстку (план 11.2.3). Если тесно даже
   * мелкому, задание и карточки делятся высотой: место получает тот, кому нужнее.
   */
  fit(): void {
    if (this.tasks) return this.fitTask();
    const { classList } = this.root;
    classList.remove('is-wordy', 'is-chatty');
    const roomy = this.fitPrompt(16);
    if (!roomy) {
      classList.add('is-wordy');
      this.fitPrompt(12);
    }
    if (!this.fitBars() && roomy) {
      classList.add('is-chatty');
      this.fitBars();
      this.fitPrompt(12);
    }
  }

  private fitPrompt(min: number): boolean {
    // одно слово — афиша: ему место крупнее, чем целому предложению
    const word = (this.promptText.textContent?.length ?? 0) <= BRIEF;
    const [share, top] = word ? [0.42, 56] : [0.38, 34];
    const max = clampTo(this.prompt.clientHeight * share, Math.max(min, 18), top);
    const { style } = this.promptText;
    // слово, которое учат, лучше чуть мельче, но целиком: «Nacht-wächter» по слогам читать труднее
    style.whiteSpace = word ? 'nowrap' : '';
    if (word && shrink(this.promptText, this.prompt, max, Math.max(min, Math.round(max * 0.5)))) return true;
    style.whiteSpace = '';
    return shrink(this.promptText, this.prompt, max, min);
  }

  private fitBars(): boolean {
    const shown = this.shown;
    const fitAll = (min: number): boolean =>
      shown
        .map((b) => {
          const max = clampTo(b.face.clientHeight * 0.38, 17, 25);
          // сначала — в одну строку: «der Schnee» лучше чуть мельче, чем с переносом
          b.text.style.whiteSpace = 'nowrap';
          if (shrink(b.text, b.face, max, Math.round(max * 0.8))) return true;
          b.text.style.whiteSpace = '';
          return shrink(b.text, b.face, max, min);
        })
        .every(Boolean);
    // варианты — ровня: мельчают вместе, но одно длинное слово не утянет за собой остальные
    const even = (): void => {
      const own = shown.map((b) => parseFloat(b.text.style.fontSize));
      const common = Math.max(Math.min(...own), Math.round(Math.max(...own) * 0.75));
      shown.forEach((b, i) => (b.text.style.fontSize = `${Math.min(own[i]!, common)}px`));
    };
    const { classList } = this.grid;
    classList.remove('is-tight');
    let ok = fitAll(13);
    if (!ok) {
      // словам нужнее место, чем подсказкам клавиш
      classList.add('is-tight');
      ok = fitAll(12);
    }
    even();
    return ok;
  }

  private get shown(): Bar[] {
    return this.bars.filter((b) => !b.root.hidden);
  }

  // ─────────────────────────── задания генератора ───────────────────────────

  /**
   * Место между материалом и вариантами каждое задание делит по-своему. Примеряются все высоты
   * карточек и выбирается та, где мельче всего написанное — крупнее всего.
   */
  private fitTask(): void {
    const { classList } = this.grid;
    const options = this.question?.options ?? [];
    const stack = options.length !== MAX || isLongOptions(options);
    // на большой панели удобный размер букв больше
    const unit = clamp(this.body.clientHeight / COZY.body, 1, 1.35);
    const wear = (tight: boolean, bar: number): number => {
      classList.toggle('is-tight', tight);
      this.cut(stack, bar);
      return Math.min(this.fitSheet() / COZY.sheet, this.fitOptions(stack) / COZY.bars, unit * 1.1) / unit;
    };
    const best = { tight: false, bar: 0, score: 0 };
    const bars = this.cutsFor(stack);
    for (const tight of [false, true]) {
      for (const bar of bars) {
        const score = wear(tight, bar);
        if (score >= best.score - 0.001) Object.assign(best, { tight, bar, score });
      }
      // подсказки клавиш уступают место, только если словам правда тесно
      if (best.score >= 0.86) break;
    }
    wear(best.tight, best.bar);
  }

  private cut(stack: boolean, bar: number): void {
    this.grid.dataset.shape = stack ? 'stack' : 'grid';
    this.grid.style.setProperty('--bar', `${bar}px`);
  }

  private cutsFor(stack: boolean): number[] {
    const { rows, least, most } = CUTS[stack ? 'stack' : 'grid'];
    const body = this.body.clientHeight;
    const gapOf = (box: HTMLElement): number => parseFloat(getComputedStyle(box).rowGap) || 0;
    const free = body - gapOf(this.body) - gapOf(this.grid) * (rows - 1) - CUTS.minSign;
    const from = Math.max(CUTS.minBar, Math.round(body * least));
    const to = Math.max(from, Math.floor(Math.min(free / rows, body * most)));
    return to - from < 5 ? [from] : [from, Math.round((from + to) / 2), to];
  }

  /** Самые крупные буквы, с которыми материал помещается целиком. Не помещается — листается. */
  private fitSheet(): number {
    const { sheet, prompt } = this;
    if (!this.tasks) return this.fitPrompt(12) ? COZY.sheet : 0;
    const room = innerSize(prompt);
    if (room.w <= 0 || room.h <= 0) return COZY.sheet;
    const alone = this.how.hidden;
    const max = clampTo(this.body.clientHeight * (alone ? 0.09 : 0.066), 18, alone ? 34 : 26);
    const size = largest(12, max, (s) => {
      sheet.style.setProperty('--sheet', `${s}px`);
      return sheet.scrollHeight <= room.h + 1 && sheet.scrollWidth <= room.w + 1;
    });
    sheet.classList.toggle('is-long', sheet.scrollHeight > room.h + 1);
    sheet.scrollTop = 0;
    return sheet.scrollHeight > room.h + 1 ? size * (room.h / sheet.scrollHeight) : size;
  }

  /** Варианты — ровня: размер один на всех, чтобы он не подсказывал ответ */
  private fitOptions(stack: boolean): number {
    const { shown } = this;
    if (!shown.length || !this.question) return COZY.bars;
    const room = innerSize(shown[0]!.face);
    const max = clampTo(shown[0]!.face.clientHeight * (stack ? 0.42 : 0.36), 15, stack ? 20 : 23);
    const fit = (white: string, wrap: string, min: number): number => {
      for (const { text } of shown) Object.assign(text.style, { whiteSpace: white, overflowWrap: wrap });
      return largest(min, max, (s) => {
        for (const b of shown) b.text.style.fontSize = `${s}px`;
        return shown.every(({ text }) => text.scrollWidth <= room.w + 1 && text.offsetHeight <= room.h + 1);
      });
    };
    // фразы, которые отличаются одной деталью, проще сравнить, когда каждая — в одну строку
    const line = fit('nowrap', '', COZY.line - 1);
    // длинное слово лучше чуть мельче, но целиком; рвётся оно, только если иначе никак
    let size = fit('', 'normal', 11);
    if (line >= COZY.line && size < line * 1.25) return fit('nowrap', '', COZY.line - 1);
    if (shown.some(({ text }) => text.scrollWidth > room.w + 1)) size = fit('', '', 11);
    // не влезли и самые мелкие буквы — такая раскладка хуже любой, где влезли
    const over = Math.max(
      ...shown.map(({ text }) => Math.max(text.offsetHeight / room.h, text.scrollWidth / room.w)),
    );
    return over > 1.04 ? size / over / 2 : size;
  }

  // ─────────────────────────── ответ ───────────────────────────

  press(i: number): void {
    const q = this.question;
    if (!q || this.answered || this.paused || this.idle || i >= q.options.length) return;
    const now = performance.now();
    // защита от двойного тапа по только что появившемуся вопросу
    if (now - this.shownAt < balance.question.guardMs) return;
    this.answered = true;
    const timeMs = this.thinking + (this.since === null ? 0 : now - this.since);
    this.since = null;
    const correct = i === q.correctIndex;
    const right = q.options[q.correctIndex]!;
    this.bars.forEach((b, k) => {
      b.root.disabled = true;
      b.root.classList.toggle('bar--good', k === q.correctIndex);
      b.root.classList.toggle('bar--bad', !correct && k === i);
      b.root.classList.toggle('bar--dim', k !== i && k !== q.correctIndex);
      if (k === q.correctIndex) dress(b.face, 'cardGood');
      else if (k === i) dress(b.face, 'cardBad');
    });
    this.root.dataset.state = correct ? 'right' : 'wrong';
    this.live.textContent = correct ? this.strings.correct : this.strings.wrong(right);
    // ответ виден на своём месте: фраза — прозвучавшая или с заполненным пропуском
    if (q.audioText) this.reveal();
    else if (q.instruction && fillGaps(q.prompt, right)) {
      this.write(q.prompt, q.promptLang, q.format, right);
      this.fitSheet();
    }
    this.onAnswer({ question: q, index: i, correct, timeMs });
  }

  /** Шапка: что сделает верный ответ (план 2.5.5). `turn` — куда смотрит стрелка, четвертей оборота */
  setHeader(tone: PanelTone, text: string, turn: number | null = null, rest = '', spoken = text): void {
    const mark = `${tone}|${text}|${turn}|${rest}`;
    if (this.mark === mark) return;
    this.mark = mark;
    this.plaque.dataset.tone = tone;
    dress(this.plaque, tone === 'ready' ? 'headerReady' : 'header');
    this.plaqueText.textContent = text;
    this.plaqueText.setAttribute('aria-label', spoken);
    this.plaqueRest.textContent = rest;
    this.plaqueIcon.hidden = turn === null;
    if (turn === null) return;
    if (!this.plaqueIcon.firstChild) this.plaqueIcon.append(icon('step'));
    this.plaqueIcon.style.setProperty('--turn', `${turn * 90}deg`);
    this.plaqueIcon.classList.remove('is-new');
    void this.plaqueIcon.offsetWidth;
    this.plaqueIcon.classList.add('is-new');
  }
  private mark = '';

  /** Слово-звук над панелью при ошибке */
  oops(word: HTMLElement): void {
    word.classList.add('question__oops');
    this.board.append(word);
    setTimeout(() => word.remove(), balance.question.wrongFeedbackMs);
  }

  /** Готовое действие: карточки бледнеют и ждут, куда шагнуть (план 11.2.8) */
  setIdle(on: boolean): void {
    if (this.idle === on) return;
    this.idle = on;
    this.tickClock();
    this.sync();
  }

  /** На паузе содержимое размыто и часы стоят */
  setPaused(on: boolean): void {
    if (this.paused === on) return;
    this.paused = on;
    this.tickClock();
    this.sync();
  }

  private tickClock(): void {
    const now = performance.now();
    const stop = this.paused || this.idle;
    if (stop && this.since !== null) {
      this.thinking += now - this.since;
      this.since = null;
    } else if (!stop && this.since === null && this.question && !this.answered) this.since = now;
  }

  private sync(): void {
    this.root.classList.toggle('is-idle', this.idle);
    this.root.classList.toggle('is-blurred', this.paused);
    const off = this.idle || this.paused || this.answered;
    for (const b of this.bars) b.root.disabled = off;
    this.listen.disabled = this.idle || this.paused;
  }

  get current(): Question | null {
    return this.question;
  }
  get isAnswered(): boolean {
    return this.answered;
  }
}

/** Место внутри бумаги — без отступов */
function innerSize(box: HTMLElement): { w: number; h: number } {
  const s = getComputedStyle(box);
  return {
    w: box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
    h: box.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom),
  };
}

/** Наибольший размер, который подходит; примеряет его последним. Не подходит ни один — наименьший. */
function largest(min: number, max: number, fits: (size: number) => boolean): number {
  let lo = min;
  let hi = max;
  if (fits(max)) return max;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  fits(lo);
  return lo;
}

/** Ужать шрифт, пока текст не поместится. Вернёт false, если не помог и самый мелкий. */
export function shrink(text: HTMLElement, box: HTMLElement, max: number, min: number): boolean {
  const { w, h } = innerSize(box);
  if (w <= 0 || h <= 0) return true;
  for (let size = max; size >= min; size--) {
    text.style.fontSize = `${size}px`;
    if (text.scrollWidth <= w + 1 && text.offsetHeight <= h + 1) return true;
  }
  return false;
}
