import { balance } from '../../config/balance';
import { ru } from '../../i18n/ru';
import type { QuizConfig } from '../../shared/questions/topics';
import { cutButton, el } from '../dom';
import { factLine, shuffledFacts } from '../fact';
import { crankingGuard } from '../figures';
import { Gallery, exhibitsOf } from '../Gallery';
import type { Screen } from './Screen';

/**
 * Первые задания ещё сочиняются. Афиша встаёт на место вопроса: зал открыт, путь можно обдумать
 * заранее, а статуи стоят. На стене висят выбранные темы, под ней сменяются факты. Не хочется ждать —
 * есть встроенные вопросы.
 */
export function brewScreen(o: {
  config: QuizConfig;
  place: { x: number; y: number; w: number; h: number };
  calm: boolean;
  bank: () => void;
  menu: () => void;
}): Screen {
  const { brew } = ru;
  const { place } = o;
  // стене — треть афиши: ниже ещё нужны слова и кнопки
  const gallery = new Gallery(Math.round(Math.min(Math.max(place.h * 0.33, 74), 170)));
  gallery.root.setAttribute('aria-hidden', 'true');
  const next = shuffledFacts();
  const note = el('p', { class: 'brew__note', text: brew.note });
  // на просторной афише сторож подкручивает фонарь: работа идёт
  const who = place.h > 430 ? crankingGuard(Math.min(1.15, place.h / 520)) : null;
  const sign = el('div', { class: 'brew__sign', paper: 'prompt', attrs: { role: 'status' } }, who, note);

  /** Следующий факт — из тех, что помещаются: на тесном экране хватит и пометки про время */
  const tell = (): void => {
    sign.querySelector('.brew__fact')?.remove();
    for (let i = 0; i < 6; i++) {
      const fact = factLine(next(), 'brew__fact');
      // программа чтения с экрана скажет главное один раз, а не все факты подряд
      fact.setAttribute('aria-hidden', 'true');
      sign.append(fact);
      const used = [...sign.children].reduce(
        (sum, n) => sum + (n instanceof HTMLParagraphElement ? n.offsetHeight + 5 : 0),
        14,
      );
      if (used <= sign.clientHeight) return;
      fact.remove();
    }
  };
  let timer: ReturnType<typeof setInterval> | undefined;

  const board = el(
    'div',
    { class: 'brew__board', paper: 'panel' },
    el('p', { class: 'brew__title', paper: 'header', text: brew.title }),
    gallery.root,
    sign,
    el(
      'div',
      { class: 'brew__buttons' },
      cutButton({ class: 'btn btn--small', face: 'cream', onClick: o.bank }, el('span', { text: brew.bank })),
      cutButton({ class: 'btn btn--small', face: 'cream', onClick: o.menu }, el('span', { text: brew.menu })),
    ),
  );
  Object.assign(board.style, {
    left: `${place.x}px`,
    top: `${place.y}px`,
    width: `${place.w}px`,
    height: `${place.h}px`,
  });
  return {
    root: el('div', { class: 'screen brew' }, board),
    back: o.menu,
    shown: () => {
      gallery.paint();
      gallery.set(exhibitsOf(o.config), true);
      tell();
    },
    visible: () => {
      if (!o.calm) gallery.drift();
      timer = setInterval(tell, balance.question.factMs);
    },
    closed: () => clearInterval(timer),
  };
}
