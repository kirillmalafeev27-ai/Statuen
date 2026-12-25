import Phaser from 'phaser';
import { Art } from '../art/Workshop';
import { eyeKey, keys } from '../art/manifest';
import type { Pose } from '../art/recipes/statues';
import { PEDESTAL_H } from '../art/recipes/furniture';
import { balance } from '../config/balance';
import { hex, palette } from '../config/palette';
import type { DangerLevel } from '../core/events';
import { ptOf, type Cell } from '../core/hall';
import type { StatueState } from '../core/state';
import { byBase, depth } from './layers';
import type { Orientation } from './orientation';
import { FEET, K, UNIT, wx, wy, type Spot } from './space';

/** Поза по числу шагов до героя (план 7.5.6): от 5 — далеко, 3–4 — полпути, до 2 — вплотную */
export const poseOf = (steps: number): Pose => (steps <= 2 ? 'near' : steps <= 4 ? 'half' : 'far');

/** глаза чуть крупнее нарисованных глазниц: на телефоне это и есть статуя */
const EYE = 1.22;

/**
 * Статуя: каменная фигура, круг под ногами и глаза. В луче не меняется ни один её пиксель: ни дыхания,
 * ни моргания, ни смены позы (план 7.7.4). Шаг — скачком и только в темноте.
 */
