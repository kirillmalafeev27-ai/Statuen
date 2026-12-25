import { ru } from '../../i18n/ru';
import { HeroPen, heroWhole } from '../../art/recipes/hero';
import { cutButton, el } from '../dom';
import { redraw } from '../paper';
import { picture } from '../picture';
import type { Screen } from './Screen';

interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Сторож встаёт на место вопроса и объясняет; игра в это время стоит, а цель освещена (план 11.5.7) */
export function lessonScreen(
  text: string,
  targets: readonly Place[],
  place: Place,
  on: { ok: () => void },
): Screen {
  const ok = cutButton(
    { class: 'btn btn--small', face: 'gold', onClick: on.ok },
    el('span', { text: ru.lesson.ok }),
  );
  const rings = targets.map((t) => {
    const pad = 7;
    const ring = el('div', { class: 'lesson__ring' });
    Object.assign(ring.style, {
      left: `${t.x - pad}px`,
      top: `${t.y - pad}px`,
      width: `${t.w + pad * 2}px`,
      height: `${t.h + pad * 2}px`,
    });
    return ring;
  });
  const scale = Math.min(0.95, Math.max(0.55, place.h / 270));
  const who = picture(
    [-56, -150, 118, 160],
    scale,
    (ctx) => {
      for (const coat of ['rim', 'color'] as const) heroWhole(new HeroPen(ctx, coat), 'hello');
    },
    'lesson__who',
  );
  const bubble = el(
    'div',
    { class: 'lesson__bubble', paper: 'bubble' },
    el('p', { class: 'lesson__text', text, attrs: { 'aria-live': 'polite' } }),
    ok,
  );
  const line = el('div', { class: 'lesson__row' }, who, bubble);
  Object.assign(line.style, {
    left: `${place.x}px`,
    top: `${place.y}px`,
    width: `${place.w}px`,
    height: `${place.h}px`,
  });
  const root = el(
    'div',
    { class: 'screen lesson', attrs: { role: 'dialog', 'aria-label': ru.lesson.who } },
    ...rings,
    line,
  );
  return {
    root,
    focus: ok,
    back: on.ok,
    shown: () => {
      // хвостик пузыря — на высоте рта рассказчика
      const b = bubble.getBoundingClientRect();
      const w = who.getBoundingClientRect();
      const mouth = w.top + w.height * 0.46 - b.top;
      bubble.dataset.tail = String(Math.round(Math.min(b.height - 24, Math.max(24, mouth))));
      redraw(bubble);
    },
  };
}
