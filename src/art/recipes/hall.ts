/**
 * Зал целиком: паркет, задняя стена и обрез боковых (план 7.5.1–2). Рисуется дважды — ночной и световой
 * краской — в две большие картинки; луч показывает вторую поверх первой. Начало координат — левый дальний
 * угол пола, единицы — 100 на клетку.
 */
import type { HallId } from '../../config/levels';
import { palette, type Paint } from '../../config/palette';
import {
  boomerang,
  box,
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
  star,
  wobble,
  type Poly,
  type Rng,
  type Shape,
} from '../../shared/retroKit';
import { drawMedallion, tileMark } from './medallions';
import {
  armsItem,
  bannerItem,
  clockItem,
  deskItem,
  maskItem,
  nicheItem,
  palmItem,
  picture,
  sconceItem,
  shelfItem,
  skyItem,
  telescopeItem,
  throneItem,
  windowItem,
  type WallItem,
} from './wallItems';

type Ctx = CanvasRenderingContext2D;

export interface HallPlan {
  hall: HallId;
  /** размер пола на экране, клеток */
  cols: number;
  rows: number;
  /** высота задней стены, единиц */
  wall: number;
  side: number;
  front: number;
  /** где выход: в задней стене или, когда зал лежит на боку, в правой */
  door: { wall: 'top' | 'right'; at: number };
  /** ширина стены с дверным проёмом справа */
  doorDepth: number;
  seed: number;
}

/** Обрез стены сверху */
export const CUT = 14;
/** стена ниже этого — сжатая: на невысоких экранах от неё остаются плинтус, полоска обоев и рамки */
const LOW = 100;

/** Проём выхода: ширина, высота и форма верха */
export interface DoorSize {
  w: number;
  h: number;
  arch: boolean;
}
/** В задней стене дверь широкая; на сжатой стене — прямая. Сбоку стоит узкая арка */
export function doorSize({ door, wall }: Pick<HallPlan, 'door' | 'wall'>): DoorSize {
  if (door.wall === 'right') return { w: 66, h: 128, arch: true };
  return wall < LOW ? { w: 88, h: wall - 12, arch: false } : { w: 88, h: 122, arch: true };
}
/** Начало боковой двери: середина порога, от угла зала */
export const sideDoorAt = (o: HallPlan): { x: number; y: number } => ({
  x: o.cols * 100 + 4 + (o.doorDepth - 4) / 2,
  y: o.door.at * 100 + 94,
});

export interface HallBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}
export function hallBounds(o: HallPlan): HallBounds {
  const right = o.door.wall === 'right' ? o.doorDepth : o.side;
  return {
    x: -o.side,
    y: -o.wall - CUT,
    w: o.side + o.cols * 100 + right,
    h: o.wall + CUT + o.rows * 100 + o.front,
  };
}

/** Окна: под ними лунный свет ложится на пол, а в финале за ними встаёт солнце */
export interface WindowPlace {
  x: number;
  y: number;
  w: number;
}
const WINDOW = { tall: [62, 98], low: [48, 30] } as const;
export const windowSize = (wall: number): readonly [number, number] =>
  wall < LOW ? WINDOW.low : WINDOW.tall;
/** То же окно утром: в финале ложится поверх ночного */
export function drawDawnWindow(ctx: Ctx, p: Paint, wall: number): void {
  windowItem(...windowSize(wall), 'dawn').draw(ctx, p, mulberry32(3));
}

// ─────────────────────────── пол ───────────────────────────

