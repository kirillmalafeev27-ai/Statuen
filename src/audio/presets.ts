import { Tape, clamp01, decay, hump, smooth, squeak } from '../shared/audio/synth';
import type { SoundName } from './types';

/** Звуки игры: камень, фонарь, ключи и ночной зал. Каждый — маленькая физическая модель (план 10.1) */
type Recipe = () => Tape;

/** Каменная нога встаёт на пол: удар, гул половиц и крошка */
const stone =
  (seed: number, f: number): Recipe =>
  () => {
    const t = new Tape(0.75, seed);
    t.tone(
      0,
      0.5,
      (s) => f * (0.55 + 0.75 * decay(s, 0.035)),
      (s) => 1.1 * clamp01(s / 0.003) * decay(s, 0.11),
    );
    t.noise(0, 0.22, { pass: 'low', freq: (u) => 1100 - 800 * u, q: 0.8 }, (s) => 0.75 * decay(s, 0.035));
    t.noise(0.004, 0.3, { pass: 'band', freq: 2100, q: 0.8 }, (s) => 0.16 * decay(s, 0.05));
    for (let i = 0; i < 5; i++)
      t.knock(0.03 + t.rand() * 0.22, 900 + t.rand() * 1700, 0.14 - i * 0.02, { ring: 0.35, click: 0.7 });
    return t.warm(1.5).master(0.62);
  };

/** Камень по камню: рвётся и цепляется */
const grind =
  (seed: number, dur: number, peak: number): Recipe =>
  () => {
    const t = new Tape(dur, seed);
    let grip = 0;
    let level = 0;
    const jerk = (u: number): number => {
      if (grip <= 0) {
        grip = 60 + t.rand() * 520;
        level = 0.25 + t.rand() * 0.75;
      }
      grip--;
      return level * hump(u, 0.22, 0.3);
    };
    t.noise(0, dur, { pass: 'band', freq: (u) => 520 + 260 * Math.sin(u * 9), q: 1.6 }, (_s, u) => jerk(u));
    t.noise(0, dur, { pass: 'band', freq: 1900, q: 1.1 }, (_s, u) => 0.22 * hump(u, 0.2, 0.4));
    t.tone(0, dur, 78, (_s, u) => 0.22 * hump(u, 0.3, 0.3));
    return t.master(peak);
  };

/** Лента, которая звучит по кругу: `f` получает угол полного оборота и обязана быть с ним в ладу */
const circle =
  (seconds: number, peak: number, f: (p: number) => number): Recipe =>
  () => {
    const t = new Tape(seconds);
    const { data } = t;
    for (let i = 0; i < data.length; i++) data[i] = f((i / data.length) * Math.PI * 2);
    let max = 1e-6;
    for (const v of data) max = Math.max(max, Math.abs(v));
    for (let i = 0; i < data.length; i++) data[i]! *= peak / max;
    return t;
  };

const heartbeat = (t: Tape, at: number, g: number): void => {
  for (const [d, f, k] of [
    [0, 62, 1],
    [0.17, 52, 0.72],
  ] as const) {
    t.tone(
      at + d,
      0.26,
      (s) => f * (0.8 + 0.8 * decay(s, 0.03)),
      (s) => g * k * clamp01(s / 0.006) * decay(s, 0.06),
    );
    t.noise(at + d, 0.05, { pass: 'low', freq: 380 }, (s) => 0.25 * g * k * decay(s, 0.012));
  }
};

