/**
 * Мелкие вещи: экспонаты витрин, ключи с бирками, потерянные вещи, глаза, круги и метки на полу.
 * Экспонаты рисуются дважды, как всё в музее; ключ, пропажа и глаза — смысловые цвета, одни и те же
 * в темноте и на свету. Единицы — 100 на клетку.
 */
import { alpha, palette, type Paint } from '../../config/palette';
import type { ExhibitKind, LostKind, PatternKind } from '../../core/hall';
import {
  ellipse,
  fill,
  flatShape,
  ink,
  inside,
  limb,
  motif,
  place,
  star,
  type Poly,
  type Shape,
} from '../../shared/retroKit';

type Ctx = CanvasRenderingContext2D;

// ─────────────────────────── экспонаты ───────────────────────────

/** Стоят на точке (0, 0), ростом около 46 */
export function drawExhibit(ctx: Ctx, p: Paint, kind: ExhibitKind): void {
  const [red, blue, plum, gold, sand, dark] = p.exhibits;
  const put = (s: Shape, color: string, side: string | null, shade = 5, w = 2): Poly[] =>
    flatShape(ctx, s, { fill: color, side, shade, ink: p.ink, w, amp: 0.4 });
  const line = (s: Shape, w = 1.6): void => ink(ctx, s, p.ink, { w, off: [0, 0] });
  const night = p.ink === null;
  const shadeOf = (c: string): string => (night ? dark : c);
  if (kind === 'vase') {
    const body = put(
      'M-7 -46 L7 -46 L6 -41 C5 -36 19 -33 19 -20 C19 -9 9 -5 8 0 L-8 0 C-9 -5 -19 -9 -19 -20 C-19 -33 -5 -36 -6 -41 Z',
      red,
      shadeOf(plum),
      6,
    );
    inside(ctx, body, () => {
      fill(ctx, 'M-22 -25 L22 -25 L22 -14 L-22 -14 Z', dark);
      for (let i = -2; i <= 2; i++) fill(ctx, place('M-3.6 4 L0 -4 L3.6 4 Z', i * 8, -19.5), gold);
    });
    line('M-18 -25 L18 -25 M-18.6 -14 L18.6 -14');
    line('M-6 -39 C-17 -42 -21 -31 -15 -28 M6 -39 C17 -42 21 -31 15 -28', 2.4);
  } else if (kind === 'mask') {
    put(
      limb(
        [
          [0, 0],
          [0, -14],
        ],
        4,
        false,
      ),
      gold,
      null,
      2,
      1.8,
    );
    const face = put(
      'M-19 -42 C-10 -48 10 -48 19 -42 C22 -24 13 -6 0 -5 C-13 -6 -22 -24 -19 -42 Z',
      sand,
      shadeOf(red),
      6,
    );
    inside(ctx, face, () => fill(ctx, 'M0 -50 L24 -50 L24 0 L0 0 Z', night ? dark : blue));
    fill(
      ctx,
      'M-14 -32 C-12 -37 -6 -37 -4 -31 C-7 -28 -11 -28 -14 -32 Z M14 -32 C12 -37 6 -37 4 -31 C7 -28 11 -28 14 -32 Z',
      p.ink ?? p.column,
    );
    fill(ctx, 'M-11 -20 Q0 -14 11 -20 Q8 -9 0 -9 Q-8 -9 -11 -20 Z', p.ink ?? p.column);
    line('M0 -44 L0 -23');
  } else if (kind === 'helmet') {
    put(
      'M-3 -40 C-12 -52 10 -58 22 -46 C27 -38 25 -24 21 -17 C20 -30 14 -38 -3 -40 Z',
      red,
      shadeOf(plum),
      4,
    );
    put(
      'M-17 -14 C-22 -44 16 -47 17 -20 L18 -2 L9 -2 L8 -16 L0 -13 L-3 -1 L-13 -1 Z',
      blue,
      night ? dark : plum,
      5,
    );
    line('M-15 -22 C-6 -26 6 -27 16 -22');
    for (const x of [-9, 0, 9]) fill(ctx, ellipse(x, -28 + Math.abs(x) * 0.2, 1.5), gold);
  } else if (kind === 'crown') {
    const c = put(
      'M-20 -8 L-23 -34 L-11 -22 L0 -40 L11 -22 L23 -34 L20 -8 Z',
      gold,
      night ? dark : p.goldSide,
      5,
    );
    inside(ctx, c, () => fill(ctx, 'M-24 -15 L24 -15 L24 -4 L-24 -4 Z', night ? dark : p.goldSide));
    line('M-19.6 -15 L19.6 -15');
    for (const [x, y, k] of [
      [-23, -36, red],
      [0, -42, blue],
      [23, -36, red],
    ] as const)
      put(ellipse(x, y, 3.6), k, null, 0, 1.7);
    for (const [x, k] of [
      [-10, plum],
      [0, red],
      [10, plum],
    ] as const)
      fill(ctx, place(motif('rhomb', 3.6), x, -11), k);
    put('M-19 -8 Q0 -3 19 -8 L17 0 Q0 3 -17 0 Z', plum, null, 0, 1.8);
  } else if (kind === 'clock') {
    put('M-15 -2 L-19 0 L19 0 L15 -2 L13 -10 L-13 -10 Z', plum, night ? dark : null, 3);
    put('M-15 -10 C-22 -42 22 -42 15 -10 Z', gold, night ? dark : p.goldSide, 5);
    put(ellipse(0, -23, 10.6), night ? sand : palette.ui.card, null, 0, 1.9);
    line('M0 -23 L0 -30 M0 -23 L5 -20', 2);
    for (let i = 0; i < 12; i += 3) {
      const a = (i / 12) * Math.PI * 2;
      fill(ctx, ellipse(Math.cos(a) * 8, -23 + Math.sin(a) * 8, 0.9), p.ink ?? dark);
    }
    put(ellipse(0, -38, 3.6), red, null, 0, 1.7);
    line('M-6 -38 L6 -38', 1.4);
  } else {
    put('M-12 0 L12 0 L8 -4 L3 -6 L3 -12 L-3 -12 L-3 -6 L-8 -4 Z', gold, night ? dark : p.goldSide, 3);
    const egg = put(
      'M0 -47 C10 -47 16 -31 15 -23 C14 -13 7 -10 0 -10 C-7 -10 -14 -13 -15 -23 C-16 -31 -10 -47 0 -47 Z',
      blue,
      night ? dark : plum,
      5,
    );
    inside(ctx, egg, () => {
      fill(
        ctx,
        'M-20 -30 L-14 -34 L-8 -30 L-2 -34 L4 -30 L10 -34 L16 -30 L16 -25 L10 -29 L4 -25 L-2 -29 L-8 -25 L-14 -29 L-20 -25 Z',
        gold,
      );
      for (const [x, y] of [
        [-7, -18],
        [0, -16],
        [7, -18],
        [-5, -39],
        [4, -40],
      ] as const)
        fill(ctx, ellipse(x, y, 1.9), sand);
    });
    put('M-13 -13 Q0 -7 13 -13 L9 -9 Q0 -5 -9 -9 Z', gold, null, 0, 1.7);
  }
}

