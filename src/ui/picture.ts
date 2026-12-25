import type { Box } from '../art/manifest';

/** Рисунок по рецепту музея на странице: `scale` — CSS-пикселей в единице рецепта */
export function picture(
  [x, y, w, h]: Box,
  scale: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  className = '',
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(w * scale * dpr);
  canvas.height = Math.ceil(h * scale * dpr);
  canvas.style.width = `${w * scale}px`;
  canvas.style.height = `${h * scale}px`;
  canvas.className = className;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale * dpr, scale * dpr);
  ctx.translate(-x, -y);
  draw(ctx);
  return canvas;
}
