/**
 * Чертёж музея вокруг зала: зал словно подсвечен на плане здания. Тише любого сигнала (план 6): линии
 * чуть светлее страницы. Середина чертежа — середина зала.
 */
import { palette } from '../../config/palette';
import { boomerang, ellipse, fill, ink, mulberry32, place, star } from '../../shared/retroKit';

export const PLAN_CELLS = { w: 40, h: 34 };
const [W, H] = [PLAN_CELLS.w * 100, PLAN_CELLS.h * 100];

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
}
/** Комнаты в клетках от середины зала. Посередине пусто: там сам зал */
const ROOMS: readonly Room[] = [
  { x: -14.5, y: -7, w: 8, h: 6, name: 'Garderobe' },
  { x: -14.5, y: -0.5, w: 8, h: 8, name: 'Museumscafé' },
  { x: 6.5, y: -7, w: 9, h: 7.5, name: 'Bibliothek' },
  { x: 6.5, y: 1, w: 9, h: 6.5, name: 'Werkstatt' },
  { x: -14.5, y: -15.5, w: 12, h: 8, name: 'Innenhof' },
  { x: -2, y: -15.5, w: 8, h: 8, name: 'Treppenhaus' },
  { x: 6.5, y: -15.5, w: 9, h: 8, name: 'Fundbüro' },
  { x: -14.5, y: 8, w: 9, h: 7.5, name: 'Museumsladen' },
  { x: -5, y: 8, w: 10, h: 7.5, name: 'Haupteingang' },
  { x: 5.5, y: 8, w: 10, h: 7.5, name: 'Heizungskeller' },
];

export function drawMuseumPlan(ctx: CanvasRenderingContext2D): void {
  const { base, line } = palette.page;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const rng = mulberry32(21);
  // россыпь атомных звёзд и бумерангов — обои страницы
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (let y = 60; y < H; y += 210)
    for (let x = 60 + ((y / 210) % 2 ? 105 : 0); x < W; x += 210) {
      const [px, py] = [x + (rng() - 0.5) * 60, y + (rng() - 0.5) * 60];
      if (rng() > 0.5) fill(ctx, place(star(13, 8, 0.24), px, py, rng()), line);
      else fill(ctx, place(boomerang(14), px, py, rng() * 6), line);
    }
  ctx.restore();
  ctx.translate(W / 2, H / 2);
  const wall = (d: string, w = 9): void => ink(ctx, d, line, { w, off: [0, 0], taper: 1 });
  for (const r of ROOMS) {
    const [x0, y0, x1, y1] = [r.x * 100, r.y * 100, (r.x + r.w) * 100, (r.y + r.h) * 100];
    ctx.fillStyle = base;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.globalAlpha = 1;
    // стены с дверными просветами
    const gap = x0 + (x1 - x0) * (0.3 + rng() * 0.35);
    const side = y0 + (y1 - y0) * (0.3 + rng() * 0.35);
    wall(
      `M${x0} ${y0} L${gap} ${y0} M${gap + 110} ${y0} L${x1} ${y0} L${x1} ${y1} L${x0} ${y1} L${x0} ${side + 110} M${x0} ${side} L${x0} ${y0}`,
      11,
    );
    wall(
      `M${gap} ${y0} C${gap} ${y0 + 80} ${gap + 60} ${y0 + 110} ${gap + 110} ${y0 + 110} L${gap + 110} ${y0}`,
      3.4,
    );
    wall(
      `M${x0} ${side} C${x0 + 80} ${side} ${x0 + 110} ${side + 60} ${x0 + 110} ${side + 110} L${x0} ${side + 110}`,
      3.4,
    );
    ctx.fillStyle = line;
    ctx.font = '700 62px Rubik, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.name, (x0 + x1) / 2, (y0 + y1) / 2 + 20);
    ink(
      ctx,
      `M${(x0 + x1) / 2 - 90} ${(y0 + y1) / 2 + 48} L${(x0 + x1) / 2 + 90} ${(y0 + y1) / 2 + 46}`,
      line,
      { w: 6, off: [0, 0] },
    );
    if (r.name === 'Treppenhaus')
      for (let i = 0; i < 9; i++)
        wall(`M${x0 + 140 + i * 58} ${y1 - 40} L${x0 + 140 + i * 58} ${y1 - 250}`, 4);
    else if (r.name === 'Museumscafé')
      for (const [cx, cy] of [
        [0.25, 0.25],
        [0.72, 0.3],
        [0.28, 0.78],
        [0.72, 0.8],
      ] as const) {
        const [tx, ty] = [x0 + (x1 - x0) * cx, y0 + (y1 - y0) * cy];
        ink(ctx, ellipse(tx, ty, 46), line, { w: 5, off: [0, 0] });
        for (const a of [0, 1.57, 3.14, 4.71])
          ink(ctx, ellipse(tx + Math.cos(a) * 72, ty + Math.sin(a) * 72, 15), line, { w: 4, off: [0, 0] });
      }
    else if (r.name === 'Innenhof') {
      ink(ctx, ellipse((x0 + x1) / 2, (y0 + y1) / 2 - 190, 120, 70), line, { w: 5, off: [0, 0] });
      for (let i = 0; i < 7; i++)
        fill(ctx, place(star(34, 7, 0.6), x0 + 90 + rng() * (x1 - x0 - 180), y1 - 90 - rng() * 130), line);
    } else if (r.name === 'Bibliothek')
      for (let i = 0; i < 6; i++)
        wall(`M${x0 + 90 + i * 130} ${y0 + 160} L${x0 + 90 + i * 130} ${y0 + 270}`, 26);
  }
}
