/**
 * Ночной сторож — искатель серии в синем пальто, фуражке с бляхой и оранжевом шарфе (план 7.5.10).
 * Он всегда цветной: фонарь у него в руках. Собран из деталей на шарнирах, под каждой — светлый кант,
 * чтобы фигура не терялась в темноте. Единицы — 100 на клетку.
 */
import { palette } from '../../config/palette';
import { ellipse, fill, flatShape, hand, ink, limb, place, type Shape } from '../../shared/retroKit';

export type HeroCoat = 'color' | 'stone' | 'rim';
export type HeadView = 'front' | 'side' | 'back';
export type HeroMood = 'calm' | 'blink' | 'scared' | 'happy';

type Tone = 'coat' | 'cap' | 'skin' | 'scarf' | 'lamp' | 'boot' | 'trousers' | 'visor' | 'badge' | 'hair';

const { hero: h } = palette;
const COLOR: Record<Tone, readonly [fill: string, side: string, light: string]> = {
  coat: [h.coat, h.coatSide, h.coatLight],
  cap: [h.cap, h.capSide, h.coat],
  skin: [h.skin, h.skinSide, h.skin],
  scarf: [h.scarf, h.scarfSide, h.scarf],
  lamp: [h.lamp, h.lampSide, h.rim],
  boot: [h.boot, h.ink, h.trousers],
  trousers: [h.trousers, h.boot, h.trousers],
  visor: [h.visor, h.ink, h.capSide],
  badge: [h.badge, h.skinSide, h.rim],
  hair: [h.boot, h.ink, h.trousers],
};

export class HeroPen {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly coat: HeroCoat,
  ) {}

  part(s: Shape, tone: Tone, o: { shade?: number; w?: number; amp?: number } = {}): void {
    const { ctx, coat } = this;
    if (coat === 'rim') {
      const shape = flatShape(ctx, s, { fill: h.rim, amp: o.amp ?? 0.6 });
      ink(ctx, shape, h.rim, { w: 8.6, off: [-0.4, 0.4] });
      return;
    }
    // шарф и в камне остаётся оранжевым — его знак во всей серии
    const stone = coat === 'stone' && tone !== 'scarf';
    const [f, side, light] = stone ? [h.stone, h.stoneSide, palette.white] : COLOR[tone];
    flatShape(ctx, s, {
      fill: f,
      side,
      shade: o.shade ?? 5,
      light: light === f ? null : light,
      shine: 1.8,
      ink: h.ink,
      w: o.w ?? 2.3,
      off: [-0.9, 0.9],
      amp: o.amp ?? 0.6,
    });
  }

  line(s: Shape, w = 1.7, color: string = h.ink): void {
    if (this.coat !== 'rim')
      ink(this.ctx, s, this.coat === 'stone' ? h.ink : color, { w, off: [0, 0], taper: 5 });
  }

  dot(s: Shape, color: string): void {
    if (this.coat !== 'rim')
      fill(this.ctx, s, this.coat === 'stone' && color !== h.ink ? h.stoneSide : color);
  }

  at(x: number, y: number, rot: number, draw: () => void, kx = 1, ky = kx): void {
    this.ctx.save();
    this.ctx.translate(x, y);
    this.ctx.rotate(rot);
    this.ctx.scale(kx, ky);
    draw();
    this.ctx.restore();
  }
}

/** Нога: шарнир в бедре (0, 0), ботинок внизу, носок вправо */
export function heroLeg(p: HeroPen): void {
  p.part(
    limb(
      [
        [0, 0],
        [0, 15],
      ],
      [13, 11],
      false,
    ),
    'trousers',
    { shade: 3, amp: 0 },
  );
  p.part('M-7 14 C-8 8 5 8 6 13 C12 14 16 17 16 21 L16 24 L-8 24 Z', 'boot', { shade: 2.4 });
  p.line('M-7 21.4 L15 21.4', 1.4, h.lampSide);
}

