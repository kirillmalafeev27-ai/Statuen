import { alpha, mix, palette } from '../config/palette';
import {
  dryBrush,
  ellipse,
  fill,
  ink,
  inside,
  mulberry32,
  place,
  star,
  type P2,
  type Poly,
  type Rng,
} from '../shared/retroKit';
import { pixels, sharp } from './scale';

/**
 * Бумага афиш: у каждой панели, карточки и кнопки чуть неровные края, мазки сухой кисти, сбитый контур и
 * цветная плашка под низом. Рисует её тот же ретро-кит, что и музей, под точный размер элемента.
 */
export type Paper = keyof typeof looks;

interface Look {
  shape: 'sheet' | 'strip' | 'round' | 'bubble';
  color: string;
  /** мазки поверх заливки */
  brush: string;
  brushA: number;
  /** контур и его толщина */
  ink: string | null;
  w: number;
  /** плашка, сдвинутая вправо вниз */
  plate: { color: string; x: number; y: number } | null;
  /** насколько гуляют углы, CSS px */
  rough: number;
  /** тонкая рамка внутри и её отступ */
  frame: { color: string; at: number; stars?: boolean } | null;
  /** светлая полоска по верхнему краю */
  shine: string | null;
}

const U = palette.ui;
const look = (color: string, o: Partial<Look> = {}): Look => ({
  shape: 'sheet',
  color,
  brush: mix(color, palette.black, 0.25),
  brushA: 0.2,
  ink: U.ink,
  w: 2,
  plate: null,
  rough: 3,
  frame: null,
  shine: null,
  ...o,
});
const button = (color: string, under: string): Look =>
  look(color, { plate: { color: under, x: 4, y: 5 }, shine: mix(color, palette.white, 0.45), w: 2.2 });

