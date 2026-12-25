import type Phaser from 'phaser';
import { PLAN_KEY, type HallArt } from '../art/Workshop';
import { PLAN_CELLS } from '../art/recipes/museumPlan';
import { soft } from '../art/soft';
import { balance } from '../config/balance';
import { hex, palette } from '../config/palette';
import type { BeamView } from './BeamView';
import { depth } from './layers';
import { K, UNIT, type Spot } from './space';

interface Mote {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

/**
 * Воздух музея: чертёж вокруг зала, лунные квадраты от окон, дымка у пола, пыль в луче, звезда у
 * раструба и виньетка. Всё это тише любого сигнала и никогда не ложится на освещённую статую движением.
 */
export class Atmosphere {
  private readonly all: Phaser.GameObjects.GameObject[] = [];
  private readonly moons: Phaser.GameObjects.Image[] = [];
  private readonly mists: { image: Phaser.GameObjects.Image; v: number; phase: number; x: number }[] = [];
  private readonly motes: Mote[] = [];
  private readonly air: Phaser.GameObjects.Image;
  private readonly flare: Phaser.GameObjects.Image;
  private readonly flareGlow: Phaser.GameObjects.Image;
  private readonly vignette: Phaser.GameObjects.Image;
  /** вокруг зала тоже светает */
  private readonly sky: Phaser.GameObjects.Image;
  private t = 0;
  private spark = 0;
  /** 0 — ночь, 1 — утро */
  private day = 0;
  private readonly moonSize: { w: number; h: number }[] = [];
  calm = false;
  readonly area: { x: number; y: number; w: number; h: number };

  constructor(
    scene: Phaser.Scene,
    hall: HallArt,
    rng: () => number,
    private readonly rich: boolean,
  ) {
    const { plan } = hall;
    const [w, h] = [plan.cols * UNIT, plan.rows * UNIT];
    this.area = { x: 0, y: 0, w, h };
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => {
      this.all.push(g);
      return g;
    };
    add(
      scene.add
        .image(w / 2, h / 2, PLAN_KEY)
        .setDisplaySize(PLAN_CELLS.w * UNIT, PLAN_CELLS.h * UNIT)
        .setDepth(depth.page),
    );
    this.sky = add(
      scene.add
        .image(w / 2, h / 2, soft.dot)
        .setTint(hex(palette.dawn[2]))
        .setDisplaySize(PLAN_CELLS.w * UNIT, PLAN_CELLS.h * UNIT)
        .setDepth(depth.page + 0.5)
        .setAlpha(0),
    );
    for (const win of hall.windows) {
      const m = add(
        scene.add
          .image((win.x - win.w / 2 + 4) * K, 2, soft.moon)
          .setOrigin(0, 0)
          .setTint(hex(palette.page.moon))
          .setBlendMode('ADD')
          .setDepth(depth.moon),
      );
      const wall = plan.wall < 100 ? 0.55 : 1;
      const size = { w: win.w * 1.62 * K, h: UNIT * 3.7 * wall };
      m.setDisplaySize(size.w, size.h);
      this.moonSize.push(size);
      this.moons.push(m);
    }
    if (rich)
      for (let i = 0; i < 5; i++) {
        const image = add(
          scene.add
            .image(0, h * (0.14 + i * 0.19), soft.mist)
            .setTint(hex(palette.page.mist))
            .setBlendMode('ADD')
            .setDepth(depth.mist),
        );
        image.setDisplaySize(UNIT * (6 + rng() * 3), UNIT * (2 + rng()));
        this.mists.push({ image, v: (i % 2 ? 1 : -1) * (7 + rng() * 9), phase: rng() * 6, x: rng() * w });
      }
    if (rich)
      for (let i = 0; i < balance.quality.dust; i++) {
        const image = add(
          scene.add
            .image(0, 0, soft.mote)
            .setTint(hex(palette.beam.dust))
            .setDepth(depth.dust)
            .setScale(0.5 + rng() * 0.75)
            .setRotation(rng() * 6),
        );
        this.motes.push({
          image,
          x: rng() * w,
          y: rng() * h,
          vx: (rng() - 0.5) * 16,
          vy: -5 - rng() * 11,
          phase: rng() * 6,
        });
      }
    const reach = balance.beam.rangeCells * UNIT;
    this.air = add(scene.add.image(0, 0, soft.hot).setBlendMode('ADD').setDepth(depth.air).setAlpha(0.13));
    this.air.setDisplaySize(reach * 1.5, reach * 1.5);
    this.flareGlow = add(
      scene.add
        .image(0, 0, soft.glow)
        .setTint(hex(palette.beam.warm))
        .setBlendMode('ADD')
        .setDepth(depth.flare),
    );
    this.flare = add(scene.add.image(0, 0, soft.flare).setBlendMode('ADD').setDepth(depth.flare));
    this.vignette = add(scene.add.image(0, 0, soft.vignette).setDepth(depth.vignette));
  }

