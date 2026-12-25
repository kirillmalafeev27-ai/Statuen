/**
 * Что висит и стоит на задней стене: окна, картины, часы, ниши, щиты, маски, афиши и полки запасников.
 * Все картины собственные: круги, треугольники, маски, бумеранги, пара зверей. Копий известных работ нет.
 * Начало координат — середина вещи, единицы — 100 на клетку.
 */
import { palette, type Paint } from '../../config/palette';
import type { ExhibitKind } from '../../core/hall';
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
  limb,
  mulberry32,
  motif,
  place,
  polygon,
  rhomb,
  star,
  type Poly,
  type Rng,
  type Shape,
} from '../../shared/retroKit';
import { drawExhibit } from './things';

type Ctx = CanvasRenderingContext2D;

export interface WallItem {
  w: number;
  h: number;
  draw: (ctx: Ctx, p: Paint, rng: Rng) => void;
  /** окно: под ним на пол падает лунный свет */
  window?: boolean;
  /** стоит у плинтуса, а не висит */
  floor?: boolean;
}

const put = (
  ctx: Ctx,
  p: Paint,
  s: Shape,
  color: string,
  side: string | null = null,
  o: { shade?: number; w?: number; light?: string; amp?: number } = {},
): Poly[] =>
  flatShape(ctx, s, {
    fill: color,
    side,
    shade: o.shade ?? 5,
    light: o.light ?? null,
    ink: p.ink,
    w: o.w ?? 2,
    amp: o.amp ?? 0.6,
  });
const line = (ctx: Ctx, p: Paint, s: Shape, w = 1.6, color = p.ink ?? p.frameSide): void =>
  ink(ctx, s, color, { w, off: [0, 0] });

// ─────────────────────────── картины ───────────────────────────

type Canvas = (ctx: Ctx, p: Paint, rng: Rng, w: number, h: number) => void;