const looks = {
  // ── вопрос
  panel: look(U.panel, {
    brush: U.panelLine,
    brushA: 0.26,
    ink: palette.page.deep,
    w: 3,
    rough: 5,
    frame: { color: alpha(U.panelLine, 0.75), at: 9 },
  }),
  header: look(U.header, {
    shape: 'strip',
    brush: U.headerDeep,
    brushA: 0.5,
    ink: null,
    plate: { color: palette.page.deep, x: 3, y: 4 },
  }),
  headerReady: look(U.gold, {
    shape: 'strip',
    brush: U.goldDeep,
    brushA: 0.45,
    ink: null,
    plate: { color: palette.page.deep, x: 3, y: 4 },
  }),
  prompt: look(U.prompt, {
    shape: 'strip',
    brush: U.promptDeep,
    brushA: 0.5,
    ink: null,
    plate: { color: palette.page.deep, x: 3, y: 4 },
  }),
  card: look(U.card, { brush: U.promptDeep, brushA: 0.24, w: 2.3, rough: 2 }),
  cardGood: look(palette.good, { brush: palette.goodDeep, brushA: 0.4, w: 2.3, rough: 2 }),
  cardBad: look(palette.bad, { brush: palette.badDeep, brushA: 0.45, w: 2.3, rough: 2 }),
  /** сбитая плашка под карточкой: карточка съезжает на неё при нажатии */
  under: look(U.cardShadow, { brush: U.cardShadowDeep, brushA: 0.5, ink: null }),
  underDark: look(U.goldDeep, { brush: mix(U.goldDeep, palette.black, 0.3), brushA: 0.5, ink: null }),
  underTeal: look(U.headerDeep, { brush: palette.page.deep, brushA: 0.4, ink: null }),

  // ── кнопки
  gold: look(U.gold, { brush: U.goldDeep, brushA: 0.34, w: 2.4, shine: mix(U.gold, palette.white, 0.5) }),
  cream: look(U.card, { brush: U.promptDeep, brushA: 0.26, w: 2.2 }),
  teal: look(U.header, {
    brush: U.headerDeep,
    brushA: 0.4,
    w: 2.2,
    shine: mix(U.header, palette.white, 0.3),
  }),
  round: { ...button(U.card, U.cardShadow), shape: 'round' as const, brush: U.promptDeep },
  roundDark: look(U.panelLine, {
    shape: 'round',
    brush: U.panel,
    brushA: 0.4,
    ink: null,
    plate: { color: palette.page.deep, x: 2, y: 3 },
  }),
  key: look(U.cardShadow, { shape: 'round', brush: U.cardShadowDeep, brushA: 0.4, ink: null, rough: 1.2 }),

  // ── афиши и плашки
  sheet: look(U.prompt, {
    brush: U.promptDeep,
    brushA: 0.36,
    w: 2.6,
    rough: 5,
    plate: { color: U.red, x: 7, y: 8 },
    frame: { color: U.cardShadow, at: 10, stars: true },
  }),
  sheetPlum: look(U.prompt, {
    brush: U.promptDeep,
    brushA: 0.36,
    w: 2.6,
    rough: 5,
    plate: { color: U.plum, x: 7, y: 8 },
    frame: { color: U.plum, at: 10, stars: true },
  }),
  sheetTeal: look(U.prompt, {
    brush: U.promptDeep,
    brushA: 0.36,
    w: 2.6,
    rough: 5,
    plate: { color: U.header, x: 7, y: 8 },
    frame: { color: U.header, at: 10, stars: true },
  }),
  /** рамка снимка */
  photo: look(U.card, { brush: U.promptDeep, brushA: 0.2, w: 2.4, plate: { color: U.red, x: 6, y: 7 } }),
  bubble: look(U.card, {
    shape: 'bubble',
    brush: U.promptDeep,
    brushA: 0.2,
    w: 2.6,
    plate: { color: U.header, x: 5, y: 6 },
  }),
  hud: look(U.panelDeep, {
    brush: U.panelLine,
    brushA: 0.2,
    ink: null,
    plate: { color: palette.page.deep, x: 3, y: 3 },
  }),
  strip: look(U.header, { shape: 'strip', brush: U.headerDeep, brushA: 0.5, ink: null }),
  stripRed: look(U.red, { shape: 'strip', brush: U.redDeep, brushA: 0.45, ink: null }),
  stripPlum: look(U.plum, {
    shape: 'strip',
    brush: mix(U.plum, palette.black, 0.35),
    brushA: 0.45,
    ink: null,
  }),
  /** тёмная подклейка: текст читается и на полу, и поверх луча */
  stripDark: look(U.panelDeep, { shape: 'strip', brush: U.panelLine, brushA: 0.3, ink: null, rough: 2 }),
  stripCream: look(U.prompt, { shape: 'strip', brush: U.promptDeep, brushA: 0.5, ink: null }),
  ticket: look(U.card, { brush: U.promptDeep, brushA: 0.26, w: 2.2, plate: { color: U.header, x: 4, y: 5 } }),
  /** ярлык темы */
  tag: look(U.card, { brush: U.promptDeep, brushA: 0.2, w: 1.7, rough: 2 }),
  tagOn: look(U.header, { brush: U.headerDeep, brushA: 0.4, w: 1.7, rough: 2 }),
  shelf: look(U.plum, {
    brush: mix(U.plum, palette.black, 0.4),
    brushA: 0.5,
    w: 2,
    rough: 1.4,
    plate: { color: palette.page.deep, x: 2, y: 5 },
    shine: mix(U.plum, palette.white, 0.45),
  }),
  /** музейная табличка с названием */
  label: look(U.prompt, { brush: U.promptDeep, brushA: 0.36, w: 1.5, rough: 1.6 }),
  groove: look(U.promptDeep, { brush: U.goldDeep, brushA: 0.3, ink: U.inkSoft, w: 1.5, rough: 1.4 }),
} satisfies Record<string, Look>;

/** Запас холста вокруг элемента: сюда выходят плашка, контур и рваные концы */
const BLEED = 14;

