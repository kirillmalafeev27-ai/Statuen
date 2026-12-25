import Phaser from 'phaser';
import { ensureSoft } from '../art/soft';
import type { Art, HallArt } from '../art/Workshop';
import { keys } from '../art/manifest';
import { CUT, type HallPlan } from '../art/recipes/hall';
import { silence, type Sound } from '../audio/types';
import { balance } from '../config/balance';
import type { LevelConfig } from '../config/levels';
import type { GameEvent } from '../core/events';
import { ptOf, type Cell, type Hall, type Pt } from '../core/hall';
import { readTap, startsAim, type TapField, type TapMeaning } from '../core/intent';
import { chargeOf } from '../core/lamp';
import { mulberry32 } from '../core/rng';
import type { GameState } from '../core/state';
import type { MenuShow } from '../game/MenuShow';
import type { Round } from '../game/Round';
import { Animator, ease } from '../render/anim';
import { Atmosphere } from '../render/Atmosphere';
import { BeamView } from '../render/BeamView';
import { HeroView } from '../render/HeroView';
import { HintsView } from '../render/HintsView';
import { Juice } from '../render/juice';
import { depth } from '../render/layers';
import { orient, type Orientation } from '../render/orientation';
import { Particles } from '../render/Particles';
import { ART, FEET, K, UNIT, wx, wy, type Spot } from '../render/space';
import { StatueView } from '../render/StatueView';
import { Words } from '../render/Words';
import { WorldView } from '../render/WorldView';

/** Прямоугольник в CSS-пикселях внутри канвы */
export interface CssRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Viewport {
  /** размеры канвы, CSS px */
  w: number;
  h: number;
  dpr: number;
  /** куда вписать зал */
  field: CssRect;
  landscape: boolean;
  /** задняя стена сжата: экран невысокий */
  low: boolean;
  /** заставка: зал крупно, на весь экран */
  menu: boolean;
}

export interface SceneLook {
  /** «меньше движения» */
  calm: boolean;
  low: boolean;
  hints: boolean;
}

export const wallCells = (low: boolean): number => (low ? balance.view.wallCellsLow : balance.view.wallCells);

/** Размер зала со стенами, клеток */
export function worldSize(o: Orientation, low: boolean): { w: number; h: number; left: number; top: number } {
  const v = balance.view;
  const right = o.landscape ? v.doorCells : v.sideCells;
  const top = wallCells(low) + CUT / ART;
  return { w: v.sideCells + o.cols + right, h: top + o.rows + v.frontCells, left: v.sideCells, top };
}

/** Клетка, CSS px: зал помещается в отведённое место целиком, а в заставке — заполняет экран */
export function cellSizeFor(view: Viewport, o: Orientation): number {
  const { minCellPx, maxCellPx, menuCells } = balance.view;
  if (view.menu) return Math.min(maxCellPx * 1.4, Math.max(view.w / menuCells.wide, view.h / menuCells.high));
  const s = worldSize(o, view.low);
  return Math.max(minCellPx, Math.min(maxCellPx, view.field.w / s.w, view.field.h / s.h));
}

/** Чертёж зала для мастерской */
export function planOf(config: LevelConfig, hall: Hall, o: Orientation, low: boolean): HallPlan {
  const v = balance.view;
  const e = o.at(ptOf(hall.exit));
  return {
    hall: config.hall,
    cols: o.cols,
    rows: o.rows,
    wall: Math.round(wallCells(low) * ART),
    side: v.sideCells * ART,
    front: v.frontCells * ART,
    door: o.landscape ? { wall: 'right', at: e.y } : { wall: 'top', at: e.x },
    doorDepth: v.doorCells * ART,
    seed: hall.seed,
  };
}

/** Что игрок сделал на поле; направления и углы — уже в координатах зала */
export type FieldAct =
  | { kind: 'self' }
  | { kind: 'step'; dir: 0 | 1 | 2 | 3 }
  | { kind: 'lock'; id: number }
  | { kind: 'aim'; angle: number };

/**
 * Единственная игровая сцена: раунд и живая заставка меню. Она читает состояние раунда и отвечает на
 * события; сама состояние не меняет.
 */