/** Пальто: шарнир — середина пояса, ворот на высоте −46 */
export function heroBody(p: HeroPen, back: boolean): void {
  p.part(
    'M-14 -44 C-22 -30 -25 -10 -29 7 Q-14 13 0 10 Q14 13 29 7 C25 -10 22 -30 14 -44 Q0 -50 -14 -44 Z',
    'coat',
    {
      shade: 9,
    },
  );
  if (back) {
    p.line('M0 -42 L0 -16', 1.6);
    p.part('M-13 -16 Q0 -12 13 -16 L13 -9 Q0 -5 -13 -9 Z', 'coat', { shade: 2, w: 1.8 });
    for (const s of [-1, 1]) p.dot(ellipse(s * 9, -12, 1.9), h.badge);
    p.line('M0 -7 L-1 9', 1.6);
  } else {
    p.line('M2 -40 C5 -24 5 -8 4 9', 1.7);
    for (const y of [-30, -17, -4])
      for (const x of [-6, 13]) {
        p.dot(ellipse(x, y, 2.7), h.ink);
        p.dot(ellipse(x + 0.3, y - 0.3, 2), h.badge);
      }
    p.line('M-22 -3 L-12 -1 M17 -1 L24 -3', 1.8);
    // связка служебных ключей на поясе
    p.line(ellipse(-17, 3, 3.4), 1.4, h.badge);
  }
  // погоны
  for (const s of [-1, 1])
    p.part(place('M-6 -3 L6 -3 L7 2 L-7 2 Z', s * 14, -43, s * 0.34), 'badge', { shade: 1.6, w: 1.6 });
}

/** Свободная рука, чуть отставлена */
export function heroArm(p: HeroPen): void {
  p.part(
    limb(
      [
        [0, 0],
        [8, 12],
        [5, 25],
      ],
      [12, 11, 10],
    ),
    'coat',
    { shade: 3.4, amp: 0 },
  );
  p.part(hand(5, 26, 1.5, 4.8, 'mitt'), 'skin', { shade: 2, amp: 0, w: 2 });
}

/** Рука с жучком: плечо в (0, 0), свет вправо. `press` — рычаг нажат */
export function heroLampArm(p: HeroPen, press: boolean): void {
  p.part(
    limb(
      [
        [0, 0],
        [13, 3],
        [24, 0],
      ],
      [13, 12, 10],
    ),
    'coat',
    { shade: 3.4, amp: 0 },
  );
  // рычаг, корпус и раструб
  p.part(press ? 'M26 7 L42 7 L42 10 L28 11 Z' : 'M25 8 L42 6 L44 10 L28 16 Z', 'lamp', {
    shade: 1.6,
    w: 1.8,
  });
  p.part('M20 -7 Q22 -9 26 -8 L43 -8 L43 7 L25 7 Q20 6 20 -7 Z', 'lamp', { shade: 4 });
  p.part('M42 -8 L52 -13 Q54 0 52 12 L42 7 Z', 'lamp', { shade: 4 });
  p.dot('M52 -11.5 Q57 0 52 10.5 Q50 0 52 -11.5 Z', h.rim);
  p.line('M52 -12 Q57.6 0 52 11', 1.8);
  p.part(hand(24, 0, 0.1, 5.4, 'fist'), 'skin', { shade: 2, amp: 0, w: 2 });
  p.line('M27 -3 L31 -3 M27 1 L31.4 1', 1.3);
}

