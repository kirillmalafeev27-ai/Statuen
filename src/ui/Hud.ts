import { alpha, palette } from '../config/palette';
import type { LostKind } from '../core/hall';
import { ru } from '../i18n/ru';
import { drawKey, drawLost } from '../art/recipes/things';
import { dryBrush, ellipse, fill, flatShape, ink, inside, mulberry32, polygon } from '../shared/retroKit';
import { button, el, icon } from './dom';
import { picture } from './picture';

export interface HudState {
  keys: { have: number; all: number };
  /** 0…1 */
  charge: number;
  low: boolean;
  lost: { kind: LostKind; found: boolean };
}

const KEY_BOX = [-44, -54, 88, 104] as const;
const LOST_BOX = [-44, -46, 88, 92] as const;

/** Вещь, которой ещё нет: видно только её тень своего цвета */
function ghost(draw: (ctx: CanvasRenderingContext2D) => void, color: string) {
  return (ctx: CanvasRenderingContext2D): void => {
    draw(ctx);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = alpha(color, 0.92);
    ctx.fillRect(-60, -60, 120, 120);
  };
}

/** Фонарик со своим лучом: луч и есть шкала заряда */
function drawGauge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: 'empty' | 'full' | 'low',
): void {
  const mid = h / 2;
  const x0 = h * 0.86;
  const beam = polygon(
    [x0, mid - h * 0.17],
    [w - 5, mid - h * 0.4],
    [w - 2, mid + h * 0.4],
    [x0, mid + h * 0.17],
  );
  if (kind === 'empty') {
    ctx.globalAlpha = 0.9;
    fill(ctx, beam, palette.ui.pageDeep);
    ctx.globalAlpha = 0.5;
    ink(ctx, beam, palette.ui.panelLine, { w: 1.4, off: [0, 0] });
    return;
  }
  const g = ctx.createLinearGradient(x0, 0, w, 0);
  const b = palette.beam;
  if (kind === 'full') {
    g.addColorStop(0, palette.white);
    g.addColorStop(0.28, b.hot);
    g.addColorStop(1, b.warm);
  } else {
    g.addColorStop(0, b.hot);
    g.addColorStop(0.35, b.danger);
    g.addColorStop(1, b.danger);
  }
  fill(ctx, beam, g);
  inside(ctx, beam, () => {
    const r = mulberry32(5);
    ctx.globalAlpha = 0.3;
    dryBrush(ctx, { x: x0, y: 0, w: w - x0, h }, palette.halls.foyer.floorBrush, r, 4, {
      len: [w * 0.2, w * 0.5],
      wide: h * 0.4,
    });
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 9; i++)
      fill(ctx, ellipse(x0 + r() * (w - x0), mid + (r() - 0.5) * h * 0.6, 0.6 + r() * 0.8), palette.white);
  });
}

function drawTorch(ctx: CanvasRenderingContext2D, h: number): void {
  const k = h / 30;
  const c = palette.hero;
  ctx.scale(k, k);
  flatShape(ctx, polygon([3, 9.5], [15, 10], [15, 20], [3, 20.5]), {
    fill: c.lamp,
    side: c.lampSide,
    shade: 3,
    ink: c.ink,
    w: 1.9,
    off: [-0.6, 0.7],
    amp: 0,
  });
  flatShape(ctx, polygon([14.5, 9.5], [24, 5], [25, 25], [14.5, 20.5]), {
    fill: palette.ui.gold,
    side: palette.ui.goldDeep,
    shade: 3,
    ink: c.ink,
    w: 1.9,
    off: [-0.6, 0.7],
    amp: 0,
  });
  ink(ctx, 'M6.500 9 L9.500 5.500 L12.500 9', c.ink, { w: 2.2, off: [0, 0] });
  fill(ctx, ellipse(25.2, 15, 2.2, 8.6), palette.white);
}

/** Плашка над залом: ключи, заряд фонаря, находка и пауза (план 11.3) */
export class Hud {
  readonly root: HTMLElement;
  private readonly keys = el('div', { class: 'hud__keys', attrs: { role: 'img' } });
  readonly lamp = el('div', {
    class: 'hud__lamp',
    attrs: { role: 'meter', 'aria-label': ru.hud.lamp, 'aria-valuemin': '0', 'aria-valuemax': '100' },
  });
  private readonly lost = el('div', { class: 'hud__lost', attrs: { role: 'img' } });
  readonly pause: HTMLButtonElement;
  private slots: HTMLElement[] = [];
  private made = '';
  private shown = { have: -1, all: -1, lost: '', charge: -1, low: false };
  private height = 0;

