import { litPaint, palette } from '../config/palette';
import { STATUE_KINDS } from '../core/hall';
import { ru } from '../i18n/ru';
import { Figure } from '../art/recipes/figure';
import { HeroPen, heroWhole } from '../art/recipes/hero';
import { drawStatue } from '../art/recipes/statues';
import { drawEyes } from '../art/recipes/things';
import { el } from './dom';
import { factLine, shuffledFacts } from './fact';
import { picture } from './picture';

const BOX = [-62, -186, 124, 196] as const;

/**
 * Экран загрузки с фактом (план 11.5.8). Шкала — луч фонаря: он тянется вдоль ряда статуй, и те, до
 * кого он достал, вспыхивают цветом.
 */
export class Loading {
  readonly root: HTMLElement;
  private readonly row: HTMLElement;
  private readonly what: HTMLElement;
  private at = 0;

  constructor() {
    const fact = factLine(shuffledFacts()(), 'loading__tip');
    this.what = el('p', { class: 'loading__what', text: ru.loading });
    this.row = el('div', { class: 'loading__row' });
    this.root = el(
      'div',
      {
        class: 'loading',
        attrs: {
          role: 'progressbar',
          'aria-label': ru.loading,
          'aria-valuemin': '0',
          'aria-valuemax': '100',
        },
      },
      el('p', { class: 'loading__title', text: ru.title }),
      el('p', { class: 'loading__sign', text: ru.loadingSign, attrs: { lang: 'de' } }),
      this.row,
      this.what,
      fact,
    );
    this.progress(0);
    // сначала экран, потом рисунки: статуи выйдут из темноты через кадр
    setTimeout(() => this.line());
  }

  private line(): void {
    if (!this.root.isConnected) return;
    const scale = Math.min(0.5, this.row.clientWidth / (124 * 6.4));
    const statues = (lit: boolean): HTMLElement =>
      el(
        'div',
        { class: `loading__statues ${lit ? 'loading__statues--lit' : ''}`, attrs: { 'aria-hidden': 'true' } },
        ...STATUE_KINDS.map((kind, i) =>
          picture(BOX, scale, (ctx) => {
            const f = new Figure(ctx, lit ? litPaint('foyer') : palette.night);
            drawStatue(f, kind, i % 2 ? 'near' : 'half');
            if (lit) return;
            ctx.translate(f.eyes.x, f.eyes.y);
            ctx.rotate(f.eyes.tilt);
            ctx.scale(f.eyes.size, f.eyes.size);
            drawEyes(ctx, 'calm');
          }),
        ),
      );
    const hero = picture(
      [-46, -150, 100, 158],
      scale * 1.05,
      (ctx) => {
        for (const coat of ['rim', 'color'] as const) heroWhole(new HeroPen(ctx, coat), 'hello');
      },
      'loading__hero',
    );
    this.row.append(statues(false), statues(true), hero);
    this.row.classList.add('is-in');
  }

  /** 0…1 — назад не едет */
  progress(u: number): void {
    this.at = Math.max(this.at, Math.min(1, u));
    this.root.style.setProperty('--u', String(this.at));
    this.root.setAttribute('aria-valuenow', String(Math.round(this.at * 100)));
  }

  /** Свет не включился: вместо «музей закрывается» — что случилось */
  fail(text: string): void {
    this.root.classList.add('is-failed');
    this.what.textContent = text;
  }

  done(): void {
    this.root.classList.add('is-gone');
    setTimeout(() => this.root.remove(), 500);
  }
}