function drawFloor(ctx: Ctx, p: Paint, o: HallPlan, rng: Rng): void {
  const [w, h] = [o.cols * 100, o.rows * 100];
  const lit = p.ink !== null;
  const mark = tileMark(o.hall);
  for (let y = 0; y < o.rows; y++)
    for (let x = 0; x < o.cols; x++) {
      const odd = (x + y) % 2 === 1;
      const [px, py] = [x * 100, y * 100];
      ctx.fillStyle = odd ? p.floorB : p.floorA;
      ctx.fillRect(px, py, 100.5, 100.5);
      // дощечки паркета: в соседних клетках лежат поперёк
      for (let i = 0; i < 4; i++) {
        ctx.globalAlpha = rng() * (lit ? 0.17 : 0.3);
        ctx.fillStyle = rng() > 0.45 ? p.floorBrush : odd ? p.floorA : p.inlayLight;
        if (odd) ctx.fillRect(px + i * 25, py, 25, 100);
        else ctx.fillRect(px, py + i * 25, 100, 25);
      }
      ctx.globalAlpha = lit ? 0.2 : 0.34;
      ctx.fillStyle = p.inlay;
      for (let i = 1; i < 4; i++)
        if (odd) ctx.fillRect(px + i * 25 - 0.5, py + 1, 1, 98);
        else ctx.fillRect(px + 1, py + i * 25 - 0.5, 98, 1);
      // стык внахлёст
      for (let i = 0; i < 4; i++) {
        const at = 18 + rng() * 64;
        if (odd) ctx.fillRect(px + i * 25, py + at, 25, 1);
        else ctx.fillRect(px + at, py + i * 25, 1, 25);
      }
      ctx.globalAlpha = 1;
    }
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const r = (Math.min(o.cols, o.rows) * 100 * 0.306) / 100;
  ctx.scale(r, r);
  drawMedallion(ctx, p, o.hall);
  ctx.restore();
  ctx.save();
  for (let y = 0; y < o.rows; y++)
    for (let x = 0; x < o.cols; x++) {
      const odd = (x + y) % 2 === 1;
      // под медальоном вставок нет
      if (Math.hypot(x + 0.5 - o.cols / 2, y + 0.5 - o.rows / 2) * 100 < r * 100) continue;
      ctx.globalAlpha = lit ? 0.6 : 0.85;
      fill(ctx, place(mark, x * 100 + 50, y * 100 + 50), odd ? p.inlayLight : p.inlay);
    }
  ctx.restore();
  // кайма по краю
  ctx.save();
  ctx.globalAlpha = lit ? 0.72 : 0.9;
  ctx.fillStyle = p.border;
  const [a, t] = [5, 11];
  for (const [x, y, bw, bh] of [
    [a, a, w - a * 2, t],
    [a, h - a - t, w - a * 2, t],
    [a, a + t, t, h - (a + t) * 2],
    [w - a - t, a + t, t, h - (a + t) * 2],
  ] as const)
    ctx.fillRect(x, y, bw, bh);
  ctx.globalAlpha = 1;
  const m = a + t / 2;
  const tooth = o.hall === 'stars' ? star(4.6, 4, 0.4) : o.hall === 'masks' ? boomerang(4.4) : rhomb(4, 4);
  for (let x = 25; x < w; x += 25) for (const y of [m, h - m]) fill(ctx, place(tooth, x, y), p.borderMark);
  for (let y = 25; y < h; y += 25) for (const x of [m, w - m]) fill(ctx, place(tooth, x, y), p.borderMark);
  ctx.restore();
  // сухая кисть и потёртости
  ctx.save();
  ctx.globalAlpha = lit ? 0.32 : 0.5;
  dryBrush(ctx, { x: 0, y: 0, w, h }, p.floorBrush, rng, 26, {
    angle: -0.12,
    spread: 0.25,
    len: [70, 210],
    wide: 20,
    hair: 1.3,
  });
  ctx.globalAlpha = lit ? 0.3 : 0.28;
  dryBrush(ctx, { x: 0, y: 0, w, h }, p.inlayLight, rng, 18, {
    angle: -0.2,
    spread: 0.3,
    len: [60, 170],
    wide: 16,
    hair: 1.2,
  });
  ctx.restore();
  // от стен на пол ложится тень
  const shade = (x: number, y: number, sw: number, sh: number, gx: number, gy: number, k: number): void => {
    const g = ctx.createLinearGradient(
      x + (gx > 0 ? 0 : gx < 0 ? sw : 0),
      y,
      x + (gx > 0 ? sw : 0),
      y + (gy ? sh : 0),
    );
    const c = lit ? p.skirting : palette.page.deep;
    g.addColorStop(
      0,
      `${c}${Math.round(k * 255)
        .toString(16)
        .padStart(2, '0')}`,
    );
    g.addColorStop(1, `${c}00`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, sw, sh);
  };
  shade(0, 0, w, 46, 0, 1, lit ? 0.42 : 0.72);
  shade(0, 0, 30, h, 1, 0, lit ? 0.24 : 0.5);
}

// ─────────────────────────── стена ───────────────────────────