/** Прямоугольник, вырезанный ножницами: углы гуляют, стороны чуть выгнуты */
function cut(w: number, h: number, rough: number, r: Rng): Poly[] {
  const j = (k = 1): number => (r() - 0.5) * 2 * rough * k;
  const corners: P2[] = [
    [j(), j()],
    [w + j(), j()],
    [w + j(), h + j()],
    [j(), h + j()],
  ];
  const pts: P2[] = [];
  corners.forEach(([x0, y0], i) => {
    const [x1, y1] = corners[(i + 1) % 4]!;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(len / 22));
    const bow = j(0.55);
    const phase = r() * 6;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const out = Math.sin(t * Math.PI) * bow + (k ? Math.sin(t * len * 0.05 + phase) * rough * 0.12 : 0);
      pts.push([x0 + (x1 - x0) * t + ((y1 - y0) / len) * out, y0 + (y1 - y0) * t - ((x1 - x0) / len) * out]);
    }
  });
  return [{ pts, closed: true }];
}

/** Полоса, проведённая широкой кистью: концы рваные, верх и низ почти ровные */
function stroke(w: number, h: number, r: Rng): Poly[] {
  const pts: P2[] = [];
  const top: P2[] = [];
  const n = Math.max(3, Math.round(w / 40));
  for (let i = 0; i <= n; i++) top.push([(i / n) * w, (r() - 0.5) * 2.4]);
  pts.push(...top);
  const teeth = Math.max(4, Math.round(h / 6));
  for (let i = 0; i <= teeth; i++) {
    const y = (i / teeth) * h;
    pts.push([w + (i % 2 ? -1 : 1) * r() * 5 - Math.abs(i / teeth - 0.4) * 4, y]);
  }
  for (let i = n; i >= 0; i--) pts.push([(i / n) * w, h + (r() - 0.5) * 2.4]);
  for (let i = teeth; i >= 0; i--) {
    const y = (i / teeth) * h;
    pts.push([(i % 2 ? 1 : -1) * r() * 5 + Math.abs(i / teeth - 0.6) * 4, y]);
  }
  return [{ pts, closed: true }];
}

function shapeOf(l: Look, w: number, h: number, r: Rng, tail: number | null): Poly[] {
  if (l.shape === 'round') {
    const [e] = ellipse(w / 2, h / 2, w / 2, h / 2);
    const a = r() * 6;
    return [
      {
        closed: true,
        pts: e!.pts.map(([x, y], i) => {
          const k = 1 + (Math.sin(i * 0.5 + a) * l.rough * 0.5) / Math.max(20, w);
          return [w / 2 + (x - w / 2) * k, h / 2 + (y - h / 2) * k] as const;
        }),
      },
    ];
  }
  if (l.shape === 'strip') return stroke(w, h, r);
  const [body] = cut(w, h, Math.min(l.rough, Math.min(w, h) * 0.08), r);
  if (l.shape !== 'bubble' || tail === null) return [body!];
  // хвостик пузыря смотрит влево, к сторожу: он стоит рядом на той же высоте
  const pts = body!.pts.filter(([x, y]) => x > w * 0.1 || y < tail - 13 || y > tail + 11);
  const at = pts.findIndex(([x, y], i) => i > pts.length / 2 && x < w * 0.1 && y < tail);
  pts.splice(at < 0 ? pts.length : at, 0, [0, tail + 9], [-13, tail + 6], [0, tail - 11]);
  return [{ pts, closed: true }];
}