export class GameScene extends Phaser.Scene {
  private art!: Art;
  private hallArt!: HallArt;
  sound_: Sound = silence;
  look: SceneLook = { calm: false, low: false, hints: true };
  private view!: Viewport;
  o: Orientation = orient(false);
  private readonly anim = new Animator();
  private world?: WorldView;
  private beam!: BeamView;
  private hero!: HeroView;
  private statues: StatueView[] = [];
  private hints!: HintsView;
  private particles!: Particles;
  private words!: Words;
  private atmosphere!: Atmosphere;
  private juice!: Juice;
  private round: Round | null = null;
  private show: MenuShow | null = null;
  private off: (() => void) | null = null;
  private quake = 0;
  private quakeT = 0;
  private darkT = 0;
  private focus = { x: 0, y: 0, k: 0 };
  /** где на экране кончается название в меню, CSS px */
  private roof = 0;
  /** финал: панели ушли, и зал выезжает на середину экрана, 0 … 1 */
  private centered = 0;
  /** сколько длится финал по часам картинки, мс */
  private finaleT = 0;
  private dragging = false;
  frozen = false;
  /** где на канве лежат места ключей и находки в плашке */
  anchors: { key: (i: number) => CssRect | null; lost: () => CssRect | null } = {
    key: () => null,
    lost: () => null,
  };
  onAct: (act: FieldAct) => void = () => undefined;
  onFrame: (deltaMs: number) => void = () => undefined;
  buzz: () => void = () => undefined;

  constructor() {
    super('game');
  }

  create(): void {
    ensureSoft(this.textures);
  }

  install(art: Art, hall: HallArt): void {
    this.art = art;
    this.hallArt = hall;
  }

  // ─────────────────────────── сборка ───────────────────────────

  tearDown(): void {
    this.off?.();
    this.off = null;
    this.round = null;
    this.show = null;
    this.anim.clear();
    if (!this.world) return;
    this.particles.clear();
    this.words.clear();
    this.hints.destroy();
    this.hero.destroy();
    this.statues.forEach((s) => s.destroy());
    this.beam.destroy();
    this.atmosphere.destroy();
    this.world.destroy();
    this.world = undefined;
    this.children.removeAll(true);
    this.focus.k = 0;
    this.centered = 0;
    this.quake = 0;
    this.darkT = 0;
    this.dragging = false;
  }

  private build(round: Round): void {
    const { state } = round;
    const { art, hallArt, o, anim } = this;
    const { low, hints } = this.look;
    this.world = new WorldView(this, art, hallArt, anim, state.hall, o);
    this.beam = new BeamView(this, o, hallArt.plan.wall * K, state, () => UNIT / this.cellPx);
    const rng = mulberry32(state.hall.seed ^ 91);
    this.statues = state.statues.map((st) => new StatueView(this, art, o, st, state.hero.cell, rng));
    this.hero = new HeroView(this, art, o.at(ptOf(state.hero.cell)));
    this.hints = new HintsView(this, art, anim, o);
    this.hints.level = hints ? state.config.hints : 'none';
    this.hints.hidden = this.show !== null;
    this.particles = new Particles(this, art, mulberry32(state.hall.seed ^ 77));
    this.words = new Words(this, art, anim);
    this.atmosphere = new Atmosphere(this, hallArt, mulberry32(5), !low);
    this.juice = new Juice({
      world: this.world,
      beam: this.beam,
      hero: this.hero,
      statues: this.statues,
      particles: this.particles,
      words: this.words,
      atmosphere: this.atmosphere,
      anim,
      o,
      sound: this.proxy,
      pan: (x) => this.pan(x),
      shake: (px) => this.shake(px),
      hudKey: (i) => this.anchorAt(this.anchors.key(i)),
      hudLost: () => this.anchorAt(this.anchors.lost()),
      dark: (ms) => {
        this.darkT = ms;
      },
      buzz: () => this.buzz(),
      refuse: (from, dir, far) => this.hints.refuse(from, dir, far),
    });
    this.applyLook(this.look);
    this.place();
    this.refresh(state);
    this.hero.update(0, this.beam.angle);
  }

