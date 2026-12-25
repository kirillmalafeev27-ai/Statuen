import { balance } from '../config/balance';

/**
 * Крупный экран — крупный интерфейс. Экран 1920×1080 раскладывается как 1280×720 и показывается в полтора
 * раза крупнее: афиши, кнопки и вопрос не мельчают рядом с залом, а композиция остаётся той же. Холсты
 * при этом рисуются в настоящих пикселях экрана.
 */
export function scaleFor(w: number, h: number): number {
  const { roomyLandscape, roomyPortrait, landscapeRatio, maxScale } = balance.layout;
  const [bw, bh] = w / h >= landscapeRatio ? roomyLandscape : roomyPortrait;
  return Math.max(1, Math.min(maxScale, w / bw, h / bh));
}

/** пикселей экрана в пикселе раскладки у последней разложенной игры */
let now = 1;

/** Чёткость холстов интерфейса: пикселей холста в пикселе раскладки */
export const pixels = (max = 2): number => Math.min(window.devicePixelRatio || 1, max) * now;

/** Размер раскладки внутри рамки `slot` — места, которое игре отвели на странице */
export function boxOf(slot: HTMLElement): { w: number; h: number; k: number } {
  const { clientWidth: w, clientHeight: h } = slot;
  const k = scaleFor(w, h);
  return { w: Math.round(w / k), h: Math.round(h / k), k };
}

/** Растянуть игру на всю рамку */
export function fitTo(slot: HTMLElement, root: HTMLElement): void {
  const { k } = boxOf(slot);
  now = k;
  const size = k === 1 ? '' : `${100 / k}%`;
  Object.assign(root.style, { width: size, height: size, transform: k === 1 ? '' : `scale(${k})` });
}

/** Во сколько раз элемент на экране крупнее, чем в раскладке: считая и масштаб чужой страницы */
export function scaleOf(root: HTMLElement): number {
  return root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth || 1 : 1;
}

const painters = new WeakMap<HTMLCanvasElement, () => void>();
const drawnAt = new WeakMap<HTMLCanvasElement, number>();

/** Запомнить, как нарисован холст: сменится масштаб экрана — его перерисуют резким */
export function sharp(canvas: HTMLCanvasElement, paint: () => void): void {
  painters.set(canvas, paint);
  drawnAt.set(canvas, pixels());
}

/** Перерисовать холсты, у которых сменилась чёткость */
export function resharpen(root: HTMLElement): void {
  const k = pixels();
  for (const canvas of root.querySelectorAll('canvas')) {
    const was = drawnAt.get(canvas);
    if (was === undefined || Math.abs(was / k - 1) < 0.04) continue;
    drawnAt.set(canvas, k);
    painters.get(canvas)?.();
  }
}
