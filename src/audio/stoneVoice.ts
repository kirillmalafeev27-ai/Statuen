import type { Mixer } from '../shared/audio/mixer';

/** На каких долях последней трети счётчика слышен скрежет: чем ближе шаг, тем чаще */
const SCRAPES = [0.02, 0.42, 0.7, 0.9];

/**
 * Голос камня (план 10.2). Глаза игрока заняты вопросом, поэтому об опасности говорят уши: шаг звучит с
 * той стороны, где статуя, и чем она ближе, тем громче и ниже. Перед шагом — скрежет.
 */
export class StoneVoice {
  private readonly scraped = new Map<number, number>();
  private last = 0;

  constructor(private readonly mixer: Mixer) {}

  step(pan: number, near: number): void {
    this.last = (this.last + 1 + Math.floor(Math.random() * 2)) % 3;
    this.mixer.play(`stone:${this.last}`, {
      pan: pan * 0.9,
      volume: 0.2 + 0.8 * near * near,
      rate: (1.18 - 0.3 * near) * (0.95 + Math.random() * 0.1),
      soften: 700 + 7000 * near * near,
    });
  }

  /** `u` — 0…1 за последнюю треть счётчика; 0 — статуя не собирается шагать */
  scrape(id: number, pan: number, near: number, u: number): void {
    if (u <= 0) {
      if (this.scraped.size) this.scraped.delete(id);
      return;
    }
    const done = this.scraped.get(id) ?? 0;
    if (done >= SCRAPES.length || u < SCRAPES[done]!) return;
    this.scraped.set(id, done + 1);
    this.mixer.play('scrape', {
      pan: pan * 0.9,
      volume: (0.1 + 0.5 * near) * (0.55 + done * 0.18),
      rate: 0.84 + done * 0.07 + Math.random() * 0.08,
      soften: 900 + 4200 * near,
    });
  }

  reset(): void {
    this.scraped.clear();
  }
}