/** Голова: шарнир — шея (0, 0). Фуражка отдельно, она умеет подлетать */
export function heroHead(p: HeroPen, view: HeadView, mood: HeroMood): void {
  const side = view === 'side';
  if (view === 'back') {
    p.part('M-23 -20 C-24 -2 -15 5 0 5 C15 5 24 -2 23 -20 C22 -42 -22 -42 -23 -20 Z', 'skin', { shade: 6 });
    p.part(
      'M-24 -22 C-24 -8 -18 -6 -14 -9 C-10 -4 -4 -4 0 -8 C5 -3 11 -5 14 -9 C19 -6 24 -8 24 -22 C22 -44 -22 -44 -24 -22 Z',
      'hair',
      {
        shade: 5,
      },
    );
    for (const s of [-1, 1]) p.part(ellipse(s * 24, -16, 4.6, 6), 'skin', { shade: 1.8, w: 1.9 });
    return;
  }
  const dx = side ? 7 : 0;
  if (!side) for (const s of [-1, 1]) p.part(ellipse(s * 24, -16, 4.6, 6), 'skin', { shade: 1.8, w: 1.9 });
  p.part(
    side
      ? 'M-21 -22 C-23 -4 -13 5 3 5 C16 5 24 -2 24 -14 C25 -18 24 -30 21 -36 L-18 -36 Z'
      : 'M-23 -20 C-24 -2 -15 5 0 5 C15 5 24 -2 23 -20 C22 -42 -22 -42 -23 -20 Z',
    'skin',
    { shade: 6 },
  );
  // вихор из-под фуражки
  p.part(
    side
      ? 'M-21 -30 C-25 -20 -24 -12 -21 -8 C-18 -12 -14 -14 -13 -22 L-12 -32 Z'
      : 'M-23 -28 C-26 -20 -24 -14 -22 -11 C-20 -15 -17 -18 -16 -28 Z M23 -28 C26 -20 24 -14 22 -11 C20 -15 17 -18 16 -28 Z',
    'hair',
    {
      shade: 1.6,
      w: 1.8,
    },
  );
  if (side) p.part(ellipse(-15, -14, 4.4, 5.6), 'skin', { shade: 1.8, w: 1.9 });
  const scared = mood === 'scared';
  for (const s of [-1, 1]) {
    p.dot(ellipse(dx + s * 13, -6, 4, 2.6), h.blush);
    const ex = dx + s * 8.4;
    if (mood === 'blink' || mood === 'happy')
      p.line(
        `M${ex - 3.6} ${mood === 'happy' ? -14 : -16} Q${ex} ${mood === 'happy' ? -19 : -12.6} ${ex + 3.6} ${mood === 'happy' ? -14 : -16}`,
        2,
      );
    else if (scared) {
      p.dot(ellipse(ex, -16, 5, 5.8), palette.white);
      p.line(ellipse(ex, -16, 5, 5.8), 1.6);
      p.dot(ellipse(ex + (side ? 1.4 : 0), -15.6, 1.7), h.ink);
    } else p.dot(ellipse(ex, -15.6, 2.5, 3.4), h.ink);
    p.line(
      scared
        ? `M${ex - 4.6} ${-24.5 + (s < 0 ? 2.6 : 0)} Q${ex} -27.4 ${ex + 4.6} ${-24.5 + (s > 0 ? 2.6 : 0)}`
        : `M${ex - 4.4} -22.6 Q${ex} -25 ${ex + 4.4} -22.6`,
      2,
    );
  }
  // нос картошкой
  p.part(ellipse(dx + (side ? 3.4 : 0), -8.6, 5.6, 4.8), 'skin', { shade: 3, w: 1.9 });
  if (scared) {
    p.dot(ellipse(dx + 0.4, 0, 3.8, 3.4), h.ink);
  } else if (mood === 'happy') {
    p.dot(
      `M${dx - 6} -2.6 Q${dx} -1 ${dx + 6} -2.6 Q${dx + 4} 3.4 ${dx} 3.4 Q${dx - 4} 3.4 ${dx - 6} -2.6 Z`,
      h.ink,
    );
  } else p.line(`M${dx - 3.6} -1 Q${dx + 1} 2 ${dx + 5} -1.4`, 1.9);
}

