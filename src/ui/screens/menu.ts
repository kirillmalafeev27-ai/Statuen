import type { HallId } from '../../config/levels';
import { LOST_KINDS, type LostKind } from '../../core/hall';
import { palette } from '../../config/palette';
import { ru } from '../../i18n/ru';
import { hallNames, lostNames } from '../../i18n/words.de';
import { drawKey, drawLost } from '../../art/recipes/things';
import { button, cutButton, el, icon } from '../dom';
import type { LivingTitle } from '../letters';
import { picture } from '../picture';
import { POSTER, posterPair } from '../posters';
import { starRow } from '../stars';
import type { Screen } from './Screen';

/** Кнопка с картинкой ключа: «Залы» */
export function menuScreen(
  title: LivingTitle,
  on: { play: () => void; halls: () => void; settings: () => void },
  /** билет «Вопросы»: что выбрано и чем открыть выбор; null — выбирать не из чего */
  quiz: { text: string; rest: string; open: () => void } | null = null,
): Screen {
  const play = cutButton(
    {
      class: 'btn btn--big',
      face: 'gold',
      under: 'under',
      onClick: on.play,
      attrs: { 'data-twinkle': '1900', 'data-twinkle-size': '34' },
    },
    icon('play'),
    el('span', { text: ru.play }),
  );
  const root = el(
    'div',
    { class: 'screen menu' },
    el(
      'header',
      { class: 'menu__top' },
      title.root,
      el('p', { class: 'menu__subtitle', paper: 'stripRed', text: ru.subtitle, attrs: { lang: 'de' } }),
      el('p', { class: 'menu__ru', paper: 'stripDark', text: ru.subtitleRu }),
    ),
    el(
      'div',
      { class: 'menu__buttons' },
      play,
      el(
        'div',
        { class: 'menu__row' },
        cutButton(
          { class: 'btn', face: 'cream', onClick: on.halls },
          picture([-44, -54, 88, 104], 0.26, (ctx) => drawKey(ctx, null), 'btn__pic'),
          el('span', { text: ru.halls }),
        ),
        button(
          { class: 'round-button', paper: 'round', onClick: on.settings, label: ru.settings.title },
          icon('gear'),
        ),
      ),
      quiz
        ? button(
            {
              class: 'ticket',
              paper: 'ticket',
              onClick: quiz.open,
              label: `${ru.quiz.title}: ${quiz.text} ${quiz.rest}`.trim(),
            },
            el('span', { class: 'ticket__stub', text: '?' }),
            el(
              'span',
              { class: 'ticket__text' },
              el('span', { class: 'ticket__what', text: ru.quiz.title }),
              el(
                'span',
                { class: 'ticket__topics' },
                el('span', { text: quiz.text }),
                quiz.rest && el('span', { text: quiz.rest }),
              ),
            ),
          )
        : null,
    ),
  );
  return { root, focus: play, shown: () => title.place() };
}

export interface HallCard {
  id: number;
  hall: HallId;
  endless: boolean;
  open: boolean;
  stars: number;
  /** лучшее время или серия — строкой */
  best: string | null;
}

/** Бюро находок: что уже нашлось — в цвете и с подписью, остальное — тень и знак вопроса */
function lostAndFound(found: ReadonlySet<LostKind>, scale: number): HTMLElement {
  const f = ru.found;
  const thing = (kind: LostKind): HTMLElement => {
    const have = found.has(kind);
    const name = lostNames[kind];
    const art = picture([-44, -46, 88, 92], scale, (ctx) => {
      drawLost(ctx, kind);
      if (have) return;
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = palette.ui.panelDeep;
      ctx.fillRect(-60, -60, 120, 120);
    });
    return el(
      'li',
      {
        class: `found__thing ${have ? 'is-found' : ''}`,
        attrs: { 'aria-label': have ? `${name.de}, ${name.ru}` : f.missing },
      },
      el('span', { class: 'found__art' }, art, have ? null : el('span', { class: 'found__what', text: '?' })),
      have ? label(name.de, name.ru) : el('span', { class: 'found__name' }),
    );
  };
  /** Табличка: артикль отдельно — на узком экране он встаёт над словом */
  const label = (de: string, ruName: string): HTMLElement => {
    const [article = '', noun = ''] = de.split(' ');
    return el(
      'span',
      { class: 'found__name', paper: 'label' },
      el('b', { attrs: { lang: 'de' } }, el('i', { text: article }), ` ${noun}`),
      el('span', { text: ruName }),
    );
  };
  // вещи стоят на двух полочках; в ширину полочки встают в один ряд
  const half = LOST_KINDS.length / 2;
  const boards = [LOST_KINDS.slice(0, half), LOST_KINDS.slice(half)].map((kinds) =>
    el(
      'div',
      { class: 'found__board' },
      el('div', { class: 'found__plank', paper: 'shelf' }),
      el('ul', { class: 'found__things' }, ...kinds.map(thing)),
    ),
  );
  return el(
    'section',
    { class: 'found', attrs: { 'aria-label': f.titleRu } },
    el(
      'header',
      { class: 'found__head' },
      el('h3', { class: 'found__title', paper: 'stripPlum', text: f.title, attrs: { lang: 'de' } }),
      el('p', { class: 'found__note', text: `${f.titleRu}: ${f.count(found.size, LOST_KINDS.length)}` }),
    ),
    el('div', { class: 'found__boards' }, ...boards),
  );
}