/** Обои зала: косые полосы и узор, у запасников — кирпич */
export function wallpaper(
  ctx: Ctx,
  p: Paint,
  hall: HallId,
  x0: number,
  y0: number,
  w: number,
  h: number,
  rng: Rng,
): void {
  const lit = p.ink !== null;
  fill(ctx, box(x0, y0, w, h), p.wall);
  if (hall === 'depot') {
    // кирпич
    const bh = 13;
    for (let r = 0; r * bh < h; r++)
      for (let x = x0 - (r % 2 ? 17 : 0); x < x0 + w; x += 34) {
        ctx.globalAlpha = 0.25 + rng() * 0.6;
        ctx.fillStyle = rng() > 0.86 ? p.wallMark : p.wallStripe;
        ctx.fillRect(x + 1, y0 + r * bh + 1, 32, bh - 2);
      }
    ctx.globalAlpha = 1;
    return;
  }
  // широкие, чуть косые полосы
  for (let x = x0 - 40; x < x0 + w + 40; x += 68)
    fill(
      ctx,
      wobble(polygon([x, y0 + h], [x + 7, y0], [x + 41, y0], [x + 34, y0 + h]), 3, 0.6),
      p.wallStripe,
    );
  const sprig =
    'M0 11 C-1 4 -1 -4 0 -12 M0 5 C-6 4 -9 0 -9 -4 C-4 -4 0 0 0 5 M0 1 C6 0 9 -4 9 -8 C4 -8 0 -4 0 1 M0 -6 C-5 -7 -7 -10 -7 -13 C-3 -13 0 -10 0 -6';
  ctx.globalAlpha = lit ? (hall === 'stars' || hall === 'throne' ? 0.85 : 0.6) : 0.9;
  for (let r = 0, y = y0 + 16; y < y0 + h - 4; r++, y += 27)
    for (let x = x0 + 17 + (r % 2 ? 34 : 0); x < x0 + w; x += 68) {
      const [jx, jy] = [x + (rng() - 0.5) * 3, y + (rng() - 0.5) * 3];
      const m: Shape =
        hall === 'foyer'
          ? star(6, 8, 0.42)
          : hall === 'masks'
            ? boomerang(6.4)
            : hall === 'stars'
              ? star(5.4, r % 2 ? 4 : 5, 0.4)
              : hall === 'knights'
                ? 'M-1.6 -7 L1.6 -7 L1.6 -2 L5.6 -2 L5.6 1.2 L1.6 1.2 L1.6 7 L-1.6 7 L-1.6 1.2 L-5.6 1.2 L-5.6 -2 L-1.6 -2 Z'
                : hall === 'throne'
                  ? 'M-7 5 L-8 -5 L-3.6 0 L0 -7 L3.6 0 L8 -5 L7 5 Z'
                  : 'M0 0 Z';
      if (hall === 'vases') ink(ctx, place(sprig, jx, jy), p.wallMark, { w: 2, off: [0, 0] });
      else fill(ctx, place(m, jx, jy, hall === 'masks' ? rng() * 6 : 0), p.wallMark);
    }
  ctx.globalAlpha = 1;
}

function itemsOf(o: HallPlan, rng: Rng): WallItem[] {
  const tall = windowItem(...WINDOW.tall, 'moon');
  const city = windowItem(...WINDOW.tall, 'city');
  const pic = (w: number, h: number, name?: string, kind?: 'rect' | 'oval' | 'arch'): WallItem =>
    picture(w, h, name, kind);
  const flip = rng() > 0.5;
  const lists: Record<HallId, WallItem[]> = {
    foyer: [
      palmItem,
      tall,
      pic(76, 56, 'shapes'),
      clockItem,
      city,
      deskItem,
      pic(50, 62, 'face', 'oval'),
      sconceItem,
      palmItem,
      pic(70, 52),
    ],
    vases: [
      nicheItem('vase'),
      tall,
      pic(82, 54, 'fish'),
      nicheItem('egg'),
      city,
      nicheItem('vase'),
      pic(54, 64, 'fields'),
      nicheItem('clock'),
      tall,
    ],
    knights: [
      bannerItem('rhomb'),
      tall,
      armsItem,
      pic(56, 66, 'portrait', 'oval'),
      city,
      armsItem,
      bannerItem('rhomb'),
      pic(76, 54, 'hills'),
      sconceItem,
    ],
    masks: [
      maskItem,
      tall,
      maskItem,
      pic(64, 62, 'face'),
      maskItem,
      city,
      pic(76, 54, 'boomer'),
      maskItem,
      maskItem,
      pic(50, 60, 'mobile'),
    ],
    stars: [
      bannerItem('star'),
      tall,
      skyItem,
      telescopeItem,
      city,
      pic(66, 60, 'mobile', 'oval'),
      bannerItem('star'),
      tall,
      pic(70, 52, 'hills'),
    ],
    throne: [
      bannerItem('crown'),
      tall,
      pic(58, 68, 'portrait', 'oval'),
      throneItem,
      city,
      bannerItem('crown'),
      pic(58, 68, 'cat', 'oval'),
      sconceItem,
      bannerItem('crown'),
    ],
    depot: [
      shelfItem(176),
      pic(62, 50, 'cat'),
      shelfItem(150),
      city,
      shelfItem(120),
      pic(52, 60, 'boat', 'arch'),
      shelfItem(150),
    ],
  };
  const list = lists[o.hall];
  return flip && o.hall !== 'throne' ? [...list].reverse() : list;
}

/** Сжатая стена: мелкие рамки и форточки */
function lowItems(rng: Rng): WallItem[] {
  const names = ['shapes', 'hills', 'fields', 'boomer', 'boat', 'fish', 'cat'];
  return Array.from({ length: 12 }, (_, i) =>
    i % 3 === 1
      ? windowItem(...WINDOW.low, 'city')
      : picture(30 + rng() * 14, 24, names[Math.floor(rng() * names.length)]!),
  );
}

