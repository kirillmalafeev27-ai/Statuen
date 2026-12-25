import type Phaser from 'phaser';
import { Art } from '../art/Workshop';
import { keys, type HeroPart } from '../art/manifest';
import type { HeadView, HeroMood } from '../art/recipes/hero';
import { balance } from '../config/balance';
import { hex, palette } from '../config/palette';
import type { Pt } from '../core/hall';
import { ease } from './anim';
import { byBase } from './layers';
import { K, wx, wy, type Spot } from './space';

/** Деталь: светлый кант внизу, сама деталь сверху */
interface Part {
  rim: Phaser.GameObjects.Image;
  color: Phaser.GameObjects.Image;
}

/** ноги героя ниже середины клетки, единицы рецепта */
const FOOT = 20;
const SCALE = 1;

/**
 * Ночной сторож из деталей на шарнирах. Рука всегда смотрит по лучу, ноги — по шагу: игра держится на
 * том, что это разные стороны. Шарф — цепочка точек, которая догоняет шею.
 */
export class HeroView {
  readonly root: Phaser.GameObjects.Container;
  private readonly parts: Record<'legL' | 'legR' | 'arm' | 'body' | 'head' | 'cap' | 'knot' | 'lamp', Part>;
  private readonly tail: Phaser.GameObjects.Graphics;
  private readonly chain: { x: number; y: number; px: number; py: number }[] = [];
  /** место на экране в клетках, с учётом шага */
  pos: Pt;
  private from: Pt;
  private to: Pt;
  private stepT = 1;
  private view: HeadView = 'side';
  private side: 1 | -1 = 1;
  private mood: HeroMood = 'calm';
  private t = 0;
  private blinkIn = 2.5;
  private blinkT = 0;
  private press = 0;
  private hopT = 1;
  private legs = 1;
  private capY = 0;
  private capV = 0;
  /** насколько втянута голова: красные глаза рядом */
  private duck = 0;
  /** вытирает лоб: 1 … 0 */
  private wipe = 0;
  /** качает головой «туда нельзя»: 1 … 0 */
  private nope = 0;
  scared = false;
  weak = false;
  calm = false;
  private whole: Phaser.GameObjects.Image[] = [];
  lampAt: Spot = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: Art,
    at: Pt,
  ) {
    this.pos = this.from = this.to = { ...at };
    this.root = scene.add.container(0, 0);
    const part = (p: HeroPart): Part => ({
      rim: art.image(scene, keys.hero(p, 'rim')),
      color: art.image(scene, keys.hero(p, 'color')),
    });
    this.parts = {
      legL: part('leg'),
      legR: part('leg'),
      arm: part('arm'),
      body: part('body'),
      head: part('head:side:calm'),
      cap: part('cap:side'),
      knot: part('knot'),
      lamp: part('lamp'),
    };
    this.tail = scene.add.graphics();
    for (let i = 0; i < 6; i++) this.chain.push({ x: 0, y: 0, px: 0, py: 0 });
    this.arrange();
    this.pose(0);
    for (const c of this.chain) Object.assign(c, { ...this.neck, px: this.neck.x, py: this.neck.y });
  }

  /** Порядок деталей: рука с фонарём за спиной, когда сторож светит вглубь зала */
  private arrange(): void {
    const p = this.parts;
    const order =
      this.view === 'back'
        ? [p.legL, p.legR, p.lamp, p.arm, p.body, p.head, p.cap, p.knot]
        : [p.legL, p.legR, p.arm, p.body, p.head, p.cap, p.knot, p.lamp];
    this.root.removeAll();
    this.root.add([...order.map((x) => x.rim), ...order.map((x) => x.color)]);
    // хвост шарфа — под рукой с фонарём, но поверх пальто
    this.root.addAt(this.tail, this.root.length - (this.view === 'back' ? 0 : 1));
    // рука у лба — перед лицом
    if (this.wipe > 0 && this.view !== 'back') this.root.bringToTop(p.arm.color);
  }

  get feet(): Spot {
    return { x: wx(this.pos.x), y: wy(this.pos.y) + FOOT * K };
  }
  private get neck(): Spot {
    return { x: this.root.x - this.side * 6 * K, y: this.root.y - 66 * K };
  }
  get head(): Spot {
    return { x: this.root.x, y: this.root.y - 92 * K };
  }
  get stepping(): boolean {
    return this.stepT < 1;
  }

  stepTo(at: Pt): void {
    this.from = { ...this.pos };
    this.to = { ...at };
    this.stepT = 0;
    this.legs = -this.legs;
  }
  /** Верный ответ: рычаг жучка нажат */
  squeeze(): void {
    this.press = 1;
  }
  /** Фонарь мигнул: подпрыгнул, фуражка подлетела */
  jump(): void {
    if (this.calm) return;
    this.hopT = 0;
    this.capV = 190;
  }
  flinch(): void {
    this.duck = Math.max(this.duck, 1);
    this.blinkT = 0;
  }
  /** Пронесло: свободная рука вытирает лоб */
  relief(): void {
    this.wipe = 1;
    this.arrange();
  }
  /** Туда нельзя */
  shakeHead(): void {
    if (!this.calm) this.nope = 1;
  }

  update(dt: number, angle: number): void {
    this.t += dt;
    if (this.stepT < 1) this.stepT = Math.min(1, this.stepT + (dt * 1000) / balance.anim.heroStepMs);
    const u = ease.inOut(this.stepT);
    this.pos = {
      x: this.from.x + (this.to.x - this.from.x) * u,
      y: this.from.y + (this.to.y - this.from.y) * u,
    };
    this.press = Math.max(0, this.press - dt / 0.22);
    this.nope = Math.max(0, this.nope - (dt * 1000) / balance.anim.denyMs);
    if (this.wipe > 0) {
      this.wipe = Math.max(0, this.wipe - (dt * 1000) / balance.anim.reliefMs);
      if (this.wipe === 0) this.arrange();
    }
    if (this.hopT < 1) this.hopT = Math.min(1, this.hopT + dt / 0.34);
    this.duck += ((this.scared ? 1 : 0) - this.duck) * Math.min(1, dt * 9);
    if (this.capY > 0 || this.capV > 0) {
      this.capV -= 900 * dt;
      this.capY = Math.max(0, this.capY + this.capV * dt);
      if (this.capY === 0) this.capV = 0;
    }
    if (this.blinkT > 0) this.blinkT -= dt;
    else if ((this.blinkIn -= dt) <= 0) {
      this.blinkIn = 1.8 + (Math.sin(this.t * 12.7) * 0.5 + 0.5) * 3.4;
      this.blinkT = 0.12;
    }
    this.face(angle);
    this.pose(angle);
    this.flutter(dt);
  }

  private face(angle: number): void {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    // небольшой запас, чтобы на границе голова не дёргалась
    const back = this.view === 'back' ? s < -0.62 : s < -0.74;
    const front = this.view === 'front' ? Math.abs(c) < 0.46 : Math.abs(c) < 0.32;
    const view: HeadView = back ? 'back' : front ? 'front' : 'side';
    if (Math.abs(c) > 0.08) this.side = c > 0 ? 1 : -1;
    const mood: HeroMood =
      view === 'back' ? 'calm' : this.duck > 0.5 ? 'scared' : this.blinkT > 0 ? 'blink' : 'calm';
    if (view === this.view && mood === this.mood) return;
    const turned = view !== this.view;
    this.view = view;
    this.mood = mood;
    const set = (p: Part, name: HeroPart): void => {
      this.art.swap(p.rim, keys.hero(name, 'rim'));
      this.art.swap(p.color, keys.hero(name, 'color'));
    };
    set(this.parts.head, `head:${view}:${mood}`);
    if (!turned) return;
    set(this.parts.cap, `cap:${view}`);
    set(this.parts.body, view === 'back' ? 'bodyBack' : 'body');
    set(this.parts.knot, view === 'back' ? 'knotBack' : 'knot');
    this.arrange();
  }

  private pose(angle: number): void {
    const { calm, side } = this;
    const step = this.stepT < 1 ? Math.sin(this.stepT * Math.PI) : 0;
    const hop = (calm ? 0 : step * 12) + (this.hopT < 1 ? Math.sin(this.hopT * Math.PI) * 24 : 0);
    const land =
      this.stepT > 0.72 && this.stepT < 1 ? Math.sin(((this.stepT - 0.72) / 0.28) * Math.PI) * 0.07 : 0;
    const breath = calm || step ? 0 : Math.sin(this.t * 2.3) * 0.011;
    const stretch = calm ? 0 : step * 0.05 - land;
    const f = this.feet;
    this.root.setPosition(f.x, f.y - hop * K).setDepth(byBase(f.y, 0.03));
    this.root.setScale(SCALE * (1 - stretch * 0.7 - breath), SCALE * (1 + stretch + breath));
    const shiver = this.weak && !calm ? Math.sin(this.t * 47) * 1.3 : 0;
    const put = (p: Part, x: number, y: number, rot = 0, sx = 1, sy = 1): void => {
      for (const g of [p.rim, p.color]) {
        const k = this.art.scaleOf(keys.hero('leg', 'rim'));
        g.setPosition(x * K, y * K)
          .setRotation(rot)
          .setScale(k * sx, k * sy);
      }
    };
    const { parts } = this;
    const swing = step * 0.62 * this.legs;
    // носки врозь; в профиль — оба по ходу
    const sideways = this.view === 'side';
    put(parts.legL, -10, -24, swing, sideways ? side : -1);
    put(parts.legR, 10, -24, -swing, sideways ? side : 1);
    const duck = this.duck * 5;
    put(parts.body, 0, -26, 0, side);
    // рука взлетает ко лбу, трёт его и опускается
    const up = ease.inOut(Math.min(1, Math.sin(this.wipe * Math.PI) * 1.7));
    const rub = calm ? 0 : Math.sin(this.t * 24) * 0.13 * up;
    const arm = (0.12 + step * 0.4) * (1 - up) - (2.68 + rub) * up;
    put(parts.arm, (-19 + up * 2) * side, -65 + duck * 0.3 - up * 2, arm * side, -side, 1 + up * 0.36);
    const no = Math.sin(this.nope * Math.PI * 4) * 4.2 * this.nope;
    put(parts.head, shiver * 0.5 + no, -72 + duck, 0, side);
    put(parts.cap, shiver * 0.6 + no, -72 + duck - this.capY * 0.12, this.capY * 0.004, side);
    put(parts.knot, 0, -72 + duck * 0.5, 0, side);
    // рука: плечо со стороны луча, рывок отдачи при нажатии рычага
    const back = this.view === 'back';
    const kick = this.press > 0 ? Math.sin(this.press * Math.PI) * 3.4 : 0;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const shoulder = { x: (back ? 21 : 13) * side - c * kick, y: -62 + duck * 0.4 - s * kick };
    const name = this.press > 0.35 ? 'lampPress' : 'lamp';
    this.art.swap(parts.lamp.rim, keys.hero(name, 'rim'));
    this.art.swap(parts.lamp.color, keys.hero(name, 'color'));
    const jitter = this.weak && !calm ? Math.sin(this.t * 61) * 0.07 : 0;
    put(parts.lamp, shoulder.x, shoulder.y, angle + jitter, 1, c < 0 ? -1 : 1);
    this.lampAt = {
      x: this.root.x + (shoulder.x + c * 55) * K * this.root.scaleX,
      y: this.root.y + (shoulder.y + s * 55) * K * this.root.scaleY,
    };
  }

  /** Хвост шарфа: цепочка с инерцией, провисает и отлетает при шаге */
  private flutter(dt: number): void {
    const links = this.chain;
    const n = this.neck;
    const h = Math.min(0.034, dt);
    const len = 8.2 * K;
    links[0]!.x = n.x;
    links[0]!.y = n.y;
    const wind = this.calm ? 0 : Math.sin(this.t * 2.1) * 60 + Math.sin(this.t * 3.7) * 34;
    for (let i = 1; i < links.length; i++) {
      const p = links[i]!;
      const vx = (p.x - p.px) * 0.9;
      const vy = (p.y - p.py) * 0.9;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + (-this.side * 210 + wind) * h * h * 9;
      p.y += vy + 620 * h * h * 9;
    }
    for (let k = 0; k < 4; k++)
      for (let i = 1; i < links.length; i++) {
        const [a, b] = [links[i - 1]!, links[i]!];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const d = Math.hypot(dx, dy) || 1;
        const pull = (d - len) / d;
        if (i === 1) {
          b.x -= dx * pull;
          b.y -= dy * pull;
        } else {
          a.x += dx * pull * 0.5;
          a.y += dy * pull * 0.5;
          b.x -= dx * pull * 0.5;
          b.y -= dy * pull * 0.5;
        }
      }
    this.drawTail();
  }

  private drawTail(): void {
    const g = this.tail.clear();
    const pts = this.chain.map((p) => ({
      x: (p.x - this.root.x) / this.root.scaleX,
      y: (p.y - this.root.y) / this.root.scaleY,
    }));
    const ribbon = (w0: number, w1: number): Phaser.Math.Vector2[] => {
      const left: Spot[] = [];
      const right: Spot[] = [];
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)]!;
        const b = pts[Math.min(pts.length - 1, i + 1)]!;
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const w = (w0 + ((w1 - w0) * i) / (pts.length - 1)) * K;
        const [nx, ny] = [(-(b.y - a.y) / d) * w, ((b.x - a.x) / d) * w];
        left.push({ x: p.x + nx, y: p.y + ny });
        right.push({ x: p.x - nx, y: p.y - ny });
      });
      return [...left, ...right.reverse()] as Phaser.Math.Vector2[];
    };
    const { hero } = palette;
    g.fillStyle(hex(hero.rim)).fillPoints(ribbon(7.4, 10.4), true);
    g.fillStyle(hex(hero.ink)).fillPoints(ribbon(5.6, 8.4), true);
    g.fillStyle(hex(hero.scarf)).fillPoints(ribbon(4, 6.6), true);
    // полоски на конце
    const [a, b] = [pts[pts.length - 2]!, pts[pts.length - 1]!];
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d];
    g.lineStyle(2.2 * K, hex(hero.scarfSide));
    for (const back of [3, 7]) {
      const [cx, cy] = [b.x - ux * back * K, b.y - uy * back * K];
      g.lineBetween(cx - uy * 6 * K, cy + ux * 6 * K, cx + uy * 6 * K, cy - ux * 6 * K);
    }
  }

  // ─────────────────────────── финалы ───────────────────────────

  private poser(name: HeroPart, coat: 'rim' | 'color' | 'stone'): Phaser.GameObjects.Image {
    const f = this.feet;
    const image = this.art.image(this.scene, keys.hero(name, coat), f.x, f.y).setDepth(byBase(f.y, 0.03));
    image.setFlipX(this.side < 0);
    this.whole.push(image);
    return image;
  }

  /** Каменеет снизу вверх: цвет уходит, остаётся только шарф */
  petrify(): (u: number) => void {
    this.root.setVisible(false);
    this.poser('whole:caught', 'rim');
    this.poser('whole:caught', 'stone');
    const color = this.poser('whole:caught', 'color');
    const { width, height } = color.frame;
    return (u) => color.setCrop(0, 0, width, height * (1 - u));
  }

  /** Захлопнул дверь спиной и вытирает лоб */
  win(at: Spot): Phaser.GameObjects.Image[] {
    this.root.setVisible(false);
    const list = [this.poser('whole:won', 'rim'), this.poser('whole:won', 'color')];
    for (const g of list) g.setPosition(at.x, at.y);
    return list;
  }

  setAlpha(a: number): void {
    this.root.setAlpha(a);
  }

  destroy(): void {
    this.root.destroy();
    for (const g of this.whole) g.destroy();
  }
}