/** Фуражка: шарнир там же, где у головы */
export function heroCap(p: HeroPen, view: HeadView): void {
  const side = view === 'side';
  const back = view === 'back';
  const dx = side ? 3 : 0;
  p.part(
    `M${-24 + dx} -33 C${-34 + dx} -40 ${-35 + dx} -54 ${-22 + dx} -57 Q${dx} -65 ${22 + dx} -57 C${35 + dx} -54 ${34 + dx} -40 ${24 + dx} -33 Z`,
    'cap',
    { shade: 8 },
  );
  p.part(`M${-25 + dx} -38 Q${dx} -45 ${25 + dx} -38 L${24 + dx} -28 Q${dx} -35 ${-24 + dx} -28 Z`, 'visor', {
    shade: 3,
  });
  p.line(`M${-23 + dx} -32.4 Q${dx} -39 ${23 + dx} -32.4`, 1.5, h.badge);
  if (back) return;
  if (side) p.part('M4 -34 C18 -37 34 -32 41 -23 C33 -24 18 -25 6 -26 Z', 'visor', { shade: 2.6 });
  else
    p.part('M-21 -31 Q0 -38 21 -31 C23 -25 14 -21 0 -21 C-14 -21 -23 -25 -21 -31 Z', 'visor', { shade: 2.6 });
  const bx = side ? 13 : 0;
  p.part(place('M0 -9 L7 -5 L6 4 L0 8 L-6 4 L-7 -5 Z', bx, -47, side ? 0.12 : 0), 'badge', {
    shade: 2,
    w: 1.8,
  });
  p.dot(ellipse(bx, -47.4, 2.2), h.scarfSide);
}

/** Узел шарфа на шее; хвост живёт отдельно и развевается */
export function heroKnot(p: HeroPen, back: boolean): void {
  p.part('M-19 -5 C-20 4 -12 9 0 9 C12 9 20 4 19 -5 C10 1 -10 1 -19 -5 Z', 'scarf', { shade: 3.4 });
  if (!back) p.part('M4 2 C10 0 15 4 14 10 C10 13 5 11 4 2 Z', 'scarf', { shade: 2, w: 2 });
  p.line('M-13 1 Q-6 5 2 5', 1.4, h.scarfSide);
}

/** Весь сторож одной картинкой: финалы, афиши, пузыри подсказок */
export type HeroPose = 'caught' | 'won' | 'hello' | 'crank';
export function heroWhole(p: HeroPen, pose: HeroPose): void {
  const caught = pose === 'caught';
  const legs: [number, number][] = caught
    ? [
        [-12, 0.3],
        [12, -0.3],
      ]
    : [
        [-10, 0.05],
        [10, -0.05],
      ];
  for (const [x, rot] of legs) p.at(x, -24, rot, () => heroLeg(p), x < 0 ? -1 : 1, 1);
  if (caught) {
    p.at(-20, -66, -2.45, () => heroArm(p), -1, 1);
    p.at(18, -66, -0.72, () => heroLampArm(p, false));
  } else if (pose === 'won') {
    p.at(-19, -65, 0.1, () => heroArm(p), -1, 1);
  } else p.at(-19, -65, 0.15, () => heroArm(p), -1, 1);
  p.at(0, -26, 0, () => heroBody(p, false));
  // хвосты шарфа
  p.part(
    caught
      ? 'M10 -72 C22 -66 30 -76 42 -70 C38 -64 40 -60 44 -58 C32 -56 20 -58 8 -64 Z'
      : 'M8 -72 C18 -62 16 -50 22 -38 C16 -36 12 -36 7 -38 C6 -48 2 -58 2 -68 Z',
    'scarf',
    { shade: 3 },
  );
  p.at(0, -72, caught ? 0.06 : -0.04, () => {
    heroHead(p, 'front', caught ? 'scared' : 'happy');
    // после победы фуражка осталась на голове у одной из статуй
    if (pose === 'won')
      p.part(
        'M-25 -22 C-31 -40 -20 -52 -8 -48 C-4 -58 10 -57 12 -48 C24 -50 31 -36 25 -22 C22 -31 16 -34 10 -31 C4 -35 -6 -35 -11 -30 C-17 -34 -22 -30 -25 -22 Z',
        'hair',
        { shade: 5 },
      );
    else p.at(caught ? 3 : 0, caught ? -9 : 0, caught ? 0.16 : 0, () => heroCap(p, 'front'));
    heroKnot(p, false);
  });
  if (pose === 'won')
    // вытирает лоб
    p.at(20, -64, -2.5, () => heroArm(p), 1, 1);
  // «ж-ж-ж»: рычаг динамо то нажат, то отпущен
  if (pose === 'hello' || pose === 'crank') p.at(18, -64, -0.35, () => heroLampArm(p, pose === 'hello'));
}
