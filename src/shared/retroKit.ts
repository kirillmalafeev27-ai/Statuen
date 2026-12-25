/**
 * Ретро-кит (план 7.4) — общий модуль серии: мультфильм шестидесятых на Canvas 2D.
 *
 * Фигура — путь SVG в единицах «100 на клетку». Кит чуть кривит прямые, кладёт плоскую заливку, полосу
 * тени с рваным краем сухой кисти и отдельный контур переменной толщины, сбитый влево вниз, как при
 * небрежной печати. Случайность берётся из самого пути, поэтому ночной и световой рисунок одной вещи
 * совпадают по силуэту.
 */
import { mulberry32, type Rng } from '../core/rng';

export { mulberry32, type Rng };

export type P2 = readonly [number, number];
export interface Poly {
  pts: P2[];
  closed: boolean;
}
/** Путь SVG или готовые ломаные */
export type Shape = string | readonly Poly[];
type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;

// ─────────────────────────── пути ───────────────────────────

const traced = new Map<string, readonly Poly[]>();

/** Путь SVG (M L H V C S Q T Z, абсолютные и относительные) → ломаные с шагом около трёх единиц */
export function trace(d: string): readonly Poly[] {
  const known = traced.get(d);
  if (known) return known;
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  const out: Poly[] = [];
  let cur: Poly | null = null;
  let [x, y, x0, y0, qx, qy] = [0, 0, 0, 0, 0, 0];
  let cmd = '';
  let last = '';
  let i = 0;
  const num = (): number => Number(tokens[i++]);
  const add = (px: number, py: number): void => {
    cur!.pts.push([px, py]);
  };
  const line = (tx: number, ty: number): void => {
    const n = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 7));
    for (let k = 1; k <= n; k++) add(x + ((tx - x) * k) / n, y + ((ty - y) * k) / n);
    x = tx;
    y = ty;
  };
  const cubic = (ax: number, ay: number, bx: number, by: number, tx: number, ty: number): void => {
    const len = Math.hypot(ax - x, ay - y) + Math.hypot(bx - ax, by - ay) + Math.hypot(tx - bx, ty - by);
    const n = Math.max(4, Math.ceil(len / 3));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const u = 1 - t;
      const [a, b, c, e] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      add(a * x + b * ax + c * bx + e * tx, a * y + b * ay + c * by + e * ty);
    }
    [x, y, qx, qy] = [tx, ty, bx, by];
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i]!)) cmd = tokens[i++]!;
    const rel = cmd === cmd.toLowerCase();
    const [ox, oy] = rel ? [x, y] : [0, 0];
    const op = cmd.toUpperCase();
    if (op === 'M') {
      [x, y] = [ox + num(), oy + num()];
      [x0, y0] = [x, y];
      cur = { pts: [[x, y]], closed: false };
      out.push(cur);
      cmd = rel ? 'l' : 'L';
    } else if (op === 'L') line(ox + num(), oy + num());
    else if (op === 'H') line(ox + num(), y);
    else if (op === 'V') line(x, oy + num());
    else if (op === 'C') cubic(ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num());
    else if (op === 'S') {
      const [ax, ay] = 'CS'.includes(last) ? [2 * x - qx, 2 * y - qy] : [x, y];
      cubic(ax, ay, ox + num(), oy + num(), ox + num(), oy + num());
    } else if (op === 'Q' || op === 'T') {
      const smooth = 'QT'.includes(last) ? [2 * x - qx, 2 * y - qy] : [x, y];
      const [cx, cy] = op === 'Q' ? [ox + num(), oy + num()] : [smooth[0]!, smooth[1]!];
      const [tx, ty] = [ox + num(), oy + num()];
      const [sx, sy] = [x, y];
      cubic(
        sx + (2 / 3) * (cx - sx),
        sy + (2 / 3) * (cy - sy),
        tx + (2 / 3) * (cx - tx),
        ty + (2 / 3) * (cy - ty),
        tx,
        ty,
      );
      [qx, qy] = [cx, cy];
    } else if (op === 'Z') {
      if (Math.hypot(x0 - x, y0 - y) > 0.01) line(x0, y0);
      cur!.closed = true;
      [x, y] = [x0, y0];
      const { pts } = cur!;
      if (pts.length > 2 && Math.hypot(pts[0]![0] - x, pts[0]![1] - y) < 0.01) pts.pop();
    } else throw new Error(`retroKit: незнакомая команда пути «${cmd}»`);
    last = op;
  }
  traced.set(d, out);
  return out;
}