const PICTURES: Record<string, Canvas> = {
  /** круг, треугольник, дуги */
  shapes(ctx, p, rng, w, h) {
    const [red, blue, plum, gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), cream);
    fill(ctx, ellipse(-w * 0.16, -h * 0.08, h * 0.28), rng() > 0.5 ? red : blue);
    fill(ctx, polygon([w * 0.02, h * 0.3], [w * 0.34, h * 0.26], [w * 0.2, -h * 0.3]), gold);
    fill(ctx, ellipse(-w * 0.27, h * 0.2, h * 0.1), plum);
    for (let i = 0; i < 3; i++)
      ink(ctx, ellipse(-w * 0.16, -h * 0.08, h * (0.33 + i * 0.05)), dark, { w: 1.1, off: [0, 0] });
    ink(ctx, `M${-w * 0.44} ${h * 0.38} L${w * 0.44} ${-h * 0.4}`, dark, { w: 1.8, off: [0, 0] });
  },
  /** подвесной мобиль */
  mobile(ctx, p, _rng, w, h) {
    const [red, blue, plum, gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), blue);
    ink(
      ctx,
      `M0 ${-h * 0.5} L0 ${-h * 0.3} M${-w * 0.32} ${-h * 0.2} Q0 ${-h * 0.42} ${w * 0.3} ${-h * 0.24} M${-w * 0.32} ${-h * 0.2} L${-w * 0.32} ${h * 0.02} M${w * 0.3} ${-h * 0.24} L${w * 0.3} ${-h * 0.06} M${w * 0.1} ${h * 0.02} Q${w * 0.28} ${-h * 0.12} ${w * 0.44} ${h * 0.04}`,
      cream,
      { w: 1.4, off: [0, 0] },
    );
    fill(ctx, place(boomerang(h * 0.17), -w * 0.32, h * 0.1, 0.4), red);
    fill(ctx, ellipse(w * 0.1, h * 0.12, h * 0.11), gold);
    fill(ctx, place(boomerang(h * 0.13), w * 0.42, h * 0.14, 2), cream);
    fill(ctx, place(rhomb(h * 0.09, h * 0.14), -w * 0.04, -h * 0.04), dark);
    fill(ctx, ellipse(-w * 0.12, h * 0.34, h * 0.07), plum);
  },
  /** лицо из двух половин */
  face(ctx, p, rng, w, h) {
    const [red, blue, plum, gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), rng() > 0.5 ? gold : plum);
    const f = place(ellipse(0, 0, 1, 1), 0, h * 0.02, 0, w * 0.3, h * 0.38);
    fill(ctx, f, cream);
    inside(ctx, f, () => fill(ctx, box(0, -h, w, h * 2), red));
    fill(ctx, `M${-w * 0.03} ${-h * 0.14} L${w * 0.09} ${h * 0.12} L${-w * 0.05} ${h * 0.12} Z`, dark);
    fill(ctx, ellipse(-w * 0.13, -h * 0.1, w * 0.055, h * 0.04), dark);
    ink(ctx, `M${w * 0.07} ${-h * 0.1} L${w * 0.2} ${-h * 0.1}`, dark, { w: 2, off: [0, 0] });
    ink(ctx, `M${-w * 0.09} ${h * 0.23} L${w * 0.1} ${h * 0.21}`, dark, { w: 2, off: [0, 0] });
    fill(
      ctx,
      `M${-w * 0.36} ${-h * 0.18} Q0 ${-h * 0.62} ${w * 0.36} ${-h * 0.18} Q0 ${-h * 0.34} ${-w * 0.36} ${-h * 0.18} Z`,
      blue,
    );
  },
  /** горы и солнце */
  hills(ctx, p, rng, w, h) {
    const [red, blue, plum, gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), cream);
    fill(ctx, ellipse(w * (rng() * 0.3 - 0.05), -h * 0.12, h * 0.2), red);
    fill(ctx, polygon([-w * 0.6, h * 0.5], [-w * 0.24, -h * 0.14], [w * 0.08, h * 0.5]), blue);
    fill(ctx, polygon([-w * 0.1, h * 0.5], [w * 0.24, -h * 0.02], [w * 0.62, h * 0.5]), plum);
    fill(
      ctx,
      polygon([-w * 0.24, -h * 0.14], [-w * 0.16, h * 0.02], [-w * 0.25, h * 0.0], [-w * 0.32, h * 0.03]),
      cream,
    );
    fill(ctx, box(-w, h * 0.32, w * 2, h), gold);
    ink(ctx, `M${-w * 0.5} ${h * 0.4} L${w * 0.5} ${h * 0.4}`, dark, { w: 1.4, off: [0, 0] });
  },
  /** рыба */
  fish(ctx, p, _rng, w, h) {
    const [red, blue, , gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), blue);
    const body = `M${-w * 0.32} 0 C${-w * 0.14} ${-h * 0.36} ${w * 0.14} ${-h * 0.3} ${w * 0.24} 0 C${w * 0.14} ${h * 0.3} ${-w * 0.14} ${h * 0.36} ${-w * 0.32} 0 Z`;
    fill(ctx, `M${w * 0.18} 0 L${w * 0.4} ${-h * 0.2} L${w * 0.34} 0 L${w * 0.4} ${h * 0.2} Z`, red);
    fill(ctx, body, gold);
    inside(ctx, body, () => {
      for (let i = 0; i < 4; i++) fill(ctx, box(-w * 0.08 + i * w * 0.09, -h * 0.4, w * 0.035, h * 0.8), red);
    });
    fill(ctx, ellipse(-w * 0.17, -h * 0.05, h * 0.055), cream);
    fill(ctx, ellipse(-w * 0.17, -h * 0.05, h * 0.026), dark);
    for (const [x, y] of [
      [-0.38, -0.22],
      [-0.3, -0.33],
      [0.3, 0.33],
    ] as const)
      ink(ctx, ellipse(w * x, h * y, h * 0.045), cream, { w: 1.3, off: [0, 0] });
  },
  /** кот смотрит мимо */
  cat(ctx, p, rng, w, h) {
    const [red, , plum, gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), rng() > 0.5 ? red : gold);
    fill(
      ctx,
      `M${-w * 0.2} ${h * 0.5} C${-w * 0.26} ${h * 0.1} ${-w * 0.14} ${-h * 0.02} ${-w * 0.16} ${-h * 0.12} L${-w * 0.2} ${-h * 0.38} L${-w * 0.06} ${-h * 0.27} L${w * 0.06} ${-h * 0.27} L${w * 0.2} ${-h * 0.38} L${w * 0.16} ${-h * 0.12} C${w * 0.14} ${-h * 0.02} ${w * 0.26} ${h * 0.1} ${w * 0.2} ${h * 0.5} Z`,
      dark,
    );
    ink(
      ctx,
      `M${w * 0.18} ${h * 0.4} C${w * 0.44} ${h * 0.36} ${w * 0.36} ${h * 0.02} ${w * 0.3} ${-h * 0.06}`,
      dark,
      { w: 4, off: [0, 0] },
    );
    for (const s of [-1, 1]) fill(ctx, ellipse(s * w * 0.075, -h * 0.14, w * 0.035, h * 0.035), cream);
    fill(ctx, polygon([-w * 0.02, -h * 0.07], [w * 0.02, -h * 0.07], [0, -h * 0.04]), plum);
  },
  /** цветные поля */
  fields(ctx, p, rng, w, h) {
    const c = [...p.art];
    const k = Math.floor(rng() * 4);
    fill(ctx, box(-w, -h, w * 2, h * 2), c[k]!);
    fill(ctx, box(-w * 0.38, -h * 0.38, w * 0.76, h * 0.3), c[(k + 1) % 5]!);
    fill(ctx, box(-w * 0.38, 0, w * 0.76, h * 0.38), c[(k + 3) % 5]!);
  },
  /** парусник */
  boat(ctx, p, _rng, w, h) {
    const [red, blue, , gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), gold);
    fill(ctx, box(-w, h * 0.2, w * 2, h), blue);
    fill(ctx, polygon([-w * 0.02, -h * 0.36], [-w * 0.02, h * 0.12], [-w * 0.3, h * 0.12]), cream);
    fill(ctx, polygon([w * 0.02, -h * 0.28], [w * 0.02, h * 0.12], [w * 0.24, h * 0.12]), red);
    fill(
      ctx,
      `M${-w * 0.3} ${h * 0.16} L${w * 0.3} ${h * 0.16} L${w * 0.18} ${h * 0.3} L${-w * 0.18} ${h * 0.3} Z`,
      dark,
    );
  },
  /** бумеранги */
  boomer(ctx, p, rng, w, h) {
    const c = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), c[4]);
    for (let i = 0; i < 6; i++)
      fill(
        ctx,
        place(
          boomerang(h * (0.12 + rng() * 0.08)),
          (rng() - 0.5) * w * 0.8,
          (rng() - 0.5) * h * 0.8,
          rng() * 6,
        ),
        c[i % 4]!,
      );
  },
  /** портрет с усами */
  portrait(ctx, p, rng, w, h) {
    const [red, blue, plum, gold, cream, dark] = p.art;
    fill(ctx, box(-w, -h, w * 2, h * 2), rng() > 0.5 ? plum : blue);
    fill(
      ctx,
      `M${-w * 0.36} ${h * 0.52} C${-w * 0.34} ${h * 0.16} ${w * 0.34} ${h * 0.16} ${w * 0.36} ${h * 0.52} Z`,
      dark,
    );
    fill(ctx, polygon([-w * 0.08, h * 0.2], [w * 0.08, h * 0.2], [0, h * 0.42]), cream);
    fill(ctx, ellipse(0, -h * 0.04, w * 0.19, h * 0.25), cream);
    fill(
      ctx,
      `M${-w * 0.23} ${-h * 0.14} Q0 ${-h * 0.52} ${w * 0.23} ${-h * 0.14} Q0 ${-h * 0.26} ${-w * 0.23} ${-h * 0.14} Z`,
      red,
    );
    ink(
      ctx,
      `M${-w * 0.16} ${h * 0.06} Q${-w * 0.05} ${h * 0.0} 0 ${h * 0.05} Q${w * 0.05} ${h * 0.0} ${w * 0.16} ${h * 0.06}`,
      dark,
      { w: 3, off: [0, 0] },
    );
    for (const s of [-1, 1]) fill(ctx, ellipse(s * w * 0.07, -h * 0.07, 1.6, 2), dark);
    fill(ctx, ellipse(0, h * 0.26, 2.4), gold);
  },
};
const NAMES = Object.keys(PICTURES);

