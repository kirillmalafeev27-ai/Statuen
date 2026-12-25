/**
 * Лепка статуй и сторожа из плоских деталей. Рисунок один на обе краски (план 7.3.2): ночью детали
 * сливаются в сиреневый силуэт с полоской лунного света, на свету у них появляются контур и лицо.
 * Единицы — 100 на клетку, ноги стоят в точке (0, 0), вверх — минус.
 */
import type { Paint } from '../../config/palette';
import {
  ellipse,
  fill,
  flatShape,
  hand,
  ink,
  inside,
  limb,
  place,
  polysOf,
  type HandKind,
  type P2,
  type Poly,
  type Shape,
} from '../../shared/retroKit';

export type Mood = 'bored' | 'guilty' | 'grab' | 'asleep';

export interface FaceAt {
  x: number;
  y: number;
  /** наклон головы, рад */
  tilt?: number;
  size?: number;
  /** куда скошены зрачки: −1 … 1 */
  look?: number;
  mood: Mood;
  /** без носа и рта — у рыцаря в шлеме */
  eyesOnly?: boolean;
  noNose?: boolean;
  noMouth?: boolean;
  /** расстояние между глазами */
  gap?: number;
}

/** Где у статуи глаза: туда встаёт светящийся спрайт */
export interface EyesAt {
  x: number;
  y: number;
  tilt: number;
  size: number;
}

export interface StoneOpts {
  /** ширина полосы тени; 0 — без тени */
  shade?: number;
  shine?: number;
  tone?: 'main' | 'side' | 'light';
  w?: number;
  amp?: number;
}