export const polysOf = (s: Shape): readonly Poly[] => (typeof s === 'string' ? trace(s) : s);

/** Овал, при желании повёрнутый */
export function ellipse(cx: number, cy: number, rx: number, ry = rx, rot = 0): Poly[] {
  const n = Math.max(10, Math.ceil(((rx + ry) * Math.PI) / 3.4));
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  const pts: P2[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry];
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return [{ pts, closed: true }];
}

export function polygon(...pts: P2[]): Poly[] {
  const out: P2[] = [];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 7));
    for (let k = 0; k < n; k++) out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  return [{ pts: out, closed: true }];
}

export const box = (x: number, y: number, w: number, h: number): Poly[] =>
  polygon([x, y], [x + w, y], [x + w, y + h], [x, y + h]);

/** Гладкая кривая через точки (Кэтмулл — Ром) */
export function spline(pts: readonly P2[], closed = false, step = 3): Poly[] {
  const at = (i: number): P2 =>
    closed ? pts[(i + pts.length) % pts.length]! : pts[Math.min(pts.length - 1, Math.max(0, i))]!;
  const out: P2[] = closed ? [] : [pts[0]!];
  const last = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < last; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const f = (j: 0 | 1): number =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  return [{ pts: out, closed }];
}

/** Поставить фигуру на место: поворот, размер (отрицательный — отразить), сдвиг */
export function place(s: Shape, x: number, y: number, rot = 0, kx = 1, ky = kx): Poly[] {
  const [c, n] = [Math.cos(rot), Math.sin(rot)];
  return polysOf(s).map((p) => ({
    closed: p.closed,
    pts: p.pts.map(([px, py]) => {
      const [u, v] = [px * kx, py * ky];
      return [x + u * c - v * n, y + u * n + v * c] as const;
    }),
  }));
}

/** Сид из самого рисунка: одна и та же вещь кривится одинаково ночью и на свету */
export function seedOf(s: Shape): number {
  let h = 2166136261;
  const eat = (n: number): void => {
    h = Math.imul(h ^ n, 16777619);
  };
  if (typeof s === 'string') for (let i = 0; i < s.length; i++) eat(s.charCodeAt(i));
  else
    for (const p of s)
      for (let i = 0; i < p.pts.length; i += 3) eat(Math.round(p.pts[i]![0] * 7 + p.pts[i]![1] * 131));
  return h >>> 0;
}

/**
 * Чуть искривить прямые. Гнётся само пространство, а не точки по отдельности: углы остаются острыми,
 * а соседние детали одной фигуры — подогнанными друг к другу.
 */
export function wobble(s: Shape, seed: number, amp = 0.9): Poly[] {
  const r = mulberry32(seed);
  const [a, b, c, d] = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
  return polysOf(s).map((p) => ({
    closed: p.closed,
    pts: p.pts.map(
      ([x, y]) =>
        [
          x + amp * (Math.sin(y / 19 + a) * 0.65 + Math.sin(x / 13 + y / 41 + b) * 0.35),
          y + amp * (Math.sin(x / 21 + c) * 0.65 + Math.sin(y / 14 + x / 37 + d) * 0.35),
        ] as const,
    ),
  }));
}

export function addPath(ctx: Ctx, s: Shape, dx = 0, dy = 0): void {
  for (const { pts, closed } of polysOf(s)) {
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
    if (closed) ctx.closePath();
  }
}

export function fill(
  ctx: Ctx,
  s: Shape,
  color: string | CanvasGradient,
  rule: CanvasFillRule = 'nonzero',
): void {
  ctx.beginPath();
  addPath(ctx, s);
  ctx.fillStyle = color;
  ctx.fill(rule);
}

/** Рисовать только внутри фигуры */
export function inside(ctx: Ctx, s: Shape, draw: () => void, rule: CanvasFillRule = 'nonzero'): void {
  ctx.save();
  ctx.beginPath();
  addPath(ctx, s);
  ctx.clip(rule);
  draw();
  ctx.restore();
}

