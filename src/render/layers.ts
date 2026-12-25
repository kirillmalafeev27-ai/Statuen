import { UNIT } from './space';

/**
 * Глубины по плану 7.6. Между `beamOn` и `beamOff` видно только то, что внутри луча. Высокие предметы
 * сортируются по низу: кто ближе к зрителю, тот и сверху.
 */
export const depth = {
  page: 0,
  night: 1,
  moon: 2,
  mist: 3,
  floorNight: 4,
  ringNight: 5,
  beamOn: 10,
  lit: 11,
  floorLit: 12,
  ringLit: 13,
  shadow: 14,
  fall: 15,
  hot: 16,
  dust: 17,
  dim: 18,
  beamOff: 20,
  door: 21,
  dawn: 21.5,
  glow: 22,
  rim: 23,
  floorMarks: 24,
  spots: 25,
  /** 30…45 — предметы по y основания */
  objects: 30,
  airOn: 50,
  air: 51,
  airOff: 52,
  flare: 53,
  eyes: 60,
  lock: 61,
  mark: 62,
  digits: 63,
  effects: 70,
  words: 80,
  vignette: 90,
} as const;

/** Глубина предмета, чей низ стоит на линии `y` мира */
export const byBase = (y: number, nudge = 0): number => depth.objects + (y / UNIT) * 1.4 + 1 + nudge;