export class StatueView {
  readonly body: Phaser.GameObjects.Image;
  private readonly ringNight: Phaser.GameObjects.Image;
  private readonly ringLit: Phaser.GameObjects.Image;
  private readonly eyes: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private pedestal: Phaser.GameObjects.Image | null = null;
  private slabs: Phaser.GameObjects.Image[] = [];
  at: Spot = { x: 0, y: 0 };
  cell: Cell;
  lit = false;
  pose: Pose = 'far';
  /** куда смотрит: −1 — влево */
  side: 1 | -1 = 1;
  asleep: boolean;
  private eyeState: DangerLevel = 'calm';
  private blinkIn: number;
  private blinkT = 0;
  private glance = 0;
  calm = false;
  /** глаза открываются: 0 … 1 */
  private open = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: Art,
    private readonly o: Orientation,
    readonly state: StatueState,
    hero: Cell,
    private readonly rng: () => number,
  ) {
    this.cell = state.cell;
    this.asleep = state.asleep;
    this.pose = state.asleep ? 'asleep' : poseOf(state.reach);
    this.ringNight = art.image(scene, keys.ring('night')).setDepth(depth.ringNight);
    this.ringLit = art.image(scene, keys.ring('lit')).setDepth(depth.ringLit);
    this.shadow = art.image(scene, keys.statue(state.kind, 'far', 'night')).setDepth(depth.shadow);
    this.shadow
      .setTint(hex(palette.hero.boot))
      .setTintMode(Phaser.TintModes.FILL)
      .setAlpha(0.2)
      .setVisible(false);
    this.body = art.image(scene, keys.statue(state.kind, 'far', 'night'));
    this.eyes = art.image(scene, keys.eyes('calm')).setDepth(depth.eyes);
    if (state.pedestal !== null && state.pattern)
      this.pedestal = art.image(scene, keys.pedestal(state.pattern, 'night'));
    this.blinkIn = 2 + rng() * 4;
    this.turnTo(hero);
    this.place();
    this.paint();
  }

  /** Лицом к герою. Только в миг шага: в луче поворачиваться нельзя */
  private turnTo(hero: Cell): void {
    const [a, b] = [this.o.at(ptOf(this.cell)), this.o.at(ptOf(hero))];
    if (Math.abs(b.x - a.x) > 0.3) this.side = b.x > a.x ? 1 : -1;
  }

  private place(): void {
    const c = this.o.at(ptOf(this.cell));
    this.at = { x: wx(c.x), y: wy(c.y) };
    const { x, y } = this.at;
    const up = this.pedestal ? (PEDESTAL_H + 5) * K : 0;
    const feet = y + FEET * K;
    this.body.setPosition(x, feet - up + (this.pedestal ? 12 * K : 0)).setDepth(byBase(feet, 0.02));
    this.body.setFlipX(this.side < 0);
    this.ringNight.setPosition(x, y + 6 * K).setVisible(!this.pedestal);
    this.ringLit.setPosition(x, y + 6 * K).setVisible(!this.pedestal);
    if (this.pedestal) this.pedestal.setPosition(x, feet + 14 * K).setDepth(byBase(feet, 0));
    this.placeEyes();
  }

  private placeEyes(): void {
    const e = this.art.eyes.get(eyeKey(this.state.kind, this.pose));
    if (!e) return;
    const s = this.side;
    const scale = this.art.scaleOf(keys.eyes('calm')) * EYE * Math.max(0.94, e.size);
    this.eyes
      .setPosition(this.body.x + e.x * K * s + this.glance * K, this.body.y + e.y * K)
      .setRotation(e.tilt * s)
      .setScale(scale * s, scale * (0.05 + 0.95 * this.lid));
  }

  /** 1 — глаза открыты, 0 — моргнула */
  private get lid(): number {
    const b = this.blinkT > 0 ? Math.abs(this.blinkT / 0.13 - 0.5) * 2 : 1;
    return Math.min(1, b) * this.open;
  }

  private paint(): void {
    const { kind } = this.state;
    const shade = this.lit ? 'lit' : 'night';
    this.art.swap(this.body, keys.statue(kind, this.pose, shade));
    if (this.pedestal) this.art.swap(this.pedestal, keys.pedestal(this.state.pattern!, shade));
    this.eyes.setVisible(!this.lit && !this.asleep);
    this.art.swap(this.eyes, keys.eyes(this.eyeState));
    this.shadow.setVisible(this.lit && !this.asleep);
    this.art.swap(this.shadow, keys.statue(kind, this.pose, 'night'));
    this.placeEyes();
  }

  /** Точка между глаз — для слов, частиц и глаз на панели */
  get head(): Spot {
    const e = this.art.eyes.get(eyeKey(this.state.kind, this.pose));
    return { x: this.body.x + (e ? e.x * K * this.side : 0), y: this.body.y + (e ? e.y : -120) * K };
  }

  setLit(lit: boolean): void {
    if (lit === this.lit) return;
    this.lit = lit;
    this.paint();
  }

  setDanger(level: DangerLevel): void {
    if (level === this.eyeState) return;
    this.eyeState = level;
    this.blinkT = 0;
    this.paint();
  }

  /** Перескочить на клетку в новой позе. Промежуточных кадров нет — в этом весь фокус */
  step(to: Cell, steps: number, hero: Cell): void {
    this.leavePedestal();
    this.cell = to;
    this.pose = poseOf(steps);
    this.turnTo(hero);
    this.place();
    this.paint();
  }

  private leavePedestal(): void {
    if (!this.pedestal) return;
    const { x, y } = this.at;
    const pattern = this.state.pattern!;
    this.pedestal.destroy();
    this.pedestal = null;
    this.slabs = [
      this.art.image(this.scene, keys.slab(pattern, 'night'), x, y + 6 * K).setDepth(depth.floorNight),
      this.art.image(this.scene, keys.slab(pattern, 'lit'), x, y + 6 * K).setDepth(depth.floorLit),
    ];
  }

  /** Глаза открываются, статуя ещё на постаменте */
  wake(steps: number, hero: Cell): void {
    this.asleep = false;
    this.pose = poseOf(steps);
    this.open = 0;
    this.turnTo(hero);
    this.place();
    this.paint();
  }

  /** Финал: стоит в классической позе, будто всю ночь не шевелилась */
  innocent(lit = true): void {
    this.asleep = false;
    this.pose = 'far';
    this.lit = lit;
    this.eyeState = 'calm';
    this.place();
    this.paint();
    this.shadow.setVisible(false);
  }

  get onPedestal(): boolean {
    return this.pedestal !== null;
  }

  setAlpha(a: number): void {
    this.body.setAlpha(a);
    this.pedestal?.setAlpha(a);
  }

  /** `lamp` — откуда светит фонарь: от него падает короткая тень */
  update(dt: number, lamp: Spot): void {
    if (this.open < 1) {
      this.open = Math.min(1, this.open + (dt * 1000) / (balance.anim.eyesInMs * 4));
      this.placeEyes();
    }
    if (this.lit) {
      const [dx, dy] = [this.at.x - lamp.x, this.at.y - lamp.y];
      const d = Math.hypot(dx, dy) || 1;
      const s = this.art.scaleOf(keys.ring('lit'));
      this.shadow
        .setPosition(this.at.x, this.at.y + 5 * K)
        .setRotation(Math.atan2(dy, dx) + Math.PI / 2)
        .setScale(s * this.side, s * (0.34 + 0.24 * Math.min(1, d / (UNIT * 5))));
      return;
    }
    if (this.asleep || this.calm) return;
    // моргают вразнобой: в темноте они живые
    if (this.blinkT > 0) {
      this.blinkT = Math.max(0, this.blinkT - dt);
      this.placeEyes();
    } else if ((this.blinkIn -= dt) <= 0) {
      const [a, b] = balance.anim.eyesBlinkEveryMs;
      this.blinkIn = (a + this.rng() * (b - a)) / 1000;
      if (this.eyeState !== 'danger') this.blinkT = 0.13;
    }
  }

  destroy(): void {
    for (const g of [
      this.body,
      this.ringNight,
      this.ringLit,
      this.eyes,
      this.shadow,
      this.pedestal,
      ...this.slabs,
    ])
      g?.destroy();
  }
}
