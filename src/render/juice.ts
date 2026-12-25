import type { Sound } from '../audio/types';
import { balance } from '../config/balance';
import { palette } from '../config/palette';
import type { GameEvent } from '../core/events';
import { manhattan, ptOf, type Cell, type Dir } from '../core/hall';
import type { GameState } from '../core/state';
import { timeToTouch } from '../core/danger';
import { nextStep } from '../core/statues';
import type { Sfx } from '../i18n/sfx.de';
import type { Animator } from './anim';
import type { Atmosphere } from './Atmosphere';
import type { BeamView } from './BeamView';
import type { HeroView } from './HeroView';
import type { Orientation } from './orientation';
import type { Particles } from './Particles';
import { K, UNIT, wx, wy, type Spot } from './space';
import type { StatueView } from './StatueView';
import type { Rect, WordLook, Words } from './Words';
import type { WorldView } from './WorldView';

export interface Stagehands {
  world: WorldView;
  beam: BeamView;
  hero: HeroView;
  statues: readonly StatueView[];
  particles: Particles;
  words: Words;
  atmosphere: Atmosphere;
  anim: Animator;
  o: Orientation;
  sound: Sound;
  pan: (x: number) => number;
  shake: (px: number) => void;
  /** куда летят ключ и находка: места в плашке, в координатах мира */
  hudKey: (index: number) => Spot;
  hudLost: () => Spot;
  /** в темноту на миг мигания */
  dark: (ms: number) => void;
  buzz: () => void;
  /** рамка шага дёрнулась у преграды; `far` — в скольких клетках от сторожа */
  refuse: (from: Cell, dir: Dir, far: number) => void;
}

/**
 * Сочность (план 9): на каждое событие отвечают картинка, слово, звук и иногда камера. Ничто здесь не
 * блокирует ввод и не задерживает статуй, фонарь или следующий вопрос.
 */
export class Juice {
  private readonly last = new Map<string, number>();
  private clock = 0;
  calm = false;

  constructor(private readonly s: Stagehands) {}

  private at(cell: Cell): Spot {
    const p = this.s.o.at(ptOf(cell));
    return { x: wx(p.x), y: wy(p.y) };
  }

  /** Не чаще раза в `ms` */
  private seldom(what: string, ms: number): boolean {
    const t = this.last.get(what);
    if (t !== undefined && this.clock - t < ms) return false;
    this.last.set(what, this.clock);
    return true;
  }

  /** Слово над событием; глаза статуй и сторож остаются открытыми */
  say(word: Sfx, at: Spot, look?: WordLook): void {
    const { statues, hero, words } = this.s;
    const avoid: Rect[] = statues
      .filter((s) => !s.asleep)
      .map((s) => ({
        x0: s.head.x - 34 * K,
        x1: s.head.x + 34 * K,
        y0: s.head.y - 26 * K,
        y1: s.head.y + 30 * K,
      }));
    const f = hero.feet;
    avoid.push({ x0: f.x - 40 * K, x1: f.x + 40 * K, y0: f.y - 140 * K, y1: f.y });
    words.show(word, at, avoid, look);
  }

