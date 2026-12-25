import { wallpaper } from '../art/recipes/hall';
import {
  armsItem,
  clockItem,
  maskItem,
  nicheItem,
  picture as framed,
  skyItem,
  type WallItem,
} from '../art/recipes/wallItems';
import type { HallId } from '../config/levels';
import { litPaint, nightPaint, palette, type Paint } from '../config/palette';
import { box, dryBrush, fill, ink, mulberry32, place, rhomb } from '../shared/retroKit';
import { el } from './dom';
import { picture } from './picture';

type Ctx = CanvasRenderingContext2D;

/** Места на стене, CSS px: рейка, на которой висят афиши, и верх деревянных панелей */
export interface WallPlan {
  w: number;
  h: number;
  rail: number;
  dado: number;
  /** что висит над рейкой: у каждого зала свой знак — над его афишей */
  above: readonly { hall: HallId; x: number }[];
}

/** Круг фонаря на стене, CSS px */
export interface Spot {
  x: number;
  y: number;
  r: number;
}

const SIGNS: Record<HallId, WallItem> = {
  foyer: clockItem,
  vases: nicheItem('vase'),
  knights: armsItem,
  masks: maskItem,
  stars: skyItem,
  throne: framed(58, 70, 'portrait', 'oval'),
  depot: framed(74, 58, 'cat'),
};
/** ниже этого места над рейкой для знаков нет, CSS px */
const SIGN_ROOM = 78;

/** Обои здесь крупнее, чем в залах: стоим к стене вплотную */
const NEAR = 1.6;

function drawWall(ctx: Ctx, p: Paint, { w, h, rail, dado, above }: WallPlan): void {
  const lit = p.ink !== null;
  const r = mulberry32(23);
  const deep = lit ? p.skirting : palette.page.deep;
  ctx.save();
  ctx.scale(NEAR, NEAR);
  wallpaper(ctx, p, 'foyer', 0, 0, w / NEAR, dado / NEAR, r);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = lit ? 0.16 : 0.4;
  for (let y = 90; y < dado; y += 170)
    dryBrush(ctx, { x: 0, y, w, h: 70 }, lit ? p.wallMark : p.wallStripe, r, 5, { len: [90, 260], wide: 22 });
  ctx.restore();

  /** Полоса лепнины с тенью под ней */
  const strip = (y: number, tall: number, side: number): void => {
    ctx.globalAlpha = lit ? 0.34 : 0.45;
    fill(ctx, box(0, y + tall + side, w, tall * 0.8), deep);
    ctx.globalAlpha = 1;
    fill(ctx, box(0, y, w, tall), p.cornice);
    fill(ctx, box(0, y + tall, w, side), p.corniceSide);
    if (p.ink)
      for (const at of [y, y + tall + side]) ink(ctx, `M0 ${at} L${w} ${at}`, p.ink, { w: 1.8, off: [0, 0] });
  };
  // карниз с зубчиками
  strip(0, 13, 4);
  for (let x = 5; x < w; x += 24) fill(ctx, box(x, 17, 13, 8), p.cornice);
  // рейка для картин
  strip(rail - 5, 7, 4);
  const room = rail - 5 - 28;
  if (room > SIGN_ROOM)
    for (const { hall, x } of above) {
      const sign = SIGNS[hall];
      ctx.save();
      ctx.translate(x, 28 + room / 2);
      const k = Math.min(1.35, (room - 20) / sign.h);
      ctx.scale(k, k);
      sign.draw(ctx, p, r);
      ctx.restore();
    }

  // панели до самого пола
  fill(ctx, box(0, dado, w, h - dado), p.panel);
  ctx.save();
  ctx.globalAlpha = lit ? 0.3 : 0.4;
  dryBrush(ctx, { x: 0, y: dado, w, h: h - dado }, p.panelLine, r, 6, { len: [120, 320], wide: 26 });
  ctx.restore();
  const n = Math.max(2, Math.round(w / 170));
  const wide = w / n;
  for (let i = 0; i < n; i++) {
    const [x, y, tall] = [i * wide, dado + 26, h - dado - 54];
    if (tall < 24) break;
    ink(ctx, box(x + 11, y, wide - 22, tall), p.panelLine, { w: 2.6, off: [0, 0] });
    ink(ctx, box(x + 20, y + 9, wide - 40, tall - 18), p.panelLine, { w: 1.4, off: [0, 0] });
    for (const edge of [y + 9, y + tall - 9]) fill(ctx, place(rhomb(5, 5), x + wide / 2, edge), p.panelLine);
  }
  strip(dado - 5, 9, 4);
  fill(ctx, box(0, h - 17, w, 17), p.skirting);
  fill(ctx, box(0, h - 18, w, 2.4), p.panelLine);

  if (lit) return;
  // ночью углы тонут в темноте
  const g = ctx.createRadialGradient(
    w / 2,
    h * 0.42,
    Math.min(w, h) * 0.3,
    w / 2,
    h * 0.42,
    Math.hypot(w, h) * 0.62,
  );
  g.addColorStop(0, `${deep}00`);
  g.addColorStop(1, `${deep}d0`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Стена, на которой висят афиши залов. Как всё в этом музее, она нарисована дважды — ночью и на свету;
 * светлая видна только в круге фонаря.
 */
export class PosterWall {
  private readonly halo = el('div', { class: 'wall__halo' });
  readonly root = el('div', { class: 'wall', attrs: { 'aria-hidden': 'true' } }, this.halo);
  private lit: HTMLElement | null = null;

  /** Стена рисуется под настоящий размер — когда он уже известен */
  paint(plan: WallPlan): void {
    const { w, h } = plan;
    const draw = (p: Paint, name: string): HTMLCanvasElement =>
      picture([0, 0, w, h], 1, (ctx) => drawWall(ctx, p, plan), name);
    this.lit = draw(litPaint('foyer'), 'wall__lit');
    this.root.replaceChildren(draw(nightPaint('foyer'), 'wall__night'), this.lit, this.halo);
  }

  aim({ x, y, r }: Spot): void {
    if (this.lit) this.lit.style.clipPath = `circle(${r}px at ${x}px ${y}px)`;
    // не transform: тот едет в своём потоке и на ходу расходится с кругом
    Object.assign(this.halo.style, {
      left: `${x - r}px`,
      top: `${y - r}px`,
      width: `${r * 2}px`,
      height: `${r * 2}px`,
    });
  }
}
