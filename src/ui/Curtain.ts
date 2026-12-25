import { balance } from '../config/balance';
import { palette } from '../config/palette';
import { drawEyes, type EyeState } from '../art/recipes/things';
import { el } from './dom';
import { picture } from './picture';
import { pixels } from './scale';

/** Точка на экране, CSS px */
export interface Focus {
  x: number;
  y: number;
}

/** Кольца диафрагмы, от света к темноте: цвет и ширина в долях экрана */
const RINGS = [
  [palette.ui.gold, 0.045],
  [palette.ui.red, 0.06],
  [palette.ui.plum, 0.075],
  [palette.ui.header, 0.05],
] as const;

const inOut = (u: number): number => u * u * (3 - 2 * u);
/** раскрывается с размахом: чуть дрогнула и пошла */
const spring = (u: number): number => {
  const k = 1.1;
  return u * u * ((k + 1) * u - k);
};

/**
 * Смена сцен как в старом мультфильме: круг сжимается на стороже, зал гаснет, и в темноте кто-то
 * моргает. Пока темно, игра спокойно рисует следующий зал.
 */
export class Curtain {
  readonly root: HTMLElement;
  private readonly canvas = el('canvas', { class: 'curtain__iris', attrs: { 'aria-hidden': 'true' } });
  private readonly note: HTMLElement;
  private readonly dark = el('div', { class: 'curtain__dark', attrs: { 'aria-hidden': 'true' } });
  private frame = 0;
  private runs = 0;
  private closed = false;
  private noteTimer: ReturnType<typeof setTimeout> | undefined;
  calm = false;

  constructor(waiting: string) {
    this.note = el('p', { class: 'curtain__note', text: waiting, attrs: { role: 'status' } });
    this.root = el('div', { class: 'curtain', attrs: { hidden: '' } }, this.canvas, this.dark, this.note);
  }

  private get size(): { w: number; h: number } {
    return { w: this.root.clientWidth, h: this.root.clientHeight };
  }

  /** `open`: 0 — темно, 1 — всё видно */
  private draw(open: number, at: Focus): void {
    const { w, h } = this.size;
    const k = pixels(1.5);
    const { canvas } = this;
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    const far = Math.hypot(Math.max(at.x, w - at.x), Math.max(at.y, h - at.y)) + 8;
    const wide = Math.max(w, h);
    let r = far * open;
    // от света к темноте; каждое кольцо чуть сплюснуто по-своему, как вырезанное из бумаги
    const ring = (inner: number, outer: number | null, color: string, turn: number): void => {
      g.beginPath();
      if (outer === null) g.rect(0, 0, w, h);
      else g.ellipse(at.x, at.y, outer * 1.012, outer, turn, 0, Math.PI * 2);
      if (inner > 0.5) g.ellipse(at.x, at.y, inner * 1.012, inner, turn, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill('evenodd');
    };
    const spread = Math.min(1, open * 5);
    const edges = [r];
    for (const [, width] of RINGS) edges.push((r += width * wide * spread));
    ring(edges[RINGS.length]!, null, palette.page.deep, 0);
    RINGS.forEach(([color], i) => {
      if (edges[i + 1]! > 0.5) ring(Math.max(0, edges[i]! - 1), edges[i + 1]!, color, i * 0.9);
    });
  }

  private run(ms: number, opening: boolean, at: Focus): Promise<void> {
    cancelAnimationFrame(this.frame);
    const mine = ++this.runs;
    return new Promise((resolve) => {
      const t0 = performance.now();
      let settled = false;
      const end = (): void => {
        if (settled) return;
        settled = true;
        // если круг уже пошёл обратно, старый прогон не рисует поверх нового
        if (mine === this.runs) this.draw(opening ? 1 : 0, at);
        resolve();
      };
      const step = (): void => {
        const u = (performance.now() - t0) / ms;
        if (u >= 1) return end();
        if (mine !== this.runs) return end();
        this.draw(opening ? Math.max(0, spring(u)) : 1 - inOut(u), at);
        this.frame = requestAnimationFrame(step);
      };
      step();
      // скрытая вкладка кадров не даёт, а игра ждать не должна
      setTimeout(end, ms + 400);
    });
  }

  private middle(): Focus {
    const { w, h } = this.size;
    return { x: w / 2, y: h / 2 };
  }

  /** Погасить свет: круг сжимается на точке */
  async cover(at?: Focus | null): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.root.hidden = false;
    this.root.classList.remove('is-solid', 'is-long', 'is-leaving');
    this.noteTimer = setTimeout(() => this.lookOut(), balance.ui.irisInMs + 260);
    if (this.calm) {
      this.root.classList.add('is-plain');
      void this.root.offsetWidth;
      this.root.classList.add('is-solid');
      await new Promise((r) => setTimeout(r, 180));
      return;
    }
    this.root.classList.remove('is-plain');
    await this.run(balance.ui.irisInMs, false, at ?? this.middle());
    this.root.classList.add('is-solid');
    await new Promise((r) => setTimeout(r, 40));
  }

  /** Темно уже долго: кто-то моргает */
  private lookOut(): void {
    const pairs: [number, number, EyeState, number][] = [
      [0.3, 0.34, 'calm', 0.9],
      [0.68, 0.27, 'warn', 1.15],
      [0.56, 0.6, 'calm', 1.4],
      [0.2, 0.7, 'warn', 0.8],
      [0.82, 0.66, 'calm', 1],
    ];
    this.dark.replaceChildren(
      ...pairs.map(([x, y, state, size], i) => {
        const eyes = picture([-36, -26, 72, 52], size, (ctx) => drawEyes(ctx, state), 'curtain__eyes');
        Object.assign(eyes.style, {
          left: `${x * 100}%`,
          top: `${y * 100}%`,
          animationDelay: `${i * 0.23}s, ${i * 0.23 + 0.9}s`,
        });
        return eyes;
      }),
    );
    this.root.classList.add('is-long');
  }

  /** Зажечь свет. Ждать конца не нужно: под кругом уже всё готово */
  async clear(at?: Focus | null): Promise<void> {
    if (!this.closed) return;
    this.closed = false;
    clearTimeout(this.noteTimer);
    this.root.classList.remove('is-solid', 'is-long');
    this.root.classList.add('is-leaving');
    if (this.root.classList.contains('is-plain')) await new Promise((r) => setTimeout(r, 200));
    else await this.run(balance.ui.irisOutMs, true, at ?? this.middle());
    if (!this.closed) {
      this.root.hidden = true;
      this.dark.replaceChildren();
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.noteTimer);
  }
}
