import { palette } from '../config/palette';
import { ru } from '../i18n/ru';
import { fill, flatShape, ink, place, star } from '../shared/retroKit';
import { el } from './dom';
import { picture } from './picture';

const BOX = [-30, -30, 60, 60] as const;
const shape = (r: number): ReturnType<typeof star> => star(r, 5, 0.47);

function drawStar(ctx: CanvasRenderingContext2D, on: boolean): void {
  if (!on) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    fill(ctx, shape(23), palette.ui.panelDeep);
    ctx.restore();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = palette.ui.promptDeep;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (const [i, [x, y]] of shape(23)[0]!.pts.entries()) {
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    return;
  }
  fill(ctx, place(shape(25), 2.5, 3.5), palette.ui.ink);
  flatShape(ctx, shape(25), {
    fill: palette.ui.gold,
    side: palette.ui.goldDeep,
    shade: 7,
    light: palette.beam.hot,
    shine: 3,
    ink: palette.ui.ink,
    w: 2.8,
    amp: 0.6,
  });
  ink(ctx, 'M-7 -9 L-4 -14', palette.white, { w: 2.6, off: [0, 0] });
}

/** Звезда в двух видах: гнездо видно всегда, золото появляется с классом `is-on` */
export function starSlot(size: number): HTMLElement {
  const k = size / BOX[2];
  return el(
    'span',
    { class: 'star' },
    picture(BOX, k, (ctx) => drawStar(ctx, false), 'star__off'),
    picture(BOX, k, (ctx) => drawStar(ctx, true), 'star__on'),
  );
}

/** Ряд из трёх звёзд, `n` из них горят */
export function starRow(n: number, size: number): HTMLElement {
  const row = el('span', { class: 'star-row', attrs: { role: 'img', 'aria-label': ru.stars(n) } });
  for (let i = 0; i < 3; i++) {
    const s = starSlot(size);
    s.classList.toggle('is-on', i < n);
    row.append(s);
  }
  return row;
}
