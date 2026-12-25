import type { Box } from '../art/manifest';
import { pixels, sharp } from './scale';

/** Рисунок по рецепту музея на странице: `scale` — CSS-пикселей в единице рецепта */
export function picture(
  [x, y, w, h]: Box,
  scale: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  className = '',
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.style.width = `${w * scale}px`;
  canvas.style.height = `${h * scale}px`;
  canvas.className = className;
  canvas.setAttribute('aria-hidden', 'true');
  const paint = (): void => {
    const dpr = pixels();
    canvas.width = Math.ceil(w * scale * dpr);
    canvas.height = Math.ceil(h * scale * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale * dpr, scale * dpr);
    ctx.translate(-x, -y);
    draw(ctx);
  };
  paint();
  sharp(canvas, paint);
  return canvas;
}
