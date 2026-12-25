import Phaser from 'phaser';
import { keys } from '../art/manifest';
import { doorSize, PLAQUE, sideDoorAt } from '../art/recipes/hall';
import { soft } from '../art/soft';
import type { Art, HallArt } from '../art/Workshop';
import { balance } from '../config/balance';
import { hex, palette } from '../config/palette';
import { isLit } from '../core/beam';
import { ptOf, type Cell, type Hall, type Pt } from '../core/hall';
import { chargeOf, dimming } from '../core/lamp';
import { beamInput, columnPts, type GameState } from '../core/state';
import type { Animator } from './anim';
import { ease } from './anim';
import type { BeamView } from './BeamView';
import { byBase, depth } from './layers';
import type { Orientation } from './orientation';
import { BASE, K, UNIT, wx, wy, type Spot } from './space';
import type { StatueView } from './StatueView';

interface Tall {
  image: Phaser.GameObjects.Image;
  cell: Pt;
  night: string;
  lit: string;
  isLit: boolean;
  fade: number;
  /** витрина бросает на пол короткую тень; колонна закрывает свет целиком */
  shadow?: Phaser.GameObjects.Image;
}

interface Floating {
  image: Phaser.GameObjects.Image;
  spot: Phaser.GameObjects.Image;
  at: Spot;
  phase: number;
}

/**
 * Всё, что в зале стоит на месте: пол и стены двумя картинками, свет внутри луча, колонны, витрины,
 * ключи, пропажа и дверь.
 */
