import { balance } from '../config/balance';
import type { Loop, Mixer } from '../shared/audio/mixer';

/**
 * Гул динамо (план 10.3, 8.4): заряд слышно, не глядя на шкалу. Полный — ровный и высокий, ниже 60% —
 * съезжает, ниже 30% — захлёбывается.
 */
export class LampVoice {
  private loop: Loop | null = null;
  private gap = 0;
  private open = true;

  constructor(private readonly mixer: Mixer) {}

  /** Каждый кадр; null — фонаря сейчас не слышно */
  hum(charge: number | null): void {
    if (charge === null) return this.stop();
    this.loop ??= this.mixer.loop('hum');
    if (!this.loop) return;
    const { lowFrom } = balance.lamp;
    const now = performance.now();
    if (charge < lowFrom && now > this.gap) {
      // ток захлёбывается всё чаще
      this.open = !this.open;
      this.gap = now + (this.open ? 90 + Math.random() * 260 * (0.3 + charge * 2) : 40 + Math.random() * 90);
    } else if (charge >= lowFrom) this.open = true;
    const pitch = 0.62 + 0.5 * Math.sqrt(charge);
    this.loop.set(this.open ? 0.045 + 0.02 * (1 - charge) : 0.004, pitch);
  }

  stop(): void {
    this.loop?.stop();
    this.loop = null;
  }
}