/** Сдвиг, одинаковый на готовой картинке, как бы ни была повёрнута или отражена деталь */
function onScreen(ctx: Ctx, dx: number, dy: number): P2 {
  const { a, b, c, d } = ctx.getTransform();
  const det = a * d - b * c || 1;
  const k = Math.sqrt(Math.abs(det));
  return [((d * dx - c * dy) * k) / det, ((a * dy - b * dx) * k) / det];
}

// ─────────────────────────── кисть и контур ───────────────────────────

export interface InkOpts {
  w?: number;
  /** сбивка контура на готовой картинке */
  off?: P2;
  seed?: number;
  /** концы открытой линии сходят на нет */
  taper?: number;
}

/** Линия кистью: толщина дышит, концы заострены */
export function ink(ctx: Ctx, s: Shape, color: string | null, o: InkOpts = {}): void {
  if (!color) return;
  const { w = 2.6, off = [-1.5, 1.5], seed = seedOf(s), taper = 9 } = o;
  const r = mulberry32(seed ^ 0x5bd1);
  const [dx, dy] = onScreen(ctx, off[0], off[1]);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { pts, closed } of polysOf(s)) {
    const [p1, p2] = [r() * TAU, r() * TAU];
    const all = closed ? [...pts, pts[0]!] : pts;
    let total = 0;
    for (let i = 1; i < all.length; i++)
      total += Math.hypot(all[i]![0] - all[i - 1]![0], all[i]![1] - all[i - 1]![1]);
    let run = 0;
    let from = 0;
    let s0 = 0;
    for (let i = 1; i < all.length; i++) {
      run += Math.hypot(all[i]![0] - all[i - 1]![0], all[i]![1] - all[i - 1]![1]);
      if (run - s0 < 4 && i < all.length - 1) continue;
      const mid = (run + s0) / 2;
      let k = 0.86 + 0.26 * Math.sin(mid / 27 + p1) + 0.12 * Math.sin(mid / 10 + p2);
      if (!closed) k *= Math.min(1, 0.28 + mid / taper, 0.28 + (total - mid) / taper);
      ctx.lineWidth = Math.max(0.5, w * k);
      ctx.beginPath();
      for (let j = from; j <= i; j++) {
        const [x, y] = all[j]!;
        if (j === from) ctx.moveTo(x + dx, y + dy);
        else ctx.lineTo(x + dx, y + dy);
      }
      ctx.stroke();
      from = i;
      s0 = run;
    }
  }
  ctx.restore();
}

export interface Bristle {
  /** направление мазка, рад */
  angle?: number;
  spread?: number;
  len?: readonly [number, number];
  /** ширина кисти */
  wide?: number;
  hair?: number;
}

