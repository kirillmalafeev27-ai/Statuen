import type Phaser from 'phaser';
import { keys } from '../art/manifest';
import type { Art } from '../art/Workshop';
import { balance } from '../config/balance';
import type { HintLevel } from '../config/levels';
import { dirBetween, ptOf, type Cell } from '../core/hall';
import { suggestPath } from '../core/path';
import { intentCell, isOver, type GameState } from '../core/state';
import { nextStep } from '../core/statues';
import { ease, type Animator } from './anim';
import type { BeamView } from './BeamView';
import { depth } from './layers';
import type { Orientation } from './orientation';
import { K, wx, wy, type Spot } from './space';
import type { StatueView } from './StatueView';

/**
 * Метки на поле (план 2.8). Метка шага и рамка захвата видны всегда: это сам мир. Трещины, цифры и
 * отпечатки зависят от уровня.
 */
export class HintsView {
  private readonly corners: Phaser.GameObjects.Image;
  private readonly arrow: Phaser.GameObjects.Image;
  private readonly lock: Phaser.GameObjects.Image;
  private readonly cracks = new Map<number, { image: Phaser.GameObjects.Image; cell: Cell }>();
  private readonly digits = new Map<number, { image: Phaser.GameObjects.Image; n: number }>();
  private prints: Phaser.GameObjects.Image[] = [];
  private path = '';
  private markCell: Cell | null = null;
  private lockId: number | null = null;
  private lockLit = false;
  private t = 0;
  calm = false;
  level: HintLevel = 'all';
  private markAt: Spot = { x: 0, y: 0 };
  private markIn = 1;
  private lockIn = 1;
  private deny: { x: number; y: number; t: number } | null = null;
  hidden = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: Art,
    private readonly anim: Animator,
    private readonly o: Orientation,
  ) {
    this.corners = art.image(scene, keys.mark).setDepth(depth.mark).setVisible(false);
    this.arrow = art.image(scene, keys.arrow).setDepth(depth.mark).setVisible(false);
    this.lock = art.image(scene, keys.lock('night')).setDepth(depth.lock).setVisible(false);
  }

  private at(cell: Cell): Spot {
    const p = this.o.at(ptOf(cell));
    return { x: wx(p.x), y: wy(p.y) };
  }

  sync(s: GameState, statues: readonly StatueView[]): void {
    const live = !isOver(s) && !this.hidden;
    this.syncMark(live ? intentCell(s) : null, s);
    const id = live && s.aim.mode === 'lock' ? s.aim.id : null;
    if (id !== this.lockId) {
      this.lockId = id;
      this.lockIn = 0;
    }
    this.lockLit = id !== null && statues[id]!.lit;
    this.syncCracks(s, live && this.level !== 'none');
    this.syncDigits(s, live && this.level === 'all');
    this.syncPath(live && this.level === 'all' ? suggestPath(s) : [], s.hero.cell);
  }

  private syncMark(cell: Cell | null, s: GameState): void {
    this.corners.setVisible(cell !== null);
    this.arrow.setVisible(cell !== null);
    if (cell === this.markCell) return;
    this.markCell = cell;
    if (cell === null) return;
    this.markAt = this.at(cell);
    this.markIn = 0;
    this.arrow.setRotation((this.o.dir(s.hero.intent!) * Math.PI) / 2);
  }

  /** Трещина в клетке, куда шагнёт каждая бродячая статуя */
  private syncCracks(s: GameState, on: boolean): void {
    const want = new Map<number, Cell>();
    if (on)
      for (const st of s.statues) {
        const { next } = st.asleep ? { next: null } : nextStep(s, st.id);
        if (next !== null && next !== s.hero.cell) want.set(st.id, next);
      }
    for (const [id, c] of this.cracks)
      if (want.get(id) !== c.cell) {
        const { image } = c;
        this.cracks.delete(id);
        this.anim.run(120, (u) => image.setAlpha((1 - u) * 0.9), { done: () => image.destroy() });
      }
    for (const [id, cell] of want) {
      if (this.cracks.has(id)) continue;
      const { x, y } = this.at(cell);
      const image = this.art.image(this.scene, keys.crack('night'), x, y).setDepth(depth.floorMarks);
      image.setRotation((cell % 4) * 0.7).setAlpha(0);
      this.cracks.set(id, { image, cell });
      const k = image.scale;
      this.anim.run(balance.anim.crackInMs, (u) => image.setAlpha(0.9 * u).setScale(k * (0.6 + 0.4 * u)));
    }
  }

  private syncDigits(s: GameState, on: boolean): void {
    for (const st of s.statues) {
      const have = this.digits.get(st.id);
      const { steps } = nextStep(s, st.id);
      if (!on || st.asleep || !Number.isFinite(steps) || steps < 1) {
        have?.image.destroy();
        this.digits.delete(st.id);
        continue;
      }
      if (have?.n === steps) continue;
      const image = have?.image ?? this.art.image(this.scene, keys.digit(steps)).setDepth(depth.digits);
      this.art.swap(image, keys.digit(steps));
      this.digits.set(st.id, { image, n: steps });
    }
  }

  /** Отпечатки ботинок до ближайшего ключа, а когда ключи собраны — до выхода */
  private syncPath(path: readonly Cell[], from: Cell): void {
    const id = path.join(',');
    if (id === this.path) return;
    this.path = id;
    const old = this.prints.splice(0);
    this.anim.run(110, (u) => old.forEach((p) => p.setAlpha(0.5 * (1 - u))), {
      done: () => old.forEach((p) => p.destroy()),
    });
    let prev = from;
    path.slice(0, -1).forEach((cell, i) => {
      const { x, y } = this.at(cell);
      const dir = this.o.dir(dirBetween(prev, cell) ?? 0);
      prev = cell;
      const image = this.art
        .image(this.scene, keys.print, x, y + 5 * K)
        .setDepth(depth.floorMarks)
        .setRotation(((dir - 1) * Math.PI) / 2)
        .setAlpha(0);
      this.prints.push(image);
      this.anim.run(140, (u) => image.setAlpha(0.5 * u), { delay: i * balance.anim.pathStepMs });
    });
  }

  /** Сюда нельзя: метка мелькнула и дёрнулась */
  refuse(cell: Spot): void {
    this.deny = { ...cell, t: 1 };
  }

  update(dt: number, statues: readonly StatueView[], beam: BeamView): void {
    this.t += dt;
    const beat = this.calm ? 0 : Math.sin(this.t * 5) * 0.025;
    if (this.markIn < 1) this.markIn = Math.min(1, this.markIn + (dt * 1000) / balance.anim.markInMs);
    if (this.markCell !== null) {
      const k =
        this.art.scaleOf(keys.mark) * (1 + beat + (this.calm ? 0 : (1 - ease.out(this.markIn)) * 0.35));
      const push = this.calm ? 0 : Math.sin(this.t * 5) * 2.4 * K;
      const a = this.arrow.rotation - Math.PI / 2;
      this.corners.setPosition(this.markAt.x, this.markAt.y).setScale(k).setAlpha(this.markIn);
      this.arrow
        .setPosition(this.markAt.x + Math.cos(a) * push, this.markAt.y + Math.sin(a) * push)
        .setScale(this.art.scaleOf(keys.arrow))
        .setAlpha(this.markIn * 0.96);
    }
    if (this.deny) {
      this.deny.t -= dt / (balance.anim.denyMs / 1000);
      if (this.deny.t <= 0) this.deny = null;
    }
    if (this.lockIn < 1) this.lockIn = Math.min(1, this.lockIn + (dt * 1000) / balance.anim.lockInMs);
    const target = this.lockId === null ? null : statues[this.lockId]!;
    this.lock.setVisible(target !== null);
    if (target) {
      const k = this.art.scaleOf(keys.lock('night'));
      const pop = this.calm ? 0 : (1 - ease.out(this.lockIn)) * 0.5;
      // уголки обнимают всю фигуру: от круга под ногами до макушки
      this.art.swap(this.lock, keys.lock(this.lockLit ? 'lit' : 'night'));
      this.lock
        .setPosition(target.at.x, target.at.y - (target.onPedestal ? 82 : 66) * K)
        .setScale(k * (1 + pop) * (target.onPedestal ? 1.16 : 1))
        .setAlpha(this.lockIn * (this.lockLit ? 0.86 : 0.9));
    }
    for (const [id, d] of this.digits) {
      const s = statues[id]!;
      d.image.setPosition(s.at.x + 34 * K, s.at.y + 16 * K);
    }
    for (const c of this.cracks.values()) {
      const lit = beam.covers({ x: this.at(c.cell).x, y: this.at(c.cell).y });
      this.art.swap(c.image, keys.crack(lit ? 'lit' : 'night'));
    }
  }

  destroy(): void {
    for (const g of [this.corners, this.arrow, this.lock, ...this.prints]) g.destroy();
    for (const c of this.cracks.values()) c.image.destroy();
    for (const d of this.digits.values()) d.image.destroy();
  }
}
