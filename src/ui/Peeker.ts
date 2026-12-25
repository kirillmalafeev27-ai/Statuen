import { palette } from '../config/palette';
import type { DangerLevel } from '../core/events';
import type { StatueKind } from '../core/hall';
import { Figure, type EyesAt } from '../art/recipes/figure';
import { drawStatue } from '../art/recipes/statues';
import { drawEyes } from '../art/recipes/things';
import { el } from './dom';
import { picture } from './picture';

export interface Peek {
  kind: StatueKind;
  level: Exclude<DangerLevel, 'calm'>;
  /** где по ширине панели, 0…1 */
  x: number;
}

const BOX = [-70, -204, 146, 150] as const;

/**
 * Самая опасная статуя выглядывает из-за верхнего края панели вопроса — с той же стороны, где она стоит
 * в зале (план 2.8.3). Игрок видит тревогу, не отрываясь от вопроса.
 */
export class Peeker {
  readonly root = el('div', { class: 'peek', attrs: { 'aria-hidden': 'true' } });
  private readonly made = new Map<string, { canvas: HTMLCanvasElement; eyes: EyesAt }>();
  private shown = '';
  scale = 0.36;

  private draw(kind: StatueKind, level: Peek['level']): { canvas: HTMLCanvasElement; eyes: EyesAt } {
    const id = `${kind}:${level}:${this.scale}`;
    let have = this.made.get(id);
    if (!have) {
      let eyes!: EyesAt;
      const canvas = picture(BOX, this.scale, (ctx) => {
        const f = new Figure(ctx, palette.night);
        drawStatue(f, kind, 'near');
        eyes = f.eyes;
        ctx.save();
        ctx.translate(eyes.x, eyes.y);
        ctx.rotate(eyes.tilt);
        ctx.scale(eyes.size * 1.12, eyes.size * 1.12);
        drawEyes(ctx, level);
        ctx.restore();
      });
      this.made.set(id, (have = { canvas, eyes }));
    }
    return have;
  }

  show(p: Peek | null): void {
    const { root } = this;
    const id = p ? `${p.kind}:${p.level}` : '';
    if (p) root.style.left = `${Math.round(8 + p.x * 84)}%`;
    if (id === this.shown) return;
    this.shown = id;
    root.dataset.level = p?.level ?? 'calm';
    if (!p) return;
    const { canvas, eyes } = this.draw(p.kind, p.level);
    // до глаз — на жёлтом, до подбородка и рук — на красном
    const depth = p.level === 'warn' ? 13 : 36;
    root.style.setProperty('--up', `${Math.round((eyes.y + depth - BOX[1]) * this.scale)}px`);
    root.replaceChildren(canvas);
  }
}
