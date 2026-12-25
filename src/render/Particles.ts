import type Phaser from 'phaser';
import { keys } from '../art/manifest';
import { soft } from '../art/soft';
import type { Art } from '../art/Workshop';
import { balance } from '../config/balance';
import { hex, palette } from '../config/palette';
import { depth } from './layers';
import { K, UNIT } from './space';

interface Bit {
  image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  spin: number;
  age: number;
  life: number;
  from: number;
  to: number;
  alpha: number;
  floor: number;
}

/** Крошка, искры динамо, пыль, звёздочки, конфетти: не больше 80 штук разом (план 13.6) */
export class Particles {
  private readonly bits: Bit[] = [];
  /** доля частиц: на низком качестве — половина */
  share = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: Art,
    private readonly rng: () => number,
  ) {}

  private add(
    key: string,
    x: number,
    y: number,
    b: Partial<Bit> & {
      life: number;
      from: number;
      to: number;
      tint?: string;
      add?: boolean;
      depth?: number;
    },
  ): void {
    if (this.bits.length >= balance.quality.maxParticles * this.share) return;
    const image = key.startsWith('fx:')
      ? this.scene.add.image(x, y, key)
      : this.art.image(this.scene, key, x, y);
    image.setDepth(b.depth ?? depth.effects);
    if (b.tint) image.setTint(hex(b.tint));
    if (b.add) image.setBlendMode('ADD');
    const base = image.scale;
    this.bits.push({
      image,
      vx: b.vx ?? 0,
      vy: b.vy ?? 0,
      gravity: b.gravity ?? 0,
      drag: b.drag ?? 0,
      spin: b.spin ?? 0,
      age: 0,
      life: b.life,
      alpha: b.alpha ?? 1,
      floor: b.floor ?? Infinity,
      from: b.from * base,
      to: b.to * base,
    });
    image.setScale(b.from * base).setRotation(this.rng() * 6.28);
  }

  /** Каменная крошка из-под ног статуи */
  chips(x: number, y: number, count = 6, power = 1): void {
    const r = this.rng;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r();
      const v = UNIT * (0.6 + r() * 0.8) * power;
      this.add(keys.chip(Math.floor(r() * 6)), x + Math.cos(a) * 18, y + Math.sin(a) * 9, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.45 - UNIT * (0.7 + r() * 0.7) * power,
        gravity: UNIT * 5.2,
        spin: (r() - 0.5) * 12,
        life: 0.42 + r() * 0.26,
        from: 0.7 + r() * 0.6,
        to: 0.6,
        floor: y + UNIT * (0.04 + r() * 0.2),
      });
    }
  }

  /** Пыль из-под ботинок и ног статуй */
  puff(x: number, y: number, dx = 0, size = 1): void {
    const r = this.rng;
    for (const s of [-1, 1])
      this.add(keys.puff, x + s * 12, y, {
        vx: s * UNIT * (0.25 + r() * 0.2) + dx * UNIT * 0.4,
        vy: -UNIT * 0.16,
        drag: 3.2,
        life: 0.36 + r() * 0.12,
        from: 0.34 * size,
        to: 0.95 * size,
        alpha: 0.5,
        tint: palette.night.statueLight,
        depth: depth.floorMarks,
      });
  }

  /** Искры динамо у фонаря */
  sparks(x: number, y: number, angle: number, count = 7): void {
    const r = this.rng;
    for (let i = 0; i < count; i++) {
      const a = angle + (r() - 0.5) * 1.7;
      const v = UNIT * (1.2 + r() * 2.2);
      this.add(soft.spark, x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - UNIT * 0.4,
        gravity: UNIT * 3,
        drag: 2.6,
        spin: (r() - 0.5) * 9,
        life: 0.24 + r() * 0.24,
        from: 0.34 + r() * 0.3,
        to: 0.08,
        tint: palette.beam.hot,
        add: true,
      });
    }
  }

  /** Капли пота: пронесло */
  drops(x: number, y: number): void {
    const r = this.rng;
    for (const [i, s] of [-1, 1, -0.4].entries())
      this.add(keys.drop, x + s * 20 * K, y - i * 6 * K, {
        vx: s * UNIT * (0.75 + r() * 0.4),
        vy: -UNIT * (0.9 + r() * 0.5),
        gravity: UNIT * 4,
        spin: s * 2,
        life: 0.6 + r() * 0.12,
        from: 0.95,
        to: 0.8,
      });
  }

  /** Звёздочки смыслового цвета: ключ, пропажа, выход */
  stars(x: number, y: number, tint: string, count = 9, spread = 1): void {
    const r = this.rng;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.6;
      const v = UNIT * (0.9 + r() * 1.1) * spread;
      this.add(keys.sparkStar, x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - UNIT * 0.3,
        drag: 3,
        gravity: UNIT * 0.8,
        spin: (r() - 0.5) * 8,
        life: 0.5 + r() * 0.3,
        from: 0.5 + r() * 0.8,
        to: 0.1,
        tint,
      });
    }
  }

  confetti(x: number, y: number, count = 40): void {
    const r = this.rng;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * 2.1;
      const v = UNIT * (2.2 + r() * 2.8);
      this.add(keys.confetti(i), x + (r() - 0.5) * UNIT * 0.6, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        gravity: UNIT * 4.2,
        drag: 1.1,
        spin: (r() - 0.5) * 12,
        life: 1.2 + r() * 0.7,
        from: 0.8 + r() * 0.5,
        to: 0.7,
        floor: y + UNIT * (0.5 + r() * 2.4),
        depth: depth.words - 1,
      });
    }
  }

  /** Трещина побежала по постаменту */
  crumble(x: number, y: number): void {
    this.chips(x, y, 11, 1.35);
    this.puff(x, y + 8 * K, 0, 1.6);
  }

  update(dt: number): void {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]!;
      b.age += dt;
      const u = b.age / b.life;
      if (u >= 1) {
        b.image.destroy();
        this.bits.splice(i, 1);
        continue;
      }
      const k = Math.exp(-b.drag * dt);
      b.vx *= k;
      b.vy = b.vy * k + b.gravity * dt;
      let y = b.image.y + b.vy * dt;
      if (y > b.floor && b.vy > 0) {
        y = b.floor;
        b.vy *= -0.32;
        b.vx *= 0.5;
        b.spin *= 0.4;
      }
      const grow = 1 - (1 - u) * (1 - u);
      b.image
        .setPosition(b.image.x + b.vx * dt, y)
        .setRotation(b.image.rotation + b.spin * dt)
        .setScale(b.from + (b.to - b.from) * grow)
        .setAlpha(b.alpha * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45));
    }
  }

  get count(): number {
    return this.bits.length;
  }
  clear(): void {
    for (const b of this.bits.splice(0)) b.image.destroy();
  }
}