  /** звук подменяется после первого жеста — виду об этом знать незачем */
  private readonly proxy: Sound = {
    play: (n, o) => this.sound_.play(n, o),
    stone: (p, n) => this.sound_.stone(p, n),
    scrape: (i, p, n, u) => this.sound_.scrape(i, p, n, u),
    lamp: (c) => this.sound_.lamp(c),
    tension: (on) => this.sound_.tension(on),
  };

  showMenu(show: MenuShow): void {
    this.tearDown();
    this.show = show;
    this.round = show.round;
    this.build(show.round);
    this.off = show.round.on((events, s) => this.onEvents(events, s));
  }

  /** Показать раунд в том состоянии, в каком он сейчас: и новый, и продолженный после поворота экрана */
  showRound(round: Round): void {
    this.tearDown();
    this.round = round;
    this.build(round);
    const { state } = round;
    state.keys.forEach((k, i) => k.taken && this.world!.takeKey(i)?.destroy());
    if (state.lostFound) this.world!.takeLost()?.destroy();
    if (state.keys.length && state.keys.every((k) => k.taken)) this.world!.openExit(true);
    this.off = round.on((events, s) => this.onEvents(events, s));
  }

  applyLook(look: SceneLook): void {
    this.look = look;
    if (!this.world) return;
    const { calm, low, hints } = look;
    for (const v of [
      this.world,
      this.beam,
      this.words,
      this.atmosphere,
      this.juice,
      this.hints,
      this.hero,
      ...this.statues,
    ])
      v.calm = calm;
    this.beam.low = low;
    this.particles.share = low ? 0.5 : 1;
    if (!this.round) return;
    this.hints.level = hints ? this.round.config.hints : 'none';
    this.refresh(this.round.state);
  }

  // ─────────────────────────── камера ───────────────────────────

  setViewport(view: Viewport): void {
    this.view = view;
    this.o = orient(view.landscape);
    if (this.world) this.place();
  }

  get cellPx(): number {
    return cellSizeFor(this.view, this.o);
  }

  private place(): void {
    const { w, h, dpr, field, low, menu } = this.view;
    const { o } = this;
    const cam = this.cameras.main;
    cam.setSize(w * dpr, h * dpr);
    const f = this.focus;
    const zoom = ((this.cellPx * dpr) / UNIT) * (1 + f.k);
    const size = worldSize(o, low);
    const mid = menu
      ? this.menuAim()
      : { x: (size.w / 2 - size.left) * UNIT, y: (size.h / 2 - size.top) * UNIT };
    const at = {
      x: mid.x + (f.x - mid.x) * Math.min(1, f.k * 3),
      y: mid.y + (f.y - mid.y) * Math.min(1, f.k * 3),
    };
    const c = menu ? 1 : this.centered;
    const box = {
      x: field.x * (1 - c),
      y: field.y * (1 - c),
      w: field.w + (w - field.w) * c,
      h: field.h + (h - field.h) * c,
    };
    let x = at.x + ((w / 2 - (box.x + box.w / 2)) * dpr) / zoom;
    let y = at.y + ((h / 2 - (box.y + box.h / 2)) * dpr) / zoom;
    const vw = (w * dpr) / zoom;
    const vh = (h * dpr) / zoom;
    this.atmosphere.fit(x - vw / 2, y - vh / 2, vw, vh);
    if (!menu && !f.k && !c) this.world?.hangPlaque(x + vw / 2);
    const half = { x: (box.w * dpr) / zoom / 2, y: (box.h * dpr) / zoom / 2 };
    this.words.bounds = {
      x0: at.x - half.x + 6,
      x1: at.x + half.x - 6,
      y0: at.y - half.y,
      y1: at.y + half.y,
    };
    if (this.quake > 0.05) {
      const k = (this.quake * dpr) / zoom;
      x += Math.sin(this.quakeT * 91) * k;
      y += Math.cos(this.quakeT * 117) * k;
    }
    cam.setZoom(zoom);
    cam.centerOn(x, y);
  }