type FrameKind = 'rect' | 'oval' | 'arch';

/** Картина в раме */
export function picture(w: number, h: number, name?: string, kind: FrameKind = 'rect'): WallItem {
  return {
    w: w + 14,
    h: h + 14,
    draw(ctx, p, rng) {
      const what = name ?? NAMES[Math.floor(rng() * NAMES.length)]!;
      const outline = (k: number): Poly[] =>
        kind === 'oval'
          ? ellipse(0, 0, w / 2 + k, h / 2 + k)
          : kind === 'arch'
            ? place(
                `M${-w / 2 - k} ${h / 2 + k} L${-w / 2 - k} ${-h * 0.16} C${-w / 2 - k} ${-h / 2 - k * 1.6} ${w / 2 + k} ${-h / 2 - k * 1.6} ${w / 2 + k} ${-h * 0.16} L${w / 2 + k} ${h / 2 + k} Z`,
                0,
                0,
              )
            : box(-w / 2 - k, -h / 2 - k, w + k * 2, h + k * 2);
      // верёвочка и гвоздь
      if (kind !== 'arch') {
        line(
          ctx,
          p,
          `M${-w * 0.22} ${-h / 2 - 5} L0 ${-h / 2 - 17} L${w * 0.22} ${-h / 2 - 5}`,
          1.5,
          p.ink ?? p.frameSide,
        );
        fill(ctx, ellipse(0, -h / 2 - 17, 2.2), p.frame);
      }
      put(ctx, p, outline(6.5), p.frame, p.frameSide, { shade: 4.4, w: 2.4 });
      const art = outline(0);
      ctx.save();
      inside(ctx, art, () => PICTURES[what]!(ctx, p, rng, w, h));
      inside(ctx, art, () => {
        ctx.globalAlpha = 0.14;
        dryBrush(ctx, { x: -w / 2, y: -h / 2, w, h }, p.art[5], rng, 2, {
          angle: -0.5,
          len: [w * 0.5, w],
          wide: 14,
        });
      });
      ctx.restore();
      line(ctx, p, art, 1.7);
      if (kind === 'rect')
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const)
          fill(ctx, place(rhomb(2.4, 2.4), sx * (w / 2 + 3.4), sy * (h / 2 + 3.4)), p.frameSide);
    },
  };
}

// ─────────────────────────── окна ───────────────────────────

