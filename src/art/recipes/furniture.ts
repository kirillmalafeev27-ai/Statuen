/**
 * Мебель залов: колонны, витрины и постаменты. У каждого зала своя капитель, но силуэт общий: всё, что
 * выше роста и темнее статуй, загораживает свет. Низ стоит в точке (0, 0), единицы — 100 на клетку.
 */
import { palette, type Paint } from '../../config/palette';
import type { HallId } from '../../config/levels';
import type { ExhibitKind, PatternKind } from '../../core/hall';
import {
  box,
  dryBrush,
  ellipse,
  fill,
  flatShape,
  ink,
  inside,
  mulberry32,
  motif,
  place,
  polygon,
  star,
  type Poly,
  type Shape,
} from '../../shared/retroKit';
import { drawExhibit } from './things';

type Ctx = CanvasRenderingContext2D;

/** Верх ствола. Вся колонна — 1.95 клетки: выше она закрывала бы ключи через ряд от себя */
const SHAFT = -154;

/** Колонна: кривоватый ствол, три желобка и капитель зала */
export function drawColumn(ctx: Ctx, p: Paint, hall: HallId, variant: number): void {
  const rng = mulberry32(variant * 77 + 5);
  const lean = (variant % 2 ? 1 : -1) * (1.5 + rng() * 1.5);
  const put = (
    s: Shape,
    o: { shade?: number; color?: string; side?: string | null; w?: number } = {},
  ): Poly[] =>
    flatShape(ctx, s, {
      fill: o.color ?? p.column,
      side: o.side === undefined ? p.columnSide : o.side,
      shade: o.shade ?? 12,
      light: o.color ? null : p.columnLight,
      shine: 3.4,
      ink: p.ink,
      w: o.w ?? 2.8,
      amp: 0.9,
      seed: 31 + variant,
    });
  const line = (s: Shape, w = 2): void => ink(ctx, s, p.ink ?? p.columnMark, { w, off: [-0.7, 0.7] });
  // ствол
  const shaft = put(polygon([-28, -22], [-25 + lean, SHAFT], [25 + lean, SHAFT], [28, -22]), { shade: 15 });
  inside(ctx, shaft, () => {
    for (const x of [-13, 1, 15]) {
      const t = SHAFT + 10;
      const g = `M${x - 3.4} -30 C${x - 4.4 + lean * 0.5} -80 ${x - 3 + lean} -120 ${x - 2.6 + lean} ${t} Q${x + lean} ${t - 6} ${x + 2.6 + lean} ${t} C${x + 3 + lean} -120 ${x + 3.6 + lean * 0.5} -80 ${x + 3.4} -30 Q${x} -25 ${x - 3.4} -30 Z`;
      fill(ctx, g, p.columnMark);
    }
    ctx.globalAlpha = 0.35;
    dryBrush(ctx, { x: -26, y: SHAFT, w: 40, h: 124 }, p.columnLight, rng, 3, {
      angle: -Math.PI / 2,
      len: [50, 110],
      wide: 10,
    });
  });
  // пояс с узором зала
  if (hall === 'masks' || hall === 'throne' || hall === 'depot' || hall === 'stars') {
    const y = -98;
    const belt = put(
      polygon([-29, y + 13], [-27 + lean * 0.6, y - 13], [27 + lean * 0.6, y - 13], [29, y + 13]),
      {
        color: p.columnMark,
        side: null,
        w: 2.2,
      },
    );
    inside(ctx, belt, () => {
      if (hall === 'depot')
        for (let x = -50; x < 40; x += 16) fill(ctx, `M${x} ${y + 15} l8 0 l16 -30 l-8 0 Z`, p.columnLight);
      else
        for (const x of [-18, 0, 18])
          fill(
            ctx,
            place(
              hall === 'stars' ? star(8, 5) : hall === 'masks' ? motif('boomerang', 8) : motif('rhomb', 8),
              x + 1,
              y,
            ),
            p.columnLight,
          );
    });
  }
  // база: плита и два валика
  put('M-32 -20 Q0 -16 32 -20 L33 -27 Q0 -31 -33 -27 Z', { shade: 6, w: 2.4 });
  const foot = put(polygon([-41, 0], [-39, -20], [39, -20], [41, 0]), { shade: 10 });
  inside(ctx, foot, () => fill(ctx, box(-50, -20, 100, 5), p.columnLight));
  // капитель
  const top = SHAFT;
  const cx = lean;
  if (hall === 'vases' || hall === 'foyer') {
    // завитки
    put(polygon([cx - 27, top + 4], [cx - 33, top - 16], [cx + 33, top - 16], [cx + 27, top + 4]), {
      shade: 8,
    });
    for (const s of [-1, 1]) {
      put(ellipse(cx + s * 31, top - 5, 12.4), { shade: 5 });
      line(
        `M${cx + s * 31 + 5} ${top - 5} C${cx + s * 31 + 5} ${top + 3} ${cx + s * 31 - 7} ${top + 3} ${cx + s * 31 - 6} ${top - 6} C${cx + s * 31 - 5} ${top - 12} ${cx + s * 31 + 1} ${top - 10} ${cx + s * 31} ${top - 5}`,
        1.9,
      );
    }
    if (hall === 'foyer') fill(ctx, place(star(7, 8, 0.5), cx, top - 6), p.columnLight);
  } else if (hall === 'knights') {
    // зубцы башни
    put(polygon([cx - 27, top + 6], [cx - 37, top - 12], [cx + 37, top - 12], [cx + 27, top + 6]), {
      shade: 8,
    });
  } else if (hall === 'masks') {
    // листья веером
    for (const s of [-2, 2, -1, 1, 0])
      put(place('M-9 4 C-13 -12 -4 -26 0 -28 C4 -26 13 -12 9 4 Z', cx + s * 13, top + 2, s * 0.26), {
        shade: 4,
        w: 2.2,
      });
  } else if (hall === 'stars') {
    put(polygon([cx - 26, top + 6], [cx - 36, top - 16], [cx + 36, top - 16], [cx + 26, top + 6]), {
      shade: 8,
    });
    fill(ctx, place(star(9.5, 5), cx, top - 5), p.wallMark);
  } else if (hall === 'throne') {
    put(
      polygon(
        [cx - 26, top + 5],
        [cx - 34, top - 15],
        [cx - 17, top - 7],
        [cx, top - 17],
        [cx + 17, top - 7],
        [cx + 34, top - 15],
        [cx + 26, top + 5],
      ),
      {
        color: p.gold,
        side: p.goldSide,
        shade: 6,
      },
    );
  } else {
    put(polygon([cx - 27, top + 5], [cx - 30, top - 12], [cx + 30, top - 12], [cx + 27, top + 5]), {
      shade: 8,
    });
    line(`M${cx - 22} ${top - 4} L${cx + 22} ${top - 3}`, 1.8);
  }
  // абака и верхняя плоскость: смотрим чуть сверху
  const slab = put(
    polygon([cx - 39, top - 15], [cx - 41, top - 30], [cx + 41, top - 30], [cx + 39, top - 15]),
    { shade: 8 },
  );
  inside(ctx, slab, () => fill(ctx, box(cx - 60, top - 30, 120, 6), p.columnLight));
  if (hall === 'knights')
    for (const s of [-1, 0, 1]) put(box(cx + s * 27 - 9, top - 44, 18, 15), { shade: 4, w: 2.4 });
  put(polygon([cx - 41, top - 30], [cx - 35, top - 40], [cx + 35, top - 40], [cx + 41, top - 30]), {
    color: p.columnLight,
    side: null,
    w: hall === 'knights' ? 0.1 : 2.4,
  });
  if (hall === 'knights')
    for (const s of [-1, 0, 1]) put(box(cx + s * 27 - 9, top - 45, 18, 15), { shade: 4, w: 2.4 });
}