  /** В заставке сторож стоит чуть ниже середины: сверху место для названия */
  private menuAim(): Spot {
    const { w, h } = this.view;
    const p = this.o.at(ptOf(this.round!.state.hero.cell));
    const { menuLift, menuLiftWide, menuCap, menuGapPx } = balance.view;
    const k = UNIT / this.cellPx;
    const y = wy(p.y);
    // на низком экране лента под названием садилась на фуражку: тогда сторож стоит ещё ниже
    const clear = y - menuCap * UNIT + (h / 2 - this.roof - menuGapPx) * k;
    return { x: wx(p.x), y: Math.min(y - (w > h ? menuLiftWide : menuLift) * h * k, clear) };
  }

  setRoof(px: number): void {
    if (px === this.roof) return;
    this.roof = px;
    if (this.world && this.view.menu) this.place();
  }

  private shake(px: number): void {
    if (!this.look.calm && !this.show) this.quake = Math.max(this.quake, px);
  }

  private pan(x: number): number {
    const c = (this.o.cols * UNIT) / 2;
    return Math.max(-0.9, Math.min(0.9, (x - c) / (this.o.cols * UNIT * 0.55)));
  }

  private toWorld(x: number, y: number): Spot {
    const { dpr } = this.view;
    const p = this.cameras.main.getWorldPoint(x * dpr, y * dpr);
    return { x: p.x, y: p.y };
  }
  private anchorAt(r: CssRect | null): Spot {
    return r ? this.toWorld(r.x + r.w / 2, r.y + r.h / 2) : { x: (this.o.cols * UNIT) / 2, y: -UNIT * 2 };
  }

  /** Точка мира → CSS px канвы */
  private toCss(p: Spot): Spot {
    const { dpr } = this.view;
    const cam = this.cameras.main;
    const v = cam.worldView;
    return { x: ((p.x - v.x) * cam.zoom) / dpr, y: ((p.y - v.y) * cam.zoom) / dpr };
  }

  /** Клетка на канве, CSS px: для пузырей обучения и тестов */
  cellRect(cell: Cell): CssRect {
    const p = this.o.at(ptOf(cell));
    const a = this.toCss({ x: p.x * UNIT, y: p.y * UNIT });
    const s = this.cellPx;
    return { x: a.x, y: a.y, w: s, h: s };
  }
  /** Освещена ли точка канвы (CSS px): по ней живут буквы названия */
  litAt(x: number, y: number): boolean {
    return !!this.world && this.beam.covers(this.toWorld(x, y));
  }
  heroRect(): CssRect {
    const f = this.hero.feet;
    const a = this.toCss({ x: f.x - UNIT * 0.4, y: f.y - UNIT * 1.4 });
    const s = this.cellPx;
    return { x: a.x, y: a.y, w: s * 0.8, h: s * 1.4 };
  }
  /** Где на экране статуя: глаза на панели повторяют её место */
  statueX(id: number): number {
    return this.toCss(this.statues[id]!.at).x;
  }

  // ─────────────────────────── касания ───────────────────────────

  /** Точка канвы (CSS px) → клетки экрана */
  private toCells(x: number, y: number): Pt {
    const p = this.toWorld(x, y);
    return { x: p.x / UNIT - 0.5, y: p.y / UNIT - 0.5 };
  }

  private field(state: GameState): TapField {
    return {
      hero: this.o.at(ptOf(state.hero.cell)),
      cols: this.o.cols,
      rows: this.o.rows,
      statues: state.statues.map((s) => ({ id: s.id, at: this.o.at(ptOf(s.cell)) })),
      cellPx: this.cellPx,
    };
  }

  private send(m: TapMeaning): void {
    if (m.kind === 'step') this.onAct({ kind: 'step', dir: this.o.undir(m.dir) });
    else if (m.kind === 'aim') this.onAct({ kind: 'aim', angle: this.o.unangle(m.angle) });
    else this.onAct(m);
  }