/** Высокое арочное окно: за ним ночь — с луной или с городом — и ветка. `dawn` — то же окно утром */
export function windowItem(w: number, h: number, view: 'moon' | 'city' | 'dawn'): WallItem {
  const day = view === 'dawn';
  return {
    w: w + 16,
    h: h + 12,
    window: true,
    draw(ctx, p, rng) {
      const arch = (k: number): string =>
        `M${-w / 2 - k} ${h / 2 + k * 0.6} L${-w / 2 - k} ${-h * 0.2} C${-w / 2 - k} ${-h * 0.5 - k * 1.5} ${w / 2 + k} ${-h * 0.5 - k * 1.5} ${w / 2 + k} ${-h * 0.2} L${w / 2 + k} ${h / 2 + k * 0.6} Z`;
      put(ctx, p, arch(7), p.frame, p.frameSide, { shade: 5, w: 2.4 });
      const glass = arch(0);
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      const [low, mid, high] = palette.dawn;
      g.addColorStop(0, day ? high : p.sky);
      if (day) g.addColorStop(0.55, mid);
      g.addColorStop(1, day ? low : p.skyLow);
      fill(ctx, glass, g);
      if (day) inside(ctx, glass, () => drawSunrise(ctx, w, h));
      else
        inside(ctx, glass, () => {
          for (let i = 0; i < 9; i++)
            fill(
              ctx,
              place(star(1.4 + rng() * 1.5, 4, 0.35), (rng() - 0.5) * w * 0.86, -h * 0.4 + rng() * h * 0.62),
              p.skyLight,
            );
          if (view === 'moon') {
            const [mx, my, r] = [w * 0.1, -h * 0.17, w * 0.2];
            ctx.globalAlpha = 0.22;
            fill(ctx, ellipse(mx, my, r * 1.75), p.skyLight);
            ctx.globalAlpha = 1;
            fill(ctx, ellipse(mx, my, r), p.skyLight);
            fill(ctx, ellipse(mx - r * 0.3, my - r * 0.2, r * 0.22), p.skyLow);
            fill(ctx, ellipse(mx + r * 0.34, my + r * 0.3, r * 0.15), p.skyLow);
          } else {
            // силуэт города
            for (let x = -w / 2; x < w / 2; x += 9) {
              const k = 8 + rng() * 22;
              fill(ctx, box(x, h / 2 - k, 8, k + 4), p.sky);
              if (rng() > 0.5) fill(ctx, box(x + 2.4, h / 2 - k + 4, 2, 2.6), p.skyLight);
            }
          }
          // ветка
          ink(
            ctx,
            `M${-w * 0.6} ${h * 0.34} C${-w * 0.3} ${h * 0.2} ${-w * 0.16} ${h * 0.24} ${w * 0.08} ${h * 0.1}`,
            p.sky,
            { w: 2.6, off: [0, 0] },
          );
          for (let i = 0; i < 6; i++)
            fill(
              ctx,
              place(
                ellipse(0, 0, 4.6, 2),
                -w * 0.36 + i * w * 0.085,
                h * (0.24 - i * 0.02) + (i % 2 ? 5 : -5),
                i % 2 ? 0.7 : -0.8,
              ),
              p.sky,
            );
        });
      // переплёт
      ink(
        ctx,
        `M0 ${-h * 0.43} L0 ${h / 2} M${-w / 2} ${-h * 0.14} L${w / 2} ${-h * 0.14} M${-w / 2} ${h * 0.2} L${w / 2} ${h * 0.2}`,
        p.frame,
        { w: 4, off: [0, 0], taper: 1 },
      );
      if (p.ink) ink(ctx, glass, p.ink, { w: 1.7 });
      put(
        ctx,
        p,
        polygon(
          [-w / 2 - 11, h / 2 + 10],
          [-w / 2 - 9, h / 2 + 3],
          [w / 2 + 9, h / 2 + 3],
          [w / 2 + 11, h / 2 + 10],
        ),
        p.frame,
        p.frameSide,
        { shade: 3 },
      );
    },
  };
}

/** Солнце над крышами: лучи веером, птицы галочками */
function drawSunrise(ctx: Ctx, w: number, h: number): void {
  const [x, y] = [w * 0.12, h * 0.2];
  ctx.globalAlpha = 0.5;
  for (let i = -5; i <= 5; i++)
    fill(ctx, place('M-2 0 L-7 -130 L7 -130 L2 0 Z', x, y, i * 0.3 + 0.08), palette.dawn[0]);
  ctx.globalAlpha = 1;
  fill(ctx, ellipse(x, y, h * 0.17), palette.beam.hot);
  for (const [bx, by, k] of [
    [-0.24, -0.22, 1],
    [-0.02, -0.3, 0.75],
    [0.26, -0.24, 0.6],
  ] as const)
    ink(ctx, place(`M-7 -3 Q-3 -6 0 0 Q3 -6 7 -3`, bx * w, by * h, 0, k), palette.hero.coatSide, {
      w: 2.2,
      off: [0, 0],
    });
  const roofs = [0.2, 0.12, 0.26, 0.15, 0.22, 0.1, 0.18];
  roofs.forEach((k, i) => {
    const [x0, q] = [-w / 2 + (i * w) / roofs.length, w / roofs.length + 0.6];
    const top = h / 2 - k * h;
    fill(
      ctx,
      polygon([x0, h / 2], [x0, top + 4], [x0 + q / 2, top - 3], [x0 + q, top + 4], [x0 + q, h / 2]),
      palette.hero.coatSide,
    );
  });
}

