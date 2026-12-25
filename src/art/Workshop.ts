import type Phaser from 'phaser';
import { balance } from '../config/balance';
import type { HallId } from '../config/levels';
import { litPaint, nightPaint } from '../config/palette';
import type { SfxLang } from '../i18n/sfx.de';
import { ART, UNIT } from '../render/space';
import {
  baseRecipes,
  hallRecipes,
  keys,
  SFX,
  WORD_SIZE,
  wordCanvas,
  type EyeMap,
  type Recipe,
} from './manifest';
import { drawHall, hallBounds, type HallBounds, type HallPlan, type WindowPlace } from './recipes/hall';
import { drawMuseumPlan, PLAN_CELLS } from './recipes/museumPlan';

interface ArtFrame {
  texture: string;
  frame: string;
  /** точка привязки внутри рамки, доли */
  ox: number;
  oy: number;
  /** единиц мира в пикселе текстуры */
  scale: number;
}

const drawn = new Map<string, CanvasImageSource>();

/**
 * Заменить процедурную картинку рисованной (план 7.3.3): имя — из `manifest.ts` или `hall:night` и
 * `hall:lit`. Вызывать до запекания; картинка встаёт в ту же рамку, сцены менять не нужно.
 */
export function override(name: string, image: CanvasImageSource): void {
  drawn.set(name, image);
}

/** Готовые картинки по именам */
export class Art {
  readonly frames = new Map<string, ArtFrame>();
  readonly eyes: EyeMap = new Map();

  has(name: string): boolean {
    return this.frames.has(name);
  }
  private get(name: string): ArtFrame {
    const f = this.frames.get(name);
    if (!f) throw new Error(`Нет картинки «${name}»`);
    return f;
  }
  image(scene: Phaser.Scene, name: string, x = 0, y = 0): Phaser.GameObjects.Image {
    const f = this.get(name);
    return scene.add.image(x, y, f.texture, f.frame).setOrigin(f.ox, f.oy).setScale(f.scale);
  }
  /** Сменить картинку мгновенно, не трогая места и масштаба */
  swap(image: Phaser.GameObjects.Image, name: string): void {
    const f = this.get(name);
    image.setTexture(f.texture, f.frame).setOrigin(f.ox, f.oy);
  }
  scaleOf(name: string): number {
    return this.get(name).scale;
  }
}

export interface ArtNeed {
  /** пикселей текстуры на клетку */
  ppc: number;
  plan: HallPlan;
  words: SfxLang;
}

/** Зал, готовый к показу */
export interface HallArt {
  plan: HallPlan;
  bounds: HallBounds;
  windows: WindowPlace[];
  night: string;
  lit: string;
  /** единиц мира в пикселе */
  scale: number;
}

const PAGE = 2048;
const PAD = 2;

/** Отдать кадр браузеру. У вложенных `setTimeout` каждая пауза не короче 4 мс, а пауз при запуске десятки */
const breathe = (): Promise<void> =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });

/**
 * Мастерская: рисует весь арт на Canvas 2D и складывает мелкие картинки в атлас. Перерисовывает только
 * то, что изменилось: чёткость — всё, зал — мебель и две большие картинки, язык — слова.
 */
export class Workshop {
  readonly art = new Art();
  hall!: HallArt;
  /** пикселей на клетку в испечённом арте */
  density = 0;
  /** сколько заняло последнее запекание, мс */
  spentMs = 0;
  private serial = 0;
  private readonly pages: Record<'base' | 'hall' | 'words', string[]> = { base: [], hall: [], words: [] };
  private made: { hall?: HallId; low?: boolean; words?: SfxLang; plan?: string } = {};

  constructor(private readonly textures: Phaser.Textures.TextureManager) {}

  /** Нужна ли заметная перепечка: сменилась чёткость */
  isStale(ppc: number): boolean {
    const r = ppc / Math.max(1, this.density);
    return !this.density || r > balance.view.rebakeRatio || r < 1 / (balance.view.rebakeRatio * 1.6);
  }

  /** Сменится ли при таком запросе хоть одна картинка: тогда сцену придётся собрать заново */
  needs(need: ArtNeed): boolean {
    const { made } = this;
    return this.isStale(need.ppc) || made.words !== need.words || made.plan !== JSON.stringify(need.plan);
  }

  async prepare(need: ArtNeed, onProgress: (u: number) => void = () => undefined): Promise<void> {
    const t0 = performance.now();
    await Promise.all(['400', '700', '900'].map((w) => document.fonts.load(`${w} 40px Rubik`, 'Aя')));
    if (this.isStale(need.ppc)) {
      this.density = Math.round(need.ppc);
      this.made = {};
      this.drop('base');
      const list = baseRecipes(this.art.eyes);
      await this.pack('base', list, (u) => onProgress(u * 0.62));
    }
    if (!this.textures.exists(PLAN_KEY)) this.bakePlan();
    if (this.made.words !== need.words) {
      this.drop('words');
      this.made.words = need.words;
      this.bakeWords(need.words);
      await breathe();
    }
    onProgress(0.68);
    const low = need.plan.wall < 100;
    if (this.made.hall !== need.plan.hall || this.made.low !== low) {
      this.drop('hall');
      Object.assign(this.made, { hall: need.plan.hall, low });
      await this.pack('hall', hallRecipes(need.plan), (u) => onProgress(0.68 + u * 0.1));
    }
    const id = JSON.stringify(need.plan);
    if (this.made.plan !== id) {
      this.made.plan = id;
      await this.bakeHall(need.plan, (u) => onProgress(0.78 + u * 0.22));
    }
    onProgress(1);
    this.spentMs = performance.now() - t0;
  }

