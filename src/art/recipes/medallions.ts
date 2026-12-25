/**
 * Медальон в середине пола — у каждого зала свой: солнце, амфора в меандре, щит, маска, орбиты, корона,
 * трафарет запасников. Лежит полупрозрачной вставкой: шашечки — единственная сетка, и они видны
 * сквозь рисунок (план 7.7.8). Центр в (0, 0), радиус 100 единиц — масштаб задаёт пол.
 */
import type { Paint } from '../../config/palette';
import type { HallId } from '../../config/levels';
import {
  boomerang,
  box,
  ellipse,
  fill,
  ink,
  inside,
  mulberry32,
  place,
  polygon,
  rhomb,
  star,
  type P2,
  type Poly,
  type Shape,
} from '../../shared/retroKit';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const ring = (r: number, w: number): Poly[] => [
  ...ellipse(0, 0, r),
  { closed: true, pts: [...ellipse(0, 0, r - w)[0]!.pts].reverse() },
];
/** Метки по кругу, верхом наружу */
const around = (n: number, r: number, mark: Shape, turn = 0): Poly[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + turn;
    return place(mark, Math.sin(a) * r, -Math.cos(a) * r, a);
  }).flat();
const mirror = (s: Shape): Poly[] => [...place(s, 0, 0), ...place(s, 0, 0, 0, -1, 1)];

