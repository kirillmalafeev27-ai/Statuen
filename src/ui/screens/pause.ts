import { ru } from '../../i18n/ru';
import { cutButton, el, icon } from '../dom';
import { eyesInTheDark, guard } from '../figures';
import { LivingTitle } from '../letters';
import { scaleOf } from '../scale';
import type { Screen } from './Screen';

/** Пауза: слово сидит в темноте и смотрит на тебя; проведи пальцем или мышью — посветишь на буквы */
export function pauseScreen(
  size: number,
  on: { resume: () => void; restart: () => void; settings: () => void; menu: () => void },
): Screen {
  const title = new LivingTitle(ru.pause.title, 'h2').layout(size);
  const resume = cutButton(
    { class: 'btn', face: 'gold', onClick: on.resume },
    icon('play'),
    el('span', { text: ru.pause.resume }),
  );
  const row = (text: string, f: () => void): HTMLElement =>
    cutButton({ class: 'btn', face: 'cream', onClick: f }, el('span', { text }));
  const root = el(
    'div',
    { class: 'screen pause', attrs: { role: 'dialog', 'aria-label': ru.pause.title } },
    title.root,
    el('p', { class: 'pause__note', text: ru.pause.note }),
    el(
      'div',
      { class: 'pause__buttons' },
      resume,
      row(ru.pause.restart, on.restart),
      row(ru.pause.settings, on.settings),
      row(ru.pause.menu, on.menu),
    ),
  );
  const shine = (e: PointerEvent): void => {
    const o = root.getBoundingClientRect();
    const k = scaleOf(root);
    const [px, py] = [(e.clientX - o.left) / k, (e.clientY - o.top) / k];
    title.light((x, y) => Math.hypot(x - px, y - py) < size * 1.5);
  };
  root.addEventListener('pointermove', shine);
  root.addEventListener('pointerdown', shine);
  return {
    root,
    focus: resume,
    back: on.resume,
    dim: true,
    blur: true,
    shown: () => title.place(),
  };
}

export function errorScreen(text: string, action: { text: string; run: () => void }): Screen {
  const go = cutButton(
    { class: 'btn', face: 'gold', onClick: action.run },
    el('span', { text: action.text }),
  );
  const root = el(
    'div',
    { class: 'screen error', attrs: { role: 'alertdialog', 'aria-label': ru.error.title } },
    eyesInTheDark(),
    el(
      'div',
      { class: 'card', paper: 'sheet' },
      guard('caught', 0.86, 'error__who'),
      el('h2', { class: 'card__title', text: ru.error.title }),
      el('p', { text }),
      go,
    ),
  );
  return { root, focus: go, dim: true };
}
