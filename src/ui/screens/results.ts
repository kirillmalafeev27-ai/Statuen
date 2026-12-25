import type { Outcome, Stars } from '../../app/progress';
import type { HallId } from '../../config/levels';
import { litPaint } from '../../config/palette';
import type { TouchCause } from '../../core/events';
import type { ExhibitKind, LostKind, StatueKind } from '../../core/hall';
import type { Stats } from '../../core/state';
import { ru } from '../../i18n/ru';
import { exhibitNames, hallNames, lostNames, statueNames } from '../../i18n/words.de';
import { drawExhibit } from '../../art/recipes/things';
import { median } from '../../shared/pace';
import { button, cutButton, el, icon } from '../dom';
import { picture } from '../picture';
import { starSlot } from '../stars';
import type { Screen } from './Screen';

export interface ResultData {
  hall: HallId;
  endless: boolean;
  won: boolean;
  stars: Stars;
  caught: { kind: StatueKind; cause: TouchCause } | null;
  /** экспонаты, побывавшие в луче, без повторов */
  exhibits: readonly ExhibitKind[];
  lost: { kind: LostKind; found: boolean };
  stats: Stats;
  timeMs: number;
  outcome: Outcome;
  shot: HTMLImageElement | HTMLCanvasElement | null;
  /** какой зал открылся */
  unlocked: HallId | null;
  /** куда ведёт «Дальше»; null — кнопки нет */
  next: number | null;
}

export const clock = (ms: number): string => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** „die Vase — ваза“: немецкое слово крупнее, перевод рядом */
const pair = (n: { de: string; ru: string }, className: string): HTMLElement =>
  el(
    'span',
    { class: className },
    el('b', { text: n.de, attrs: { lang: 'de' } }),
    el('span', { text: n.ru }),
  );

/**
 * Итоги (план 11.5.5): снимок, экспонаты из луча, звёзды со статистикой — три афиши появляются по
 * очереди. Кнопки работают сразу: ждать красоту игрок не обязан.
 */