export function drawMedallion(ctx: Ctx, p: Paint, hall: HallId): void {
  const soft = (s: Shape, color: string, a: number): void => {
    ctx.save();
    ctx.globalAlpha = a;
    fill(ctx, s, color);
    ctx.restore();
  };
  const line = (s: Shape, color: string, w: number, a = 0.75): void => {
    ctx.save();
    ctx.globalAlpha = a;
    ink(ctx, s, color, { w, off: [0, 0], taper: 2 });
    ctx.restore();
  };
  const [dark, light, accent] = [p.inlay, p.inlayLight, p.inlayAccent];
  soft(ellipse(0, 0, 100), light, 0.34);
  if (hall === 'foyer') {
    const ray = (len: number, w: number): string => `M${-w} 0 L0 ${-len} L${w} 0 Z`;
    soft(around(16, 47, ray(43, 8)), accent, 0.55);
    soft(around(16, 47, ray(26, 6), TAU / 32), dark, 0.55);
    soft(ring(100, 5), accent, 0.7);
    soft(ring(91, 1.8), dark, 0.7);
    soft(ellipse(0, 0, 42), light, 0.8);
    soft(ring(44, 3.4), accent, 0.75);
    // солнце спит
    line('M-21 -5 Q-14 3 -7 -5 M7 -5 Q14 3 21 -5', dark, 3);
    line('M0 -6 L-4 9 L2 10', dark, 2.4);
    line('M-10 19 Q0 26 11 18', dark, 3);
    soft([...ellipse(-22, 8, 5.4, 4), ...ellipse(22, 8, 5.4, 4)], accent, 0.5);
  } else if (hall === 'vases') {
    soft(ring(100, 4), accent, 0.75);
    soft(ring(74, 3), accent, 0.75);
    // меандр
    const key = 'M-12 9 L-12 -9 L8 -9 L8 4 L-3 4 L-3 -2';
    line(around(18, 84.5, key), dark, 3.2, 0.8);
    soft(
      'M-10 -46 L10 -46 L8 -38 C6 -28 32 -24 32 0 C32 22 14 30 11 42 L18 50 L-18 50 L-11 42 C-14 30 -32 22 -32 0 C-32 -24 -6 -28 -8 -38 Z',
      accent,
      0.62,
    );
    line(mirror('M9 -34 C30 -42 38 -20 27 -13'), accent, 4.4, 0.65);
    soft(box(-31, -7, 62, 3), light, 0.9);
    soft(box(-31, 13, 62, 3), light, 0.9);
    soft(
      [-22, -11, 0, 11, 22].flatMap((x) => place('M-4.5 6 L0 -5 L4.5 6 Z', x, 4)),
      light,
      0.9,
    );
    soft([...around(10, 60, 'M0 -6 C5 -2 5 4 0 8 C-5 4 -5 -2 0 -6 Z')], dark, 0.55);
  } else if (hall === 'knights') {
    soft(ring(100, 5), accent, 0.7);
    soft(around(24, 85, 'M-9 6 L0 -7 L9 6 L9 1 L0 -11 L-9 1 Z'), dark, 0.62);
    soft(ring(74, 2.6), accent, 0.7);
    for (const s of [-1, 1]) {
      line(`M${s * 44} 46 L${s * -38} -44`, dark, 4.6, 0.65);
      soft(place('M0 -12 L6 2 L0 10 L-6 2 Z', s * -42, -49, s * -0.72), dark, 0.7);
      soft(place('M3 0 C14 -10 24 -4 22 12 C15 6 9 8 3 14 Z', s * -34, -40, s * -0.72, s), dark, 0.7);
    }
    const shield = 'M-31 -33 Q0 -43 31 -33 C34 2 22 28 0 42 C-22 28 -34 2 -31 -33 Z';
    soft(shield, light, 0.95);
    inside(ctx, shield, () => {
      soft(box(-40, -50, 40, 48), accent, 0.7);
      soft(box(0, -2, 40, 60), accent, 0.7);
    });
    line(shield, dark, 3.4, 0.8);
  } else if (hall === 'masks') {
    soft(ring(100, 4), accent, 0.7);
    soft(around(14, 84, boomerang(10)), accent, 0.62);
    soft(ring(70, 2.4), dark, 0.7);
    soft(
      Array.from({ length: 9 }, (_, i) =>
        place('M-6 0 C-9 -20 0 -34 0 -34 C0 -34 9 -20 6 0 Z', (i - 4) * 7.4, -26, (i - 4) * 0.19),
      ).flat(),
      dark,
      0.5,
    );
    const face = 'M-31 -28 Q0 -40 31 -28 C35 8 18 42 0 48 C-18 42 -35 8 -31 -28 Z';
    soft(face, light, 0.95);
    inside(ctx, face, () => soft(box(0, -50, 50, 110), accent, 0.62));
    line(face, dark, 3, 0.75);
    soft('M-5 -10 Q-15 -21 -25 -10 Q-15 -3 -5 -10 Z M5 -10 Q15 -21 25 -10 Q15 -3 5 -10 Z', dark, 0.85);
    soft('M0 -6 L6 16 L-6 16 Z', dark, 0.7);
    soft('M-14 25 Q0 33 14 25 Q0 43 -14 25 Z', dark, 0.85);
  } else if (hall === 'stars') {
    soft(ring(100, 4), accent, 0.7);
    for (const [r, k] of [
      [88, 0.36],
      [70, 0.36],
      [52, 0.36],
    ] as const) {
      line(ellipse(0, 0, r, r * k, 0.5), accent, 2.2, 0.7);
      line(ellipse(0, 0, r, r * k, -0.5), accent, 2.2, 0.7);
    }
    soft(star(56, 8, 0.36), dark, 0.42);
    soft(star(44, 4, 0.3), light, 0.95);
    soft(star(30, 4, 0.34, 0), accent, 0.75);
    soft(ellipse(0, 0, 9), light, 1);
    for (const [x, y, r] of [
      [72, 45, 7],
      [-74, 38, 5],
      [-58, -44, 8],
      [52, -52, 5],
    ] as const)
      soft(ellipse(x, y, r), accent, 0.8);
    soft(
      [
        [18, -78],
        [-30, 74],
        [84, -10],
        [-88, -6],
        [34, 80],
        [-24, -84],
      ].flatMap(([x, y]) => place(star(5, 4, 0.34), x!, y!)),
      dark,
      0.8,
    );
  } else if (hall === 'throne') {
    soft(ring(100, 6), accent, 0.72);
    soft(around(20, 83, rhomb(5.4, 9)), accent, 0.7);
    soft(around(20, 83, ellipse(0, 0, 2.6), TAU / 40), dark, 0.8);
    soft(ring(70, 3), accent, 0.72);
    // лавры
    const twig: Poly[] = Array.from({ length: 8 }, (_, i) => {
      const a = 0.5 + i * 0.3;
      return place(
        'M0 0 C7 -4 9 -12 5 -20 C-3 -15 -5 -7 0 0 Z',
        Math.sin(a) * 55,
        Math.cos(a) * 55,
        -a + 2.2,
      );
    }).flat();
    soft(mirror(twig), dark, 0.55);
    const crown = 'M-32 22 L-38 -20 L-18 0 L0 -32 L18 0 L38 -20 L32 22 Z';
    soft(crown, accent, 0.78);
    soft(box(-32, 26, 64, 8), accent, 0.78);
    soft(
      [
        ...ellipse(-38, -25, 5),
        ...ellipse(0, -37, 5.6),
        ...ellipse(38, -25, 5),
        ...place(rhomb(5, 7), 0, 9),
        ...place(rhomb(4, 5.6), -17, 12),
        ...place(rhomb(4, 5.6), 17, 12),
      ],
      light,
      1,
    );
  } else {
    // трафарет краской по полу: круг, стрелки и номер
    soft(ring(100, 5), accent, 0.5);
    const gaps = polygon([-110, -5], [110, -5], [110, 5], [-110, 5]);
    ctx.save();
    ctx.globalAlpha = 0.9;
    fill(ctx, gaps, light);
    ctx.restore();
    soft(around(4, 79, 'M0 -15 L13 2 L5 2 L5 14 L-5 14 L-5 2 L-13 2 Z'), accent, 0.55);
    soft(ring(58, 3), accent, 0.5);
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '900 25px Rubik, sans-serif';
    ctx.fillText('Depot', 0, -8);
    ctx.font = '900 38px Rubik, sans-serif';
    ctx.fillText('07', 0, 27);
    ctx.restore();
    // перемычки трафарета: тонкие прорези поперёк букв
    soft([box(-44, -17.6, 88, 1.8), box(-27, 12.6, 54, 2.4)].flat(), light, 0.9);
  }
}

/** Маленькая вставка в центре каждой клетки */
export function tileMark(hall: HallId): Shape {
  const marks: Record<HallId, Shape> = {
    foyer: rhomb(6.5, 6.5),
    vases: 'M0 -8 C6 -3 6 4 0 8 C-6 4 -6 -3 0 -8 Z',
    knights:
      'M-2.5 -8 L2.5 -8 L2.5 -2.5 L8 -2.5 L8 2.5 L2.5 2.5 L2.5 8 L-2.5 8 L-2.5 2.5 L-8 2.5 L-8 -2.5 L-2.5 -2.5 Z',
    masks: boomerang(7),
    stars: star(8, 4, 0.36),
    throne: rhomb(5, 8),
    depot: 'M-7 -1.6 L7 -1.6 L7 1.6 L-7 1.6 Z M-1.6 -7 L1.6 -7 L1.6 7 L-1.6 7 Z',
  };
  return marks[hall];
}

export type { P2 };
export { mulberry32 };
