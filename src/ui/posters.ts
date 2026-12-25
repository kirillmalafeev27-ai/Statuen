import { litPaint, mix, nightPaint, palette, type Paint } from '../config/palette';
import type { HallId } from '../config/levels';
import type { StatueKind } from '../core/hall';
import { hallNames } from '../i18n/words.de';
import {
  boomerang,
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
  star,
  type Poly,
} from '../shared/retroKit';
import { Figure } from '../art/recipes/figure';
import { drawMedallion } from '../art/recipes/medallions';
import { drawStatue, type Pose } from '../art/recipes/statues';
import { drawEyes } from '../art/recipes/things';
import { picture } from './picture';

type Ctx = CanvasRenderingContext2D;

/** Афиша в своих единицах */
export const POSTER = { w: 200, h: 290 } as const;

/** Кто позирует на афише и как */
const STARS_OF: Record<HallId, { kind: StatueKind; pose: Pose; x: number }> = {
  foyer: { kind: 'dame', pose: 'half', x: 100 },
  vases: { kind: 'athlet', pose: 'near', x: 100 },
  knights: { kind: 'ritter', pose: 'half', x: 98 },
  masks: { kind: 'floetist', pose: 'near', x: 100 },
  stars: { kind: 'gelehrter', pose: 'near', x: 100 },
  throne: { kind: 'dame', pose: 'near', x: 100 },
  depot: { kind: 'koechin', pose: 'near', x: 100 },
};

/** Буквы ужимаются, пока строка не поместится */
function line(ctx: Ctx, text: string, x: number, y: number, max: number, weight: number, size: number): void {
  let s = size;
  do ctx.font = `${weight} ${s}px Rubik, sans-serif`;
  while (ctx.measureText(text).width > max && (s -= 0.5) > 6);
  ctx.fillText(text, x, y);
}

/**
 * Афиша зала: медальон пола вместо солнца, статуя зала и её немецкое имя. Рисуется дважды — в темноте и
 * в луче, как всё в этом музее.
 */