// ─────────────────────────── ключ и пропажа ───────────────────────────

interface Trio {
  main: string;
  side: string;
  light: string;
}
const KEY: Trio = { main: palette.key, side: palette.keySide, light: palette.keyLight };
const LOST: Trio = { main: palette.lost, side: palette.lostSide, light: palette.lostLight };

const signal =
  (ctx: Ctx, t: Trio) =>
  (s: Shape, o: { shade?: number; w?: number; tone?: keyof Trio } = {}): Poly[] =>
    flatShape(ctx, s, {
      fill: t[o.tone ?? 'main'],
      side: o.tone === 'side' ? null : t.side,
      shade: o.shade ?? 4,
      light: o.tone ? null : t.light,
      shine: 1.8,
      ink: palette.hero.ink,
      w: o.w ?? 2.3,
      off: [-0.9, 0.9],
      amp: 0.4,
    });

/** Ключ с биркой, центр в (0, 0), ростом около 78. Узор на бирке — узор хранителя */
export function drawKey(ctx: Ctx, pattern: PatternKind | null): void {
  const put = signal(ctx, KEY);
  ctx.save();
  ctx.rotate(-0.42);
  // стержень и бородка
  put('M-4.6 -8 L4.6 -8 L4.6 34 L16 34 L16 27 L11 27 L11 22 L16 22 L16 15 L4.6 15 L4.6 40 L-4.6 40 Z', {
    shade: 3,
  });
  put('M-7.4 -7 L7.4 -7 L6.4 0 L-6.4 0 Z', { shade: 2, w: 2 });
  // ушко клевером
  const bow = put(
    'M0 -40 C10 -46 21 -36 16 -27 C24 -22 19 -8 8 -10 C5 -5 -5 -5 -8 -10 C-19 -8 -24 -22 -16 -27 C-21 -36 -10 -46 0 -40 Z M0 -30 C-7 -30 -9 -18 0 -17 C9 -18 7 -30 0 -30 Z',
    { shade: 5 },
  );
  void bow;
  ctx.restore();
  // дырка в ушке: сквозь неё видно пол
  ctx.save();
  ctx.rotate(-0.42);
  ctx.globalCompositeOperation = 'destination-out';
  fill(ctx, ellipse(0, -23.6, 5.2, 5.8), palette.black);
  ctx.restore();
  ctx.save();
  ctx.rotate(-0.42);
  ink(ctx, ellipse(0, -23.6, 5.4, 6), palette.hero.ink, { w: 2, off: [0, 0] });
  ctx.restore();
  // бирка на верёвочке
  ink(ctx, 'M-10 -21 C-22 -16 -24 -6 -22 2', palette.hero.ink, { w: 2, off: [0, 0] });
  const tag = put('M-29 2 L-22 -3 L-13 1 L-12 25 L-30 27 Z', { shade: 3, tone: 'light', w: 2.1 });
  void tag;
  if (pattern) fill(ctx, place(motif(pattern, 6.6), -21.4, 14), palette.hero.ink);
  else ink(ctx, 'M-26 9 L-17 8 M-26 15 L-17 14 M-26 21 L-20 20.4', palette.keySide, { w: 1.8, off: [0, 0] });
}