/** Разложить вещи по стене, обходя дверь */
function layout(o: HallPlan, rng: Rng): { item: WallItem; x: number }[] {
  const w = o.cols * 100;
  const low = o.wall < LOW;
  const spans: [number, number][] =
    o.door.wall === 'top'
      ? [
          [8, o.door.at * 100 + 50 - doorSize(o).w / 2 - 20],
          [o.door.at * 100 + 50 + doorSize(o).w / 2 + 20, w - 8],
        ]
      : [[8, w - 8]];
  const queue = low ? lowItems(rng) : itemsOf(o, rng);
  const out: { item: WallItem; x: number }[] = [];
  const gap = low ? 22 : 16;
  for (const [a, b] of spans) {
    const row: WallItem[] = [];
    let used = 0;
    for (let i = 0; i < queue.length;) {
      const it = queue[i]!;
      if (used + it.w + gap > b - a) {
        i++;
        continue;
      }
      row.push(it);
      used += it.w + gap;
      queue.splice(i, 1);
    }
    const air = (b - a - used + gap * row.length) / (row.length + 1);
    let x = a;
    for (const item of row) {
      x += air + item.w / 2;
      out.push({ item, x });
      x += item.w / 2;
    }
  }
  return out;
}

function drawBackWall(ctx: Ctx, p: Paint, o: HallPlan, rng: Rng): WindowPlace[] {
  const lit = p.ink !== null;
  const w = o.cols * 100;
  const low = o.wall < LOW;
  const right = o.door.wall === 'right' ? o.doorDepth : o.side;
  const [x0, full] = [-o.side, w + o.side + right];
  const top = -o.wall;
  const [skirt, dado, crown] = low ? [8, 0, 9] : [13, 40, 17];
  wallpaper(ctx, p, o.hall, x0, top, full, o.wall, rng);
  // тень под карнизом и у пола
  const g = ctx.createLinearGradient(0, top, 0, 0);
  const deep = lit ? p.skirting : palette.page.deep;
  g.addColorStop(0, `${deep}88`);
  g.addColorStop(0.24, `${deep}00`);
  g.addColorStop(0.7, `${deep}00`);
  g.addColorStop(1, `${deep}55`);
  ctx.fillStyle = g;
  ctx.fillRect(x0, top, full, o.wall);
  // панели
  if (dado) {
    fill(ctx, box(x0, -skirt - dado, full, dado), p.panel);
    for (let x = x0 + 6; x < x0 + full; x += 50) {
      const panel = box(x, -skirt - dado + 8, 42, dado - 13);
      if (lit) ink(ctx, panel, p.panelLine, { w: 2, off: [0, 0] });
      else ink(ctx, panel, p.panelLine, { w: 1.6, off: [0, 0] });
      fill(ctx, place(rhomb(5, 7), x + 21, -skirt - dado / 2 + 1), p.panelLine);
    }
    fill(ctx, box(x0, -skirt - dado - 4, full, 6), p.cornice);
    fill(ctx, box(x0, -skirt - dado + 1, full, 2.4), p.corniceSide);
  }
  fill(ctx, box(x0, -skirt, full, skirt), p.skirting);
  fill(ctx, box(x0, -skirt, full, 2), p.panelLine);
  // карниз с зубчиками
  fill(ctx, box(x0, top, full, crown), p.cornice);
  fill(ctx, box(x0, top + crown - 4, full, 5), p.corniceSide);
  if (!low) for (let x = x0 + 4; x < x0 + full; x += 17) fill(ctx, box(x, top + 6, 9, 6.5), p.corniceSide);
  const windows: WindowPlace[] = [];
  for (const { item, x } of layout(o, rng)) {
    ctx.save();
    const room = o.wall - crown - skirt - dado;
    const hang = -skirt - dado - room / 2 + (item.window ? 6 : item.h > room ? 4 : 2);
    ctx.translate(x, item.floor ? -item.h / 2 - 2 : hang);
    item.draw(ctx, p, rng);
    ctx.restore();
    if (item.window) windows.push({ x, y: hang, w: item.w });
  }
  // занавес в углах
  if (!low)
    for (const s of [0, 1]) {
      ctx.save();
      ctx.translate(s ? w : 0, 0);
      if (s) ctx.scale(-1, 1);
      if (o.hall === 'depot') drawCrates(ctx, p, s ? right : o.side);
      else drawDrape(ctx, p, o.wall, s ? right : o.side);
      ctx.restore();
    }
  if (lit) {
    ink(ctx, `M${x0} -0.5 L${x0 + full} -0.5`, p.ink, { w: 2.2, off: [0, 0], taper: 1 });
    ink(ctx, `M${x0} ${top + crown} L${x0 + full} ${top + crown}`, p.ink, { w: 1.7, off: [0, 0], taper: 1 });
  }
  return windows;
}