function paint(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  l: Look,
  seed: number,
  tail: number | null,
): void {
  const dpr = pixels();
  canvas.width = Math.ceil((w + BLEED * 2) * dpr);
  canvas.height = Math.ceil((h + BLEED * 2) * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.translate(BLEED, BLEED);
  const r = mulberry32(seed);
  const shape = shapeOf(l, w, h, r, tail);
  if (l.plate) fill(ctx, place(shape, l.plate.x, l.plate.y), l.plate.color);
  fill(ctx, shape, l.color);
  inside(ctx, shape, () => {
    // мазки: чем больше лист, тем их больше, но никогда не сплошь
    ctx.globalAlpha = l.brushA;
    const n = Math.max(2, Math.min(16, Math.round((w * h) / 9000)));
    dryBrush(ctx, { x: -10, y: -6, w: w + 20, h: h + 12 }, l.brush, r, n, {
      angle: l.shape === 'strip' ? 0 : -0.12,
      spread: 0.07,
      len: [Math.min(60, w * 0.5), Math.min(260, w * 0.95)],
      wide: Math.min(18, h * 0.4),
      hair: 0.9,
    });
    if (l.shape === 'strip')
      for (const x of [0, w])
        dryBrush(ctx, { x: x - 14, y: 0, w: 28, h }, l.brush, r, 2, {
          len: [24, 54],
          wide: h * 0.5,
          hair: 1.2,
        });
    ctx.globalAlpha = 1;
    if (l.shine) {
      ctx.globalAlpha = 0.75;
      ink(ctx, `M8 5.5 L${w * (0.4 + r() * 0.2)} 4.5`, l.shine, { w: 2.4, off: [0, 0], taper: 18 });
      ink(ctx, `M${w * 0.66} 4.8 L${w * 0.72} 4.6`, l.shine, { w: 2.2, off: [0, 0], taper: 6 });
      ctx.globalAlpha = 1;
    }
  });
  if (l.frame) {
    const { color, at, stars } = l.frame;
    const inner = cut(w - at * 2, h - at * 2, 1.6, r);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ink(ctx, place(inner, at, at), color, { w: 1.7, off: [0, 0] });
    ctx.restore();
    if (stars)
      inside(ctx, shape, () => {
        for (const [x, y] of [
          [at, at],
          [w - at, at],
          [w - at, h - at],
          [at, h - at],
        ] as const) {
          fill(ctx, ellipse(x, y, 8.5), l.color);
          fill(ctx, place(star(6.4, 5, 0.44), x, y, (r() - 0.5) * 0.6), color);
        }
      });
  }
  if (l.ink) ink(ctx, shape, l.ink, { w: l.w, off: [-1, 1.2], seed });
}

interface Dressed {
  canvas: HTMLCanvasElement;
  kind: Paper;
  seed: number;
  w: number;
  h: number;
}
const dressed = new WeakMap<Element, Dressed>();
let serial = 1;

function draw(node: HTMLElement, d: Dressed): void {
  if (d.w < 2 || d.h < 2) return;
  const tail = node.dataset.tail;
  paint(d.canvas, d.w, d.h, looks[d.kind], d.seed, tail === undefined ? null : Number(tail));
}

/** Размер узнаётся до отрисовки кадра: голых карточек игрок не видит */
const sizes =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((list) => {
        for (const { target } of list) {
          const d = dressed.get(target);
          const node = target as HTMLElement;
          if (!d) continue;
          const [w, h] = [node.offsetWidth, node.offsetHeight];
          if (w === d.w && h === d.h) continue;
          Object.assign(d, { w, h });
          draw(node, d);
        }
      });

/** Одеть элемент в бумагу или сменить её */
export function dress(node: HTMLElement, kind: Paper): void {
  const have = dressed.get(node);
  if (have) {
    if (have.kind === kind) return;
    have.kind = kind;
    draw(node, have);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'paper';
  canvas.setAttribute('aria-hidden', 'true');
  node.classList.add('has-paper');
  node.prepend(canvas);
  dressed.set(node, { canvas, kind, seed: serial++ * 7919, w: 0, h: 0 });
  sharp(canvas, () => redraw(node));
  sizes?.observe(node);
}

/** Перерисовать: у пузыря переехал хвостик */
export function redraw(node: HTMLElement): void {
  const d = dressed.get(node);
  if (d) draw(node, d);
}