// ─────────────────────────── особые вещи залов ───────────────────────────

/** Большие часы: без пяти двенадцать */
export const clockItem: WallItem = {
  w: 66,
  h: 96,
  draw(ctx, p) {
    put(ctx, p, 'M-15 18 L15 18 L12 46 L0 53 L-12 46 Z', p.wood, p.woodSide, { shade: 5, w: 2.4 });
    fill(ctx, 'M-9 22 L9 22 L7 42 L0 46 L-7 42 Z', p.ink ?? p.panel);
    line(ctx, p, 'M0 20 L0 36', 1.8, p.gold);
    fill(ctx, ellipse(0, 38, 4.6), p.gold);
    put(ctx, p, burst(35, 24, mulberry32(7), 0.32, 0.86), p.gold, p.goldSide, { shade: 5, w: 1.9, amp: 0 });
    put(ctx, p, ellipse(0, -6, 23), p.wood, p.woodSide, { shade: 5, w: 2.4 });
    put(ctx, p, ellipse(0, -6, 17.4), p.ink ? p.art[4] : p.frame, null, { w: 1.8 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      fill(ctx, ellipse(Math.cos(a) * 13.6, -6 + Math.sin(a) * 13.6, i % 3 ? 0.9 : 1.7), p.ink ?? p.panel);
    }
    line(ctx, p, 'M0 -6 L-1.4 -15 M0 -6 L-5.6 -16.4', 2.2, p.ink ?? p.panel);
    fill(ctx, ellipse(0, -6, 2), p.art[0]);
  },
};

/** Ниша с экспонатом */
export const nicheItem = (what: ExhibitKind): WallItem => ({
  w: 66,
  h: 92,
  draw(ctx, p) {
    const arch = 'M-27 40 L-27 -14 C-27 -50 27 -50 27 -14 L27 40 Z';
    put(ctx, p, 'M-33 44 L-33 -14 C-33 -58 33 -58 33 -14 L33 44 Z', p.cornice, p.corniceSide, {
      shade: 5,
      w: 2.4,
    });
    fill(ctx, arch, p.panel);
    inside(ctx, arch, () => fill(ctx, 'M-30 -50 L-12 -50 L-20 44 L-30 44 Z', p.skirting));
    if (p.ink) ink(ctx, arch, p.ink, { w: 1.9 });
    ctx.save();
    ctx.translate(2, 36);
    ctx.scale(1.28, 1.28);
    drawExhibit(ctx, p, what);
    ctx.restore();
    put(ctx, p, polygon([-36, 46], [-34, 36], [34, 36], [36, 46]), p.cornice, p.corniceSide, {
      shade: 3,
      w: 2.1,
    });
  },
});

/** Щит со скрещёнными алебардами */
export const armsItem: WallItem = {
  w: 88,
  h: 90,
  draw(ctx, p) {
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.rotate(0.62);
      put(
        ctx,
        p,
        limb(
          [
            [0, 50],
            [0, -42],
          ],
          4.6,
          false,
        ),
        p.wood,
        p.woodSide,
        { shade: 1.6, w: 1.9, amp: 0 },
      );
      put(ctx, p, 'M0 -60 L5 -46 L0 -36 L-5 -46 Z', p.columnLight, p.columnSide, { shade: 2, w: 1.9 });
      put(ctx, p, 'M3 -44 C12 -52 19 -46 18 -34 C13 -38 8 -37 3 -31 Z', p.columnLight, p.columnSide, {
        shade: 2,
        w: 1.9,
      });
      ctx.restore();
    }
    const shield = put(
      ctx,
      p,
      'M-26 -26 Q0 -34 26 -26 C28 4 18 24 0 34 C-18 24 -28 4 -26 -26 Z',
      p.drape,
      p.drapeSide,
      { w: 2.4 },
    );
    inside(ctx, shield, () => {
      fill(ctx, 'M-40 -4 L40 -16 L40 -2 L-40 10 Z', p.gold);
    });
    fill(ctx, place(star(8, 5), -9, -16), p.gold);
    fill(ctx, place(star(8, 5), 8, 14), p.gold);
  },
};