  /** Полочный упаковщик: картинки по убыванию роста, полка за полкой */
  private async pack(
    group: 'base' | 'hall',
    recipes: Recipe[],
    onProgress: (u: number) => void,
  ): Promise<void> {
    const k = this.density / ART;
    const list = recipes
      .map((r) => ({ ...r, w: Math.ceil(r.box[2] * k), h: Math.ceil(r.box[3] * k) }))
      .sort((a, b) => b.h - a.h || b.w - a.w);
    type Placed = (typeof list)[number] & { page: number; x: number; y: number };
    const placed: Placed[] = [];
    const used: number[] = [0];
    let [page, x, y, shelf] = [0, 0, 0, 0];
    for (const r of list) {
      if (x + r.w + PAD > PAGE) [x, y, shelf] = [0, y + shelf, 0];
      if (y + r.h + PAD > PAGE) {
        [page, x, y, shelf] = [page + 1, 0, 0, 0];
        used.push(0);
      }
      placed.push({ ...r, page, x, y });
      x += r.w + PAD;
      shelf = Math.max(shelf, r.h + PAD);
      used[page] = Math.max(used[page]!, y + r.h + PAD);
    }
    const sheets = used.map((h) => {
      const canvas = document.createElement('canvas');
      canvas.width = PAGE;
      canvas.height = h;
      return { canvas, ctx: canvas.getContext('2d')! };
    });
    let last = performance.now();
    for (const [i, r] of placed.entries()) {
      const { ctx } = sheets[r.page]!;
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      ctx.translate(r.x - r.box[0] * k, r.y - r.box[1] * k);
      ctx.scale(k, k);
      r.draw(ctx);
      const own = drawn.get(r.name);
      if (own) {
        // рецепт уже сообщил, где у статуи глаза; его рисунок уступает место
        ctx.clearRect(...r.box);
        ctx.drawImage(own, ...r.box);
      }
      ctx.restore();
      if (performance.now() - last > 14) {
        onProgress(i / placed.length);
        await breathe();
        last = performance.now();
      }
    }
    const names = sheets.map(({ canvas }) => this.publish(group, canvas));
    for (const r of placed) {
      const texture = names[r.page]!;
      this.textures.get(texture).add(r.name, 0, r.x, r.y, r.w, r.h);
      this.art.frames.set(r.name, {
        texture,
        frame: r.name,
        ox: -r.box[0] / r.box[2],
        oy: -r.box[1] / r.box[3],
        scale: UNIT / this.density,
      });
    }
    onProgress(1);
  }

  private publish(group: 'base' | 'hall' | 'words', canvas: HTMLCanvasElement): string {
    const name = `art:${group}:${this.serial++}`;
    this.textures.addCanvas(name, canvas);
    this.pages[group].push(name);
    return name;
  }

  private drop(group: 'base' | 'hall' | 'words'): void {
    for (const name of this.pages[group].splice(0))
      if (this.textures.exists(name)) this.textures.remove(name);
    for (const [name, f] of this.art.frames)
      if (!this.textures.exists(f.texture)) this.art.frames.delete(name);
  }

  private bakeWords(lang: SfxLang): void {
    const px = Math.min(64, Math.max(30, (this.density / ART) * WORD_SIZE * 0.62));
    for (const word of SFX) {
      const canvas = wordCanvas(word, lang, px);
      const texture = this.publish('words', canvas);
      this.art.frames.set(keys.word(word), {
        texture,
        frame: '__BASE',
        ox: 0.5,
        oy: 0.5,
        scale: ((WORD_SIZE / px) * UNIT) / ART,
      });
    }
  }

  private async bakeHall(plan: HallPlan, onProgress: (u: number) => void): Promise<void> {
    const bounds = hallBounds(plan);
    const k = this.density / ART;
    let windows: WindowPlace[] = [];
    const names = ['hall:night', 'hall:lit'] as const;
    for (const [i, name] of names.entries()) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(bounds.w * k);
      canvas.height = Math.ceil(bounds.h * k);
      const ctx = canvas.getContext('2d')!;
      ctx.scale(k, k);
      ctx.translate(-bounds.x, -bounds.y);
      windows = drawHall(ctx, i ? litPaint(plan.hall) : nightPaint(plan.hall), plan);
      const own = drawn.get(name);
      if (own) ctx.drawImage(own, bounds.x, bounds.y, bounds.w, bounds.h);
      if (this.textures.exists(name)) this.textures.remove(name);
      this.textures.addCanvas(name, canvas);
      onProgress((i + 1) / 2);
      await breathe();
    }
    this.hall = { plan, bounds, windows, night: names[0], lit: names[1], scale: UNIT / this.density };
  }

  private bakePlan(): void {
    const canvas = document.createElement('canvas');
    const px = 40;
    canvas.width = PLAN_CELLS.w * px;
    canvas.height = PLAN_CELLS.h * px;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(px / ART, px / ART);
    drawMuseumPlan(ctx);
    this.textures.addCanvas(PLAN_KEY, canvas);
  }

  destroy(): void {
    for (const g of ['base', 'hall', 'words'] as const) this.drop(g);
    for (const name of ['hall:night', 'hall:lit', PLAN_KEY])
      if (this.textures.exists(name)) this.textures.remove(name);
  }
}

export const PLAN_KEY = 'page:plan';