/** Витрина: стеклянная трапеция на подставке, внутри экспонат. Низкая — свет проходит над ней */
export function drawShowcase(ctx: Ctx, p: Paint, exhibit: ExhibitKind): void {
  const put = (s: Shape, color: string, side: string | null, shade = 8, w = 2.7): Poly[] =>
    flatShape(ctx, s, { fill: color, side, shade, ink: p.ink, w, amp: 0.7 });
  // ножки и тумба
  put(polygon([-37, 0], [-33, -7], [33, -7], [37, 0]), p.showcaseBase, null, 4, 2.2);
  const base = put(polygon([-41, -6], [-39, -44], [39, -44], [41, -6]), p.showcase, p.showcaseSide, 10);
  inside(ctx, base, () => {
    for (const x of [-26, 0, 26]) fill(ctx, place(motif('rhomb', 9), x, -24, 0, 1, 1.15), p.showcaseMark);
    fill(ctx, box(-60, -14, 120, 3), p.showcaseMark);
  });
  // подушка и экспонат
  ctx.save();
  const back = polygon([-35, -46], [-28, -118], [28, -118], [35, -46]);
  fill(ctx, back, p.glass);
  inside(ctx, back, () => {
    fill(ctx, 'M-50 -62 Q0 -76 50 -62 L50 -40 L-50 -40 Z', p.ink ? p.glassShine : p.showcaseMark);
    if (p.ink) {
      ctx.globalAlpha = 0.55;
      fill(ctx, 'M-50 -62 Q0 -76 50 -62 L50 -40 L-50 -40 Z', p.glass);
    }
  });
  ctx.restore();
  ctx.save();
  ctx.translate(0, -50);
  ctx.scale(1.13, 1.13);
  drawExhibit(ctx, p, exhibit);
  ctx.restore();
  // стекло: блики поверх
  inside(ctx, back, () => {
    ctx.globalAlpha = p.ink ? 0.6 : 0.35;
    fill(ctx, 'M-24 -122 L-10 -122 L-30 -44 L-44 -44 Z M-4 -122 L1 -122 L-18 -44 L-23 -44 Z', p.glassShine);
  });
  if (p.ink) ink(ctx, back, p.ink, { w: 2.4 });
  else ink(ctx, back, p.glassShine, { w: 2, off: [0, 0] });
  put(polygon([-40, -43], [-42, -50], [42, -50], [40, -43]), p.gold, p.goldSide, 4, 2.2);
  put(polygon([-31, -115], [-29, -123], [29, -123], [31, -115]), p.gold, p.goldSide, 4, 2.2);
}