  pointerDown(x: number, y: number): void {
    if (!this.world || !this.round) return;
    if (this.show) return this.pointShow(x, y);
    const p = this.toCells(x, y);
    const f = this.field(this.round.state);
    this.dragging = startsAim(f, p);
    this.send(readTap(f, p));
  }
  pointerMove(x: number, y: number, pressed: boolean): void {
    if (!this.world || !this.round) return;
    if (this.show) return this.pointShow(x, y);
    if (!pressed || !this.dragging) return;
    const p = this.toCells(x, y);
    const h = this.o.at(ptOf(this.round.state.hero.cell));
    this.onAct({ kind: 'aim', angle: this.o.unangle(Math.atan2(p.y - h.y, p.x - h.x)) });
  }
  pointerUp(): void {
    this.dragging = false;
  }
  private pointShow(x: number, y: number): void {
    const p = this.toCells(x, y);
    const h = this.o.at(ptOf(this.show!.round.state.hero.cell));
    this.show!.point(this.o.unangle(Math.atan2(p.y - h.y, p.x - h.x)));
  }

  // ─────────────────────────── раунд ───────────────────────────

  private onEvents(events: readonly GameEvent[], state: GameState): void {
    if (!this.world) return;
    if (this.show) this.showEvents(events, state);
    else this.juice.handle(events, state);
    this.refresh(state);
  }

  /** В заставке статуи крадутся без слов и тряски */
  private showEvents(events: readonly GameEvent[], state: GameState): void {
    for (const e of events) {
      if (e.type !== 'STATUE_STEP') continue;
      const v = this.statues[e.id]!;
      v.step(e.to, e.steps, state.hero.cell);
      this.particles.puff(v.at.x, v.at.y + 10 * K, 0, 1.2);
      this.particles.chips(v.at.x, v.at.y + 10 * K, 4);
      this.sound_.stone(this.pan(v.at.x), 0.25);
    }
  }

  /** Привести картинку к состоянию: кто в луче, у кого какие глаза, где метки */
  private refresh(state: GameState): void {
    const dark = this.darkT > 0;
    state.statues.forEach((st, i) => {
      const v = this.statues[i]!;
      v.setLit(st.lit && !dark && state.status === 'play');
      v.setDanger(st.danger);
    });
    this.world!.syncLight(state, dark || state.status !== 'play');
    this.world!.syncFade(state, this.statues);
    this.hints.sync(state, this.statues);
  }

  /** Интро: луч пробегает по ключам и выходу (план 11.5.3). Сами часы раунда ещё стоят */
  intro(ms: number, done: () => void): void {
    const { round } = this;
    if (!round) return;
    const { hall, aim } = round.state;
    const goals = [...hall.keys.map((k) => k.cell), hall.exit];
    const to = (c: Cell): number => {
      const [a, b] = [ptOf(round.state.hero.cell), ptOf(c)];
      return Math.atan2(b.y - a.y, b.x - a.x);
    };
    const list = [round.state.angle, ...goals.map(to)];
    for (let i = 1; i < list.length; i++) {
      const d = list[i]! - list[i - 1]!;
      list[i] = list[i - 1]! + Math.atan2(Math.sin(d), Math.cos(d));
    }
    this.anim.run(
      ms,
      (u) => {
        const t = Math.min(0.9999, u) * (list.length - 1);
        const i = Math.floor(t);
        const k = ease.inOut(Math.min(1, (t - i) * 1.6));
        if (!round.running) round.act({ type: 'AIM_DIR', angle: list[i]! + (list[i + 1]! - list[i]!) * k });
      },
      {
        ease: ease.linear,
        key: 'intro',
        done: () => {
          if (aim.mode === 'lock') round.act({ type: 'AIM_LOCK', id: aim.id });
          done();
        },
      },
    );
  }
  skipIntro(): void {
    this.anim.cancel('intro');
  }

  los(): void {
    this.proxy.play('switch');
    this.juice.say('los', this.hero.head, { size: 1.15 });
    this.atmosphere.charge();
    this.world!.flare();
  }

