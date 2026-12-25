import type { Cell, Dir, LostKind } from './hall';

/** Насколько статуя успевает (план 2.8.1): белые щёлки, жёлтые овалы, красные треугольники */
export type DangerLevel = 'calm' | 'warn' | 'danger';
export type LampLevel = 'full' | 'dim' | 'low';
export type TouchCause = 'dark' | 'blink';
export type DenyReason = 'column' | 'showcase' | 'statue' | 'exitLocked' | 'wall';
export type Stars = 0 | 1 | 2 | 3;

/** События ядра. Вид подписан на них и никогда не меняет состояние напрямую (план 13.3). */
export type GameEvent =
  | { type: 'ANSWERED'; correct: boolean }
  /** фонарь подкручен */
  | { type: 'CHARGED' }
  | { type: 'INTENT' }
  | { type: 'READY'; on: boolean }
  | { type: 'STEPPED'; from: Cell; cell: Cell; dir: Dir }
  | { type: 'AIMED' }
  | { type: 'STATUE_STEP'; id: number; from: Cell; to: Cell; steps: number }
  | { type: 'LIT'; id: number }
  | { type: 'UNLIT'; id: number }
  | { type: 'EXHIBIT_LIT'; id: number }
  | { type: 'DANGER'; id: number; level: DangerLevel }
  | { type: 'ESCAPED_DANGER'; id: number }
  /** край луча: освещённая статуя стоит вплотную, а фонарь садится */
  | { type: 'RIM'; level: DangerLevel }
  /** бродячая статуя подошла вплотную */
  | { type: 'CLOSE'; id: number }
  | { type: 'KEY'; index: number; left: number; cell: Cell }
  | { type: 'WAKING'; id: number }
  | { type: 'AWAKE'; id: number }
  | { type: 'EXIT_OPEN' }
  | { type: 'LOST_FOUND'; item: LostKind; cell: Cell }
  | { type: 'LAMP'; level: LampLevel }
  | { type: 'BLINK'; ids: readonly number[] }
  | { type: 'WON'; stars: Stars }
  | { type: 'PETRIFIED'; id: number; reason: TouchCause }
  | { type: 'DENIED'; reason: DenyReason; dir: Dir };
