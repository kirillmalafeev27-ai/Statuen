import type { Settings } from '../../app/settings';
import { ru } from '../../i18n/ru';
import { choice, row, type ChoiceOption } from '../controls';
import { cutButton, el } from '../dom';
import type { Screen } from './Screen';

/** Настройки (план 11.5.6). Всё применяется сразу. */
export function settingsScreen(
  get: () => Settings,
  set: (patch: Partial<Settings>) => void,
  notes: { autoLow: boolean; buzzes: boolean },
  on: { done: () => void },
): Screen {
  const s = ru.settings;

  const slider = (name: string, key: 'effects' | 'ambient'): HTMLElement => {
    const box = el('div', { class: 'slider' });
    const input = el('input', {
      attrs: {
        type: 'range',
        min: '0',
        max: '100',
        step: '5',
        value: String(Math.round(get()[key] * 100)),
        'aria-label': name,
      },
    });
    const move = (): void => box.style.setProperty('--at', String(Number(input.value) / 100));
    input.addEventListener('input', () => {
      move();
      set({ [key]: Number(input.value) / 100 });
    });
    move();
    box.append(
      el('div', { class: 'slider__groove', paper: 'groove' }),
      el('div', { class: 'slider__beam' }),
      el('span', { class: 'slider__knob', paper: 'round' }),
      input,
    );
    return row(name, box);
  };

  const pick = <K extends keyof Settings>(
    name: string,
    key: K,
    options: readonly ChoiceOption<Settings[K]>[],
    note?: string,
  ): HTMLElement =>
    row(
      name,
      choice(
        name,
        options,
        () => get()[key],
        (value) => set({ [key]: value }),
      ),
      note,
    );

  const done = cutButton({ class: 'btn', face: 'gold', onClick: on.done }, el('span', { text: s.done }));
  const yesNo = [
    { value: true, text: s.on },
    { value: false, text: s.off },
  ];
  const root = el(
    'div',
    { class: 'screen settings', attrs: { role: 'dialog', 'aria-label': s.title } },
    el(
      'div',
      { class: 'card', paper: 'sheetPlum' },
      el('h2', { class: 'card__title', text: s.title }),
      el(
        'div',
        { class: 'settings__rows' },
        slider(s.effects, 'effects'),
        slider(s.ambient, 'ambient'),
        pick(s.mute, 'muted', yesNo),
        notes.buzzes ? pick(s.buzz, 'buzz', yesNo) : null,
        pick(s.assist, 'assist', yesNo, s.assistNote),
        pick(s.hints, 'hints', yesNo),
        pick(s.calm, 'calm', yesNo),
        pick(
          s.quality,
          'quality',
          [
            { value: 'high', text: s.qualityHigh },
            { value: 'low', text: s.qualityLow },
          ],
          notes.autoLow ? s.qualityAuto : undefined,
        ),
        pick(s.words, 'words', [
          { value: 'de', text: s.wordsDe, lang: 'de' },
          { value: 'ru', text: s.wordsRu },
        ]),
      ),
      done,
    ),
  );
  return { root, focus: done, back: on.done, dim: true, blur: true };
}
