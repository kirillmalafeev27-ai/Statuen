import { HeroPen, heroWhole, type HeroPose } from '../art/recipes/hero';
import { drawEyes } from '../art/recipes/things';
import { el } from './dom';
import { picture } from './picture';

/** Сторож целиком — на экранах, где он сам рассказывает */
export const guard = (pose: HeroPose, scale: number, className = ''): HTMLCanvasElement =>
  picture(
    [-56, -150, 118, 160],
    scale,
    (ctx) => {
      for (const coat of ['rim', 'color'] as const) heroWhole(new HeroPen(ctx, coat), pose);
    },
    className,
  );

/** Сторож подкручивает фонарь: рычаг нажат и отпущен сменяют друг друга */
export const crankingGuard = (scale: number): HTMLElement =>
  el(
    'div',
    { class: 'crank', attrs: { 'aria-hidden': 'true' } },
    el('span', { class: 'crank__glow' }),
    guard('hello', scale),
    guard('crank', scale, 'crank__up'),
  );

/** Места пар глаз — в долях экрана, вокруг середины: там афиша */
const PEEPERS = [
  [0.12, 0.17, 0.9],
  [0.31, 0.09, 0.62],
  [0.84, 0.13, 1.05],
  [0.92, 0.38, 0.7],
  [0.07, 0.46, 0.66],
  [0.15, 0.79, 1.1],
  [0.4, 0.91, 0.74],
  [0.7, 0.88, 0.95],
  [0.9, 0.72, 0.8],
] as const;

/** Темно, и кто-то смотрит: пары глаз моргают вразнобой */
export const eyesInTheDark = (): HTMLElement =>
  el(
    'div',
    { class: 'peepers', attrs: { 'aria-hidden': 'true' } },
    ...PEEPERS.map(([x, y, size], i) => {
      const pair = picture([-34, -22, 68, 44], size, (ctx) => drawEyes(ctx, 'calm'), 'peepers__pair');
      Object.assign(pair.style, { left: `${x * 100}%`, top: `${y * 100}%` });
      pair.style.setProperty('--wait', `${-(i * 1.37) % 5.2}s`);
      return pair;
    }),
  );