  /** Финал победы: дверь захлопнулась, зал заливает утро, у одной статуи на голове фуражка сторожа */
  finaleWon(): void {
    const { anim } = this;
    this.finaleT = 0;
    const state = this.round!.state;
    const door = this.world!.doorAt;
    anim.after(balance.anim.heroStepMs, () => {
      this.beam.power = 0;
      this.hints.hidden = true;
      this.hints.sync(state, this.statues);
      this.proxy.play('door', { pan: this.pan(door.x) });
      this.proxy.play('birds', { delay: 0.35 });
      this.shake(3);
      const at = this.o.landscape
        ? { x: door.x - UNIT * 0.8, y: door.y + UNIT * 0.5 }
        : // у низкой стены он отходит на шаг: над головой должно читаться «Ausgang»
          { x: door.x, y: door.y + UNIT * (this.view.low ? 0.74 : 0.34) };
      this.hero.win(at);
      this.world!.morning();
      anim.run(balance.anim.morningMs * 1.6, (u) => this.atmosphere.morning(u));
      this.statues.forEach((s) => s.innocent());
      const wearer = this.statues[(state.hall.seed >>> 3) % this.statues.length]!;
      // сначала светлый кант, поверх него сама фуражка
      const rim = this.art.image(this, keys.hero('cap:front', 'rim'));
      const cap = this.art.image(this, keys.hero('cap:front', 'color'));
      const h = wearer.head;
      for (const g of [rim, cap])
        g.setPosition(h.x, h.y + 26 * K)
          .setDepth(wearer.body.depth + 0.01)
          .setRotation(0.12);
      this.particles.confetti(at.x, at.y - UNIT);
      this.juice.say(
        'geschafft',
        { x: (this.o.cols * UNIT) / 2, y: this.o.rows * UNIT * 0.42 },
        { size: 1.5, hold: 2.1 },
      );
      if (!this.look.calm) this.zoomTo(at, 0.05, 700);
    });
  }

  /** Финал поражения: сторож каменеет снизу вверх, вырастает табличка, статуи стоят как ни в чём не бывало */
  finaleLost(): void {
    const { anim } = this;
    this.finaleT = 0;
    const state = this.round!.state;
    this.hints.hidden = true;
    this.hints.sync(state, this.statues);
    this.proxy.play('petrify');
    this.shake(5);
    const wave = this.hero.petrify();
    const f = this.hero.feet;
    this.beam.spot = { x: f.x, y: f.y - 8 * K, r: 0.01 };
    anim.run(balance.anim.petrifyMs, wave, { ease: ease.linear });
    anim.run(520, (u) => (this.beam.spot!.r = UNIT * (0.2 + 1.55 * u)), { delay: 60 });
    this.statues.forEach((s) => s.innocent(false));
    // табличка всегда поверх колонн: шутка должна читаться и на снимке
    const plate = this.art.image(this, keys.plate, f.x, f.y + 26 * K).setDepth(depth.words - 1);
    const k = plate.scale;
    plate.setScale(0.001);
    anim.run(360, (u) => plate.setScale(k * u, k * u), {
      delay: balance.anim.petrifyMs - 60,
      ease: ease.outBack,
    });
    this.juice.say('versteinert', { x: f.x, y: f.y - UNIT * 1.6 }, { size: 1.15, hold: 2.1 });
    if (!this.look.calm) this.zoomTo({ x: f.x, y: f.y - UNIT * 0.4 }, 0.12, 900);
  }

  /** Камера в финале: зал выезжает на середину и чуть приближается к `at` */
  private zoomTo(at: Spot, k: number, ms: number): void {
    this.focus = { ...at, k: 0 };
    this.anim.run(
      ms,
      (u) => {
        this.focus.k = k * u;
        this.centered = u;
        this.place();
      },
      { ease: ease.inOut },
    );
  }