export const presets: Record<SoundName | Extra, Recipe> = {
  // ── фонарь ──
  /** рубильник: тяжёлый щелчок, пружина и зал, который загудел */
  switch: () => {
    const t = new Tape(0.9, 3)
      .knock(0, 210, 1, { ring: 1.6, click: 1 })
      .knock(0.045, 940, 0.55, { ring: 0.7, click: 1 })
      .knock(0.052, 1500, 0.3, { ring: 0.6 });
    t.bell(0.05, 1870, 0.05, 0.25);
    t.tone(
      0.06,
      0.8,
      (_s, u) => 98 + 20 * smooth(u * 3),
      (_s, u) => 0.16 * hump(u, 0.12, 0.7),
      squeak,
    );
    return t.master(0.6);
  },
  /** «вжик»: рычаг динамо раскручивает маховик, трещотка щёлкает всё чаще */
  dynamo: () => {
    const t = new Tape(0.62, 4);
    t.tone(
      0,
      0.56,
      (_s, u) => 170 + 430 * smooth(u * 2.6) - 210 * smooth((u - 0.42) / 0.58),
      (_s, u) => 0.42 * hump(u, 0.12, 0.62),
      (p) => Math.sin(p) + 0.6 * Math.sin(p * 2) + 0.4 * Math.sin(p * 3) + 0.25 * Math.sin(p * 5),
    );
    t.noise(
      0,
      0.5,
      { pass: 'band', freq: (u) => 1300 + 2100 * smooth(u * 2.4), q: 1.4 },
      (_s, u) => 0.4 * hump(u, 0.1, 0.6),
    );
    for (let i = 0; i < 9; i++)
      t.knock(0.012 + 0.2 * (i / 9) ** 1.25, 1250 + i * 60, 0.32, { ring: 0.3, click: 1 });
    return t.master(0.34);
  },
  /** лампочка моргнула: щелчок, ток захлебнулся и вернулся */
  blink: () => {
    const t = new Tape(0.7, 5).knock(0, 1700, 0.8, { ring: 0.4, click: 1 });
    t.tone(
      0,
      0.18,
      (s) => 420 - 1700 * s,
      (s) => 0.7 * decay(s, 0.05),
      squeak,
    );
    t.noise(
      0.01,
      0.1,
      { pass: 'high', freq: 3800 },
      (s) => (Math.sin(s * 900) > 0 ? 0.5 : 0.08) * decay(s, 0.05),
    );
    t.tone(
      0.13,
      0.5,
      (_s, u) => 110 + 90 * smooth(u * 3),
      (_s, u) => 0.4 * hump(u, 0.08, 0.7),
      squeak,
    );
    return t.master(0.56);
  },
  /** объектив щёлкнул: луч держит статую */
  aim: () =>
    new Tape(0.14, 6)
      .knock(0, 1500, 0.7, { ring: 0.45, click: 0.7 })
      .knock(0.03, 2050, 0.4, { ring: 0.4 })
      .master(0.2),
  tick: () => new Tape(0.16, 7).knock(0, 720, 0.8, { ring: 0.6, click: 0.35 }).master(0.24),

  // ── сторож ──
  step: () => {
    const t = new Tape(0.26, 8);
    t.tone(
      0,
      0.12,
      (s) => 120 - 380 * s,
      (s) => 0.8 * clamp01(s / 0.003) * decay(s, 0.028),
    );
    t.noise(0, 0.1, { pass: 'low', freq: 1500 }, (s) => 0.4 * decay(s, 0.016));
    t.noise(0.05, 0.13, { pass: 'band', freq: 2600, q: 0.7 }, (_s, u) => 0.09 * hump(u, 0.3, 0.6));
    return t.master(0.34);
  },
  /** пересохшее горло: короткий писк */
  squeak: () => {
    const t = new Tape(0.42, 9);
    t.tone(
      0,
      0.26,
      (s, u) => 620 + 760 * smooth(u * 2.4) - 340 * smooth((u - 0.5) * 2) + 26 * Math.sin(s * 190),
      (_s, u) => 0.5 * hump(u, 0.12, 0.5),
      squeak,
    );
    t.noise(0, 0.24, { pass: 'band', freq: 2700, q: 1.2 }, (_s, u) => 0.12 * hump(u, 0.1, 0.6));
    return t.master(0.36);
  },
  /** выдох: пронесло */
  sigh: () => {
    const t = new Tape(0.95, 10);
    t.noise(
      0,
      0.85,
      { pass: 'band', freq: (u) => 1900 - 1250 * smooth(u), q: 1.1 },
      (_s, u) => 0.8 * hump(u, 0.12, 0.75),
    );
    t.tone(
      0.02,
      0.5,
      (_s, u) => 260 - 110 * u,
      (_s, u) => 0.18 * hump(u, 0.15, 0.7),
      squeak,
    );
    return t.master(0.28);
  },
  heart: () => {
    const t = new Tape(0.62, 11);
    heartbeat(t, 0, 1);
    return t.warm(1.6).master(0.6);
  },
  heartFast: () => {
    const t = new Tape(1.7, 12);
    [0, 0.42, 0.82, 1.2].forEach((at, i) => heartbeat(t, at, 1 - i * 0.16));
    return t.warm(1.8).master(0.66);
  },
  deny: () =>
    new Tape(0.32, 13)
      .knock(0, 185, 1, { ring: 1.2, click: 0.2 })
      .knock(0.085, 160, 0.8, { ring: 1.2, click: 0.15 })
      .master(0.36),

  // ── статуи ──
  'stone:0': stone(21, 92),
  'stone:1': stone(22, 84),
  'stone:2': stone(23, 99),
  scrape: grind(24, 0.42, 0.34),
  release: grind(25, 0.3, 0.16),
  /** застыла: камень щёлкнул о камень */
  freeze: () =>
    new Tape(0.4, 26)
      .knock(0, 1180, 0.9, { ring: 0.7, click: 1 })
      .knock(0.014, 640, 0.8, { ring: 0.9, click: 0.6 })
      .knock(0.03, 2300, 0.3, { ring: 0.4 })
      .master(0.42),
  /** постамент трескается, крошка сыплется */
  crack: () => {
    const t = new Tape(0.95, 27);
    for (let i = 0; i < 17; i++) {
      const u = i / 17;
      t.knock(0.5 * u ** 1.6 + t.rand() * 0.02, 500 + t.rand() * 1700, 1 - u * 0.7, { ring: 0.45, click: 1 });
    }
    t.noise(0, 0.3, { pass: 'band', freq: (u) => 2400 - 1600 * u, q: 0.8 }, (s) => 0.7 * decay(s, 0.05));
    t.tone(
      0,
      0.4,
      (s) => 74 + 60 * decay(s, 0.04),
      (s) => 0.7 * decay(s, 0.09),
    );
    return t.warm(1.2).master(0.56);
  },
  /** каменная волна поднимается по сторожу и бухает */
  petrify: () => {
    const t = new Tape(1.7, 28);
    for (let i = 0; i < 26; i++) {
      const u = i / 26;
      t.knock(0.56 * u, 420 + 1500 * u + t.rand() * 300, 0.35 + 0.5 * u, { ring: 0.4, click: 0.8 });
    }
    t.noise(
      0,
      0.62,
      { pass: 'band', freq: (u) => 420 + 2300 * u * u, q: 1.1 },
      (_s, u) => 0.55 * hump(u, 0.6, 0.1),
    );
    t.tone(
      0.6,
      0.95,
      (s) => 44 + 52 * decay(s, 0.06),
      (s) => 1.3 * clamp01(s / 0.004) * decay(s, 0.2),
    );
    t.noise(0.6, 0.5, { pass: 'low', freq: (u) => 900 - 700 * u }, (s) => 0.7 * decay(s, 0.08));
    return t.warm(1.4).master(0.7);
  },

  // ── вещи ──
  keys: () => {
    const t = new Tape(1, 31);
    const notes = [2350, 2790, 3320, 2630, 3720, 3130, 4180];
    for (let i = 0; i < 11; i++)
      t.bell(
        i * 0.05 + t.rand() * 0.03,
        notes[i % notes.length]! * (0.98 + t.rand() * 0.04),
        0.09,
        0.8 - i * 0.05,
      );
    return t.master(0.3);
  },
  /** замок лязгнул, и тёплый аккорд из открытой двери */
  unlock: () => {
    const t = new Tape(2.3, 32)
      .knock(0, 320, 1, { ring: 1.4, click: 1 })
      .knock(0.11, 520, 0.9, { ring: 1.2, click: 1 })
      .bell(0.12, 1240, 0.09, 0.5);
    for (const [f, at] of [
      [293.7, 0.24],
      [370, 0.29],
      [440, 0.34],
      [587.3, 0.41],
      [740, 0.5],
    ] as const)
      t.tone(
        at,
        1.7,
        (s) => f * (1 + 0.002 * Math.sin(s * 30)),
        (s, u) => 0.2 * clamp01(s / 0.01) * decay(s, 0.55) * (1 - u * 0.3) * (1 + 0.22 * Math.sin(s * 34)),
        (p) => Math.sin(p) + 0.22 * Math.sin(p * 4),
      );
    return t.master(0.5);
  },
  bell: () =>
    new Tape(1.5, 33)
      .bell(0, 1568, 0.3, 1)
      .bell(0.11, 2093, 0.34, 0.8)
      .bell(0.22, 2637, 0.3, 0.5)
      .master(0.34),
  /** дверь захлопнулась за спиной */
  door: () => {
    const t = new Tape(1.1, 34);
    t.tone(
      0,
      0.6,
      (s) => 52 + 70 * decay(s, 0.05),
      (s) => 1.2 * clamp01(s / 0.003) * decay(s, 0.14),
    );
    t.noise(0, 0.3, { pass: 'low', freq: (u) => 1300 - 1000 * u }, (s) => 0.8 * decay(s, 0.05));
    t.knock(0.016, 260, 0.7, { ring: 1.5 })
      .knock(0.09, 820, 0.28, { ring: 0.8 })
      .knock(0.15, 900, 0.16, { ring: 0.7 });
    return t.warm(1.3).master(0.62);
  },
  /** утро: две пичуги за окном */
  birds: () => {
    const t = new Tape(2.3, 35);
    const chirp = (at: number, f: number, up: number, dur: number, g: number): void => {
      t.tone(
        at,
        dur,
        (s, u) => f + up * Math.sin(u * Math.PI) + 130 * Math.sin(s * 260),
        (_s, u) => g * hump(u, 0.2, 0.4),
      );
    };
    for (const [at, f, up] of [
      [0, 3300, 700],
      [0.13, 3500, 900],
      [0.26, 3300, 1200],
      [0.55, 2700, -500],
      [0.72, 2700, -500],
      [0.95, 3700, 600],
      [1.06, 3900, 700],
      [1.17, 4100, 800],
      [1.28, 3800, 1000],
      [1.6, 2600, 700],
      [1.76, 2900, -600],
    ] as const)
      chirp(at, f, up, 0.1 + t.rand() * 0.05, 0.4 + t.rand() * 0.2);
    return t.master(0.2);
  },

  // ── вопросы и экраны ──
  right: () => {
    const t = new Tape(0.42, 41).knock(0, 880, 0.6, { ring: 0.8, click: 0.5 });
    return t.bell(0.03, 1318.5, 0.09, 0.5).bell(0.085, 1760, 0.11, 0.36).master(0.36);
  },
  /** «бонк»: упругий и добродушный */
  wrong: () => {
    const t = new Tape(0.5, 42).knock(0, 300, 0.6, { ring: 1.2, click: 0.25 });
    t.tone(
      0,
      0.42,
      (s) => 236 * (1 + 0.5 * decay(s, 0.03)) - 90 * s + Math.sin(s * 70) * 9 * decay(s, 0.18),
      (s) => 0.8 * clamp01(s / 0.004) * decay(s, 0.12),
    );
    return t.master(0.4);
  },
  star: () =>
    new Tape(1.5, 43)
      .bell(0, 1174.7, 0.34, 1)
      .bell(0.06, 1760, 0.3, 0.6)
      .bell(0.12, 2349, 0.26, 0.42)
      .master(0.34),
  /** лист лёг на стол */
  paper: () => {
    const t = new Tape(0.32, 44);
    t.noise(0, 0.2, { pass: 'high', freq: (u) => 2600 + 2400 * u }, (_s, u) => 0.5 * hump(u, 0.3, 0.5));
    t.noise(0.11, 0.12, { pass: 'band', freq: 900, q: 0.8 }, (s) => 0.9 * decay(s, 0.02));
    return t.master(0.26);
  },
  press: () => {
    const t = new Tape(0.2, 45).knock(0, 430, 0.8, { ring: 0.6, click: 0.4 });
    t.noise(0, 0.08, { pass: 'band', freq: 1900, q: 0.8 }, (s) => 0.3 * decay(s, 0.016));
    return t.master(0.3);
  },
  /** круг сжимается: воздух и нота, которая съезжает */
  iris: () => {
    const t = new Tape(0.62, 46);
    t.noise(
      0,
      0.56,
      { pass: 'band', freq: (u) => 2700 - 2100 * smooth(u), q: 1 },
      (_s, u) => 0.5 * hump(u, 0.3, 0.5),
    );
    t.tone(
      0,
      0.5,
      (_s, u) => 520 - 330 * smooth(u),
      (_s, u) => 0.26 * hump(u, 0.15, 0.5),
      (p) => Math.sin(p) + 0.3 * Math.sin(p * 2),
    );
    return t.master(0.26);
  },

  // ── по кругу ──
  /** динамо: жужжит с биением */
  hum: circle(1, 0.4, (p) => {
    const beat = 0.72 + 0.28 * Math.sin(p * 21);
    const tone = Math.sin(p * 147) + 0.5 * Math.sin(p * 294 + 0.4) + 0.28 * Math.sin(p * 441);
    return (tone + 0.12 * Math.sin(p * 882)) * beat;
  }),
  /** дежурная лампа под потолком */
  room: circle(2, 0.3, (p) => {
    const tone = Math.sin(p * 200) * 0.5 + Math.sin(p * 400) * 0.22 + Math.sin(p * 100) * 0.3;
    return tone * (0.86 + 0.14 * Math.sin(p));
  }),

  // ── ночной зал ──
  'clock:0': () =>
    new Tape(0.24, 61)
      .knock(0, 940, 0.7, { ring: 0.9, click: 0.5 })
      .knock(0.006, 410, 0.5, { ring: 1.3, click: 0 })
      .master(0.2),
  'clock:1': () =>
    new Tape(0.24, 62)
      .knock(0, 790, 0.7, { ring: 0.9, click: 0.4 })
      .knock(0.006, 350, 0.5, { ring: 1.3, click: 0 })
      .master(0.18),
  /** паркет скрипнул сам по себе */
  creak: () => {
    const t = new Tape(1.1, 63);
    let phase = 0;
    let level = 0;
    t.add(0, 1.05, (_s, u) => {
      phase += (70 + 90 * Math.sin(u * Math.PI) ** 2 + 26 * Math.sin(u * 19)) / 44100;
      if (phase >= 1) {
        phase -= 1;
        level = 0.5 + t.rand() * 0.5;
      }
      level *= 0.989;
      const x = phase * Math.PI * 2;
      return (
        level *
        (Math.sin(x * 6) + 0.6 * Math.sin(x * 10 + 1) + 0.3 * Math.sin(x * 15)) *
        hump(u, 0.2, 0.3) *
        0.4
      );
    });
    return t.master(0.2);
  },
  /** контрабас щипком, ре большой октавы */
  bass: () => {
    const t = new Tape(1.5, 64);
    for (const [k, a, l] of [
      [1, 1, 0.42],
      [2, 0.5, 0.24],
      [3, 0.22, 0.15],
      [4.02, 0.1, 0.08],
    ] as const)
      t.tone(
        0,
        1.45,
        (s) => 73.42 * k * (1 + 0.012 * decay(s, 0.02)),
        (s) => a * 0.6 * decay(s, l) * clamp01(s / 0.004),
      );
    t.noise(0, 0.05, { pass: 'band', freq: 700, q: 1 }, (s) => 0.3 * decay(s, 0.01));
    return t.warm(1.3).master(0.5);
  },
  /** щелчок пальцами */
  snap: () => {
    const t = new Tape(0.3, 65);
    t.noise(0, 0.06, { pass: 'band', freq: 1900, q: 1.6 }, (s) => decay(s, 0.009));
    t.noise(0.012, 0.2, { pass: 'band', freq: 1300, q: 1.2 }, (s) => 0.4 * decay(s, 0.035));
    return t.master(0.3);
  },
  /** щётка по тарелке */
  brush: () => {
    const t = new Tape(0.3, 66);
    t.noise(0, 0.26, { pass: 'high', freq: 5200 }, (_s, u) => 0.5 * hump(u, 0.12, 0.8));
    return t.master(0.12);
  },
  /** вибрафон, ре первой октавы */
  vibe: () => {
    const t = new Tape(2.4, 67);
    for (const [k, a, l] of [
      [1, 1, 0.75],
      [4, 0.24, 0.2],
      [10, 0.06, 0.05],
    ] as const)
      t.tone(
        0,
        2.35,
        293.66 * k,
        (s) => a * 0.5 * decay(s, l) * clamp01(s / 0.002) * (1 + 0.3 * Math.sin(s * Math.PI * 2 * 5.2)),
      );
    return t.master(0.3);
  },
};

export type Extra =
  | 'stone:0'
  | 'stone:1'
  | 'stone:2'
  | 'scrape'
  | 'hum'
  | 'room'
  | 'clock:0'
  | 'clock:1'
  | 'creak'
  | 'bass'
  | 'snap'
  | 'brush'
  | 'vibe';

const made = new Map<string, Tape>();
/** Лента по имени; считается один раз */
export function tapeOf(name: string): Tape | null {
  const ready = made.get(name);
  if (ready) return ready;
  if (!(name in presets)) return null;
  const tape = presets[name as SoundName | Extra]();
  made.set(name, tape);
  return tape;
}

/** Звоночки звёзд растут по пентатонике (план 9.2) */
const STEPS = [0, 2, 4, 7, 9, 12];
export const bellRate = (i: number): number => 2 ** (STEPS[Math.min(i, STEPS.length - 1)]! / 12);