/** Мазки сухой кистью: пучки тонких рваных линий */
export function dryBrush(
  ctx: Ctx,
  rect: { x: number; y: number; w: number; h: number },
  color: string,
  rng: Rng,
  n: number,
  o: Bristle = {},
): void {
  const { angle = 0, spread = 0.12, len = [40, 120], wide = 14, hair = 1.1 } = o;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'butt';
  for (let k = 0; k < n; k++) {
    const l = len[0] + rng() * (len[1] - len[0]);
    const a = angle + (rng() - 0.5) * 2 * spread;
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const x = rect.x + rng() * rect.w - (ux * l) / 2;
    const y = rect.y + rng() * rect.h - (uy * l) / 2;
    const bow = (rng() - 0.5) * l * 0.08;
    const hairs = Math.round(wide / 1.5);
    for (let h = 0; h < hairs; h++) {
      const off = (h - hairs / 2) * 1.5 + (rng() - 0.5) * 0.8;
      const edge = 1 - Math.abs((h / hairs) * 2 - 1);
      const [start, end] = [rng() * l * (0.32 - 0.2 * edge), l * (0.72 + 0.28 * edge) - rng() * l * 0.18];
      ctx.setLineDash([3 + rng() * 26, 1 + rng() * 9, 8 + rng() * 34, 2 + rng() * 14]);
      ctx.lineWidth = hair * (0.5 + rng() * 0.8);
      ctx.beginPath();
      ctx.moveTo(x + ux * start - uy * off, y + uy * start + ux * off);
      ctx.quadraticCurveTo(
        x + (ux * (start + end)) / 2 - uy * (off + bow),
        y + (uy * (start + end)) / 2 + ux * (off + bow),
        x + ux * end - uy * off,
        y + uy * end + ux * off,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Полоса того же предмета, сдвинутая внутрь фигуры, с рваным краем сухой кисти */
export function band(ctx: Ctx, s: Shape, color: string, dx: number, dy: number, seed: number): void {
  const [sx, sy] = onScreen(ctx, dx, dy);
  const r = mulberry32(seed ^ 0x77aa);
  inside(ctx, s, () => {
    ctx.beginPath();
    ctx.rect(-2000, -2000, 4000, 4000);
    addPath(ctx, s, -sx, -sy);
    ctx.fillStyle = color;
    ctx.fill('evenodd');
    ctx.strokeStyle = color;
    for (let k = 1; k <= 4; k++) {
      const t = 1 + k * 0.17;
      ctx.setLineDash([4 + r() * 22, 3 + r() * 9 * k, 9 + r() * 30, 4 + r() * 12 * k]);
      ctx.lineDashOffset = r() * 80;
      ctx.lineWidth = 0.9 + r() * 0.7;
      ctx.beginPath();
      addPath(ctx, s, -sx * t, -sy * t);
      ctx.stroke();
    }
  });
}

export interface Coat {
  fill: string | CanvasGradient;
  /** полоса тени справа внизу и её ширина */
  side?: string | null;
  shade?: number;
  /** полоска света слева вверху */
  light?: string | null;
  shine?: number;
  ink?: string | null;
  w?: number;
  off?: P2;
  amp?: number;
  seed?: number;
}

/** Плоская фигура: заливка, полоса тени со сдвигом вправо вниз и контур, сбитый влево вниз */
export function flatShape(ctx: Ctx, s: Shape, o: Coat): Poly[] {
  const seed = o.seed ?? seedOf(s);
  const shape = o.amp === 0 ? [...polysOf(s)] : wobble(s, seed, o.amp ?? 0.8);
  fill(ctx, shape, o.fill);
  if (o.light) band(ctx, shape, o.light, -(o.shine ?? 3), -(o.shine ?? 3) * 0.6, seed ^ 9);
  if (o.side) band(ctx, shape, o.side, o.shade ?? 7, (o.shade ?? 7) * 0.45, seed);
  if (o.ink) ink(ctx, shape, o.ink, { seed, ...(o.w ? { w: o.w } : {}), ...(o.off ? { off: o.off } : {}) });
  return shape;
}

// ─────────────────────────── руки и ноги ───────────────────────────

/** Рука или нога: толстая гнутая линия с круглыми концами; ширина — по точкам */
export function limb(points: readonly P2[], width: number | readonly number[], bend = true): Poly[] {
  const mid = bend ? spline(points)[0]!.pts : polylineOf(points);
  const ws = typeof width === 'number' ? [width] : width;
  const n = mid.length;
  const wAt = (i: number): number => {
    const t = (i / Math.max(1, n - 1)) * (ws.length - 1);
    const k = Math.min(ws.length - 1, Math.floor(t));
    return (ws[k]! + (ws[Math.min(ws.length - 1, k + 1)]! - ws[k]!) * (t - k)) / 2;
  };
  const dirAt = (i: number): number => {
    const a = mid[Math.max(0, i - 1)]!;
    const b = mid[Math.min(n - 1, i + 1)]!;
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  const left: P2[] = [];
  const right: P2[] = [];
  mid.forEach(([x, y], i) => {
    const a = dirAt(i) - Math.PI / 2;
    const w = wAt(i);
    left.push([x + Math.cos(a) * w, y + Math.sin(a) * w]);
    right.push([x - Math.cos(a) * w, y - Math.sin(a) * w]);
  });
  const cap = (i: number, from: number): P2[] => {
    const [x, y] = mid[i]!;
    const w = wAt(i);
    return [1, 2, 3, 4, 5].map((k) => {
      const a = from + (Math.PI * k) / 6;
      return [x + Math.cos(a) * w, y + Math.sin(a) * w] as const;
    });
  };
  const [aEnd, aStart] = [dirAt(n - 1), dirAt(0)];
  return [
    {
      closed: true,
      pts: [...left, ...cap(n - 1, aEnd - Math.PI / 2), ...right.reverse(), ...cap(0, aStart + Math.PI / 2)],
    },
  ];
}

function polylineOf(points: readonly P2[]): P2[] {
  const out: P2[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

export type HandKind = 'spread' | 'claw' | 'fist' | 'mitt' | 'point';

/** Палец: угол от оси ладони, длина, загиб кончика */
type Finger = readonly [angle: number, len: number, curl: number];
const HANDS: Record<Exclude<HandKind, 'fist' | 'mitt'>, readonly Finger[]> = {
  spread: [
    [-1.22, 1.55, 0.25],
    [-0.42, 2.3, 0.05],
    [0.08, 2.45, 0],
    [0.6, 2.15, -0.05],
  ],
  claw: [
    [-1.15, 1.5, 0.75],
    [-0.4, 2.25, 0.6],
    [0.08, 2.35, 0.62],
    [0.56, 2.1, 0.66],
  ],
  point: [[-0.05, 2.6, 0]],
};

/** Кисть: запястье в начале координат, пальцы смотрят вдоль `rot`; `flip` меняет сторону большого пальца */
export function hand(x: number, y: number, rot: number, size: number, kind: HandKind, flip = false): Poly[] {
  let shape: Poly[];
  if (kind === 'fist' || kind === 'mitt') {
    shape = spline(
      kind === 'fist'
        ? [
            [-0.35, -0.6],
            [0.5, -1.05],
            [1.35, -0.85],
            [1.7, 0],
            [1.3, 0.9],
            [0.4, 1],
            [-0.35, 0.6],
          ]
        : [
            [-0.35, -0.6],
            [0.35, -0.85],
            [0.6, -1.5],
            [1.15, -1.35],
            [1.15, -0.75],
            [2.1, -0.45],
            [2.2, 0.3],
            [1.2, 0.85],
            [-0.35, 0.6],
          ],
      true,
      0.3,
    );
  } else {
    // ладонь и пальцы — один контур, обойдённый по порядку
    const h = 0.36;
    const palm: P2 = [0.95, 0];
    const pts: P2[] = [[-0.35, -0.55]];
    for (const [a, len, curl] of HANDS[kind]) {
      const b: P2 = [palm[0] + Math.cos(a) * 0.75, palm[1] + Math.sin(a) * 0.75];
      const m: P2 = [
        b[0] + Math.cos(a + curl * 0.3) * (len - 0.75) * 0.5,
        b[1] + Math.sin(a + curl * 0.3) * (len - 0.75) * 0.5,
      ];
      const e = a + curl;
      const t: P2 = [m[0] + Math.cos(e) * (len - 0.75) * 0.5, m[1] + Math.sin(e) * (len - 0.75) * 0.5];
      const side = (p: P2, ang: number, k: number, w: number): P2 => [
        p[0] - Math.sin(ang) * w * k,
        p[1] + Math.cos(ang) * w * k,
      ];
      pts.push(side(b, a, -1, h * 1.08), side(m, a + curl * 0.5, -1, h));
      for (let k = 0; k <= 4; k++) {
        const q = e - Math.PI / 2 + (Math.PI * k) / 4;
        pts.push([t[0] + Math.cos(q) * h * 0.92, t[1] + Math.sin(q) * h * 0.92]);
      }
      pts.push(side(m, a + curl * 0.5, 1, h), side(b, a, 1, h * 1.08));
    }
    if (kind === 'point') pts.push([1.5, 0.55], [1.1, 1.05]);
    pts.push([0.45, 0.95], [-0.35, 0.55]);
    shape = [{ pts, closed: true }];
  }
  return place(shape, x, y, rot, size, flip ? -size : size);
}

// ─────────────────────────── узоры и звёзды ───────────────────────────

export const rhomb = (w: number, h = w): Poly[] => polygon([0, -h], [w, 0], [0, h], [-w, 0]);

/** Бумеранг шестидесятых: мягкий уголок с круглыми концами */
export const boomerang = (r: number): Poly[] =>
  place(
    'M-1-.62C-1.28-.3-1-.02-.62.02-.2.08-.06.3-.02.72.02 1.1.42 1.2.62.92.98.4.8-.32.32-.66-.14-.98-.72-.96-1-.62Z',
    0,
    0,
    0,
    r,
  );

/** Звезда с `n` лучами; `inner` — глубина впадин */
export function star(r: number, n = 5, inner = 0.44, turn = -Math.PI / 2): Poly[] {
  const pts: P2[] = [];
  for (let k = 0; k < n * 2; k++) {
    const a = turn + (k * Math.PI) / n;
    const q = k % 2 ? r * inner : r;
    pts.push([Math.cos(a) * q, Math.sin(a) * q]);
  }
  return [{ pts, closed: true }];
}

/** Атомная звезда: длинные иглы разной длины */
export function burst(r: number, n: number, rng: Rng, thin = 0.075, short = 0.55): Poly[] {
  const pts: P2[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU - Math.PI / 2;
    const long = r * (k % 2 ? short : 1) * (0.86 + rng() * 0.14);
    const w = Math.PI / n;
    pts.push([Math.cos(a) * long, Math.sin(a) * long]);
    pts.push([Math.cos(a + w) * r * thin * 1.6, Math.sin(a + w) * r * thin * 1.6]);
  }
  return [{ pts, closed: true }];
}

export type Motif = 'rhomb' | 'boomerang' | 'star';

/** Узор: им помечены бирка ключа и постамент хранителя */
export function motif(kind: Motif, r: number): Poly[] {
  if (kind === 'rhomb') return rhomb(r * 0.82, r);
  if (kind === 'boomerang') return boomerang(r * 0.92);
  return star(r * 1.12, 5, 0.42);
}

// ─────────────────────────── слова-титры ───────────────────────────

export interface TitleOpts {
  /** кегль, px */
  size: number;
  colors: readonly string[];
  letter: string;
  shadow: string;
  seed?: number;
  tilt?: number;
  jump?: number;
}

/**
 * Слово-титр: буквы Rubik 900 на цветных плашках, каждая со своим наклоном до 6° и своей высотой.
 * Немецкие слова-звуки пишутся капсом, поэтому ß и умляуты здесь безопасны.
 */
export function titleLetters(text: string, o: TitleOpts): HTMLCanvasElement {
  const { size, colors, letter, shadow, seed = seedOf(text), tilt = 6, jump = 0.09 } = o;
  const rng = mulberry32(seed);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `900 ${size}px Rubik, sans-serif`;
  ctx.font = font;
  const chars = [...text];
  const widths = chars.map((c) => (c === ' ' ? size * 0.34 : ctx.measureText(c).width + size * 0.3));
  const gap = -size * 0.03;
  const total = widths.reduce((a, b) => a + b + gap, 0);
  const pad = size * 0.3;
  canvas.width = Math.ceil(total + pad * 2);
  canvas.height = Math.ceil(size * 1.72);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let x = pad;
  let color = Math.floor(rng() * colors.length);
  chars.forEach((c, i) => {
    const w = widths[i]!;
    if (c === ' ') {
      x += w + gap;
      return;
    }
    color = (color + 1 + Math.floor(rng() * (colors.length - 2))) % colors.length;
    const j = (): number => (rng() - 0.5) * size * 0.1;
    const h = size * (1.12 + rng() * 0.1);
    const plate = polygon(
      [-w / 2 + j(), -h / 2 + j()],
      [w / 2 + j(), -h / 2 + j()],
      [w / 2 + j(), h / 2 + j()],
      [-w / 2 + j(), h / 2 + j()],
    );
    ctx.save();
    ctx.translate(x + w / 2, canvas.height / 2 + (rng() - 0.5) * 2 * jump * size);
    ctx.rotate(((rng() - 0.5) * 2 * tilt * Math.PI) / 180);
    fill(ctx, place(plate, size * 0.06, size * 0.075), shadow);
    fill(ctx, plate, colors[color]!);
    inside(ctx, plate, () => {
      ctx.globalAlpha = 0.16;
      dryBrush(ctx, { x: -w / 2, y: -h / 2, w, h }, shadow, rng, 2, {
        angle: -0.3,
        len: [w * 0.6, w * 1.2],
        wide: size * 0.22,
        hair: size * 0.018,
      });
    });
    const base = size * 0.355;
    ctx.fillStyle = shadow;
    ctx.fillText(c, size * 0.035, base + size * 0.045);
    ctx.fillStyle = letter;
    ctx.fillText(c, 0, base);
    ctx.restore();
    x += w + gap;
  });
  return canvas;
}