export class WorldView {
  private readonly all: Phaser.GameObjects.GameObject[] = [];
  private readonly columns: Tall[] = [];
  private readonly cases: Tall[] = [];
  private readonly keys: (Floating | null)[] = [];
  private lost: Floating | null = null;
  private readonly litHall: Phaser.GameObjects.Image;
  private readonly fall: Phaser.GameObjects.Image;
  private readonly hot: Phaser.GameObjects.Image;
  private readonly dim: Phaser.GameObjects.Image;
  private readonly door: Phaser.GameObjects.Image;
  private readonly dawn: Phaser.GameObjects.Image;
  private readonly plaque: Phaser.GameObjects.Image;
  /** середина двери: над ней висит табличка */
  private readonly plaqueX: number;
  private readonly plaqueGlow: Phaser.GameObjects.Image;
  readonly doorAt: Spot;
  exitOpen = false;
  private t = 0;
  private flash = 0;
  private dimmed = 0;
  calm = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: Art,
    readonly hallArt: HallArt,
    private readonly anim: Animator,
    readonly hall: Hall,
    private readonly o: Orientation,
  ) {
    const { bounds, scale } = hallArt;
    const [bx, by] = [bounds.x * K, bounds.y * K];
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => {
      this.all.push(g);
      return g;
    };
    add(scene.add.image(bx, by, hallArt.night).setOrigin(0).setScale(scale).setDepth(depth.night));
    this.litHall = add(scene.add.image(bx, by, hallArt.lit).setOrigin(0).setScale(scale).setDepth(depth.lit));
    const reach = balance.beam.rangeCells * UNIT;
    this.fall = add(
      scene.add
        .image(0, 0, soft.fall)
        .setDepth(depth.fall)
        .setDisplaySize(reach * 2.08, reach * 2.08),
    );
    this.hot = add(
      scene.add
        .image(0, 0, soft.hot)
        .setDepth(depth.hot)
        .setBlendMode('ADD')
        .setAlpha(0.42)
        .setDisplaySize(reach * 1.25, reach * 1.25),
    );
    this.dim = add(
      scene.add
        .image(bx, by, soft.dot)
        .setOrigin(0)
        .setTint(hex(palette.night.floorA))
        .setDisplaySize(bounds.w * K, bounds.h * K)
        .setAlpha(0)
        .setDepth(depth.dim),
    );

    hall.columns.forEach((cell, i) =>
      this.columns.push(this.tall(cell, keys.column(i, 'night'), keys.column(i, 'lit'))),
    );
    for (const s of hall.showcases) {
      const t = this.tall(s.cell, keys.showcase(s.exhibit, 'night'), keys.showcase(s.exhibit, 'lit'));
      t.shadow = add(art.image(scene, t.night).setDepth(depth.shadow));
      t.shadow
        .setTint(hex(palette.hero.boot))
        .setTintMode(Phaser.TintModes.FILL)
        .setAlpha(0.18)
        .setVisible(false);
      this.cases.push(t);
    }

    hall.keys.forEach((k, i) =>
      this.keys.push(this.floating(k.cell, keys.key(k.guard === null ? null : k.pattern), keys.spotKey, i)),
    );
    this.lost = this.floating(hall.lost.cell, keys.lost(hall.lost.kind), keys.spotLost, 5);

    // выход
    const e = o.at(ptOf(hall.exit));
    const wall = hallArt.plan.wall;
    this.doorAt = o.landscape ? { x: wx(e.x + 0.5), y: wy(e.y) } : { x: wx(e.x), y: wy(e.y - 0.5) };
    // порог: в портрете — на линии стены, в ландшафте — в нише за ней
    const side = sideDoorAt(hallArt.plan);
    const step = o.landscape ? { x: side.x * K, y: side.y * K } : this.doorAt;
    const plaqueAt = o.landscape
      ? { x: step.x, y: step.y - (doorSize(hallArt.plan).h + 28) * K }
      : { x: step.x, y: step.y - (wall < 100 ? wall + 6 : wall - 19) * K };
    this.plaqueX = plaqueAt.x;
    this.dawn = add(
      scene.add
        .image(this.doorAt.x, this.doorAt.y, soft.dawn)
        .setOrigin(0.5, 0)
        .setTint(hex(palette.dawn[0]))
        .setBlendMode('ADD')
        .setDepth(depth.dawn)
        .setAlpha(0),
    );
    this.dawn.setDisplaySize(UNIT * 2.6, UNIT * 3.1);
    if (o.landscape) this.dawn.setRotation(Math.PI / 2);
    this.door = add(art.image(scene, keys.door, step.x, step.y).setDepth(depth.door).setAlpha(0));
    this.plaqueGlow = add(
      scene.add
        .image(plaqueAt.x, plaqueAt.y, soft.glow)
        .setTint(hex(palette.exit))
        .setBlendMode('ADD')
        .setDisplaySize(UNIT * 2.9, UNIT * 1.3)
        .setDepth(byBase(this.doorAt.y - UNIT, 0))
        .setAlpha(0),
    );
    this.plaque = add(
      art
        .image(scene, keys.plaque(false), plaqueAt.x, plaqueAt.y)
        .setDepth(byBase(this.doorAt.y - UNIT, 0.01)),
    );
  }

  private tall(cell: Cell, night: string, lit: string): Tall {
    const p = this.o.at(ptOf(cell));
    const y = wy(p.y) + BASE * K;
    const image = this.art.image(this.scene, night, wx(p.x), y).setDepth(byBase(y));
    this.all.push(image);
    return { image, cell: ptOf(cell), night, lit, isLit: false, fade: 1 };
  }

  private floating(cell: Cell, name: string, spot: string, phase: number): Floating {
    const p = this.o.at(ptOf(cell));
    const at = { x: wx(p.x), y: wy(p.y) };
    const f = {
      at,
      phase,
      spot: this.art.image(this.scene, spot, at.x, at.y + 14 * K).setDepth(depth.spots),
      image: this.art.image(this.scene, name, at.x, at.y).setDepth(byBase(at.y + 20 * K)),
    };
    this.all.push(f.spot, f.image);
    return f;
  }

  /** Кто сейчас в луче: у колонны и витрины меняется вся картинка разом (план 8.3.3) */
  syncLight(state: GameState, dark = false): void {
    const input = beamInput(state);
    const all = columnPts(state.hall);
    this.columns.forEach((c, i) => {
      // колонна освещена, если её клетка в луче без учёта её самой
      const lit = !dark && isLit({ ...input, columns: all.filter((_, k) => k !== i) }, c.cell);
      this.paint(c, lit);
    });
    for (const c of this.cases) this.paint(c, !dark && isLit(input, c.cell));
  }

  private paint(t: Tall, lit: boolean): void {
    if (t.isLit === lit) return;
    t.isLit = lit;
    this.art.swap(t.image, lit ? t.lit : t.night);
    t.shadow?.setVisible(lit);
  }

  /**
   * Высокий предмет становится полупрозрачным, если за ним прячется важное: герой, ключ, пропажа или
   * проснувшаяся статуя (план 7.7.5). За предметом — это клетка выше по экрану.
   */
  syncFade(state: GameState, statues: readonly StatueView[]): void {
    const hidden = new Set<string>();
    const mark = (cell: Cell): void => {
      const p = this.o.at(ptOf(cell));
      hidden.add(`${p.x},${p.y}`);
    };
    mark(state.hero.cell);
    state.keys.forEach((k) => !k.taken && mark(k.cell));
    if (!state.lostFound) mark(state.hall.lost.cell);
    for (const st of state.statues) if (!st.asleep) mark(st.cell);
    const target = (cell: Pt): number => {
      const p = this.o.at(cell);
      return hidden.has(`${p.x},${p.y - 1}`) ? balance.anim.fadeTall : 1;
    };
    [...this.columns, ...this.cases].forEach((t, i) => this.fadeTo(t, target(t.cell), `tall${i}`));
    statues.forEach((s, i) => {
      const t = this.statueFade[i] ?? (this.statueFade[i] = { fade: 1 });
      const goal = target(ptOf(s.cell));
      if (t.fade === goal) return;
      const from = t.fade;
      t.fade = goal;
      this.anim.run(balance.anim.fadeTallMs, (u) => s.setAlpha(from + (goal - from) * u), { key: `sf${i}` });
    });
  }
  private readonly statueFade: { fade: number }[] = [];

  private fadeTo(t: Tall, goal: number, key: string): void {
    if (t.fade === goal) return;
    const from = t.image.alpha;
    t.fade = goal;
    this.anim.run(balance.anim.fadeTallMs, (u) => t.image.setAlpha(from + (goal - from) * u), { key });
  }

  // ─────────────────────────── события ───────────────────────────

  keyAt(i: number): Spot | null {
    return this.keys[i]?.at ?? null;
  }
  lostAt(): Spot | null {
    return this.lost?.at ?? null;
  }
  /** Снять вещь с пола и отдать её тому, кто проводит её в плашку */
  takeKey(i: number): Phaser.GameObjects.Image | null {
    const k = this.keys[i];
    if (!k) return null;
    this.keys[i] = null;
    this.anim.run(180, (u) => k.spot.setAlpha(1 - u));
    return k.image;
  }
  takeLost(): Phaser.GameObjects.Image | null {
    const l = this.lost;
    if (!l) return null;
    this.lost = null;
    this.anim.run(180, (u) => l.spot.setAlpha(1 - u));
    return l.image;
  }

  /** Табличка загорелась, в проёме рассвет */
  openExit(quiet = false): void {
    if (this.exitOpen) return;
    this.exitOpen = true;
    this.art.swap(this.plaque, keys.plaque(true));
    const base = this.plaque.scale;
    this.anim.run(
      quiet ? 1 : 420,
      (u) => {
        this.door.setAlpha(Math.min(1, u * 1.4));
        this.dawn.setAlpha(0.34 * u);
        this.plaqueGlow.setAlpha(0.7 * u);
        this.plaque.setScale(base * (1 + Math.sin(u * Math.PI) * (this.calm ? 0 : 0.22)));
      },
      { ease: ease.out, key: 'exit' },
    );
  }

  /** Боковая дверь на узком экране стоит у самого края: табличка отодвигается, чтобы её было видно всю */
  hangPlaque(right: number): void {
    const x = Math.min(this.plaqueX, right - (PLAQUE.w / 2 + 3) * K);
    this.plaque.setX(x);
    this.plaqueGlow.setX(x);
  }

  /** Дверь заперта: табличка качнулась на гвозде */
  locked(): void {
    if (this.exitOpen) return;
    this.anim.run(
      balance.anim.denyMs * 1.5,
      (u) => {
        if (this.calm) this.plaque.setAlpha(1 - Math.sin(u * Math.PI) * 0.5);
        else this.plaque.setRotation(Math.sin(u * Math.PI * 4) * 0.13 * (1 - u));
      },
      { ease: ease.linear, key: 'locked', done: () => this.plaque.setAlpha(1).setRotation(0) },
    );
  }

  /** Верный ответ: фонарь вспыхнул */
  flare(): void {
    this.flash = 1;
  }

  /** Финал победы: зал разом заливает утро */
  morning(): void {
    const { bounds } = this.hallArt;
    const lit = this.scene.add
      .image(bounds.x * K, bounds.y * K, this.hallArt.lit)
      .setOrigin(0)
      .setScale(this.hallArt.scale)
      .setDepth(depth.glow - 0.5)
      .setAlpha(0);
    this.all.push(lit);
    const suns = this.hallArt.windows.map((w) =>
      this.art
        .image(this.scene, keys.dawnWindow, w.x * K, w.y * K)
        .setDepth(depth.glow - 0.45)
        .setAlpha(0),
    );
    this.all.push(...suns);
    this.anim.run(balance.anim.morningMs, (u) => {
      lit.setAlpha(u);
      suns.forEach((s) => s.setAlpha(u));
    });
    for (const t of [...this.columns, ...this.cases]) this.paint(t, true);
    this.door.setDepth(depth.glow - 0.4);
  }

  update(dt: number, state: GameState, beam: BeamView): void {
    this.t += dt;
    const { tip } = beam;
    this.fall.setPosition(tip.x, tip.y);
    this.hot.setPosition(tip.x, tip.y);
    this.flash = Math.max(0, this.flash - (dt * 1000) / balance.anim.chargeFlashMs);
    const charge = chargeOf(state);
    const goal = dimming(charge);
    // «меньше движения»: темнеет ступенями
    this.dimmed = this.calm ? Math.round(goal * 10) / 10 : goal;
    this.dim.setAlpha(this.dimmed);
    this.hot.setAlpha((0.42 + this.flash * 0.5) * (1 - this.dimmed * 1.4));
    this.litHall.setAlpha(1);
    for (const f of [...this.keys, this.lost]) {
      if (!f) continue;
      const bob = this.calm ? 0 : Math.sin(this.t * 2.2 + f.phase * 1.9);
      f.image
        .setPosition(f.at.x, f.at.y - (4 + bob * 4) * K)
        .setRotation(this.calm ? 0 : Math.sin(this.t * 1.3 + f.phase) * 0.06);
      f.spot.setAlpha(0.86 + bob * 0.14);
    }
    for (const c of this.cases) {
      if (!c.shadow || !c.isLit) continue;
      const [dx, dy] = [c.image.x - tip.x, c.image.y - BASE * K - tip.y];
      const s = this.art.scaleOf(c.night);
      c.shadow
        .setPosition(c.image.x, c.image.y - 16 * K)
        .setRotation(Math.atan2(dy, dx) + Math.PI / 2)
        .setScale(s * 0.94, s * 0.72);
    }
    if (this.exitOpen && !this.calm) {
      const k = 0.5 + 0.5 * Math.sin(this.t * 2.6);
      this.plaqueGlow.setAlpha(0.5 + k * 0.3);
      this.dawn.setAlpha(0.28 + k * 0.08);
    }
  }

  destroy(): void {
    for (const g of this.all) g.destroy();
  }
}