export function resultsScreen(
  d: ResultData,
  sizes: { star: number; exhibit: number },
  sound: { star: (i: number, node: HTMLElement) => void; card: () => void },
  on: { again: () => void; next: () => void; menu: () => void },
  /** открыт заново после поворота экрана: всё уже на месте */
  settled = false,
): Screen {
  const r = ru.result;
  const title = d.won ? r.won : r.lost;

  const heading = el('h2', { class: 'result result__title', text: title });
  const caught = d.caught && statueNames[d.caught.kind];
  const photo = el(
    'section',
    { class: 'result result--photo', attrs: { 'aria-label': r.photo } },
    el(
      'div',
      { class: 'photo', paper: 'photo' },
      el('div', { class: 'photo__shot' }, d.shot),
      caught
        ? el(
            'p',
            { class: 'photo__caption' },
            el('span', { text: r.caught(caught.caught) }),
            pair(caught, 'photo__who'),
          )
        : el('p', { class: 'photo__caption' }, pair(hallNames[d.hall], 'photo__who')),
      d.caught?.cause === 'blink' ? el('p', { class: 'photo__cause', text: r.blinked }) : null,
    ),
  );

  const paint = litPaint(d.hall);
  const seen = el(
    'section',
    { class: 'result result--seen', paper: 'sheetTeal', attrs: { 'aria-label': r.seen } },
    el('h3', { class: 'result__name', text: d.exhibits.length ? r.seen : r.seenNone }),
    d.exhibits.length
      ? el(
          'ul',
          { class: 'seen' },
          ...d.exhibits.map((kind) =>
            el(
              'li',
              { class: 'seen__one' },
              picture([-26, -56, 52, 60], sizes.exhibit / 60, (ctx) => drawExhibit(ctx, paint, kind)),
              pair(exhibitNames[kind], 'seen__name'),
            ),
          ),
        )
      : null,
  );

  const stars = r.star.map((text, i) => {
    const star = starSlot(sizes.star);
    return el(
      'li',
      { class: `goal ${i < d.stars ? 'is-done' : ''}` },
      star,
      el('span', { class: 'goal__text', text }),
    );
  });
  const slots = stars.map((s) => s.querySelector<HTMLElement>('.star')!);
  const row = (name: string, value: string, extra = ''): HTMLElement =>
    el('div', { class: `stats__row ${extra}` }, el('dt', { text: name }), el('dd', { text: value }));
  const mid = median(d.stats.answerMs);
  const best = d.endless
    ? d.outcome.bestStreak > 0
      ? row(r.record, r.streak(d.outcome.bestStreak), 'is-record')
      : null
    : d.outcome.bestMs !== null
      ? row(d.outcome.record ? r.recordNew : r.record, clock(d.outcome.bestMs), 'is-record')
      : null;
  const table = el(
    'dl',
    { class: 'stats' },
    row(r.steps, String(d.stats.steps)),
    row(r.blinks, String(d.stats.blinks)),
    row(r.correct, String(d.stats.correct)),
    row(r.wrong, String(d.stats.wrong)),
    mid === null ? null : row(r.median, r.sec((mid / 1000).toFixed(1).replace('.', ','))),
    row(r.time, clock(d.timeMs)),
    Number.isFinite(d.stats.closest) ? row(r.closest, r.away(d.stats.closest)) : null,
    best,
  );
  const score = el(
    'section',
    { class: 'result result--stats', paper: 'sheetPlum' },
    el('ul', { class: 'goals', attrs: { 'aria-label': ru.stars(d.stars) } }, ...stars),
    table,
  );

  const again = cutButton(
    { class: 'btn', face: d.next === null ? 'gold' : 'cream', onClick: on.again },
    icon('again'),
    el('span', { text: r.again }),
  );
  const next =
    d.next === null
      ? null
      : cutButton(
          { class: 'btn', face: 'gold', onClick: on.next },
          el('span', { text: r.next }),
          icon('play'),
        );
  const home = button(
    { class: 'round-button', paper: 'round', onClick: on.menu, label: ru.menu },
    icon('home'),
  );
  const news = [
    d.outcome.newThing && r.foundNew(lostNames[d.outcome.newThing].de),
    d.unlocked && r.unlocked(hallNames[d.unlocked].de),
  ].filter((t): t is string => !!t);
  const banner = news.length
    ? el(
        'div',
        { class: 'results__news result' },
        ...news.map((text) => el('p', { class: 'results__line', paper: 'stripRed', text })),
      )
    : null;

  const root = el(
    'div',
    { class: 'screen results', attrs: { role: 'dialog', 'aria-label': title } },
    heading,
    el('div', { class: 'results__cards' }, photo, seen, score),
    banner,
    el('div', { class: 'results__buttons' }, home, again, next),
  );

  const timers: ReturnType<typeof setTimeout>[] = [];
  const at = (ms: number, f: () => void): void => void timers.push(setTimeout(f, ms));

  return {
    root,
    focus: next ?? again,
    back: on.menu,
    dim: true,
    blur: true,
    visible() {
      if (settled) {
        for (const card of [heading, photo, seen, score, banner]) card?.classList.add('is-in');
        slots.slice(0, d.stars).forEach((s) => s.classList.add('is-on'));
        return;
      }
      [photo, seen, score].forEach((card, i) =>
        at(60 + i * 380, () => {
          if (card === photo) heading.classList.add('is-in');
          card.classList.add('is-in');
          sound.card();
        }),
      );
      let t = 1240;
      for (let i = 0; i < d.stars; i++, t += 320)
        at(t, () => {
          slots[i]!.classList.add('is-on', 'is-pop');
          sound.star(i, slots[i]!);
        });
      if (banner) at(t, () => banner.classList.add('is-in'));
    },
    closed: () => timers.forEach(clearTimeout),
  };
}