/** Потерянная вещь, центр в (0, 0), ростом около 64 */
export function drawLost(ctx: Ctx, kind: LostKind): void {
  const put = signal(ctx, LOST);
  const dark = palette.hero.ink;
  const line = (s: Shape, w = 1.9): void => ink(ctx, s, dark, { w, off: [0, 0] });
  const dot = (x: number, y: number, r: number, ry = r): void => fill(ctx, ellipse(x, y, r, ry), dark);
  if (kind === 'teddy') {
    for (const s of [-1, 1]) {
      put(ellipse(s * 15, -26, 8), { shade: 2 });
      fill(ctx, ellipse(s * 15, -26, 3.8), palette.lostSide);
      put(ellipse(s * 14, 25, 9, 7.4), { shade: 2.4 });
      put(
        limb(
          [
            [s * 13, 0],
            [s * 25, 10],
          ],
          [11, 12],
        ),
        { shade: 2.4 },
      );
    }
    put('M-17 6 C-20 26 -10 31 0 31 C10 31 20 26 17 6 C14 -6 -14 -6 -17 6 Z', { shade: 5 });
    fill(ctx, ellipse(0, 15, 9.4, 10.4), palette.lostLight);
    put(ellipse(0, -13, 20, 17.4), { shade: 5 });
    fill(ctx, ellipse(0, -6.4, 9, 7), palette.lostLight);
    dot(-7.4, -16, 2.4, 3);
    dot(7.4, -16, 2.4, 3);
    dot(0, -9.4, 3.4, 2.5);
    line('M0 -7 L0 -3.6 Q-4 -0.4 -6 -3 M0 -3.6 Q4 -0.4 6 -3', 1.7);
  } else if (kind === 'umbrella') {
    ctx.save();
    ctx.rotate(0.34);
    line('M0 -24 L0 26 C0 35 -12 35 -12 26', 4.4);
    ink(ctx, 'M0 -24 L0 26 C0 35 -12 35 -12 26', palette.lostSide, { w: 2, off: [0, 0] });
    put('M-33 -6 C-30 -36 30 -36 33 -6 Q25 -13 18 -6 Q10 -13 0 -6 Q-10 -13 -18 -6 Q-25 -13 -33 -6 Z', {
      shade: 6,
    });
    line('M0 -29 C-10 -24 -17 -14 -18 -6 M0 -29 C10 -24 17 -14 18 -6 M0 -29 L0 -7', 1.7);
    line('M0 -34 L0 -28', 3);
    ctx.restore();
  } else if (kind === 'glasses') {
    line('M-28 -8 C-34 -14 -30 -24 -22 -20 M28 -8 C34 -14 30 -24 22 -20', 3.4);
    for (const s of [-1, 1]) {
      put(ellipse(s * 16, 2, 15, 13.4), { shade: 3 });
      fill(ctx, ellipse(s * 16, 2, 9.4, 8), palette.lostLight);
      line(ellipse(s * 16, 2, 9.4, 8), 1.7);
      ink(ctx, `M${s * 16 - 4} 4 L${s * 16 + 2} -3`, palette.white, { w: 2.4, off: [0, 0] });
    }
    line('M-3 -2 Q0 -6 3 -2', 4);
  } else if (kind === 'glove') {
    put(
      'M-12 6 C-16 -8 -17 -24 -12 -25 C-7 -26 -7 -16 -5 -11 C-6 -22 -5 -34 1 -34 C7 -34 6 -22 6 -11 C8 -20 10 -29 15 -28 C21 -26 17 -10 15 -3 C19 -8 25 -12 28 -8 C31 -3 20 8 14 14 L12 18 L-11 18 Z',
      { shade: 6 },
    );
    put('M-15 15 Q0 20 15 15 L16 29 Q0 34 -16 29 Z', { tone: 'light', w: 2.2 });
    line('M-8 19 L-8 29 M0 20 L0 31 M8 19 L8 29', 1.6);
  } else if (kind === 'cap') {
    put('M-24 12 C-28 -16 -8 -27 4 -25 C20 -23 26 -8 24 12 Q0 19 -24 12 Z', { shade: 6 });
    line('M-2 -25 C-14 -14 -14 2 -12 14 M4 -25 C15 -14 14 2 12 14', 1.6);
    put('M-27 8 Q0 16 27 8 L27 20 Q0 28 -27 20 Z', { tone: 'light', w: 2.2 });
    line('M-18 12 L-18 22 M-9 14 L-9 24 M0 14 L0 25 M9 14 L9 24 M18 12 L18 22', 1.5);
    put(ellipse(2, -29, 7.4), { tone: 'light', w: 2.1 });
  } else if (kind === 'book') {
    ctx.save();
    ctx.rotate(-0.16);
    put('M-22 -27 L19 -27 L24 -22 L24 28 L-18 28 L-22 23 Z', { tone: 'light', w: 2.1 });
    line('M-18 25 L22 25 M22 -22 L22 24', 1.3);
    put('M-24 -30 L17 -30 L17 22 L-24 22 Z', { shade: 4 });
    line('M-17 -30 L-17 22', 1.8);
    fill(ctx, place(star(9, 5, 0.45), 1, -7), palette.lostLight);
    line(place(star(9, 5, 0.45), 1, -7), 1.5);
    line('M-9 10 L11 10', 2);
    ctx.restore();
  } else if (kind === 'camera') {
    line('M-26 -10 C-32 -36 32 -36 26 -10', 2.6);
    put('M-29 -13 L-14 -13 L-10 -21 L10 -21 L14 -13 L29 -13 L29 24 L-29 24 Z', { shade: 5 });
    fill(ctx, 'M-27 -3 L27 -3 L27 5 L-27 5 Z', palette.lostSide);
    put(ellipse(0, 5, 14.6), { tone: 'light', w: 2.2 });
    dot(0, 5, 8.6);
    fill(ctx, ellipse(-2.6, 2, 2.8), palette.white);
    put(ellipse(20, -7, 3.6, 3), { tone: 'light', w: 1.6 });
  } else {
    line('M-8 -29 C-8 -38 8 -38 8 -29', 3.4);
    put('M-21 26 C-26 -6 -20 -30 0 -30 C20 -30 26 -6 21 26 Q0 31 -21 26 Z', { shade: 6 });
    put('M-15 23 C-17 4 -12 0 0 0 C12 0 17 4 15 23 Q0 27 -15 23 Z', { shade: 3, w: 2.1 });
    line('M-14 8 Q0 12 14 8', 1.8);
    put('M-3 6 L3 6 L3 14 L-3 14 Z', { tone: 'light', w: 1.6 });
    line('M-17 -10 Q0 -6 17 -10', 1.8);
    for (const s of [-1, 1]) put(ellipse(s * 23, 12, 5, 9), { shade: 1.6, w: 2 });
  }
}