/** Угол запасников: занавеса тут нет, зато громоздятся ящики со стрелками «верх» и бокалами «стекло» */
function drawCrates(ctx: Ctx, p: Paint, side: number): void {
  const crate = (x: number, y: number, w: number, h: number, mark: 'up' | 'glass' | null): void => {
    const b = box(x, y - h, w, h);
    const body = flatShape(ctx, b, {
      fill: p.wood,
      side: p.woodSide,
      shade: 6,
      light: p.gold,
      ink: p.ink,
      w: 2.4,
      amp: 0.7,
    });
    inside(ctx, body, () => {
      for (let k = 1; k < 4; k++) fill(ctx, box(x, y - h + (h * k) / 4, w, 1.6), p.woodSide);
      for (const at of [x, x + w - 7]) fill(ctx, box(at, y - h, 7, h), p.frameSide);
    });
    if (p.ink)
      for (const at of [x + 7, x + w - 7]) ink(ctx, `M${at} ${y - h} L${at} ${y}`, p.ink, { w: 1.5 });
    if (!mark) return;
    const [cx, cy, r] = [x + w / 2, y - h / 2, Math.min(w, h) * 0.3];
    fill(ctx, box(cx - r - 3, cy - r - 2, r * 2 + 6, r * 2 + 4), p.art[4]);
    const sign = p.ink ? p.art[0] : p.woodSide;
    if (mark === 'up')
      for (const d of [-0.5, 0.5]) {
        const ax = cx + d * r * 1.1;
        fill(
          ctx,
          polygon([ax - r * 0.42, cy - r * 0.1], [ax, cy - r * 0.8], [ax + r * 0.42, cy - r * 0.1]),
          sign,
        );
        fill(ctx, box(ax - r * 0.13, cy - r * 0.15, r * 0.26, r * 0.85), sign);
      }
    else {
      const bowl = `M${cx - r * 0.55} ${cy - r * 0.8} L${cx + r * 0.55} ${cy - r * 0.8} Q${cx + r * 0.5} ${cy + r * 0.1} ${cx} ${cy + r * 0.14} Q${cx - r * 0.5} ${cy + r * 0.1} ${cx - r * 0.55} ${cy - r * 0.8} Z`;
      fill(ctx, bowl, sign);
      fill(ctx, box(cx - r * 0.09, cy, r * 0.18, r * 0.7), sign);
      fill(ctx, box(cx - r * 0.42, cy + r * 0.62, r * 0.84, r * 0.18), sign);
    }
  };
  const x0 = -side - 4;
  const n = Math.max(1, Math.round((side + 34) / 62));
  const w = (side + 34) / n;
  for (let i = 0; i < n; i++) crate(x0 + i * w, -2, w - 2, 52 - i * 5, i % 2 ? 'glass' : 'up');
  for (let i = 0; i < n; i++)
    crate(x0 + i * w + 5, -54 + i * 5, w * 0.72, 38, i % 2 ? null : n > 1 ? 'up' : 'glass');
  crate(x0 + 4, -92, Math.min(40, w * 0.62), 27, null);
}

/** Штора в углу зала, подхваченная шнуром */
function drawDrape(ctx: Ctx, p: Paint, wall: number, side: number): void {
  const [t, b] = [-wall + 13, -4];
  const m = t + (b - t) * 0.62;
  const cloth = flatShape(
    ctx,
    `M${-side - 4} ${t} L31 ${t} C30 ${t + 40} 22 ${m - 24} 5 ${m} C13 ${m + 18} 16 ${b - 22} 15 ${b} L${-side - 4} ${b} Z`,
    { fill: p.drape, side: p.drapeSide, shade: 7, ink: p.ink, w: 2.4, amp: 0.8 },
  );
  inside(ctx, cloth, () => {
    for (const [x, k] of [
      [-14, 0],
      [-3, 1],
      [9, 1],
      [20, 1],
    ] as const)
      ink(
        ctx,
        `M${x} ${t} C${x - 1} ${t + 40} ${x - 7 * k} ${m - 20} ${x - 14 * k - 3} ${m} C${x - 9 * k} ${m + 16} ${x - 5 * k} ${b - 20} ${x - 4 * k} ${b}`,
        p.drapeSide,
        { w: 3, off: [0, 0] },
      );
  });
  flatShape(ctx, polygon([-side - 6, m - 3], [7, m - 5], [8, m + 3], [-side - 6, m + 5]), {
    fill: p.gold,
    side: p.goldSide,
    shade: 2,
    ink: p.ink,
    w: 1.8,
  });
  // ламбрекен
  const val = flatShape(
    ctx,
    `M${-side - 4} ${t - 4} L46 ${t - 4} L46 ${t + 9} Q38 ${t + 20} 30 ${t + 10} Q21 ${t + 23} 12 ${t + 11} Q3 ${t + 24} -7 ${t + 11} Q-16 ${t + 24} ${-side - 4} ${t + 11} Z`,
    {
      fill: p.drape,
      side: p.drapeSide,
      shade: 5,
      ink: p.ink,
      w: 2.2,
      amp: 0.5,
    },
  );
  inside(ctx, val, () => fill(ctx, box(-side - 6, t - 5, 70, 5), p.gold));
}

