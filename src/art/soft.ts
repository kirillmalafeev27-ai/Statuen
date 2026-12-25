/** Мягкие пятна света и дымки: рисуются один раз, цвет им даёт сцена */
import type Phaser from 'phaser';
import { alpha, palette } from '../config/palette';
import { burst, dryBrush, fill, mulberry32, place, polygon } from '../shared/retroKit';

export const soft = {
  /** белое пятно под любой цвет */
  glow: 'fx:glow',
  /** горячая середина луча */
  hot: 'fx:hot',
  /** к краю луч теплее и глуше: слой умножения */
  fall: 'fx:fall',
  mote: 'fx:mote',
  /** лунный квадрат от окна с тенью переплёта */
  moon: 'fx:moon',
  mist: 'fx:mist',
  vignette: 'fx:vignette',
  /** атомная звезда у раструба фонаря */
  flare: 'fx:flare',
  /** рассвет из открытой двери на полу */
  dawn: 'fx:dawn',
  /** искра */
  spark: 'fx:spark',
  /** белая точка для сплошных заливок */
  dot: 'fx:dot',
} as const;

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const white = (a: number): string => alpha(palette.white, a);

const radial =
  (stops: readonly [number, string][], r = 0.5): Draw =>
  (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r * Math.max(w, h));
    for (const [at, color] of stops) grad.addColorStop(at, color);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  };

const DRAW: Record<keyof typeof soft, { w: number; h: number; draw: Draw }> = {
  glow: {
    w: 128,
    h: 128,
    draw: radial([
      [0, white(1)],
      [0.25, white(0.55)],
      [0.6, white(0.14)],
      [1, white(0)],
    ]),
  },
  hot: {
    w: 256,
    h: 256,
    draw: radial([
      [0, alpha(palette.beam.hot, 0.95)],
      [0.2, alpha(palette.beam.hot, 0.55)],
      [0.5, alpha(palette.beam.warm, 0.2)],
      [1, alpha(palette.beam.warm, 0)],
    ]),
  },
  fall: {
    w: 512,
    h: 512,
    draw: radial([
      [0, alpha(palette.beam.fall, 0)],
      [0.42, alpha(palette.beam.fall, 0.02)],
      [0.78, alpha(palette.beam.fall, 0.16)],
      [1, alpha(palette.beam.fall, 0.34)],
    ]),
  },
  mote: {
    w: 16,
    h: 16,
    draw(g) {
      g.translate(8, 8);
      g.rotate(0.3);
      g.fillStyle = white(0.35);
      g.fillRect(-5, -3.5, 10, 7);
      g.fillStyle = white(1);
      g.fillRect(-3.5, -2, 7, 4);
    },
  },
  moon: {
    w: 220,
    h: 420,
    draw(g, w, h) {
      // свет из окна наискосок, чем дальше — тем бледнее
      const lean = 64;
      const pane = (x0: number, x1: number, y0: number, y1: number): void => {
        const at = (x: number, y: number): readonly [number, number] => [
          8 + x * (w - lean - 24) + lean * y + 6 * y,
          y * h,
        ];
        fill(g, polygon(at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)), white(1));
      };
      for (const [y0, y1] of [
        [0, 0.28],
        [0.31, 0.62],
        [0.65, 0.94],
      ] as const)
        for (const [x0, x1] of [
          [0.05, 0.47],
          [0.53, 0.95],
        ] as const)
          pane(x0, x1, y0, y1);
      g.globalCompositeOperation = 'destination-in';
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, white(0.75));
      grad.addColorStop(0.5, white(0.42));
      grad.addColorStop(1, white(0));
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 0.5;
      dryBrush(g, { x: 0, y: 0, w, h }, palette.black, mulberry32(4), 16, {
        angle: 1.4,
        len: [60, 200],
        wide: 16,
      });
    },
  },
  mist: {
    w: 512,
    h: 200,
    draw(g, w, h) {
      const r = mulberry32(11);
      for (let i = 0; i < 26; i++) {
        const [x, y] = [w * (0.14 + r() * 0.72), h * (0.34 + r() * 0.32)];
        const rad = 40 + r() * 70;
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, rad);
        grad.addColorStop(0, white(0.12));
        grad.addColorStop(1, white(0));
        g.save();
        g.translate(x, y);
        g.scale(1.5, 0.5);
        g.fillStyle = grad;
        g.fillRect(-rad, -rad, rad * 2, rad * 2);
        g.restore();
      }
    },
  },
  vignette: {
    w: 512,
    h: 512,
    draw: radial(
      [
        [0, alpha(palette.page.deep, 0)],
        [0.62, alpha(palette.page.deep, 0)],
        [0.84, alpha(palette.page.deep, 0.32)],
        [1, alpha(palette.page.deep, 0.78)],
      ],
      0.71,
    ),
  },
  flare: {
    w: 256,
    h: 256,
    draw(g, w, h) {
      const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.34);
      grad.addColorStop(0, white(0.95));
      grad.addColorStop(0.3, alpha(palette.beam.hot, 0.42));
      grad.addColorStop(1, alpha(palette.beam.warm, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 0.8;
      fill(g, place(burst(w * 0.47, 16, mulberry32(9), 0.055, 0.5), w / 2, h / 2), palette.beam.hot);
      g.globalAlpha = 1;
      fill(g, place(burst(w * 0.3, 8, mulberry32(3), 0.1, 0.62), w / 2, h / 2, 0.39), palette.white);
    },
  },
  dawn: {
    w: 256,
    h: 320,
    draw(g, w, h) {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, white(0.9));
      grad.addColorStop(0.35, white(0.42));
      grad.addColorStop(1, white(0));
      g.fillStyle = grad;
      for (const [k, a] of [
        [1, 0.35],
        [0.82, 0.4],
        [0.62, 0.55],
      ] as const) {
        g.globalAlpha = a;
        g.beginPath();
        g.moveTo(w / 2 - 40 * k, 0);
        g.lineTo(w / 2 + 40 * k, 0);
        g.lineTo(w / 2 + (w / 2 - 4) * k, h);
        g.lineTo(w / 2 - (w / 2 - 4) * k, h);
        g.fill();
      }
    },
  },
  spark: {
    w: 64,
    h: 64,
    draw(g, w, h) {
      radial([
        [0, white(0.7)],
        [0.3, white(0.2)],
        [1, white(0)],
      ])(g, w, h);
      fill(g, place(burst(30, 8, mulberry32(2), 0.09, 0.45), 32, 32), palette.white);
    },
  },
  dot: { w: 4, h: 4, draw: (g, w, h) => ((g.fillStyle = palette.white), g.fillRect(0, 0, w, h)) },
};

export function ensureSoft(textures: Phaser.Textures.TextureManager): void {
  for (const id of Object.keys(DRAW) as (keyof typeof soft)[]) {
    if (textures.exists(soft[id])) continue;
    const { w, h, draw } = DRAW[id];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!, w, h);
    textures.addCanvas(soft[id], canvas);
  }
}