/** Полотнище с гербом зала */
export const bannerItem = (mark: 'rhomb' | 'boomerang' | 'star' | 'crown'): WallItem => ({
  w: 54,
  h: 108,
  draw(ctx, p) {
    put(
      ctx,
      p,
      limb(
        [
          [-27, -50],
          [27, -50],
        ],
        5,
        false,
      ),
      p.gold,
      p.goldSide,
      { shade: 1.6, w: 1.9, amp: 0 },
    );
    for (const s of [-1, 1]) put(ctx, p, ellipse(s * 28, -50, 4), p.gold, null, { w: 1.7 });
    const cloth = put(ctx, p, 'M-22 -48 L22 -48 L22 46 L0 32 L-22 46 Z', p.drape, p.drapeSide, {
      shade: 7,
      w: 2.3,
    });
    inside(ctx, cloth, () => {
      fill(ctx, 'M-22 -42 L22 -42 L22 -37 L-22 -37 Z', p.gold);
      ink(ctx, 'M-16 44 L0 25 L16 44', p.gold, { w: 3, off: [0, 0] });
    });
    if (mark === 'crown') {
      ctx.save();
      ctx.translate(0, 12);
      ctx.scale(0.72, 0.72);
      drawExhibit(ctx, p, 'crown');
      ctx.restore();
    } else fill(ctx, place(motif(mark, 14), 0, -8), p.gold);
  },
});

/** Маска на стене — своя у каждой */
export const maskItem: WallItem = {
  w: 52,
  h: 84,
  draw(ctx, p, rng) {
    const [red, blue, plum, gold, cream, dark] = p.art;
    const main = [red, blue, gold, cream][Math.floor(rng() * 4)]!;
    const second = main === red ? gold : red;
    for (let i = -3; i <= 3; i++)
      put(
        ctx,
        p,
        place('M-4 0 C-6 -14 0 -26 0 -26 C0 -26 6 -14 4 0 Z', i * 6, -18, i * 0.24),
        i % 2 ? second : plum,
        null,
        { w: 1.7 },
      );
    const f = put(
      ctx,
      p,
      rng() > 0.5
        ? 'M-23 -20 Q0 -30 23 -20 C26 10 14 34 0 38 C-14 34 -26 10 -23 -20 Z'
        : 'M-18 -22 Q0 -28 18 -22 C30 -4 22 26 0 38 C-22 26 -30 -4 -18 -22 Z',
      main,
      p.ink ? p.drapeSide : dark,
      { w: 2.4 },
    );
    inside(ctx, f, () => {
      fill(ctx, polygon([0, -40], [7, -6], [0, 0], [-7, -6]), second);
      for (const s of [-1, 1]) {
        ink(ctx, `M${s * 22} 8 L${s * 11} 12 M${s * 22} 15 L${s * 10} 19`, second, { w: 3, off: [0, 0] });
      }
    });
    for (const s of [-1, 1])
      fill(ctx, `M${s * 4} -5 Q${s * 11} -14 ${s * 18} -7 Q${s * 11} -1 ${s * 4} -5 Z`, p.ink ?? dark);
    fill(ctx, 'M0 -2 L5 14 L-5 14 Z', p.ink ?? dark);
    fill(ctx, rng() > 0.5 ? ellipse(0, 25, 6, 5) : 'M-10 22 Q0 30 10 22 Q0 34 -10 22 Z', p.ink ?? dark);
  },
};

/** Карта неба с планетами */
export const skyItem: WallItem = {
  w: 116,
  h: 88,
  draw(ctx, p, rng) {
    put(ctx, p, box(-58, -42, 116, 84), p.frame, p.frameSide, { w: 2.4 });
    const map = box(-52, -36, 104, 72);
    fill(ctx, map, p.panel);
    inside(ctx, map, () => {
      for (const r of [16, 27, 39])
        ink(ctx, ellipse(-8, 2, r, r * 0.72, -0.2), p.wallMark, { w: 1.2, off: [0, 0] });
      fill(ctx, place(burst(15, 16, mulberry32(3), 0.3, 0.7), -8, 2), p.wallMark);
      fill(ctx, ellipse(-8, 2, 6.6), p.gold);
      fill(ctx, ellipse(8, 8, 3.4), p.art[0]);
      fill(ctx, ellipse(-34, -4, 4.6), p.art[4]);
      fill(ctx, ellipse(26, -14, 6), p.art[3]);
      ink(ctx, ellipse(26, -14, 11, 3.2, -0.4), p.art[4], { w: 1.8, off: [0, 0] });
      for (let i = 0; i < 22; i++)
        fill(ctx, place(star(1 + rng() * 1.8, 4, 0.35), (rng() - 0.5) * 100, (rng() - 0.5) * 68), p.skyLight);
      ink(ctx, 'M26 14 L34 22 L44 18 L48 28 M26 14 L20 26', p.skyLight, { w: 1, off: [0, 0] });
      for (const [x, y] of [
        [26, 14],
        [34, 22],
        [44, 18],
        [48, 28],
        [20, 26],
      ] as const)
        fill(ctx, ellipse(x, y, 1.8), p.skyLight);
    });
    if (p.ink) ink(ctx, map, p.ink, { w: 1.8 });
  },
};

