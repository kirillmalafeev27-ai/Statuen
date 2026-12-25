import type { Loop, Mixer } from '../shared/audio/mixer';

/** [доля, полутонов от ре] — четыре фразы крадущегося контрабаса, по два такта */
type Phrase = readonly (readonly [number, number])[];
const bass: readonly Phrase[] = [
  [
    [0, 0],
    [1.67, 3],
    [2, 5],
    [3, 6],
    [4, 7],
    [5.67, 5],
    [6, 3],
  ],
  [
    [0, 0],
    [1, -2],
    [2, -5],
    [3.67, -4],
    [4, -2],
    [6, 0],
    [7, 1],
  ],
  [
    [0, 5],
    [1.67, 8],
    [2, 10],
    [3, 8],
    [4, 7],
    [5, 5],
    [6, 3],
    [7, 1],
  ],
  [
    [0, 0],
    [2, 0],
    [3.67, 12],
    [4, 10],
    [5, 7],
    [6, 6],
    [6.67, 5],
    [7, 3],
  ],
];
/** вибрафон отвечает редко: ре минор с секстой и доминанта */
const chords: readonly (readonly [number, readonly number[]])[] = [
  [2, [0, 3, 9]],
  [6, [-1, 7]],
  [3, [5, 8, 12]],
  [7, [1, 7, 10]],
];
const BEAT = 0.5;

/**
 * Ночной зал: гудит дежурная лампа, где-то далеко тикают часы, скрипнет паркет. В меню к ним на цыпочках
 * выходит контрабас со щелчками пальцев; в раунде он молчит — там слушают шаги (план 10.2, 10.5).
 */
export class Ambience {
  private timer: ReturnType<typeof setInterval> | null = null;
  private room: Loop | null = null;
  private nextTick = 0;
  private tock = 0;
  private nextCreak = 0;
  private nextBar = 0;
  private bar = 0;
  /** играет ли музыка */
  music = false;

  constructor(private readonly mixer: Mixer) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.plan(), 200);
  }

  private plan(): void {
    const { mixer } = this;
    if (!mixer.live) return;
    const { now } = mixer;
    if (!this.room) {
      this.room = mixer.loop('room', 'ambient');
      this.room?.set(0.07);
    }
    // после сна вкладки не навёрстываем пропущенное
    if (this.nextTick < now - 1) this.nextTick = now + 0.2;
    if (this.nextBar < now - 1) this.nextBar = now + 0.6;
    while (this.nextTick < now + 0.5) {
      mixer.play(`clock:${this.tock}`, {
        bus: 'ambient',
        volume: 0.4,
        pan: -0.6,
        delay: this.nextTick - now,
        soften: 1900,
      });
      this.tock = 1 - this.tock;
      this.nextTick += 1;
    }
    if (this.nextCreak < now) {
      if (this.nextCreak > 0)
        mixer.play('creak', {
          bus: 'ambient',
          volume: 0.25 + Math.random() * 0.25,
          pan: Math.random() * 1.6 - 0.8,
          rate: 0.75 + Math.random() * 0.5,
          soften: 2400,
        });
      this.nextCreak = now + 9 + Math.random() * 16;
    }
    if (!this.music) {
      this.nextBar = Math.max(this.nextBar, now + 0.4);
      this.bar = 0;
      return;
    }
    if (this.nextBar < now + 0.5) this.playBars(this.nextBar - now);
  }

  /** Два такта: ноты ставятся вперёд по часам звука, и неровные кадры музыку не сбивают */
  private playBars(at: number): void {
    const { mixer, bar } = this;
    const loose = (): number => (Math.random() - 0.5) * 0.012;
    for (const [beat, step] of bass[bar % bass.length]!)
      mixer.play('bass', {
        bus: 'ambient',
        volume: 0.52 + Math.random() * 0.1,
        rate: 2 ** (step / 12),
        delay: Math.max(0, at + beat * BEAT + loose()),
        pan: -0.12,
      });
    // музыка входит не сразу: сначала один бас, потом пальцы, потом тарелка и вибрафон
    if (bar > 0)
      for (const beat of [1, 3, 5, 7])
        mixer.play('snap', {
          bus: 'ambient',
          volume: 0.42,
          pan: 0.32,
          delay: at + beat * BEAT + loose(),
          rate: 0.96 + Math.random() * 0.08,
        });
    if (bar > 1)
      for (const beat of [0, 1, 1.67, 2, 3, 3.67, 4, 5, 5.67, 6, 7, 7.67])
        mixer.play('brush', {
          bus: 'ambient',
          volume: 0.3 + Math.random() * 0.2,
          pan: 0.5,
          delay: at + beat * BEAT,
        });
    if (bar > 2 && bar % 2 === 1) {
      const [beat, notes] = chords[(bar >> 1) % chords.length]!;
      notes.forEach((n, i) =>
        mixer.play('vibe', {
          bus: 'ambient',
          volume: 0.24,
          rate: 2 ** (n / 12),
          pan: 0.25 + i * 0.12,
          delay: at + beat * BEAT + i * 0.03,
        }),
      );
    }
    this.bar++;
    this.nextBar += 8 * BEAT;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.room?.stop();
    this.room = null;
  }
}