/** Мягкий свет цветного кружка под вещью: по нему видно, на какой клетке она лежит */
export function drawSpot(ctx: Ctx, color: string): void {
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  g.addColorStop(0, alpha(color, 0.5));
  g.addColorStop(0.62, alpha(color, 0.26));
  g.addColorStop(1, alpha(color, 0));
  ctx.save();
  ctx.scale(1, 0.62);
  ctx.fillStyle = g;
  ctx.fillRect(-50, -50, 100, 100);
  ctx.setLineDash([9, 6]);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = alpha(color, 0.85);
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ─────────────────────────── глаза ───────────────────────────

export type EyeState = 'calm' | 'warn' | 'danger';
export const EYE_STATES: readonly EyeState[] = ['calm', 'warn', 'danger'];

/** Пара глаз: щёлки, овалы, злые треугольники. Свечение запечено в картинку */
export function drawEyes(ctx: Ctx, state: EyeState, gap = 9.5, glow = 1): void {
  const color = palette.eyes[state];
  const halo = state === 'calm' ? palette.eyes.glow : color;
  const r = (state === 'calm' ? 13 : state === 'warn' ? 17 : 21) * glow;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of [-1, 1]) {
    const g = ctx.createRadialGradient(s * gap, 0, 1, s * gap, 0, r);
    g.addColorStop(0, alpha(halo, 0.62));
    g.addColorStop(0.4, alpha(halo, 0.22));
    g.addColorStop(1, alpha(halo, 0));
    ctx.fillStyle = g;
    ctx.fillRect(s * gap - r, -r, r * 2, r * 2);
  }
  ctx.restore();
  for (const s of [-1, 1]) {
    const x = s * gap;
    if (state === 'calm') {
      fill(ctx, `M${x - 6.6} -.4 Q${x} -4.4 ${x + 6.6} -.4 Q${x} 3 ${x - 6.6} -.4 Z`, color);
    } else if (state === 'warn') {
      fill(ctx, ellipse(x, 0, 6.6, 5.9), color);
      fill(ctx, ellipse(x + 1.2, 0.4, 2, 2.5), palette.night.socket!);
    } else {
      // злые треугольники острым углом к переносице
      fill(
        ctx,
        `M${x - s * 6} 4.6 L${x + s * 8} -8.4 Q${x + s * 9.4} 1.6 ${x + s * 3.4} 6 Q${x - s * 2} 7.4 ${x - s * 6} 4.6 Z`,
        color,
      );
      fill(ctx, ellipse(x + s * 1.8, 1.2, 1.9, 2.4), palette.ui.card);
    }
  }
}

