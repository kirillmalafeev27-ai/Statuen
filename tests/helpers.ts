import { balance } from '../src/config/balance';
import type { LevelConfig } from '../src/config/levels';
import type { GameEvent } from '../src/core/events';
import {
  PATTERN_KINDS,
  STATUE_KINDS,
  cellAt,
  type Cell,
  type Hall,
  type KeyPlace,
  type StatuePlace,
} from '../src/core/hall';
import { createState, reduce, type Action, type GameState } from '../src/core/state';

/** Единица времени ровно секунда: медиана 0,55 с и добавка 0,45 — так тесты читаются без калькулятора */
export const PACE = { tMedSec: 1 - balance.pace.unitOverheadSec, accuracy: 0.8 };

export const config = (over: Partial<LevelConfig> = {}): LevelConfig => ({
  id: 99,
  hall: 'foyer',
  endless: false,
  awake: 1,
  keys: 1,
  guards: 0,
  statueStepA: 3,
  beamDeg: 90,
  lampA: 4,
  columns: 0,
  showcases: 0,
  hints: 'all',
  ...over,
});

/**
 * Зал из картинки: 8 × 10, дальний ряд сверху. `.` пол, `#` колонна, `o` витрина, `H` вход, `E` выход,
 * `S` бродячая статуя, `L` пропажа, `1`–`3` ключи, `a`–`c` их спящие хранители. Недостающие строки
 * снизу — пустой пол; вход, выход и пропажа, если их нет на картинке, встают по углам.
 */
export function hallOf(picture: string): Hall {
  const rows = picture
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);
  const { cols, rows: h } = balance.hall;
  while (rows.length < h) rows.push('.'.repeat(cols));
  const find = (ch: string): Cell[] =>
    rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [cellAt(x, y)] : [])));
  const awake = find('S');
  const guards = ['a', 'b', 'c'].map((ch) => find(ch)[0]);
  const statues: StatuePlace[] = [
    ...awake.map((cell) => ({ cell, pattern: null })),
    ...guards.flatMap((cell, i) => (cell === undefined ? [] : [{ cell, pattern: PATTERN_KINDS[i]! }])),
  ].map((s, i) => ({ ...s, kind: STATUE_KINDS[i % STATUE_KINDS.length]! }));
  const keys: KeyPlace[] = ['1', '2', '3'].flatMap((ch, i) => {
    const cell = find(ch)[0];
    if (cell === undefined) return [];
    const guard = guards[i] === undefined ? null : statues.findIndex((s) => s.cell === guards[i]);
    return [{ cell, pattern: PATTERN_KINDS[i]!, guard }];
  });
  return {
    seed: 1,
    start: find('H')[0] ?? cellAt(0, h - 1),
    exit: find('E')[0] ?? cellAt(cols - 1, 0),
    columns: find('#'),
    showcases: find('o').map((cell) => ({ cell, exhibit: 'vase' as const })),
    keys,
    statues,
    lost: { cell: find('L')[0] ?? cellAt(cols - 1, h - 1), kind: 'teddy' },
  };
}

export const stateOf = (picture: string, over: Partial<LevelConfig> = {}): GameState =>
  createState(config(over), hallOf(picture), PACE);

/** Прогнать действия подряд; время — в единицах A */
export function run(
  state: GameState,
  ...actions: (Action | number)[]
): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = reduce(state, typeof a === 'number' ? { type: 'TICK', dt: a * state.unitSec * 1000 } : a);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

export const right: Action = { type: 'ANSWER', correct: true, timeMs: 500 };
export const wrong: Action = { type: 'ANSWER', correct: false, timeMs: 500 };
export const go = (dir: 0 | 1 | 2 | 3): Action => ({ type: 'SET_INTENT', dir });
export const aim = (deg: number): Action => ({ type: 'AIM_DIR', angle: (deg * Math.PI) / 180 });
export const lock = (id: number): Action => ({ type: 'AIM_LOCK', id });
export const types = (events: readonly GameEvent[]): string[] => events.map((e) => e.type);
/** Выключить свет: отвернуть луч от всех */
export const away = aim(90);