/** Подзорная труба на треноге у стены */
export const telescopeItem: WallItem = {
  w: 74,
  h: 96,
  floor: true,
  draw(ctx, p) {
    for (const x of [-20, 20, 2]) line(ctx, p, `M0 4 L${x} 47`, 5, p.ink ?? p.woodSide);
    for (const x of [-20, 20, 2]) line(ctx, p, `M0 4 L${x} 47`, 2.6, p.wood);
    ctx.save();
    ctx.translate(0, 0);
    ctx.rotate(-0.62);
    put(ctx, p, polygon([-38, -5], [4, -8], [4, 8], [-38, 5]), p.gold, p.goldSide, { shade: 3 });
    put(ctx, p, polygon([4, -10], [42, -13], [42, 13], [4, 10]), p.drape, p.drapeSide, { shade: 5 });
    put(ctx, p, box(38, -15, 7, 30), p.gold, p.goldSide, { shade: 2 });
    put(ctx, p, box(-3, -11, 8, 22), p.gold, p.goldSide, { shade: 2 });
    ctx.restore();
  },
};

/** Трон в глубине зала */
export const throneItem: WallItem = {
  w: 88,
  h: 132,
  floor: true,
  draw(ctx, p) {
    put(
      ctx,
      p,
      'M-34 40 L-34 -34 C-34 -46 -26 -52 -20 -52 L-10 -62 L0 -52 L10 -62 L20 -52 C26 -52 34 -46 34 -34 L34 40 Z',
      p.gold,
      p.goldSide,
      { shade: 7, w: 2.6 },
    );
    const back = put(ctx, p, 'M-24 20 L-24 -30 C-24 -42 24 -42 24 -30 L24 20 Z', p.drape, p.drapeSide, {
      shade: 6,
    });
    inside(ctx, back, () => {
      for (let y = -30; y < 24; y += 14)
        for (let x = -21; x < 28; x += 14) fill(ctx, ellipse(x + ((y / 14) % 2 ? 7 : 0), y, 1.7), p.gold);
    });
    put(ctx, p, 'M-38 20 Q0 12 38 20 L36 40 L-36 40 Z', p.drape, p.drapeSide, { shade: 5 });
    for (const s of [-1, 1]) {
      put(ctx, p, box(s * 38 - 6, 6, 12, 50), p.gold, p.goldSide, { shade: 3 });
      put(ctx, p, ellipse(s * 38, 5, 8.6), p.gold, p.goldSide, { shade: 3 });
    }
    put(ctx, p, box(-34, 40, 68, 14), p.gold, p.goldSide, { shade: 3 });
    ctx.save();
    ctx.translate(0, -52);
    ctx.scale(0.6, 0.6);
    drawExhibit(ctx, p, 'crown');
    ctx.restore();
  },
};

/** Стеллаж запасников: ящики, свёртки, глобус */
export const shelfItem = (w: number): WallItem => ({
  w: w + 8,
  h: 140,
  floor: true,
  draw(ctx, p, rng) {
    const [x0, x1] = [-w / 2, w / 2];
    fill(ctx, box(x0, -68, w, 138), p.skirting);
    const crate = (x: number, y: number, cw: number, ch: number): void => {
      const c = put(ctx, p, box(x, y - ch, cw, ch), rng() > 0.4 ? p.wood : p.column, p.woodSide, {
        shade: 4,
      });
      inside(ctx, c, () => {
        line(
          ctx,
          p,
          `M${x + 2} ${y - ch + 5} L${x + cw - 2} ${y - ch + 5} M${x + 2} ${y - 5} L${x + cw - 2} ${y - 5}`,
          1.5,
          p.ink ?? p.woodSide,
        );
        if (rng() > 0.5)
          line(ctx, p, `M${x + 3} ${y - 5} L${x + cw - 3} ${y - ch + 5}`, 1.6, p.ink ?? p.woodSide);
        else
          fill(
            ctx,
            place('M-4 5 L-4 -1 L-7 -1 L0 -8 L7 -1 L4 -1 L4 5 Z', x + cw / 2, y - ch / 2),
            p.ink ?? p.panel,
          );
      });
    };
    for (const [r, y] of [-24, 22, 66].entries()) {
      let x = x0 + 5;
      while (x < x1 - 20) {
        const cw = Math.min(x1 - x - 5, 24 + rng() * 20);
        const kind = rng();
        if (kind < 0.62) crate(x, y, cw, 24 + rng() * 14);
        else if (kind < 0.8) {
          // свёрток, перевязанный верёвкой
          put(
            ctx,
            p,
            place('M-13 0 C-17 -14 -9 -30 0 -32 C9 -30 17 -14 13 0 Z', x + cw / 2, y),
            p.art[4],
            p.ink ? p.crack : p.frameSide,
            { shade: 4 },
          );
          line(
            ctx,
            p,
            `M${x + cw / 2 - 13} ${y - 13} L${x + cw / 2 + 13} ${y - 15} M${x + cw / 2} ${y} L${x + cw / 2} ${y - 31}`,
            1.4,
            p.drape,
          );
        } else {
          ctx.save();
          ctx.translate(x + cw / 2, y);
          ctx.scale(0.78, 0.78);
          drawExhibit(ctx, p, (['vase', 'helmet', 'mask', 'clock', 'egg'] as const)[Math.floor(rng() * 5)]!);
          ctx.restore();
        }
        x += cw + 4;
      }
      put(ctx, p, box(x0 - 2, y, w + 4, 6), p.panelLine, p.panel, { shade: 2, w: 2 });
      void r;
    }
    for (const x of [x0, x1])
      put(ctx, p, box(x - 4, -72, 8, 142), p.panelLine, p.panel, { shade: 3, w: 2.2 });
    put(ctx, p, box(x0 - 6, -74, w + 12, 6), p.panelLine, p.panel, { shade: 2, w: 2 });
  },
});

