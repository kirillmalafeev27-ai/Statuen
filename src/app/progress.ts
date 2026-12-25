import { levels } from '../config/levels';
import { LOST_KINDS, type LostKind } from '../core/hall';
import type { Stars } from '../core/events';
import { isRecord, readJson, type Storage } from '../shared/storage';

export type { Stars };
export type LessonId = 'start' | 'step' | 'yellow' | 'both' | 'lamp' | 'column' | 'guard' | 'lost';

interface Memory {
  levels: Record<string, { stars: Stars; bestMs: number | null }>;
  /** залов подряд в музее без конца */
  streak: number;
  bestStreak: number;
  /** какие вещи уже вернулись в бюро находок */
  found: string[];
  /** какие подсказки сторож уже дал */
  lessons: string[];
}

const KEY = 'progress';
const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const isMemory = (v: unknown): v is Memory =>
  isRecord(v) &&
  isRecord(v.levels) &&
  Object.values(v.levels).every(
    (l) =>
      isRecord(l) &&
      isStars(l.stars) &&
      (l.bestMs === null || (typeof l.bestMs === 'number' && l.bestMs > 0)),
  ) &&
  isCount(v.streak) &&
  isCount(v.bestStreak) &&
  isStrings(v.found) &&
  isStrings(v.lessons);

export interface Outcome {
  /** побит ли рекорд */
  record: boolean;
  /** лучшее время зала, мс; в музее без конца — null */
  bestMs: number | null;
  /** серия и её рекорд — только в музее без конца */
  streak: number;
  bestStreak: number;
  /** какой зал только что открылся */
  unlocked: number | null;
  /** вещь, которой в бюро находок ещё не было */
  newThing: LostKind | null;
}

/** Что пройдено: звёзды, рекорды, открытые залы, находки (план 4, 11.5.2) */
export class Progress {
  private readonly memory: Memory;

  constructor(private readonly storage: Storage) {
    this.memory = readJson(
      storage,
      KEY,
      { levels: {}, streak: 0, bestStreak: 0, found: [], lessons: [] },
      isMemory,
    );
  }

  stars(id: number): Stars {
    return this.memory.levels[id]?.stars ?? 0;
  }
  bestMs(id: number): number | null {
    return this.memory.levels[id]?.bestMs ?? null;
  }
  get bestStreak(): number {
    return this.memory.bestStreak;
  }
  get found(): ReadonlySet<LostKind> {
    return new Set(LOST_KINDS.filter((k) => this.memory.found.includes(k)));
  }

  /** Первый открыт всегда, следующий — после выхода из предыдущего с любым числом звёзд */
  isOpen(id: number): boolean {
    return id <= 1 || this.stars(id - 1) > 0;
  }

  /** Самый дальний открытый зал — его и запускает кнопка «Играть» */
  get frontier(): number {
    return levels.reduce((best, l) => (this.isOpen(l.id) ? l.id : best), 1);
  }

  /** `lost` — вещь, найденная за раунд. В бюро находок она попадает, только если сторож вышел */
  finish(id: number, stars: Stars, timeMs: number, lost: LostKind | null = null): Outcome {
    const m = this.memory;
    const old = m.levels[id] ?? { stars: 0, bestMs: null };
    const next = levels.find((l) => l.id === id + 1);
    const wasOpen = next ? this.isOpen(next.id) : true;
    const endless = levels.find((l) => l.id === id)?.endless ?? false;
    let record = false;

    if (endless) {
      m.streak = stars > 0 ? m.streak + 1 : 0;
      record = m.streak > m.bestStreak;
      m.bestStreak = Math.max(m.bestStreak, m.streak);
    } else if (stars > 0) record = old.bestMs !== null && timeMs < old.bestMs;

    const bestMs = stars > 0 && !endless ? Math.min(old.bestMs ?? Infinity, timeMs) : old.bestMs;
    m.levels[id] = { stars: Math.max(old.stars, stars) as Stars, bestMs };
    const newThing = stars > 0 && lost && !m.found.includes(lost) ? lost : null;
    if (newThing) m.found.push(newThing);
    this.save();
    return {
      record,
      bestMs: endless ? null : bestMs,
      streak: m.streak,
      bestStreak: m.bestStreak,
      unlocked: next && !wasOpen && stars > 0 ? next.id : null,
      newThing,
    };
  }

  knows(lesson: LessonId): boolean {
    return this.memory.lessons.includes(lesson);
  }
  learn(lesson: LessonId): void {
    if (this.knows(lesson)) return;
    this.memory.lessons.push(lesson);
    this.save();
  }

  /** Для отладки: открыть всё */
  openAll(): void {
    for (const l of levels) this.memory.levels[l.id] ??= { stars: 1, bestMs: null };
    this.save();
  }

  private save(): void {
    this.storage.set(KEY, JSON.stringify(this.memory));
  }
}
