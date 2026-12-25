import type Phaser from 'phaser';
import { balance } from '../config/balance';
import { hex, palette } from '../config/palette';
import { beamPolygon, wrapAngle } from '../core/beam';
import type { DangerLevel } from '../core/events';
import type { Pt } from '../core/hall';
import { chargeOf } from '../core/lamp';
import { beamInput, type GameState } from '../core/state';
import { depth } from './layers';
import type { Orientation } from './orientation';
import { UNIT, wx, wy, type Spot } from './space';

const RIM: Record<DangerLevel, number> = {
  calm: hex(palette.beam.rim),
  warn: hex(palette.beam.warn),
  danger: hex(palette.beam.danger),
};

/**
 * Луч (план 8.3): трафарет, внутри которого видна световая картинка зала. Многоугольник считает
 * `src/core/beam.ts` — та же геометрия, по которой логика решает, кто стоит, а кто идёт.
 */
export class BeamView {
  /** всё, что рисуется между этими двумя объектами, видно только внутри луча */
  readonly on: Phaser.GameObjects.Stencil;
  private readonly refs: Phaser.GameObjects.GameObject[] = [];
  private readonly shape: Phaser.GameObjects.Graphics;
  private readonly rim: Phaser.GameObjects.Graphics;
  private readonly halo: Phaser.GameObjects.Graphics;
  /** направление на экране, как оно сейчас нарисовано */
  angle: number;
  /** середина луча у пола, единицы мира */
  tip: Spot = { x: 0, y: 0 };
  outline: Spot[] = [];
  calm = false;
  low = false;
  /** 0 — фонарь погас, 1 — светит */
  power = 1;
  /** финал: вместо луча — музейный прожектор кругом */
  spot: { x: number; y: number; r: number } | null = null;
  private from = 0;
  private to = 0;
  private turnT = 1;
  private shake = 0;
  private stamp = '';
  private rimColor: DangerLevel = 'calm';
  private pulse = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly o: Orientation,
    /** высота, на которую свет забирается по задней стене, единицы мира */
    private readonly wall: number,
    state: GameState,
    private readonly cssPx: () => number,
  ) {
    this.angle = this.from = this.to = o.angle(state.angle);
    this.shape = scene.make.graphics({}, false);
    this.on = scene.add.stencil(0, 0, [this.shape], { stencilInvert: true });
    this.on.setDepth(depth.beamOn);
    const off = scene.add.stencilreference(this.on, {
      stencilInvert: true,
      stencilLayerMode: 'subtractLayer',
    });
    off.setDepth(depth.beamOff);
    // второй раз — поверх предметов: воздух в луче чуть светится
    const airOn = scene.add.stencilreference(this.on, { stencilInvert: true });
    airOn.setDepth(depth.airOn);
    const airOff = scene.add.stencilreference(this.on, {
      stencilInvert: true,
      stencilLayerMode: 'subtractLayer',
    });
    airOff.setDepth(depth.airOff);
    this.refs.push(off, airOn, airOff);
    this.halo = scene.add.graphics().setDepth(depth.glow).setBlendMode('ADD');
    this.rim = scene.add.graphics().setDepth(depth.rim);
  }

  /** Повернуть картинку сразу, без доворота */
  snap(state: GameState): void {
    this.angle = this.from = this.to = this.o.angle(state.angle);
    this.turnT = 1;
  }

  update(state: GameState, hero: Pt, dt: number): void {
    const goal = this.o.angle(state.angle);
    if (Math.abs(wrapAngle(goal - this.to)) > 1e-6) {
      this.from = this.angle;
      this.to = goal;
      this.turnT = 0;
    }
    if (this.turnT < 1) {
      this.turnT = Math.min(1, this.turnT + (dt * 1000) / balance.anim.beamTurnMs);
      const u = 1 - (1 - this.turnT) ** 2;
      this.angle = this.turnT >= 1 ? this.to : this.from + wrapAngle(this.to - this.from) * u;
    }
    const charge = chargeOf(state);
    const nervous = !this.calm && !this.low && state.lampLevel === 'low' && state.status === 'play';
    if (nervous) this.shake += dt * (14 + (1 - charge / balance.lamp.lowFrom) * 26);
    this.pulse += dt;
    const lit = this.power > 0.02;
    this.on.setVisible(true);
    const stamp = `${this.angle.toFixed(4)}|${hero.x.toFixed(4)}|${hero.y.toFixed(4)}|${state.rim}|${lit}|${
      nervous ? this.shake.toFixed(2) : ''
    }|${state.rim === 'calm' ? '' : this.pulse.toFixed(2)}|${this.cssPx().toFixed(3)}|${this.spot?.r.toFixed(1) ?? ''}`;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.rimColor = this.spot ? 'calm' : state.rim;
    this.tip = { x: wx(hero.x), y: wy(hero.y) };
    if (this.spot) {
      const { x, y, r } = this.spot;
      this.outline = Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2;
        return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.62 };
      });
      this.draw();
      return;
    }
    const input = beamInput(state, this.o.unangle(this.angle), this.o.back(hero));
    this.outline = lit ? this.climb(beamPolygon(input).map(this.o.at)) : [];
    if (nervous) this.tremble(charge);
    this.draw();
  }

  /** Там, где край луча лежит на линии задней стены, свет забирается на картины до карниза */
  private climb(pts: Pt[]): Spot[] {
    const out: Spot[] = [];
    const onWall = (p: Pt): boolean => Math.abs(p.y + 0.5) < 1e-3;
    const top = wy(-0.5) - this.wall;
    pts.forEach((p, i) => {
      const at = { x: wx(p.x), y: wy(p.y) };
      const before = i > 0 && onWall(pts[i - 1]!);
      const after = i < pts.length - 1 && onWall(pts[i + 1]!);
      if (!onWall(p)) out.push(at);
      else if (before && after) out.push({ x: at.x, y: top });
      else if (after) out.push(at, { x: at.x, y: top });
      else if (before) out.push({ x: at.x, y: top }, at);
      else out.push(at);
    });
    return out;
  }

  /** Заряд на исходе: край дрожит на один-два пикселя, и чем ближе к нулю, тем чаще */
  private tremble(charge: number): void {
    const k = this.cssPx() * (0.7 + (1 - charge / balance.lamp.lowFrom) * 1.5);
    const [cx, cy] = [this.tip.x, this.tip.y];
    this.outline = this.outline.map((p, i) => {
      if (i === 0) return p;
      const d = Math.hypot(p.x - cx, p.y - cy) || 1;
      const w = Math.sin(this.shake * 3.1 + i * 1.7) * k;
      return {
        x: p.x + ((p.x - cx) / d) * w - ((p.y - cy) / d) * w * 0.6,
        y: p.y + ((p.y - cy) / d) * w + ((p.x - cx) / d) * w * 0.6,
      };
    });
  }

  private draw(): void {
    const { shape, rim, halo, outline } = this;
    shape.clear();
    rim.clear();
    halo.clear();
    if (outline.length < 3) {
      // пустой трафарет показал бы весь зал: оставляем точку далеко за кадром
      shape.fillStyle(0xffffff).fillRect(-1e5, -1e5, 1, 1);
      return;
    }
    shape.fillStyle(0xffffff).fillPoints(outline as Phaser.Math.Vector2[], true);
    const px = this.cssPx();
    const color = RIM[this.rimColor];
    const hot =
      this.rimColor === 'calm' ? 0 : 0.5 + 0.5 * Math.sin(this.pulse * (this.rimColor === 'danger' ? 11 : 6));
    const alarm = this.calm && hot ? 0.6 : hot;
    for (const [w, a] of [
      [13, 0.05],
      [7.5, 0.09],
    ] as const)
      halo
        .lineStyle(px * (w + alarm * 6), color, a * (1 + alarm * 2.4))
        .strokePoints(outline as Phaser.Math.Vector2[], true, true);
    rim
      .lineStyle(px * (2 + (this.rimColor === 'calm' ? 0 : 1 + alarm)), color, 1)
      .strokePoints(outline as Phaser.Math.Vector2[], true, true);
  }

  /** Лежит ли точка мира в нарисованном луче: для эффектов, не для правил */
  covers(p: Spot): boolean {
    let inside = false;
    const o = this.outline;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
      const [a, b] = [o[i]!, o[j]!];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  get reach(): number {
    return balance.beam.rangeCells * UNIT;
  }

  destroy(): void {
    for (const r of [...this.refs, this.on, this.rim, this.halo]) r.destroy();
  }
}