/** Касса вестибюля: окошко с полосатым козырьком */
export const deskItem: WallItem = {
  w: 104,
  h: 132,
  floor: true,
  draw(ctx, p) {
    put(ctx, p, box(-46, 12, 92, 54), p.wood, p.woodSide, { shade: 8, w: 2.6 });
    for (const x of [-28, 0, 28]) fill(ctx, place(rhomb(10, 15), x, 41), p.woodSide);
    put(ctx, p, box(-41, -40, 82, 52), p.panel, p.skirting, { shade: 6, w: 2.4 });
    // занавеска закрытой кассы
    for (let i = 0; i < 6; i++) fill(ctx, box(-39 + i * 13.4, -38, 6.7, 46), p.drapeSide);
    put(ctx, p, box(-24, -22, 48, 20), p.art[4], null, { w: 1.9 });
    line(ctx, p, 'M-17 -15 L17 -15 M-13 -9 L13 -9', 2.6, p.ink ?? p.frameSide);
    const roof = put(
      ctx,
      p,
      'M-50 -62 L50 -62 L56 -38 Q46.700 -30 37.300 -38 Q28 -30 18.700 -38 Q9.300 -30 0 -38 Q-9.300 -30 -18.700 -38 Q-28 -30 -37.300 -38 Q-46.700 -30 -56 -38 Z',
      p.art[4],
      null,
      { w: 2.5 },
    );
    inside(ctx, roof, () => {
      for (let i = -3; i <= 3; i += 2)
        fill(
          ctx,
          `M${i * 14.3 - 7.1} -64 L${i * 14.3 + 7.1} -64 L${i * 16 + 8} -28 L${i * 16 - 8} -28 Z`,
          p.drape,
        );
    });
    put(ctx, p, box(-51, 6, 102, 8), p.gold, p.goldSide, { shade: 3, w: 2.2 });
    // звонок
    put(ctx, p, 'M22 6 C22 -4 36 -4 36 6 Z', p.gold, p.goldSide, { shade: 2, w: 1.8 });
  },
};

/** Пальма в кадке */
export const palmItem: WallItem = {
  w: 78,
  h: 118,
  floor: true,
  draw(ctx, p) {
    const leaf = 'M0 0 C-6 -16 -4 -40 10 -56 C16 -38 12 -14 0 0 Z';
    for (const [a, k, c] of [
      [-1.35, 0.9, 1],
      [1.05, 0.92, 1],
      [-0.95, 1.1, 0],
      [0.62, 1.08, 0],
      [-0.5, 1.2, 1],
      [0.16, 1.24, 0],
      [-0.16, 1.05, 1],
    ] as const) {
      put(ctx, p, place(leaf, 0, 24, a, k), c ? p.columnSide : p.columnMark, null, { w: 2 });
      ctx.save();
      ctx.translate(0, 24);
      ctx.rotate(a);
      ctx.scale(k, k);
      line(ctx, p, 'M1 -4 C-1 -20 2 -38 9 -50', 1.3, p.ink ?? p.wallStripe);
      ctx.restore();
    }
    const pot = put(ctx, p, 'M-20 20 L20 20 L15 58 L-15 58 Z', p.art[0], p.ink ? p.drapeSide : p.art[2], {
      shade: 7,
      w: 2.4,
    });
    inside(ctx, pot, () => {
      for (let i = -2; i <= 2; i++) fill(ctx, place(motif('rhomb', 6), i * 10, 40), p.art[3]);
    });
    put(ctx, p, box(-23, 15, 46, 9), p.art[0], null, { w: 2.2 });
  },
};

/** Лампа-бра: ночью не горит */
export const sconceItem: WallItem = {
  w: 30,
  h: 60,
  draw(ctx, p) {
    line(ctx, p, 'M0 20 L0 4', 4, p.ink ?? p.goldSide);
    line(ctx, p, 'M0 20 L0 4', 2.4, p.gold);
    put(
      ctx,
      p,
      rhomb(7, 11).map((q) => ({ ...q, pts: q.pts.map(([x, y]) => [x, y + 20] as const) })),
      p.gold,
      p.goldSide,
      { shade: 2.4, w: 1.9 },
    );
    put(
      ctx,
      p,
      'M-14 4 L-8 -20 L8 -20 L14 4 Q0 9 -14 4 Z',
      p.ink ? p.art[4] : p.goldSide,
      p.ink ? p.crack : p.frameSide,
      { shade: 4, w: 2.1 },
    );
  },
};
