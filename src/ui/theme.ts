import { palette } from '../config/palette';

/** Цвета палитры — переменными CSS: в таблице стилей своих цветов нет */
export function applyTheme(root: HTMLElement): void {
  const set = (name: string, value: string): void => root.style.setProperty(`--${name}`, value);
  for (const [name, value] of Object.entries(palette.ui)) set(name, value);
  set('white', palette.white);
  set('black', palette.black);
  set('good', palette.good);
  set('good-deep', palette.goodDeep);
  set('bad', palette.bad);
  set('bad-deep', palette.badDeep);
  set('beam', palette.beam.rim);
  set('hot', palette.beam.hot);
  set('warm', palette.beam.warm);
  set('key', palette.key);
  set('lost', palette.lost);
  set('exit', palette.exit);
  set('warn', palette.eyes.warn);
  set('danger', palette.eyes.danger);
  set('moon', palette.page.moon);
  set('mist', palette.page.mist);
  set('night-line', palette.page.line);
}
