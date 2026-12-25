import { balance } from '../config/balance';
import type { LevelConfig } from '../config/levels';
import type { GameEvent } from '../core/events';
import type { Hall } from '../core/hall';
import { createState, isOver, reduce, type Action, type GameState, type RoundPace } from '../core/state';

export type RoundListener = (events: readonly GameEvent[], state: GameState) => void;

/**
 * Раунд в реальном времени: держит состояние, раздаёт события и следит, чтобы часы игры и часы
 * игрока не расходились. Ответ и выбор шага засчитываются в момент клика (план 2.5.8).
 */
export class Round {
  state: GameState;
  /** до «LOS!» всё стоит */
  running = false;
  /** вопрос ещё не пришёл: часы стоят */
  held = false;
  private last = 0;
  private readonly listeners = new Set<RoundListener>();
  playedMs = 0;

  constructor(
    readonly config: LevelConfig,
    readonly hall: Hall,
    pace: RoundPace,
  ) {
    this.state = createState(config, hall, pace);
  }

  /** До старта выяснилось, что вопросы будут другого вида: раунд тот же, единица времени другая */
  repace(pace: RoundPace): void {
    if (!this.running) this.state = createState(this.config, this.hall, pace);
  }

  on(listener: RoundListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start(now = performance.now()): void {
    this.running = true;
    this.last = now;
  }

  get over(): boolean {
    return isOver(this.state);
  }

  /** Догнать настоящее время. Кадр не длиннее 100 мс: подвисание не съедает секунды (план 2.7.3) */
  advance(now = performance.now()): void {
    const dt = Math.min(balance.maxFrameMs, Math.max(0, now - this.last));
    this.last = now;
    if (!this.running || this.held || this.state.paused || this.over) return;
    this.playedMs += dt;
    this.apply({ type: 'TICK', dt });
  }

  /** Действие игрока: сначала время доводится до мига клика */
  act(action: Exclude<Action, { type: 'TICK' }>): void {
    if (this.running && action.type !== 'RESUME') this.advance();
    if (action.type === 'RESUME') this.last = performance.now();
    this.apply(action);
  }

  /** Для отладки и тестов: прокрутить время целиком */
  skip(ms: number): void {
    for (let left = ms; left > 0 && !this.over; left -= balance.maxFrameMs)
      this.apply({ type: 'TICK', dt: Math.min(left, balance.maxFrameMs) });
  }

  private apply(action: Action): void {
    const { state, events } = reduce(this.state, action);
    if (state === this.state && events.length === 0) return;
    this.state = state;
    if (events.length || action.type !== 'TICK') for (const l of [...this.listeners]) l(events, state);
  }

  /** Заставка и отладка: подменить состояние целиком */
  patch(change: (s: GameState) => GameState, events: readonly GameEvent[] = []): void {
    this.state = change(this.state);
    for (const l of [...this.listeners]) l(events, this.state);
  }
}
