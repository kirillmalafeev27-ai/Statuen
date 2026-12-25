import { litPaint, palette } from '../config/palette';
import { drawEyes } from '../art/recipes/things';
import { sconceItem } from '../art/recipes/wallItems';
import { ru } from '../i18n/ru';
import {
  boomerang,
  box,
  burst,
  dryBrush,
  ellipse,
  fill,
  flatShape,
  ink,
  inside,
  mulberry32,
  place,
  polygon,
  rhomb,
  seedOf,
  star,
} from '../shared/retroKit';
import type { QuizConfig } from '../shared/questions/topics';
import { button, el, icon } from './dom';
import { picture } from './picture';

export interface Exhibit {
  /** что на картине: тема, порядок слов или аудирование */
  key: string;
  text: string;
  lang: 'de' | 'ru';
  kind: 'topic' | 'order' | 'audio';
}

/** Что выбрано, то и висит: по картине на тему */
export const exhibitsOf = (c: QuizConfig): Exhibit[] => [
  ...c.grammarTopics.map((t): Exhibit => ({ key: t, text: t, lang: 'de', kind: 'topic' })),
  ...(c.wortstellung ? [{ key: 'order', text: ru.quiz.order, lang: 'ru', kind: 'order' } as const] : []),
  ...(c.listening ? [{ key: 'audio', text: ru.quiz.listening, lang: 'ru', kind: 'audio' } as const] : []),
];

type Ctx = CanvasRenderingContext2D;

/** Картина в своих единицах: гвоздь, верёвка, рама и табличка с названием */
const FRAME = { w: 150, h: 122, top: 24, plate: { x: 17, y: 71, w: 116, h: 41 } } as const;
/** Буквы на табличке: от крупных к мелким, берутся первые, которые помещаются */
const LETTERS = [15, 14, 13, 12, 11, 10.5, 10, 9.5, 9, 8.5];

/** Абстракция на картине: своя у каждой темы, но всегда одна и та же */
function drawFrame(ctx: Ctx, e: Exhibit, tone: number): void {
  const p = litPaint('foyer');
  const { w, top } = FRAME;
  const r = mulberry32(seedOf(place(rhomb(3), e.key.length * 7 + e.key.charCodeAt(0), e.key.charCodeAt(1))));
  const { ui, titles } = palette;
  const main = titles[tone % titles.length]!;
  const second = titles[(tone + 2) % titles.length]!;
  const third = titles[(tone + 4) % titles.length]!;
  // гвоздь и верёвка
  ink(ctx, `M${w * 0.22} ${top + 3} L${w / 2} 6 L${w * 0.78} ${top + 3}`, ui.panelLine, {
    w: 2.2,
    off: [0, 0],
  });
  fill(ctx, ellipse(w / 2, 6, 3.6), ui.gold);
  const outer = polygon([5, top], [w - 6, top - 1], [w - 4, FRAME.h - 5], [6, FRAME.h - 4]);
  fill(ctx, place(outer, 4, 5), palette.page.deep);
  flatShape(ctx, outer, { fill: p.frame, side: p.frameSide, shade: 5, ink: ui.ink, w: 2.4, amp: 0.6 });
  const inner = box(14, top + 9, w - 29, FRAME.h - top - 23);
  fill(ctx, inner, main);
  inside(ctx, inner, () => {
    ctx.globalAlpha = 0.3;
    dryBrush(ctx, { x: 10, y: top, w: w - 20, h: 60 }, ui.ink, r, 4, { len: [40, 110], wide: 14 });
    ctx.globalAlpha = 1;
    const y = top + 27;
    if (e.kind === 'audio') {
      // звук расходится от раструба
      for (let i = 4; i > 0; i--)
        ink(
          ctx,
          `M${62 + i * 13} ${y - 5 - i * 5} Q${70 + i * 17} ${y} ${62 + i * 13} ${y + 5 + i * 5}`,
          ui.card,
          {
            w: 4,
            off: [0, 0],
          },
        );
      fill(
        ctx,
        polygon([38, y - 6], [50, y - 6], [66, y - 17], [66, y + 17], [50, y + 6], [38, y + 6]),
        ui.gold,
      );
    } else if (e.kind === 'order') {
      for (const [i, x] of [32, 60, 88, 116].entries())
        fill(
          ctx,
          place(box(-11, -8, 22, 16), x, y + (i % 2 ? 4 : -4), (r() - 0.5) * 0.4),
          [ui.card, ui.gold][i % 2]!,
        );
    } else {
      fill(ctx, ellipse(34 + r() * 26, y + r() * 6, 15 + r() * 4), second);
      fill(ctx, place(boomerang(12 + r() * 4), 82 + r() * 12, y - 2, r() * 5), ui.card);
      fill(ctx, place(rhomb(7, 12), 116, y + (r() - 0.5) * 10, 0.2), third);
      fill(ctx, place(burst(12, 9, r, 0.09), 62 + r() * 8, y - 6), ui.gold);
      fill(ctx, place(star(5, 5), 100 + r() * 8, y + 12), ui.gold);
    }
  });
  ink(ctx, inner, ui.ink, { w: 1.6, off: [0, 0] });
  const t = FRAME.plate;
  const plate = polygon(
    [t.x, t.y],
    [t.x + t.w, t.y - 1],
    [t.x + t.w - 1, t.y + t.h],
    [t.x + 1, t.y + t.h - 1],
  );
  flatShape(ctx, plate, { fill: ui.card, side: ui.promptDeep, shade: 3, ink: ui.ink, w: 1.8, amp: 0.4 });
}

