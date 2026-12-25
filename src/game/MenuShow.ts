import type { HallId, LevelConfig } from '../config/levels';
import type { GameEvent } from '../core/events';
import { cellAt, manhattan, ptOf, solidMap, type Hall, type StatueKind } from '../core/hall';
import { mulberry32, pick, shuffle, type Rng } from '../core/rng';
import { STATUE_KINDS, CELLS, type Cell } from '../core/hall';
import { nextStep } from '../core/statues';
import { Round } from './Round';

const config = (hall: HallId): LevelConfig => ({
  id: 0,
  hall,
  endless: false,
  awake: 4,
  keys: 0,
  guards: 0,
  statueStepA: 1,
  beamDeg: 92,
  // в заставке фонарь не садится
  lampA: 1e9,
  columns: 3,
  showcases: 2,
  hints: 'none',
});

const HERO = cellAt(4, 5);

function menuHall(kinds: readonly StatueKind[], seed: number): Hall {
  return {
    seed,
    start: HERO,
    exit: cellAt(5, 0),
    columns: [cellAt(1, 3), cellAt(6, 6), cellAt(2, 7)],
    showcases: [
      { cell: cellAt(2, 1), exhibit: 'vase' },
      { cell: cellAt(6, 2), exhibit: 'crown' },
    ],
    keys: [],
    statues: [
      { kind: kinds[0]!, cell: cellAt(2, 4), pattern: null },
      { kind: kinds[1]!, cell: cellAt(6, 4), pattern: null },
      { kind: kinds[2]!, cell: cellAt(4, 2), pattern: null },
      { kind: kinds[3]!, cell: cellAt(4, 8), pattern: null },
    ],
    lost: { cell: cellAt(1, 5), kind: 'teddy' },
  };
}

/**
 * Живая заставка: настоящие правила света и шагов, только никто не проигрывает — дошедшая до сторожа
 * статуя тихонько возвращается в дальний угол. Луч идёт за пальцем или мышью, а без них бродит сам.
 */
export class MenuShow {
  readonly round: Round;
  private readonly rng: Rng;
  private t = 0;
  private idle = 9;
  private angle = -2.2;
  private pointer: number | null = null;

  constructor(hall: HallId, seed: number) {
    this.rng = mulberry32(seed);
    const kinds = shuffle(this.rng, STATUE_KINDS);
    this.round = new Round(config(hall), menuHall(kinds, seed), { tMedSec: 1.45, accuracy: 1 });
    this.round.start();
    this.aim();
  }

  /** Посветить туда, куда показывают */
  point(angle: number): void {
    this.pointer = angle;
    this.idle = 0;
  }

  private aim(): void {
    this.round.act({ type: 'AIM_DIR', angle: this.angle });
  }

  update(dt: number): void {
    this.t += dt;
    this.idle += dt;
    const free = this.idle > 4;
    const goal = free ? -2.2 + this.t * 0.36 + Math.sin(this.t * 0.55) * 0.9 : (this.pointer ?? this.angle);
    const diff = Math.atan2(Math.sin(goal - this.angle), Math.cos(goal - this.angle));
    this.angle += diff * Math.min(1, dt * (free ? 2.2 : 14));
    this.sendHome();
    this.aim();
  }

  /** Статуя, которой остался один шаг до сторожа, уходит в темноту подальше */
  private sendHome(): void {
    const { state } = this.round;
    for (const st of state.statues) {
      if (st.lit || st.clock < state.config.statueStepA - 0.08) continue;
      const { next } = nextStep(state, st.id);
      if (next !== state.hero.cell) continue;
      const to = this.farCell();
      const events: GameEvent[] = [{ type: 'STATUE_STEP', id: st.id, from: st.cell, to, steps: 6 }];
      this.round.patch(
        (s) => ({
          ...s,
          statues: s.statues.map((x) =>
            x.id === st.id ? { ...x, cell: to, clock: 0, reach: 6, lit: false } : x,
          ),
        }),
        events,
      );
    }
  }

  private farCell(): Cell {
    const { state } = this.round;
    const solid = solidMap(state.hall);
    const list: Cell[] = [];
    for (let c = 0; c < CELLS; c++) {
      const { x, y } = ptOf(c);
      if (solid[c] || c === state.hall.exit || c === state.hall.lost.cell || y < 1 || y > 8 || x < 1 || x > 6)
        continue;
      if (manhattan(c, state.hero.cell) >= 3 && state.statues.every((s) => manhattan(s.cell, c) > 1))
        list.push(c);
    }
    return list.length ? pick(this.rng, list) : state.hall.start - 8 * 4;
  }
}