  /** Виньетка по размеру кадра */
  fit(x: number, y: number, w: number, h: number): void {
    this.vignette.setPosition(x + w / 2, y + h / 2).setDisplaySize(w * 1.02, h * 1.02);
  }

  charge(): void {
    this.spark = 1;
  }

  /** Утро, `u` 0 … 1: лунные квадраты становятся солнечными, вытягиваются и ложатся поверх пола */
  morning(u: number): void {
    this.day = u;
    this.sky.setAlpha(u * 0.42);
    this.moons.forEach((m, i) => {
      const { w, h } = this.moonSize[i]!;
      m.setTint(hex(palette.beam.warm))
        .setDepth(depth.glow - 0.3)
        .setDisplaySize(w * (1 + u * 0.35), h * (0.4 + u * 1.25));
    });
  }

  update(dt: number, beam: BeamView, lamp: Spot, charge: number): void {
    const still = this.calm;
    if (!still) this.t += dt;
    const { t } = this;
    this.moons.forEach((m, i) =>
      m.setAlpha(this.day ? this.day * 0.62 : 0.155 + Math.sin(t * 0.32 + i * 1.7) * 0.03),
    );
    for (const m of this.mists) {
      if (!still) m.x += m.v * dt;
      const span = this.area.w + UNIT * 6;
      const x = ((((m.x + UNIT * 3) % span) + span) % span) - UNIT * 3;
      m.image.setX(x).setAlpha(0.42 + Math.sin(t * 0.4 + m.phase) * 0.14);
    }
    for (const m of this.motes) {
      if (!still) {
        m.x += (m.vx + Math.sin(t * 0.7 + m.phase) * 9) * dt;
        m.y += m.vy * dt;
        if (m.y < 0) m.y += this.area.h;
        if (m.x < 0) m.x += this.area.w;
        if (m.x > this.area.w) m.x -= this.area.w;
        m.image.rotation += dt * 0.4;
      }
      m.image.setPosition(m.x, m.y).setAlpha(0.55 + 0.4 * Math.sin(t * 1.3 + m.phase * 2));
    }
    this.spark = Math.max(0, this.spark - dt / 0.34);
    const on = beam.power;
    this.air.setPosition(beam.tip.x, beam.tip.y);
    const k = (0.62 + 0.38 * Math.min(1, charge * 1.6)) * on;
    const pulse = still ? 0 : Math.sin(t * 5.1) * 0.03;
    this.flare
      .setPosition(lamp.x, lamp.y)
      .setRotation(still ? 0 : t * 0.35)
      .setAlpha(k * 0.92)
      .setDisplaySize(
        UNIT * (0.92 + pulse + this.spark * 0.75) * k,
        UNIT * (0.92 + pulse + this.spark * 0.75) * k,
      );
    this.flareGlow
      .setPosition(lamp.x, lamp.y)
      .setAlpha((0.42 + this.spark * 0.4) * k)
      .setDisplaySize(UNIT * (1.9 + this.spark), UNIT * (1.9 + this.spark));
  }

  get isRich(): boolean {
    return this.rich;
  }

  destroy(): void {
    for (const g of this.all) g.destroy();
  }
}