  constructor(on: { pause: () => void }) {
    this.pause = button(
      { class: 'hud__pause', paper: 'roundDark', label: ru.hud.pause, onClick: on.pause },
      icon('pause'),
    );
    this.root = el(
      'div',
      { class: 'hud', paper: 'hud', attrs: { role: 'group', 'aria-label': ru.hud.label } },
      this.keys,
      this.lamp,
      this.lost,
      this.pause,
    );
  }

  /** Размер плашки сменился: картинки под него */
  layout(h: number, w: number): void {
    this.height = h;
    const wide = Math.max(
      60,
      Math.min(300, w - h * (this.shown.all > 0 ? this.shown.all : 3) * 0.86 - h * 2.6),
    );
    const id = `${h}:${Math.round(wide)}`;
    if (id === this.made) return;
    this.made = id;
    const gh = Math.round(h * 0.62);
    this.lamp.style.width = `${wide}px`;
    this.lamp.style.height = `${gh}px`;
    // луч начинается от стекла фонаря, а не от края плашки
    this.lamp.style.setProperty('--torch', `${gh * 0.86}px`);
    const layer = (kind: 'empty' | 'full' | 'low'): HTMLElement =>
      el(
        'span',
        { class: `hud__beam hud__beam--${kind}` },
        picture([0, 0, wide, gh], 1, (ctx) => drawGauge(ctx, wide, gh, kind)),
      );
    this.lamp.replaceChildren(
      layer('empty'),
      layer('full'),
      layer('low'),
      picture([0, 0, gh, gh], 1, (ctx) => drawTorch(ctx, gh), 'hud__torch'),
    );
    this.shown = { have: -1, all: -1, lost: '', charge: -1, low: false };
  }

  update(s: HudState): void {
    const { shown } = this;
    const k = (this.height * 0.8) / KEY_BOX[3];
    if (s.keys.all !== shown.all) {
      this.slots = Array.from({ length: s.keys.all }, () =>
        el(
          'span',
          { class: 'hud__key' },
          picture(
            KEY_BOX,
            k,
            ghost((ctx) => drawKey(ctx, null), palette.ui.panelLine),
            'hud__ghost',
          ),
          picture(KEY_BOX, k, (ctx) => drawKey(ctx, null), 'hud__real'),
        ),
      );
      this.keys.replaceChildren(...this.slots);
      shown.all = s.keys.all;
      shown.have = -1;
    }
    if (s.keys.have !== shown.have) {
      this.slots.forEach((n, i) => n.classList.toggle('is-on', i < s.keys.have));
      this.keys.setAttribute('aria-label', ru.hud.keys(s.keys.have, s.keys.all));
      shown.have = s.keys.have;
    }
    const lost = `${s.lost.kind}:${s.lost.found}`;
    if (lost !== shown.lost) {
      const { kind } = s.lost;
      if (!shown.lost.startsWith(kind)) {
        const q = (this.height * 0.74) / LOST_BOX[3];
        this.lost.replaceChildren(
          picture(
            LOST_BOX,
            q,
            ghost((ctx) => drawLost(ctx, kind), palette.ui.panelLine),
            'hud__ghost',
          ),
          picture(LOST_BOX, q, (ctx) => drawLost(ctx, kind), 'hud__real'),
        );
      }
      this.lost.classList.toggle('is-on', s.lost.found);
      this.lost.setAttribute('aria-label', s.lost.found ? ru.hud.lost.yes : ru.hud.lost.no);
      shown.lost = lost;
    }
    const charge = Math.round(s.charge * 200) / 200;
    if (charge !== shown.charge) {
      this.lamp.style.setProperty('--charge', String(charge));
      const percent = String(Math.round(s.charge * 100));
      if (this.lamp.getAttribute('aria-valuenow') !== percent)
        this.lamp.setAttribute('aria-valuenow', percent);
      shown.charge = charge;
    }
    if (s.low !== shown.low) {
      this.lamp.classList.toggle('is-low', s.low);
      shown.low = s.low;
    }
  }

  /** Верный ответ подкрутил фонарь */
  flash(): void {
    restart(this.lamp, 'is-charged');
  }
  /** Ключ долетел до связки */
  bumpKey(i: number): void {
    const n = this.slots[i];
    if (n) restart(n, 'is-new');
  }
  /** Дверь заперта: недостающие ключи напомнили о себе */
  missKeys(): void {
    for (const n of this.slots) if (!n.classList.contains('is-on')) restart(n, 'is-missing');
  }
  bumpLost(): void {
    restart(this.lost, 'is-new');
  }

  /** Куда лететь ключу и находке */
  keySlot(i: number): HTMLElement {
    return this.slots[i] ?? this.keys;
  }
  get lostSlot(): HTMLElement {
    return this.lost;
  }
}

/** Проиграть анимацию класса заново */
export function restart(node: HTMLElement, name: string): void {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}
