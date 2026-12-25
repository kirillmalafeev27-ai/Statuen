import type Phaser from 'phaser';
import { keys } from '../art/manifest';
import type { Art } from '../art/Workshop';
import { balance } from '../config/balance';
import type { Sfx } from '../i18n/sfx.de';
import { ease, type Animator } from './anim';
import { depth } from './layers';
import { UNIT, type Spot } from './space';

/** Прямоугольник в единицах мира */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

export interface WordLook {
  size?: number;
  /** во сколько раз дольше обычного */
  hold?: number;
}

/**
 * Пляшущие слова-титры. На экране не больше трёх, и ни одно не ложится на глаза статуй и героя: место
 * подбирается вокруг события (план 9.1.4).
 */
export class Words {
  private readonly live: { image: Phaser.GameObjects.Image; id: number }[] = [];
  private serial = 0;
  calm = false;
  /** границы, за которые слово не вылезает */
  bounds: Rect = { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: Art,
    private readonly anim: Animator,
  ) {}

  show(word: Sfx, at: Spot, avoid: readonly Rect[], { size = 1, hold = 1 }: WordLook = {}): void {
    const key = keys.word(word);
    if (!this.art.has(key)) return;
    while (this.live.length >= balance.anim.maxWords) this.remove(this.live[0]!.id);
    const image = this.art.image(this.scene, key).setDepth(depth.words);
    // длинное слово («VERSTEINERT!») ужимается, чтобы уместиться целиком
    const room = Math.min(1, ((this.bounds.x1 - this.bounds.x0) * 0.8) / (image.displayWidth * size));
    const base = image.scale * size * room;
    image.setScale(base);
    const spot = this.spot(at, image.displayWidth, image.displayHeight, avoid);
    const id = this.serial++;
    this.live.push({ image, id });
    const tilt = ((id % 3) - 1) * 0.055;
    this.anim.run(
      balance.anim.wordMs * hold,
      (u) => {
        const pop = this.calm ? 1 : u < 0.18 ? ease.outBack(u / 0.18) : 1;
        const fade = u > 0.76 ? 1 - (u - 0.76) / 0.24 : 1;
        // буквы пританцовывают, как титры на заставке
        const sway = this.calm ? 0 : Math.sin(u * 13 + id) * 0.02;
        image
          .setScale(base * Math.max(0.01, pop) * (1 + sway), base * Math.max(0.01, pop) * (1 - sway))
          .setRotation(this.calm ? 0 : tilt + sway)
          .setPosition(spot.x, spot.y - (this.calm ? 0 : u * UNIT * 0.3))
          .setAlpha(fade * (this.calm ? Math.min(1, u / 0.1) : 1));
      },
      { ease: ease.linear, done: () => this.remove(id), key: `word${id}` },
    );
  }

  private spot(at: Spot, w: number, h: number, avoid: readonly Rect[]): Spot {
    const rise = UNIT * 0.3;
    const b = this.bounds;
    const busy = [
      ...avoid,
      ...this.live.map(({ image: i }) => ({
        x0: i.x - i.displayWidth / 2,
        x1: i.x + i.displayWidth / 2,
        y0: i.y - i.displayHeight,
        y1: i.y + i.displayHeight,
      })),
    ];
    let best = at;
    let bad = Infinity;
    for (const dy of [-1.5, -2.1, -2.8, 0.9, 1.6, -3.5, 2.3])
      for (const dx of [0, -1.2, 1.2, -2.2, 2.2]) {
        const cx = Math.min(b.x1 - w / 2, Math.max(b.x0 + w / 2, at.x + dx * UNIT));
        const cy = Math.min(b.y1 - h / 2, Math.max(b.y0 + h / 2 + rise, at.y + dy * UNIT));
        const rect = { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2 - rise, y1: cy + h / 2 };
        const cover = busy.reduce((s, r) => s + overlap(rect, r), 0);
        const cost = cover * 20 + (Math.hypot(cx - at.x, cy - at.y) / UNIT) * 900;
        if (cost < bad) {
          bad = cost;
          best = { x: cx, y: cy };
        }
      }
    return best;
  }

  private remove(id: number): void {
    const i = this.live.findIndex((l) => l.id === id);
    if (i < 0) return;
    this.anim.cancel(`word${id}`);
    this.live[i]!.image.destroy();
    this.live.splice(i, 1);
  }

  get count(): number {
    return this.live.length;
  }
  setVisible(on: boolean): void {
    for (const l of this.live) l.image.setVisible(on);
  }
  clear(): void {
    for (const l of [...this.live]) this.remove(l.id);
  }
}
