import { palette } from '../config/palette';
import { drawEyes } from '../art/recipes/things';
import {
  dryBrush,
  ellipse,
  fill,
  ink,
  inside,
  mulberry32,
  place,
  polygon,
  seedOf,
  type P2,
  type Rng,
} from '../shared/retroKit';
import { el } from './dom';
import { pixels } from './scale';

/** Где у буквы глаза: доля ширины, высота над строкой и расстояние между ними — в кеглях */
const EYES: Record<string, readonly [x: number, y: number, gap: number]> = {
  С: [0.54, 0.585, 0.19],
  т: [0.5, 0.43, 0.24],
  а: [0.47, 0.435, 0.2],
  у: [0.5, 0.405, 0.42],
  и: [0.5, 0.4, 0.4],
  П: [0.5, 0.6, 0.3],
  з: [0.5, 0.43, 0.18],
};
const NO_EYES = [0.5, 0.42, 0.24] as const;

interface Glyph {
  ch: string;
  w: number;
  seed: number;
  color: string;
  plate: readonly P2[];
}

/**
 * Каменная буква: ночью — лиловая, с глазами, на свету — белая, на цветной плашке и с виноватым
 * взглядом в сторону.
 */
function carve(g: Glyph, size: number, lit: boolean): HTMLCanvasElement {
  const dpr = pixels();
  const canvas = document.createElement('canvas');
  const [W, H] = boxOf(g, size);
  canvas.width = Math.ceil(W * dpr);
  canvas.height = Math.ceil(H * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.translate(W / 2, H / 2);
  const r = mulberry32(g.seed);
  const plate = polygon(...g.plate);
  const base = size * 0.3;
  const n = palette.night;

  if (lit) fill(ctx, place(plate, size * 0.05, size * 0.065), palette.ui.ink);
  fill(ctx, plate, lit ? g.color : n.wall);
  inside(ctx, plate, () => {
    ctx.globalAlpha = lit ? 0.2 : 0.5;
    dryBrush(ctx, { x: -W / 2, y: -H / 2, w: W, h: H }, lit ? palette.ui.ink : n.wallMark, r, 4, {
      angle: -0.3,
      len: [size * 0.4, size * 0.9],
      wide: size * 0.2,
      hair: size * 0.012,
    });
  });

  // буква вырезается отдельно: тень и царапины ложатся только на камень
  const stone = document.createElement('canvas');
  stone.width = canvas.width;
  stone.height = canvas.height;
  const s = stone.getContext('2d')!;
  s.setTransform(ctx.getTransform());
  const font = `900 ${size}px Rubik, sans-serif`;
  const p = lit
    ? { main: palette.ui.card, side: '', light: palette.white }
    : { main: n.statue, side: n.statueSide, light: n.statueLight };
  const side = lit ? palette.ui.promptDeep : p.side;
  s.font = font;
  s.textAlign = 'center';
  s.textBaseline = 'alphabetic';
  s.fillStyle = side;
  s.fillText(g.ch, 0, base);
  s.globalCompositeOperation = 'source-atop';
  s.fillStyle = p.main;
  s.fillText(g.ch, -size * 0.045, base - size * 0.028);
  s.globalAlpha = 0.55;
  dryBrush(s, { x: -W / 2, y: -H / 2, w: W, h: H }, side, r, 5, {
    angle: -0.9,
    len: [size * 0.2, size * 0.5],
    wide: size * 0.1,
    hair: size * 0.011,
  });
  s.globalAlpha = 0.9;
  dryBrush(s, { x: -W / 2, y: -H / 2, w: W, h: H * 0.6 }, p.light, r, 3, {
    angle: -0.9,
    len: [size * 0.16, size * 0.36],
    wide: size * 0.05,
    hair: size * 0.012,
  });

  const [ex, ey, gap] = EYES[g.ch] ?? NO_EYES;
  const eyes = [(ex - 0.5) * g.w, base - ey * size] as const;
  if (!lit) {
    // глазницы вырублены в камне: без них белые глаза кажутся бликами
    s.globalAlpha = 1;
    for (const d of [-1, 1])
      fill(
        s,
        ellipse(eyes[0] + (d * gap * size) / 2, eyes[1] - size * 0.004, size * 0.125, size * 0.088),
        n.socket!,
      );
  }

  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (lit) {
    ctx.strokeStyle = palette.ui.ink;
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.05;
    ctx.strokeText(g.ch, -size * 0.014, base + size * 0.014);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(stone, 0, 0);
  ctx.restore();

  ctx.translate(...eyes);
  if (!lit) {
    const k = size / 74;
    ctx.scale(k, k);
    drawEyes(ctx, 'calm', (gap * size) / 2 / k, 0.75);
  } else {
    // виноватые глаза: «я ничего, я просто буква»
    for (const d of [-1, 1]) {
      const x = (d * gap * size) / 2;
      const e = ellipse(x, 0, size * 0.062, size * 0.068);
      fill(ctx, e, palette.white);
      ink(ctx, e, palette.ui.ink, { w: size * 0.024, off: [0, 0] });
      fill(ctx, ellipse(x + size * 0.026, size * 0.012, size * 0.027, size * 0.032), palette.ui.ink);
    }
  }
  return canvas;
}

const boxOf = (g: Glyph, size: number): [number, number] => [g.w + size * 0.62, size * 1.62];

/** Плашка под буквой — четыре неровных угла */
function plateOf(w: number, size: number, r: Rng): P2[] {
  const j = (): number => (r() - 0.5) * size * 0.16;
  const [a, b] = [w / 2 + size * 0.12, size * 0.62];
  return [
    [-a + j(), -b + j()],
    [a + j(), -b + j()],
    [a + j(), b + j()],
    [-a + j(), b + j()],
  ];
}

/**
 * Живое название: каждая буква — маленькая статуя. В темноте буквы крадутся короткими рывками и светят
 * глазами, в луче — вспыхивают цветом и замирают. То же правило, что и во всей игре.
 */
export class LivingTitle {
  readonly root: HTMLElement;
  private readonly letters: { node: HTMLElement; lit: boolean; at: { x: number; y: number } }[] = [];
  private size = 0;
  private dpr = 0;

  constructor(
    private readonly text: string,
    tag: 'h1' | 'h2' = 'h1',
  ) {
    this.root = el(tag, { class: 'living', attrs: { 'aria-label': text } });
  }

  /** `size` — кегль, CSS px */
  layout(size: number): this {
    const dpr = pixels();
    if (size === this.size && Math.abs(dpr / this.dpr - 1) < 0.04) return this;
    this.size = size;
    this.dpr = dpr;
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = `900 ${size}px Rubik, sans-serif`;
    const r = mulberry32(seedOf(this.text));
    const { titles } = palette;
    this.letters.length = 0;
    this.root.replaceChildren();
    [...this.text].forEach((ch, i) => {
      const w = probe.measureText(ch).width;
      // цвета идут по кругу: у соседних букв они всегда разные
      const color = titles[(i * 5 + 3) % titles.length]!;
      const g: Glyph = { ch, w, seed: 31 + i * 97, color, plate: plateOf(w, size, r) };
      const [W, H] = boxOf(g, size);
      const node = el('span', { class: 'living__letter', attrs: { 'aria-hidden': 'true' } });
      for (const lit of [false, true]) {
        const c = carve(g, size, lit);
        c.className = lit ? 'living__lit' : 'living__night';
        c.style.width = `${W}px`;
        c.style.height = `${H}px`;
        node.append(c);
      }
      Object.assign(node.style, {
        width: `${w + size * 0.16}px`,
        height: `${size * 1.24}px`,
        animationDelay: `${-r() * 9}s`,
        animationDuration: `${4.6 + r() * 3.2}s`,
      });
      node.style.setProperty('--tilt', `${(r() - 0.5) * 9}deg`);
      node.style.setProperty('--jump', `${(r() - 0.5) * size * 0.16}px`);
      this.root.append(node);
      this.letters.push({ node, lit: false, at: { x: 0, y: 0 } });
    });
    this.place();
    return this;
  }

  /**
   * Запомнить, где стоят буквы внутри игры: спрашивать об этом браузер каждый кадр дорого. Место берётся
   * из вёрстки, без анимаций: название ещё въезжает, а светить уже можно.
   */
  place(): void {
    for (const l of this.letters) {
      let [x, y] = [l.node.offsetWidth / 2, l.node.offsetHeight / 2];
      let n: HTMLElement | null = l.node;
      while (n && !n.classList.contains('statuen')) {
        x += n.offsetLeft;
        y += n.offsetTop;
        n = n.offsetParent as HTMLElement | null;
      }
      l.at = { x, y };
    }
  }

  /** Посветить: буквы, до которых достал луч, замирают и вспыхивают цветом */
  light(covers: (x: number, y: number) => boolean): void {
    for (const l of this.letters) {
      const on = covers(l.at.x, l.at.y);
      if (on === l.lit) continue;
      l.lit = on;
      l.node.classList.toggle('is-lit', on);
    }
  }
}