/** Высота постамента: на столько выше пола стоит спящая статуя */
export const PEDESTAL_H = 32;

/** Ступенчатый постамент с узором хранителя */
export function drawPedestal(ctx: Ctx, p: Paint, pattern: PatternKind): void {
  const put = (s: Shape, color: string, side: string | null, shade = 8, w = 2.7): Poly[] =>
    flatShape(ctx, s, { fill: color, side, shade, ink: p.ink, w, amp: 0.7 });
  put(polygon([-46, 6], [-44, -7], [44, -7], [46, 6]), p.pedestal, p.pedestalSide, 6);
  fill(ctx, polygon([-44, -7], [-39, -13], [39, -13], [44, -7]), p.pedestalTop);
  if (p.ink) ink(ctx, 'M-44 -7 L-39 -13 M44 -7 L39 -13', p.ink, { w: 2.2 });
  const box1 = put(
    polygon([-38, -8], [-36, -PEDESTAL_H + 1], [36, -PEDESTAL_H + 1], [38, -8]),
    p.pedestal,
    p.pedestalSide,
    9,
  );
  inside(ctx, box1, () => {
    for (const x of [-24, 0, 24]) fill(ctx, place(motif(pattern, 9.4), x, -19.5), p.pedestalMark);
  });
  put(
    polygon([-37, -PEDESTAL_H + 1], [-31, -PEDESTAL_H - 9], [31, -PEDESTAL_H - 9], [37, -PEDESTAL_H + 1]),
    p.pedestalTop,
    null,
    0,
    2.4,
  );
}

/** Осевший постамент: плита вровень с полом, по ней можно ходить */
export function drawSlab(ctx: Ctx, p: Paint, pattern: PatternKind): void {
  const plate = flatShape(
    ctx,
    polygon([-42, 20], [-40, -19], [-13, -22], [12, -20], [41, -21], [42, 19], [14, 22], [-9, 20]),
    {
      fill: p.pedestalSide,
      side: null,
      ink: p.ink,
      w: 2,
      amp: 0.8,
    },
  );
  inside(ctx, plate, () => fill(ctx, place(motif(pattern, 14), 0, 0), p.pedestal));
  const line = p.ink ?? palette.night.inlay;
  ink(
    ctx,
    'M-42 -4 L-26 1 L-19 -6 L-7 4 L4 -3 L11 8 L26 4 L42 9 M-7 4 L-11 21 M11 8 L14 -20 M-19 -6 L-23 -21',
    line,
    {
      w: 2,
      off: [0, 0],
      taper: 6,
    },
  );
}
