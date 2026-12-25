import { describe, expect, it } from 'vitest';
import { presets, tapeOf } from '../src/audio/presets';

const LOOPS = new Set(['hum', 'room']);

describe('звуки', () => {
  it.each(Object.keys(presets))('%s считается чисто', (name) => {
    const { data } = tapeOf(name)!;
    let peak = 0;
    let bad = 0;
    for (const v of data) {
      if (!Number.isFinite(v)) bad++;
      peak = Math.max(peak, Math.abs(v));
    }
    expect(bad).toBe(0);
    expect(peak).toBeGreaterThan(0.08);
    expect(peak).toBeLessThanOrEqual(0.75);
    // обычный звук кончается тишиной, а круговой — тем же местом, с которого начался
    const end = data[data.length - 1]!;
    if (LOOPS.has(name)) expect(Math.abs(end - data[0]!)).toBeLessThan(0.06);
    else expect(Math.abs(end)).toBeLessThan(0.01);
  });

  it('незнакомого имени нет', () => {
    expect(tapeOf('паровоз')).toBeNull();
  });
});
