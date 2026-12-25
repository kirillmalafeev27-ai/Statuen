import Phaser from 'phaser';
import { Workshop, type ArtNeed } from '../art/Workshop';
import { balance } from '../config/balance';
import type { LevelConfig } from '../config/levels';
import { palette } from '../config/palette';
import type { Hall } from '../core/hall';
import type { SfxLang } from '../i18n/sfx.de';
import { orient } from '../render/orientation';
import { cellSizeFor, GameScene, planOf, type CssRect, type Viewport } from '../scenes/GameScene';
import { pixels } from '../ui/scale';

export interface StageSize {
  w: number;
  h: number;
  /** зал лежит на боку: сторож идёт слева направо */
  landscape: boolean;
  /** задняя стена сжата */
  low: boolean;
  /** куда встаёт зал в раунде */
  field: CssRect;
}

export interface BakeOptions {
  /** заставка меню, а не раунд */
  menu: boolean;
  low: boolean;
  words: SfxLang;
}

/**
 * Канва Phaser и мастерская картинок. Знает размеры и чёткость; что показывать и когда — решает App.
 * Касания слушает сама: Phaser помнит границы канвы и ошибается, когда страница сдвинулась.
 */
export class Stage {
  readonly shop: Workshop;
  private size!: StageSize;
  private menu = false;
  private readonly watchers: (() => void)[] = [];

  private constructor(
    readonly game: Phaser.Game,
    readonly scene: GameScene,
  ) {
    this.shop = new Workshop(game.textures);
  }

  static async create(parent: HTMLElement, size: StageSize, lowQuality: boolean): Promise<Stage> {
    const scene = new GameScene();
    const dpr = Stage.dprOf(lowQuality);
    const game = new Phaser.Game({
      type: Phaser.WEBGL,
      parent,
      width: Math.round(size.w * dpr),
      height: Math.round(size.h * dpr),
      scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
      backgroundColor: palette.page.base,
      banner: false,
      // фокус берут экраны игры, и только когда можно: иначе он отнят у чужой страницы
      autoFocus: false,
      audio: { noAudio: true },
      input: { mouse: false, touch: false, keyboard: false, gamepad: false, windowEvents: false },
      render: { powerPreference: 'high-performance' },
      scene: [scene],
    });
    await new Promise<void>((resolve) => {
      if (scene.sys?.isActive()) resolve();
      else game.events.once(Phaser.Core.Events.READY, () => setTimeout(resolve, 0));
    });
    while (!scene.sys?.isActive()) await new Promise((r) => setTimeout(r, 16));
    const stage = new Stage(game, scene);
    stage.listen();
    stage.setSize(size, lowQuality);
    return stage;
  }

  private listen(): void {
    const { canvas } = this.game;
    const { scene } = this;
    canvas.setAttribute('aria-hidden', 'true');
    const at = (e: PointerEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * this.size.w, ((e.clientY - r.top) / r.height) * this.size.h];
    };
    const on = <K extends keyof HTMLElementEventMap>(
      name: K,
      f: (e: HTMLElementEventMap[K]) => void,
    ): void => {
      canvas.addEventListener(name, f);
      this.watchers.push(() => canvas.removeEventListener(name, f));
    };
    on('contextmenu', (e) => e.preventDefault());
    on('pointerdown', (e) => {
      if (e.button > 0 || !e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      scene.pointerDown(...at(e));
    });
    on('pointermove', (e) => {
      if (e.isPrimary) scene.pointerMove(...at(e), (e.buttons & 1) === 1);
    });
    for (const name of ['pointerup', 'pointercancel'] as const) on(name, () => scene.pointerUp());
  }

  private static dprOf(low: boolean): number {
    const { quality } = balance;
    return pixels(low ? quality.lowDpr : quality.maxDpr);
  }

  onLost(f: () => void): void {
    const { canvas } = this.game;
    canvas.addEventListener('webglcontextlost', f);
    this.watchers.push(() => canvas.removeEventListener('webglcontextlost', f));
  }

  private viewOf(menu: boolean, low: boolean): Viewport {
    const { w, h, landscape, field, low: lowWall } = this.size;
    return { w, h, dpr: Stage.dprOf(low), field, landscape, low: menu ? false : lowWall, menu };
  }

  /** Меню и раунд ставят зал по-разному */
  frame(menu: boolean, low: boolean): void {
    this.menu = menu;
    this.scene.setViewport(this.viewOf(menu, low));
  }

  setSize(size: StageSize, low: boolean): void {
    this.size = size;
    const dpr = Stage.dprOf(low);
    const w = Math.max(1, Math.round(size.w * dpr));
    const h = Math.max(1, Math.round(size.h * dpr));
    this.game.scale.setZoom(1 / dpr);
    if (this.game.scale.width !== w || this.game.scale.height !== h) this.game.scale.resize(w, h);
    // дробный DPR: канва обязана закрывать экран ровно, без просвета у края
    Object.assign(this.game.canvas.style, { width: `${size.w}px`, height: `${size.h}px` });
    this.frame(this.menu, low);
  }

  /** Чёткость, при которой и зал в раунде, и крупная заставка выглядят резко */
  density(low: boolean): number {
    const { quality } = balance;
    const o = orient(this.size.landscape);
    const dpr = Stage.dprOf(low);
    const cell =
      Math.max(cellSizeFor(this.viewOf(false, low), o), cellSizeFor(this.viewOf(true, low), o) * 0.8) * dpr;
    return Math.max(low ? 72 : 90, Math.min(cell, low ? quality.texelsPerCellLow : quality.maxTexelsPerCell));
  }

  private needOf(config: LevelConfig, hall: Hall, opts: BakeOptions): ArtNeed {
    const view = this.viewOf(opts.menu, opts.low);
    const plan = planOf(config, hall, orient(this.size.landscape), view.low);
    return { ppc: this.density(opts.low), plan, words: opts.words };
  }

  /** Придётся ли что-то перерисовать, чтобы показать этот зал при нынешнем размере */
  needs(config: LevelConfig, hall: Hall, opts: BakeOptions): boolean {
    return this.shop.needs(this.needOf(config, hall, opts));
  }

  /** Испечь всё, чтобы показать этот зал при нынешнем размере экрана */
  async bake(
    config: LevelConfig,
    hall: Hall,
    opts: BakeOptions,
    onProgress?: (u: number) => void,
  ): Promise<void> {
    // прежний зал разбирается заранее: его картинки мастерская сейчас выбросит, а рисовать их ещё пытались бы
    this.scene.tearDown();
    this.frame(opts.menu, opts.low);
    await this.shop.prepare(this.needOf(config, hall, opts), onProgress);
    this.scene.install(this.shop.art, this.shop.hall);
  }

  /** Сцену целиком закрыл экран: незачем рисовать то, чего не видно */
  rest(on: boolean): void {
    const { loop } = this.game;
    if (on && loop.running) loop.sleep();
    else if (!on && !loop.running) loop.wake();
  }

  destroy(): void {
    // спящий Phaser не дошёл бы до собственной уборки
    this.rest(false);
    this.watchers.forEach((f) => f());
    this.scene.tearDown();
    this.shop.destroy();
    // Phaser бросает свой контекст WebGL сборщику мусора, а их на страницу — считаные
    const { canvas, events } = this.game;
    events.once(Phaser.Core.Events.DESTROY, () =>
      setTimeout(() => canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()),
    );
    this.game.destroy(true);
  }
}