export class Figure {
  eyes: EyesAt = { x: 0, y: -120, tilt: 0, size: 1 };
  private readonly home: DOMMatrix;

  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly p: Paint,
  ) {
    this.home = ctx.getTransform().inverse();
  }

  get lit(): boolean {
    return this.p.ink !== null;
  }

  /** Каменная деталь */
  stone(s: Shape, o: StoneOpts = {}): Poly[] {
    const { p } = this;
    const { shade = 8, shine = 2.6, tone = 'main' } = o;
    const body = tone === 'side' ? p.statueSide : tone === 'light' ? p.statueLight : p.statue;
    return flatShape(this.ctx, s, {
      fill: body,
      side: shade && tone !== 'side' ? p.statueSide : null,
      shade,
      light: shine && tone === 'main' ? p.statueLight : null,
      shine,
      ink: p.ink,
      w: o.w ?? 2.5,
      ...(o.amp === undefined ? {} : { amp: o.amp }),
    });
  }

  /** Резьба по камню: на свету — тонкий контур, ночью — чуть темнее тела */
  carve(s: Shape, w = 1.5, soft = false): void {
    const { p } = this;
    ink(this.ctx, s, p.ink && !soft ? p.ink : p.ink ? p.crack : p.statueSide, { w, off: [-0.6, 0.6] });
  }

  /** Узор на одежде: полоски, ромбы — тоном камня в тени, обрезан по детали */
  print(on: Shape, marks: readonly Shape[], tone: 'side' | 'light' = 'side'): void {
    inside(this.ctx, on, () => {
      for (const m of marks) fill(this.ctx, m, tone === 'side' ? this.p.statueSide : this.p.statueLight);
    });
  }

  /** Сплошная тёмная деталь: дырочки, прорези, пуговицы */
  dark(s: Shape): void {
    fill(this.ctx, s, this.p.ink ?? this.p.statueSide);
  }

  crack(d: string): void {
    ink(this.ctx, d, this.p.crack, { w: 1.7, off: [0, 0] });
  }

  arm(points: readonly P2[], width: number | readonly number[], o: StoneOpts = {}): void {
    this.stone(limb(points, width), { shade: 4.5, shine: 1.8, amp: 0, ...o });
  }

  hand(x: number, y: number, rot: number, size: number, kind: HandKind, flip = false): void {
    this.stone(hand(x, y, rot, size, kind, flip), { shade: 3, shine: 1.4, amp: 0, w: 2.1 });
  }

  at(x: number, y: number, rot: number, draw: () => void, kx = 1, ky = kx): void {
    this.ctx.save();
    this.ctx.translate(x, y);
    this.ctx.rotate(rot);
    this.ctx.scale(kx, ky);
    draw();
    this.ctx.restore();
  }

  /** Лицо на свету или тёмные глазницы ночью */
  face(o: FaceAt): void {
    const { x, y, tilt = 0, size = 1, look = 0, mood } = o;
    const gap = o.gap ?? 9.5;
    this.at(
      x,
      y,
      tilt,
      () => {
        // лицо могло быть вложено в наклонённый торс: место глаз считаем от ног статуи
        const { a, b, e, f } = this.home.multiply(this.ctx.getTransform());
        this.eyes = { x: e, y: f, tilt: Math.atan2(b, a), size: Math.hypot(a, b) * (gap / 9.5) };
        if (this.lit) this.litFace(o, gap, look, mood);
        else this.sockets(gap, mood);
      },
      size,
    );
  }

  private sockets(gap: number, mood: Mood): void {
    const { ctx, p } = this;
    if (mood === 'asleep') {
      for (const s of [-1, 1])
        ink(ctx, `M${s * gap - 6} -1 Q${s * gap} 5 ${s * gap + 6} -1`, p.socket, { w: 2.4, off: [0, 0] });
      return;
    }
    for (const s of [-1, 1]) fill(ctx, ellipse(s * gap, 0, 7.6, 6.4), p.socket!);
  }

  private litFace(o: FaceAt, gap: number, look: number, mood: Mood): void {
    const { ctx, p } = this;
    const line = p.ink!;
    const thin = (d: string, w = 2): void => ink(ctx, d, line, { w, off: [0, 0], taper: 5 });
    if (p.blush && !o.eyesOnly && mood !== 'asleep')
      for (const s of [-1, 1]) fill(ctx, ellipse(s * (gap + 3.4), 9.4, 3.6, 2.5), p.blush);
    for (const s of [-1, 1]) {
      const ex = s * gap;
      if (mood === 'asleep') {
        thin(`M${ex - 5.4} 0 Q${ex} 5 ${ex + 5.4} 0`, 2.1);
        thin(`M${ex + s * 4.6} 2.6 l${s * 2.6} 2`, 1.5);
        continue;
      }
      const [rx, ry] = mood === 'grab' ? [6.6, 7] : mood === 'guilty' ? [6, 6] : [5.6, 4.6];
      fill(ctx, ellipse(ex, 0, rx, ry), p.statueLight);
      ink(ctx, ellipse(ex, 0, rx, ry), line, { w: 1.7, off: [-0.4, 0.4] });
      const r = mood === 'grab' ? 2.3 : 2.7;
      fill(ctx, ellipse(ex + look * (rx - r - 0.3), mood === 'bored' ? 0.9 : 0, r, r), line);
      if (mood === 'bored') {
        // тяжёлое веко: статуя делает вид, что смотрит в вечность
        inside(ctx, ellipse(ex, 0, rx + 0.4, ry + 0.4), () => {
          ctx.fillStyle = p.statueSide;
          ctx.fillRect(ex - 8, -8, 16, 7.4);
        });
        thin(`M${ex - 6.4} -.6 L${ex + 6.4} -.6`, 2.1);
      } else if (mood === 'guilty') {
        thin(`M${ex - 5} ${-10 - s * look * 1.4} Q${ex} ${-13.4} ${ex + 5} ${-10 + s * look * 1.4}`, 2);
      } else {
        thin(`M${ex - s * 6.6} -7.4 L${ex + s * 5.6} -12.6`, 2.5);
      }
    }
    if (o.eyesOnly) return;
    if (!o.noNose) {
      const nx = look * 2.4;
      const nose = `M${nx - 1.4} 1 L${nx + (look < 0 ? -5.4 : 5.4)} 10.4 Q${nx} 13 ${nx - (look < 0 ? -2.4 : 2.4)} 10.4 Z`;
      fill(ctx, nose, p.statueSide);
      thin(
        `M${nx - 1.4} 1 L${nx + (look < 0 ? -5.4 : 5.4)} 10.4 Q${nx} 13 ${nx - (look < 0 ? -2.4 : 2.4)} 10.4`,
        1.8,
      );
    }
    if (!o.noMouth) this.mouth(look, mood);
  }

  mouth(look: number, mood: Mood, x = 0, y = 17): void {
    const { ctx, p } = this;
    const line = p.ink;
    if (!line || !p.mouth) return;
    const mx = x + look * 1.8;
    if (mood === 'grab') {
      const m = `M${mx - 7} ${y - 1.5} Q${mx} ${y - 5} ${mx + 7} ${y - 1.5} Q${mx + 6} ${y + 9} ${mx} ${y + 9.4} Q${mx - 6} ${y + 9} ${mx - 7} ${y - 1.5} Z`;
      fill(ctx, m, line);
      inside(ctx, m, () => {
        fill(ctx, ellipse(mx + 0.6, y + 8.4, 4.6, 3.6), p.mouth!);
        fill(ctx, `M${mx - 5.4} ${y - 4} h10.8 v3.4 h-10.8 Z`, p.statueLight);
      });
    } else if (mood === 'guilty') {
      fill(ctx, ellipse(mx + look * 1.6, y + 0.8, 2.6, 3), line);
      fill(ctx, ellipse(mx + look * 1.6, y + 1.8, 1.4, 1.4), p.mouth);
    } else {
      ink(ctx, `M${mx - 4.4} ${y + 1.4} Q${mx} ${y - 2} ${mx + 4.4} ${y + 1.4}`, line, {
        w: 2,
        off: [0, 0],
        taper: 4,
      });
    }
  }
}

export { ellipse, hand, limb, place, polysOf, type P2, type Poly, type Shape };