// ─────────────────────────── обрез стен ───────────────────────────

/** Музей показан в разрезе: по верху стен идёт тёмный обрез со светлой кромкой */
function drawCut(ctx: Ctx, p: Paint, o: HallPlan): void {
  const [w, h] = [o.cols * 100, o.rows * 100];
  const right = o.door.wall === 'right' ? o.doorDepth : o.side;
  const topY = -o.wall - CUT;
  const lit = p.ink !== null;
  const edge = (s: string, k = 2.6): void => ink(ctx, s, p.cutEdge, { w: k, off: [0, 0], taper: 1 });
  fill(ctx, box(-o.side, topY, o.side + w + right, CUT), p.cut);
  edge(`M${-o.side} ${-o.wall - 1} L${w + right} ${-o.wall - 1}`);
  // боковые стены: толщина, кирпичики и кромка
  const wallStrip = (x: number, sw: number, inner: number): void => {
    fill(ctx, box(x, 0, sw, h + o.front), p.cut);
    ctx.save();
    ctx.globalAlpha = lit ? 0.5 : 0.75;
    for (let y = 10; y < h + o.front; y += 44) fill(ctx, box(x + 6, y, sw - 12, 1.8), p.corniceSide);
    ctx.restore();
    fill(ctx, box(inner - 4, 0, 8, h), p.corniceSide);
    edge(`M${inner} 0 L${inner} ${h}`, 3);
  };
  wallStrip(-o.side, o.side - 4, -4);
  if (o.door.wall === 'right') drawSideDoorWall(ctx, p, o, w, right, h);
  else wallStrip(w + 4, right - 4, w + 4);
  // передняя стена
  fill(ctx, box(-o.side, h + 4, o.side + w + right, o.front - 4), p.cut);
  fill(ctx, box(-4, h, w + 8, 8), p.corniceSide);
  edge(`M-4 ${h + 4} L${w + 4} ${h + 4}`, 3);
}

/**
 * Правая стена зала, который лежит на боку. Сама она видна только торцом, поэтому у выхода в ней ниша:
 * кусок стены лицом к зрителю, а в нём арка с дверью.
 */
function drawSideDoorWall(ctx: Ctx, p: Paint, o: HallPlan, w: number, right: number, h: number): void {
  const door = doorSize(o);
  const { x, y: base } = sideDoorAt(o);
  const top = base - door.h - 34;
  for (const [y0, y1] of [
    [0, Math.max(0, top)],
    [base, h + o.front],
  ] as const) {
    if (y1 - y0 < 2) continue;
    drawFoldedWall(ctx, p, w + 4, right - 4, y0, y1);
    fill(ctx, box(w, y0, 8, Math.min(y1, h) - y0), p.corniceSide);
    ink(ctx, `M${w + 4} ${y0} L${w + 4} ${Math.min(y1, h)}`, p.cutEdge, { w: 3, off: [0, 0], taper: 1 });
  }
  // стена ниши: те же обои, панели и плинтус, что и позади
  const [nx, nw] = [w + 4, right - 4];
  const niche = box(nx, top, nw, base - top);
  fill(ctx, niche, p.wall);
  inside(ctx, niche, () => {
    for (let k = nx; k < nx + nw; k += 28) fill(ctx, box(k, top, 14, base - top), p.wallStripe);
    fill(ctx, box(nx, base - 53, nw, 40), p.panel);
    fill(ctx, box(nx, base - 57, nw, 5), p.cornice);
    fill(ctx, box(nx, base - 13, nw, 13), p.skirting);
    fill(ctx, box(nx, top, nw, 9), p.cornice);
    fill(ctx, box(nx, top + 9, nw, 3), p.corniceSide);
  });
  ink(ctx, `M${nx} ${top} L${nx + nw} ${top}`, p.cutEdge, { w: 2.6, off: [0, 0], taper: 1 });
  ink(ctx, `M${nx + nw - 1} ${top} L${nx + nw - 1} ${base}`, p.cutEdge, { w: 2.6, off: [0, 0], taper: 1 });
  // коврик от порога в зал
  const mat = polygon([w - 40, base - 42], [w + 6, base - 46], [w + 6, base + 3], [w - 40, base - 1]);
  flatShape(ctx, mat, { fill: p.drape, side: p.drapeSide, shade: 4, ink: p.ink, w: 2 });
  ctx.save();
  ctx.translate(x, base);
  drawDoor(ctx, p, door);
  ctx.restore();
  // ступенька
  flatShape(ctx, box(nx - 6, base - 3, nw + 6, 9), {
    fill: p.frame,
    side: p.frameSide,
    shade: 3,
    ink: p.ink,
    w: 2.2,
  });
}

