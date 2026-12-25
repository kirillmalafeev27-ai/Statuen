import { balance } from '../config/balance';
import { Mixer, type MixerLevels } from '../shared/audio/mixer';
import { Ambience } from './ambience';
import { LampVoice } from './lampVoice';
import { presets, tapeOf } from './presets';
import { StoneVoice } from './stoneVoice';
import type { Play, Sound, SoundName } from './types';

/** У этих высота важна: ноты не «гуляют» */
const TUNED = new Set<SoundName>(['bell', 'star', 'unlock', 'right']);

/** Весь звук игры поверх общего микшера */
export class MuseumSound implements Sound {
  readonly mixer = new Mixer(tapeOf);
  private readonly voice = new StoneVoice(this.mixer);
  private readonly dynamo = new LampVoice(this.mixer);
  private readonly night = new Ambience(this.mixer);
  private tense = false;
  private held = false;
  private warmed = false;

  /** Из обработчика жеста */
  unlock(): void {
    this.mixer.unlock();
    this.night.start();
    if (this.warmed) return;
    this.warmed = true;
    // ленты считаются по одной между кадрами
    const names = Object.keys(presets);
    const next = (): void => {
      const n = names.shift();
      if (!n) return;
      this.mixer.warm(n);
      setTimeout(next, 16);
    };
    setTimeout(next, 60);
  }

  set(levels: MixerLevels): void {
    this.mixer.set(levels);
  }

  /** Повторяющиеся звуки звучат с разбросом высоты ±5% (план 10.6) */
  play(name: SoundName, o: Play = {}): void {
    const jitter = TUNED.has(name) ? 1 : 0.95 + Math.random() * 0.1;
    this.mixer.play(name, {
      rate: (o.rate ?? 1) * jitter,
      volume: o.gain ?? 1,
      ...(o.pan !== undefined ? { pan: o.pan } : {}),
      ...(o.delay !== undefined ? { delay: o.delay } : {}),
    });
  }
  stone(pan: number, near: number): void {
    this.voice.step(pan, near);
  }
  scrape(id: number, pan: number, near: number, u: number): void {
    this.voice.scrape(id, pan, near, u);
  }
  lamp(charge: number | null): void {
    this.dynamo.hum(this.held ? null : charge);
  }

  tension(on: boolean): void {
    if (on === this.tense) return;
    this.tense = on;
    this.apply();
  }
  /** На паузе фонарь молчит, зал — тише */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    if (on) this.dynamo.stop();
    this.apply();
  }
  /** Музыка звучит только в меню: в раунде слушают шаги */
  music(on: boolean): void {
    this.night.music = on;
  }
  /** Раунд кончился: никто больше не крадётся */
  calmDown(): void {
    this.tension(false);
    this.hold(false);
    this.dynamo.stop();
    this.voice.reset();
  }

  /** Звучит немецкая фраза: музей отступает */
  speaking(on: boolean): void {
    this.mixer.makeRoom(on ? balance.voice.duck : 1);
  }

  /** При красных глазах зал приглушается на 40% (план 10.5) */
  private apply(): void {
    this.mixer.hush(this.held ? 0.7 : this.tense ? 0.6 : 1);
  }

  sleep(on: boolean): void {
    this.mixer.sleep(on);
  }

  destroy(): void {
    this.dynamo.stop();
    this.night.stop();
    this.mixer.destroy();
  }
}