  /**
   * Снимок на память: кусок кадра вокруг сторожа. Берётся с канвы после отрисовки; если кадров нет
   * (вкладка скрыта), вернёт null.
   */
  snapshot(aspect: number): Promise<HTMLImageElement | null> {
    this.catchUp();
    return new Promise((done) => {
      const late = setTimeout(() => done(null), 700);
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        // место на экране — по только что нарисованному кадру: камера в финале едет
        const { w, h, dpr } = this.view;
        const at = this.heroRect();
        const width = Math.min(w, h * aspect, this.cellPx * 5.4);
        const height = width / aspect;
        // в широком зале дверь справа: в кадре нужнее зал, чем темнота за стеной
        const aside = this.o.landscape && this.round?.state.status === 'won' ? 0.65 : 0.5;
        const x = Math.min(w - width, Math.max(0, at.x + at.w / 2 - width * aside));
        const y = Math.min(h - height, Math.max(0, at.y + at.h * 0.6 - height * 0.56));
        this.renderer.snapshotArea(
          Math.round(x * dpr),
          Math.round(y * dpr),
          Math.round(width * dpr),
          Math.round(height * dpr),
          (image) => {
            clearTimeout(late);
            done(image instanceof HTMLImageElement ? image : null);
          },
          'image/jpeg',
          0.92,
        );
        this.words.setVisible(false);
        this.redraw();
        this.words.setVisible(true);
        this.redraw();
      });
    });
  }
  /** Финал пропустили касанием или телефон не успевал рисовать: доигрываем до кадра, который снимаем */
  private catchUp(): void {
    if (!this.world || !this.round?.over) return;
    const { photoWonMs, photoLostMs } = balance.anim;
    const due = this.round.state.status === 'won' ? photoWonMs : photoLostMs;
    while (this.finaleT < due) this.animate(0.04, this.round.state);
  }
  private redraw(): void {
    const { renderer } = this;
    renderer.preRender();
    this.game.scene.render(renderer);
    renderer.postRender();
  }
  picture(): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) =>
      this.renderer.snapshot((image) =>
        image instanceof HTMLImageElement ? resolve(image) : reject(new Error('Снимок не удался')),
      ),
    );
  }

  // ─────────────────────────── кадр ───────────────────────────

  override update(_time: number, delta: number): void {
    this.onFrame(delta);
    if (!this.world || !this.round || this.frozen) return;
    const { round } = this;
    const dt = Math.min(delta, balance.maxFrameMs) / 1000;
    if (!round.state.paused) this.show?.update(dt);
    round.advance();
    if (!round.state.paused) this.animate(dt, round.state);
  }

  /** Картинка проживает `dt` секунд; правила идут по своим часам */
  private animate(dt: number, state: GameState): void {
    this.anim.update(dt * 1000);
    this.finaleT += dt * 1000;
    if (!this.world) return;
    if (this.quake > 0) {
      this.quake = Math.max(0, this.quake - dt * (this.quake * 7 + 1));
      this.quakeT += dt;
      this.place();
    }
    if (this.darkT > 0) {
      this.darkT = Math.max(0, this.darkT - dt * 1000);
      this.beam.power = this.darkT > 0 ? 0 : 1;
      if (this.darkT === 0) this.refresh(state);
    }
    this.hero.update(dt, this.beam.angle);
    this.beam.update(state, this.hero.pos, dt);
    this.world.update(dt, state, this.beam);
    for (const s of this.statues) s.update(dt, this.beam.tip);
    this.hints.update(dt, this.statues, this.beam);
    this.atmosphere.update(dt, this.beam, this.hero.lampAt, chargeOf(state));
    this.particles.update(dt);
    const { round } = this;
    if (!this.show && round) {
      this.juice.update(dt, state, round.running && !round.over && !round.held);
      this.proxy.lamp(round.running && !round.over ? chargeOf(state) : null);
    }
  }

  /** Для тестов: что сейчас нарисовано */
  get drawn(): { statues: { id: number; cell: Cell; lit: boolean; pose: string }[]; words: number } {
    return {
      statues: this.statues.map((s) => ({ id: s.state.id, cell: s.cell, lit: s.lit, pose: s.pose })),
      words: this.words?.count ?? 0,
    };
  }
  statueBox(id: number): CssRect {
    const s = this.statues[id]!;
    const a = this.toCss({ x: s.at.x - UNIT * 0.5, y: s.at.y + FEET * K - UNIT * 1.6 });
    return { x: a.x, y: a.y, w: this.cellPx, h: this.cellPx * 1.7 };
  }
}