  handle(events: readonly GameEvent[], state: GameState): void {
    const { s } = this;
    const near = (steps: number): number => Math.max(0, Math.min(1, 1 - (steps - 1) / 9));
    for (const e of events) {
      switch (e.type) {
        case 'ANSWERED':
          if (e.correct) {
            s.hero.squeeze();
            s.world.flare();
            s.atmosphere.charge();
            s.particles.sparks(s.hero.lampAt.x, s.hero.lampAt.y, s.beam.angle);
            s.sound.play('dynamo');
            if (this.seldom('surr', balance.anim.surrEveryMs)) this.say('surr', s.hero.head, { size: 0.72 });
          } else s.sound.play('wrong');
          break;
        case 'STEPPED': {
          const f = s.hero.feet;
          s.hero.stepTo(s.o.at(ptOf(e.cell)));
          s.particles.puff(f.x, f.y);
          s.sound.play('step', { pan: s.pan(f.x) });
          if (
            this.seldom('tapp', balance.anim.tappEveryMs) &&
            !events.some((x) => x.type === 'KEY' || x.type === 'LOST_FOUND')
          )
            this.say('tapp', { x: f.x, y: f.y + UNIT * 1.4 }, { size: 0.5, hold: 0.62 });
          break;
        }
        case 'STATUE_STEP': {
          const v = s.statues[e.id]!;
          const from = v.at;
          const wasUp = v.onPedestal;
          if (wasUp) s.particles.crumble(from.x, from.y);
          v.step(e.to, e.steps, state.hero.cell);
          const { x, y } = v.at;
          s.particles.chips(x, y + 10 * K, 6);
          s.particles.puff(x, y + 10 * K, 0, 1.2);
          s.sound.stone(s.pan(x), near(e.steps));
          this.say('bumm', { x, y: y - UNIT * 0.3 }, { size: 0.42 + near(e.steps) * 0.4, hold: 0.8 });
          if (e.steps < 3) s.shake(1);
          break;
        }
        case 'LIT': {
          const v = s.statues[e.id]!;
          s.sound.play('freeze', { pan: s.pan(v.at.x) });
          if (state.status === 'play' && this.seldom('halt', balance.anim.haltEveryMs))
            this.say('halt', v.head, { size: 0.84 });
          break;
        }
        case 'UNLIT':
          s.sound.play('release', { pan: s.pan(s.statues[e.id]!.at.x), gain: 0.6 });
          break;
        case 'DANGER':
          if (state.status !== 'play') break;
          if (e.level === 'warn') s.sound.play('heart');
          else if (e.level === 'danger') {
            s.sound.play('heartFast');
            s.buzz();
            this.say('achtung', s.statues[e.id]!.head, { size: 0.86 });
          }
          break;
        case 'ESCAPED_DANGER':
          if (state.status !== 'play' || state.statues.some((st) => st.danger === 'danger')) break;
          if (!this.seldom('knapp', 2500)) break;
          s.sound.play('sigh');
          s.hero.relief();
          if (!this.calm) s.particles.drops(s.hero.head.x, s.hero.head.y - 14 * K);
          this.say('knapp', s.hero.head, { size: 0.8 });
          break;
        case 'CLOSE':
          s.hero.flinch();
          s.sound.play('squeak');
          this.say('huch', s.hero.head, { size: 0.76 });
          break;
        case 'KEY': {
          const at = this.at(e.cell);
          s.particles.stars(at.x, at.y, palette.key, 11);
          s.sound.play('keys');
          this.say('klimper', at, { size: 0.86 });
          this.fly(s.world.takeKey(e.index), s.hudKey(state.keys.length - e.left - 1), balance.anim.keyFlyMs);
          break;
        }
        case 'WAKING': {
          const v = s.statues[e.id]!;
          s.particles.crumble(v.at.x, v.at.y - 10 * K);
          s.sound.play('crack', { pan: s.pan(v.at.x), gain: 0.7 });
          break;
        }
        case 'AWAKE': {
          const v = s.statues[e.id]!;
          v.wake(nextStep(state, e.id).steps, state.hero.cell);
          s.particles.crumble(v.at.x, v.at.y - 20 * K);
          s.sound.play('crack', { pan: s.pan(v.at.x) });
          this.say('krack', v.head, { size: 0.9 });
          s.shake(2);
          break;
        }
        case 'EXIT_OPEN': {
          s.world.openExit();
          const d = s.world.doorAt;
          s.anim.after(260, () => {
            s.particles.stars(d.x, d.y, palette.exit, 14, 1.3);
            s.sound.play('unlock', { pan: s.pan(d.x) });
            // в лежачем зале дверь сбоку: слово встаёт перед ней, над полосой света
            const at = s.o.landscape
              ? { x: d.x - UNIT * 1.7, y: d.y + UNIT * 0.3 }
              : { x: d.x, y: d.y + UNIT * 1.6 };
            this.say('offen', at, { size: 0.95 });
          });
          break;
        }
        case 'LOST_FOUND': {
          const at = this.at(e.cell);
          s.particles.stars(at.x, at.y, palette.lost, 14, 1.2);
          s.sound.play('bell');
          this.say('gefunden', at, { size: 0.86 });
          this.fly(s.world.takeLost(), s.hudLost(), balance.anim.lostFlyMs);
          break;
        }
        case 'LAMP':
          s.hero.weak = e.level === 'low';
          break;
        case 'BLINK':
          s.hero.jump();
          s.dark(balance.anim.blinkMs);
          s.sound.play('blink');
          s.shake(3);
          this.say('flacker', s.hero.head, { size: 0.9 });
          break;
        case 'DENIED':
          s.sound.play('deny');
          s.hero.shakeHead();
          // за стеной клетки нет: рамка упирается в неё
          s.refuse(state.hero.cell, e.dir, e.reason === 'wall' ? 0.5 : 1);
          if (e.reason === 'exitLocked') s.world.locked();
          break;
      }
    }
    s.hero.scared = state.status === 'play' && state.statues.some((st) => st.danger === 'danger');
    s.sound.tension(s.hero.scared);
  }

  /** Вещь летит в плашку по дуге */
  private fly(image: Phaser.GameObjects.Image | null, to: Spot, ms: number): void {
    if (!image) return;
    const from = { x: image.x, y: image.y };
    const k = image.scale;
    image.setDepth(79).setAlpha(1);
    this.s.anim.run(
      ms,
      (u) => {
        const arc = this.calm ? 0 : Math.sin(u * Math.PI) * UNIT * 0.8;
        image
          .setPosition(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u - arc)
          .setRotation(this.calm ? 0 : u * 5)
          .setScale(k * (1 + Math.sin(u * Math.PI) * 0.3 - u * 0.62));
      },
      { ease: (u) => u * u * (3 - 2 * u), done: () => image.destroy() },
    );
  }

  /** Скрежет в последнюю треть счётчика: слышно, кто сейчас шагнёт и откуда (план 10.2) */
  update(dt: number, state: GameState, running: boolean): void {
    this.clock += dt * 1000;
    const { s } = this;
    for (const st of state.statues) {
      const v = s.statues[st.id]!;
      const u = running && !st.asleep && !st.lit ? (st.clock / state.config.statueStepA - 0.7) / 0.3 : 0;
      const steps = Number.isFinite(timeToTouch(state, st.id)) ? manhattan(st.cell, state.hero.cell) : 9;
      s.sound.scrape(st.id, s.pan(v.at.x), near01(steps), Math.max(0, u));
    }
  }
}

const near01 = (steps: number): number => Math.max(0, Math.min(1, 1 - (steps - 1) / 9));