/**
 * Боковая стена, отогнутая наружу, как у бумажного театра: от пола к краю идут плинтус, панели, рейка,
 * обои и карниз. Картины видны почти с ребра.
 */
function drawFoldedWall(ctx: Ctx, p: Paint, x: number, depth: number, y0: number, y1: number): void {
  const lit = p.ink !== null;
  const high = y1 - y0;
  const [skirt, dado, rail, crown] = [7, 21, 4, 11];
  const paper = x + skirt + dado + rail;
  const eave = x + depth - crown;
  const all = box(x, y0, depth, high);
  fill(ctx, all, p.wall);
  inside(ctx, all, () => {
    for (let y = y0 - 7; y < y1; y += 28) fill(ctx, box(paper, y, eave - paper, 14), p.wallStripe);
    fill(ctx, box(x, y0, skirt, high), p.skirting);
    fill(ctx, box(x + skirt, y0, dado, high), p.panel);
    for (let y = y0 + 5; y < y1; y += 50)
      ink(ctx, box(x + skirt + 5, y, dado - 10, 40), p.panelLine, { w: 1.6, off: [0, 0] });
    fill(ctx, box(x + skirt + dado, y0, rail, high), p.cornice);
    fill(ctx, box(x + skirt + dado, y0, 1.6, high), p.corniceSide);
    // картины: рама, полоска холста, блик
    const room = eave - paper;
    if (high > 130)
      for (let i = 0, y = y0 + 46; y + 66 < y1; y += 132, i++) {
        const frame = box(paper + room * 0.2, y, room * 0.62, 62);
        flatShape(ctx, frame, { fill: p.frame, side: p.frameSide, shade: 3, ink: p.ink, w: 1.8, amp: 0.5 });
        fill(ctx, box(paper + room * 0.34, y + 7, room * 0.34, 48), p.art[i % 4]!);
        fill(ctx, ellipse(paper + room * 0.5, y + 22 + (i % 2) * 14, 5, 9), p.art[(i + 3) % 5]!);
      }
    fill(ctx, box(eave, y0, crown, high), p.cornice);
    fill(ctx, box(eave, y0, 3, high), p.corniceSide);
    for (let y = y0 + 4; y < y1; y += 17) fill(ctx, box(eave + 4, y, 5, 9), p.corniceSide);
    // стена стоит боком к окнам: она темнее задней, а у пола и под карнизом лежит тень
    const g = ctx.createLinearGradient(x, 0, x + depth, 0);
    const deep = p.cut;
    g.addColorStop(0, `${deep}aa`);
    g.addColorStop(0.42, `${deep}${lit ? '3c' : '55'}`);
    g.addColorStop(0.8, `${deep}${lit ? '46' : '60'}`);
    g.addColorStop(1, `${deep}99`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y0, depth, high);
  });
  ink(ctx, `M${x + depth - 1} ${y0} L${x + depth - 1} ${y1}`, p.cutEdge, { w: 2.4, off: [0, 0], taper: 1 });
}

// ─────────────────────────── дверь выхода ───────────────────────────

/** Закрытая дверь вместе с наличником. Начало — середина порога */
export function drawDoor(ctx: Ctx, p: Paint, size: DoorSize): void {
  const { w, h, arch } = size;
  const frame = arch
    ? `M${-w / 2 - 9} 0 L${-w / 2 - 9} ${-h * 0.72} C${-w / 2 - 9} ${-h * 1.12} ${w / 2 + 9} ${-h * 1.12} ${w / 2 + 9} ${-h * 0.72} L${w / 2 + 9} 0 Z`
    : box(-w / 2 - 7, -h - 6, w + 14, h + 6);
  flatShape(ctx, frame, { fill: p.frame, side: p.frameSide, shade: 6, ink: p.ink, w: 2.8 });
  const hole = doorHole(size);
  fill(ctx, hole, p.wood);
  inside(ctx, hole, () => {
    fill(ctx, box(0, -h, w, h), p.woodSide);
    const wide = w / 2 - 14;
    for (const s of [-1, 1]) {
      const leaf = (y: number, k: number): Poly[] => box(s > 0 ? 7 : -7 - wide, y, wide, k);
      if (arch) ink(ctx, leaf(-h * 0.84, h * 0.44), p.ink ?? p.panelLine, { w: 2, off: [0, 0] });
      ink(ctx, leaf(arch ? -h * 0.32 : -h + 8, arch ? h * 0.24 : h - 14), p.ink ?? p.panelLine, {
        w: 2,
        off: [0, 0],
      });
      fill(ctx, ellipse(s * 5, -h * 0.36, 3), p.gold);
    }
  });
  if (p.ink) {
    ink(ctx, hole, p.ink, { w: 2 });
    ink(ctx, `M0 0 L0 ${-h * 0.98}`, p.ink, { w: 2, off: [0, 0] });
  } else ink(ctx, `M0 0 L0 ${-h * 0.98}`, p.panelLine, { w: 2, off: [0, 0] });
}