/** Афиши залов на стене: та, на которую смотришь, освещена (план 11.5.2) */
export function hallsScreen(
  cards: readonly HallCard[],
  o: { scale: number; found: ReadonlySet<LostKind>; thing: number; current: number },
  on: { pick: (id: number) => void; back: () => void; look: () => void },
): Screen {
  const posters = cards.map((c, i) => {
    const label = ru.hallNumber(c.id, c.endless);
    const name = ru.hallName(c.id, c.endless, hallNames[c.hall].ru);
    const { night, lit } = posterPair(c.hall, label, c.open, o.scale);
    const b = button(
      {
        class: 'poster',
        onClick: () => on.pick(c.id),
        label: c.open ? `${name}, ${ru.stars(c.stars)}` : `${name}, ${ru.hallLocked}`,
        attrs: { 'data-hall': String(c.id) },
      },
      el('span', { class: 'poster__string' }),
      el(
        'span',
        { class: 'poster__sheet' },
        night,
        c.open ? lit : null,
        c.open
          ? el(
              'span',
              { class: 'poster__foot' },
              starRow(c.stars, Math.max(15, 27 * o.scale)),
              c.best ? el('span', { class: 'poster__best', text: c.best }) : null,
            )
          : el('span', { class: 'poster__lock' }, icon('lock')),
      ),
    );
    b.disabled = !c.open;
    b.style.setProperty('--tilt', `${[-1.6, 1.1, -0.7, 1.7, -1.2, 0.8, -1.4][i % 7]}deg`);
    b.style.animationDelay = `${i * 50}ms`;
    return b;
  });
  const rail = el('div', { class: 'halls__rail' }, ...posters);
  rail.style.setProperty('--poster-w', `${(POSTER.w + 8) * o.scale}px`);
  rail.style.setProperty('--poster-h', `${(POSTER.h + 8) * o.scale}px`);

  const home =
    posters[
      Math.max(
        0,
        cards.findIndex((c) => c.id === o.current),
      )
    ]!;
  let lit: HTMLButtonElement | null = null;
  let hovered: HTMLButtonElement | null = null;
  const light = (quiet = false): void => {
    let next = hovered;
    if (!next && rail.scrollWidth > rail.clientWidth + 8) {
      const mid = rail.scrollLeft + rail.clientWidth / 2;
      const far = (p: HTMLElement): number => Math.abs(p.offsetLeft + p.offsetWidth / 2 - mid);
      next = posters.reduce((a, b) => (far(b) < far(a) ? b : a));
    }
    next ??= home;
    if (next === lit) return;
    lit?.classList.remove('is-lit');
    lit = next;
    if (next.disabled) return;
    next.classList.add('is-lit');
    if (!quiet) on.look();
  };
  rail.addEventListener('scroll', () => light(), { passive: true });
  for (const p of posters) {
    p.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || p.disabled) return;
      hovered = p;
      light();
    });
    p.addEventListener('focus', () => {
      if (!p.matches(':focus-visible')) return;
      hovered = p;
      light();
      p.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
  }

  const root = el(
    'div',
    { class: 'screen halls' },
    el(
      'header',
      { class: 'halls__head' },
      button({ class: 'round-button', paper: 'round', onClick: on.back, label: ru.back }, icon('back')),
      el('h2', { class: 'screen__title', text: ru.hallsTitle }),
    ),
    rail,
    lostAndFound(o.found, o.thing),
  );
  return {
    root,
    focus: home,
    back: on.back,
    dim: true,
    blur: true,
    shown: () => {
      rail.scrollLeft = home.offsetLeft + home.offsetWidth / 2 - rail.clientWidth / 2;
      light(true);
    },
  };
}

/** Титр зала встаёт на место вопроса: поле открыто, луч бежит по ключам. Тап пропускает (план 11.5.3) */
export function introScreen(
  o: {
    id: number;
    endless: boolean;
    hall: HallId;
    keys: number;
    place: { x: number; y: number; w: number; h: number };
  },
  on: { skip: () => void },
): Screen {
  const name = hallNames[o.hall];
  const card = el(
    'div',
    { class: 'intro__card', paper: 'sheetTeal' },
    el('p', { class: 'intro__number', text: ru.hallShort(o.id, o.endless) }),
    el('p', { class: 'intro__name', text: name.de, attrs: { lang: 'de' } }),
    el('p', { class: 'intro__ru', text: name.ru }),
    el('p', { class: 'intro__goal', text: ru.intro.goal(o.keys) }),
  );
  const box = el('div', { class: 'intro__place' }, card);
  Object.assign(box.style, {
    left: `${o.place.x}px`,
    top: `${o.place.y}px`,
    width: `${o.place.w}px`,
    height: `${o.place.h}px`,
  });
  return { root: el('div', { class: 'screen intro', on: { pointerdown: on.skip } }, box), back: on.skip };
}