// ─────────────────────────── пол: круги и метки ───────────────────────────

/** Круг под ногами статуи: по нему видно, накрыта ли клетка лучом */
export function drawRing(ctx: Ctx, p: Paint): void {
  fill(ctx, ellipse(0, 0, 37, 19), p.ring);
  ctx.save();
  ctx.strokeStyle = p.ringLine;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([11, 7]);
  ctx.beginPath();
  ctx.ellipse(0, 0, 31, 14.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Трещина в клетке, куда шагнёт статуя */
export function drawCrack(ctx: Ctx, color: string): void {
  const line = (d: string, w: number): void => ink(ctx, d, color, { w, off: [0, 0], taper: 14 });
  line('M-30 6 L-19 1 L-12 5 L-2 -3 L8 2 L17 -5 L31 -2', 3.4);
  line('M-12 5 L-16 14 L-9 21', 2.4);
  line('M-2 -3 L-7 -12 L0 -21', 2.6);
  line('M8 2 L12 12 L8 19', 2.4);
  line('M17 -5 L19 -14 L27 -18', 2.2);
}

/** Отпечаток пары ботинок, носки вправо */
export function drawPrint(ctx: Ctx, color: string): void {
  for (const s of [-1, 1]) {
    fill(ctx, place('M-4 -4.6 C2 -6.6 10 -5.4 11 0 C10 5.4 2 6.6 -4 4.6 Z', 2 + s * 5, s * 8.4), color);
    fill(ctx, place('M-7 -4 C-13 -4 -13 4 -7 4 Z', 2 + s * 5, s * 8.4), color);
  }
}

/** Уголки рамки: `size` — половина стороны, `arm` — длина уголка */
export function drawCorners(ctx: Ctx, w: number, h: number, arm: number, color: string, thick = 4.6): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(sx * (w - arm), sy * h);
    ctx.lineTo(sx * w, sy * h);
    ctx.lineTo(sx * w, sy * (h - arm));
    ctx.stroke();
  }
  ctx.restore();
}

/** Стрелка метки шага, смотрит вверх */
export function drawArrow(ctx: Ctx, color: string): void {
  fill(ctx, 'M0 -20 L18 1 L8 1 L8 17 Q0 20 -8 17 L-8 1 L-18 1 Z', color);
}