const doorHole = ({ w, h, arch }: DoorSize): Poly[] | string =>
  arch
    ? `M${-w / 2} 0 L${-w / 2} ${-h * 0.7} C${-w / 2} ${-h * 1.04} ${w / 2} ${-h * 1.04} ${w / 2} ${-h * 0.7} L${w / 2} 0 Z`
    : box(-w / 2, -h, w, h);

/** Открытый выход: за порогом рассвет. Светится сам, поэтому одинаков в темноте и на свету */
export function drawDoorOpen(ctx: Ctx, size: DoorSize): void {
  const { w, h, arch } = size;
  const hole = doorHole(size);
  const [d0, d1, d2] = palette.dawn;
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, d2);
  g.addColorStop(0.55, d1);
  g.addColorStop(1, d0);
  fill(ctx, hole, g);
  inside(ctx, hole, () => {
    ctx.globalAlpha = 0.5;
    for (let i = -5; i <= 5; i++) fill(ctx, place('M-3 0 L-9 -150 L9 -150 L3 0 Z', 0, -h * 0.2, i * 0.3), d0);
    ctx.globalAlpha = 1;
    fill(ctx, ellipse(0, -h * 0.2, Math.min(h * 0.2, w * 0.3)), palette.beam.hot);
    // крыши и деревья
    fill(
      ctx,
      `M${-w} 4 L${-w} ${-h * 0.18} L-30 ${-h * 0.24} L-22 ${-h * 0.16} L-8 ${-h * 0.19} L4 ${-h * 0.12} L20 ${-h * 0.21} L30 ${-h * 0.15} L${w} ${-h * 0.2} L${w} 4 Z`,
      palette.hero.coatSide,
    );
    // створки распахнуты внутрь
    for (const s of [-1, 1])
      fill(
        ctx,
        polygon(
          [(s * w) / 2, 2],
          [(s * w) / 2 - s * 0.15 * w, -7],
          [(s * w) / 2 - s * 0.15 * w, -h * (arch ? 0.86 : 1)],
          [(s * w) / 2, -h * 1.1],
        ),
        palette.hero.boot,
      );
  });
  ink(ctx, hole, palette.hero.ink, { w: 2.4, off: [0, 0] });
}

/** Табличка «Ausgang»: пока ключи не собраны — тусклая, потом горит зелёным */
export const PLAQUE = { w: 126, h: 34 };
export function drawPlaque(ctx: Ctx, on: boolean): void {
  const { w, h } = PLAQUE;
  const { exit, exitDim, exitText } = palette;
  const plate = flatShape(
    ctx,
    polygon([-w / 2, -h / 2 + 1], [w / 2 - 1, -h / 2], [w / 2, h / 2 - 1], [-w / 2 + 2, h / 2]),
    {
      fill: on ? exit : exitDim,
      ink: on ? palette.hero.ink : null,
      w: 2.4,
      amp: 0.5,
    },
  );
  if (!on) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ink(ctx, plate, exit, { w: 2.8, off: [0, 0] });
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = on ? exitText : exit;
  ctx.globalAlpha = on ? 1 : 0.8;
  ctx.font = '900 22px Rubik, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Ausgang', 0, 7.6);
  ctx.restore();
}

// ─────────────────────────── всё вместе ───────────────────────────

/** Зал одной краской. Возвращает места окон: их свет кладёт на пол сцена */
export function drawHall(ctx: Ctx, p: Paint, o: HallPlan): WindowPlace[] {
  // одинаковый сид у обеих красок: доски, картины и мазки совпадают
  drawFloor(ctx, p, o, mulberry32(o.seed ^ 0x51a7));
  const b = hallBounds(o);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, -b.y);
  ctx.clip();
  const windows = drawBackWall(ctx, p, o, mulberry32(o.seed ^ 0x2f0d));
  ctx.restore();
  if (o.door.wall === 'top') {
    ctx.save();
    ctx.translate(o.door.at * 100 + 50, 0);
    drawDoor(ctx, p, doorSize(o));
    ctx.restore();
  }
  drawCut(ctx, p, o);
  return windows;
}