/** Ночная стена с бра и парой глаз в углу: кто-то ждёт, что повесят */
function drawWall(ctx: Ctx, w: number, h: number): void {
  const n = palette.night;
  const r = mulberry32(11);
  fill(ctx, box(0, 0, w, h), n.wall);
  for (let x = 0; x < w; x += 44) fill(ctx, box(x, 0, 22, h), n.wallStripe);
  for (let x = 22, i = 0; x < w; x += 44, i++)
    fill(ctx, place(i % 2 ? boomerang(8) : burst(9, 8, r, 0.1), x + 11, 24 + (i % 3) * 30, i), n.wallMark);
  const low = h - 22;
  fill(ctx, box(0, low, w, 22), n.panel);
  fill(ctx, box(0, low - 4, w, 5), n.cornice);
  for (let x = 12; x < w; x += 60) ink(ctx, box(x, low + 5, 46, 11), n.panelLine, { w: 1.6, off: [0, 0] });
  // тёплое пятно посередине — сюда повесят
  const g = ctx.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.42, w * 0.55);
  g.addColorStop(0, `${palette.beam.warm}59`);
  g.addColorStop(1, `${palette.beam.warm}00`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (const x of [w * 0.03 + 8, w * 0.97 - 8]) {
    ctx.save();
    ctx.translate(x, h * 0.36);
    ctx.scale(0.72, 0.72);
    sconceItem.draw(ctx, litPaint('foyer'), r);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(w * 0.86, low + 9);
  ctx.scale(0.62, 0.62);
  drawEyes(ctx, 'calm');
  ctx.restore();
}

/**
 * Стена музея, на которой висит выбранное: тема — картина с немецкой табличкой. Повесил — качнулась,
 * нажал — сняли.
 */
export class Gallery {
  readonly root: HTMLElement;
  private readonly strip = el('div', { class: 'gallery__strip' });
  private readonly spare: HTMLElement;
  private readonly hung = new Map<string, HTMLElement>();
  private wall: HTMLElement | null = null;
  private tone = 0;

  /** `tall` — высота стены, CSS px. Без `drop` картины просто висят, нажать на них нельзя */
  constructor(
    private readonly tall: number,
    private readonly drop: ((key: string) => void) | null = null,
  ) {
    this.spare = el('p', { class: 'gallery__spare', paper: 'stripCream', text: ru.quiz.spare });
    this.root = el('div', { class: 'gallery' }, this.strip, this.spare);
    this.root.style.setProperty('--tall', `${tall}px`);
  }

  private get scale(): number {
    return (this.tall - 10) / (FRAME.h + 4);
  }

  /** Стена рисуется под настоящий размер — когда он уже известен */
  paint(): void {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (w < 10 || h < 10) return;
    this.wall?.remove();
    this.wall = picture([0, 0, w, h], 1, (ctx) => drawWall(ctx, w, h), 'gallery__wall');
    this.root.prepend(this.wall);
    // на высокой стене картины висят посередине
    this.strip.style.paddingTop = `${Math.max(4, (h - 22 - FRAME.h * this.scale) / 2)}px`;
  }

  /** Привести стену в соответствие выбору. `quiet` — всё уже висит, без представления */
  set(list: readonly Exhibit[], quiet = false): void {
    const wanted = new Set(list.map((e) => e.key));
    for (const [key, node] of this.hung) {
      if (wanted.has(key)) continue;
      this.hung.delete(key);
      if (quiet) node.remove();
      else {
        // снятая картина места не держит
        Object.assign(node.style, {
          position: 'absolute',
          left: `${node.offsetLeft}px`,
          pointerEvents: 'none',
        });
        node.classList.add('is-leaving');
        setTimeout(() => node.remove(), 230);
      }
    }
    let last: HTMLElement | null = null;
    for (const e of list) {
      let node = this.hung.get(e.key);
      if (!node) {
        node = this.build(e);
        this.hung.set(e.key, node);
        if (quiet) node.style.animation = 'none';
        this.strip.append(node);
        fit(node.querySelector<HTMLElement>('.canvas__label')!);
        if (!quiet)
          this.strip.scrollTo({ left: node.offsetLeft - this.strip.clientWidth / 2, behavior: 'smooth' });
      }
      last = node;
    }
    void last;
    this.spare.hidden = list.length > 0;
  }

  private build(e: Exhibit): HTMLElement {
    const k = this.scale;
    const tone = this.tone++;
    const { plate } = FRAME;
    const label = el(
      'span',
      { class: 'canvas__label', attrs: { lang: e.lang } },
      el('span', { text: e.text }),
    );
    Object.assign(label.style, {
      left: `${(plate.x + 4) * k}px`,
      top: `${(plate.y + 2) * k}px`,
      width: `${(plate.w - 8) * k}px`,
      height: `${(plate.h - 5) * k}px`,
    });
    const parts = [
      picture([0, 0, FRAME.w, FRAME.h + 4], k, (ctx) => drawFrame(ctx, e, tone)),
      label,
      this.drop && el('span', { class: 'canvas__drop' }, icon('cross')),
    ];
    const { drop } = this;
    return drop
      ? button({ class: 'canvas', onClick: () => drop(e.key), label: ru.quiz.unhang(e.text) }, ...parts)
      : el('span', { class: 'canvas' }, ...parts);
  }

  /** Лента с картинами медленно едет: пока ждёшь, стена не стоит */
  drift(): void {
    const { strip } = this;
    const far = strip.scrollWidth - strip.clientWidth;
    if (far > 8)
      strip.animate([{ transform: 'none' }, { transform: `translateX(${-far}px)` }], {
        duration: far * 60,
        iterations: Infinity,
        direction: 'alternate',
        easing: 'ease-in-out',
      });
  }
}

/** Подобрать буквы под табличку: названия тем бывают в сорок букв */
function fit(label: HTMLElement): void {
  for (const size of LETTERS) {
    label.style.fontSize = `${size}px`;
    if (label.scrollWidth <= label.clientWidth && label.scrollHeight <= label.clientHeight) return;
  }
}