function drawPoster(
  ctx: Ctx,
  hall: HallId,
  label: string,
  { lit, open, brief }: { lit: boolean; open: boolean; brief: boolean },
): void {
  const { w, h } = POSTER;
  const p: Paint = lit ? litPaint(hall) : nightPaint(hall);
  const H = palette.halls[hall];
  const n = nightPaint(hall);
  const r = mulberry32(label.charCodeAt(0) * 131 + 5);
  const sheet = polygon([2, 3], [w - 3, 1], [w - 1, h - 3], [1, h - 1]);
  const back = lit ? H.poster : n.wall;
  const deep = lit ? H.posterDeep : n.panel;
  const mark = lit ? H.posterMark : n.wallMark;
  if (!lit) fill(ctx, place(sheet, 5, 7), palette.page.deep);
  fill(ctx, sheet, back);
  inside(ctx, sheet, () => {
    // лучи из-за статуи: то ли солнце, то ли фонарь сторожа
    ctx.save();
    ctx.translate(w / 2, 126);
    ctx.globalAlpha = lit ? 0.3 : 0.55;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.12;
      const d = 0.105;
      fill(
        ctx,
        polygon(
          [0, 0],
          [Math.cos(a - d) * 260, Math.sin(a - d) * 260],
          [Math.cos(a + d) * 260, Math.sin(a + d) * 260],
        ),
        lit ? H.posterMark : n.wallStripe,
      );
    }
    ctx.restore();
    // узор шестидесятых по углам
    ctx.save();
    ctx.globalAlpha = lit ? 0.9 : 0.8;
    const bits: [Poly[], string][] = [
      [place(burst(17, 12, r, 0.07), 26, 34), mark],
      [place(burst(12, 10, r, 0.08), w - 26, 60), mark],
      [place(boomerang(9), w - 34, 24, 0.7), deep],
      [place(rhomb(5, 9), 22, 74), deep],
      [place(rhomb(4, 7), w - 18, 96), deep],
      [place(star(6, 5), 38, 58, 0.3), deep],
    ];
    for (const [shape, c] of bits) fill(ctx, shape, c);
    ctx.restore();
    // медальон зала
    ctx.save();
    ctx.translate(w / 2, 128);
    const disc = ellipse(0, 0, 76);
    fill(ctx, place(disc, 3, 4), deep);
    fill(ctx, disc, lit ? H.floorA : n.floorA);
    inside(ctx, disc, () => {
      ctx.globalAlpha = lit ? 0.75 : 0.9;
      ctx.scale(0.76, 0.76);
      drawMedallion(ctx, p, hall);
    });
    ctx.restore();
    // сцена, на которой стоит статуя
    fill(ctx, polygon([-4, 204], [w + 4, 198], [w + 4, h + 4], [-4, h + 4]), deep);
    ctx.save();
    ctx.globalAlpha = lit ? 0.35 : 0.5;
    dryBrush(ctx, { x: 0, y: 200, w, h: 90 }, lit ? H.poster : n.panelLine, r, 7, {
      len: [80, 200],
      wide: 16,
    });
    ctx.restore();
  });

  const { kind, pose, x } = STARS_OF[hall];
  ctx.save();
  ctx.translate(x, 206);
  ctx.scale(1.02, 1.02);
  if (lit) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    fill(ctx, ellipse(6, 0, 46, 10), palette.ui.ink);
    ctx.restore();
  } else fill(ctx, ellipse(0, 0, 44, 10), n.panel);
  const f = new Figure(ctx, p);
  drawStatue(f, kind, pose);
  if (!lit) {
    ctx.translate(f.eyes.x, f.eyes.y);
    ctx.rotate(f.eyes.tilt);
    ctx.scale(f.eyes.size, f.eyes.size);
    drawEyes(ctx, 'calm');
  }
  ctx.restore();

  // номер зала в уголке, как в программке
  ctx.save();
  ctx.translate(30, 31);
  ctx.rotate(-0.1);
  flatShape(ctx, polygon([-19, -19], [20, -21], [19, 19], [-20, 18]), {
    fill: lit ? palette.ui.card : n.columnLight,
    side: lit ? palette.ui.promptDeep : n.column,
    shade: 3,
    ink: lit ? palette.ui.ink : null,
    w: 2.2,
    amp: 0,
  });
  ctx.fillStyle = lit ? palette.ui.ink : n.floorB;
  ctx.textAlign = 'center';
  ctx.font = `900 ${label === '∞' ? 34 : 28}px Rubik, sans-serif`;
  ctx.fillText(label, 0, label === '∞' ? 11.5 : 10);
  ctx.restore();

  // название: сначала немецкое
  const name = hallNames[hall];
  ctx.textAlign = 'center';
  ctx.fillStyle = lit ? palette.ui.card : open ? n.statueLight : n.pedestalMark;
  line(ctx, name.de, w / 2, brief ? 246 : 237, w - (brief ? 14 : 26), 900, brief ? 26 : 23);
  if (!brief) {
    ctx.fillStyle = lit ? H.posterMark : n.pedestalMark;
    line(ctx, name.ru, w / 2, 255, w - 40, 700, 13.5);
  }
  if (lit) ink(ctx, sheet, palette.ui.ink, { w: 2.6, off: [-1, 1.2] });
  else ink(ctx, sheet, mix(n.cutEdge, n.wall, 0.3), { w: 1.6, off: [0, 0] });
  if (open) return;
  // закрытый зал ещё темнее
  ctx.save();
  ctx.globalAlpha = 0.5;
  fill(ctx, sheet, palette.page.deep);
  ctx.restore();
}

/** Пара картинок: афиша в темноте и на свету. `scale` — CSS-пикселей в единице афиши */
export function posterPair(
  hall: HallId,
  label: string,
  open: boolean,
  scale: number,
): { night: HTMLCanvasElement; lit: HTMLCanvasElement } {
  // справа и снизу — место для тени
  const box = [-4, -4, POSTER.w + 14, POSTER.h + 16] as const;
  // на маленькой афише перевод не прочесть: место остаётся звёздам
  const brief = scale < 0.62;
  const draw = (lit: boolean): HTMLCanvasElement =>
    picture(
      box,
      scale,
      (ctx) => drawPoster(ctx, hall, label, { lit, open, brief }),
      `poster__${lit ? 'lit' : 'night'}`,
    );
  return { night: draw(false), lit: draw(true) };
}
