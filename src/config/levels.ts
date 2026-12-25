/** Уровни (план 4). Длительности — в единицах темпа игрока A */
export type HintLevel = 'all' | 'cell' | 'none';

/** У каждого уровня свой зал: узор пола, стена и экспонаты. На правила зал не влияет */
export type HallId = 'foyer' | 'vases' | 'knights' | 'masks' | 'stars' | 'throne' | 'depot';

export interface LevelConfig {
  id: number;
  hall: HallId;
  /** музей без конца: следующего уровня нет, считаются выходы подряд */
  endless: boolean;
  /** сколько статуй бродит с самого начала */
  awake: number;
  keys: number;
  /** сколько первых ключей сторожат спящие статуи */
  guards: number;
  statueStepA: number;
  beamDeg: number;
  lampA: number;
  columns: number;
  showcases: number;
  hints: HintLevel;
}

const level = (
  id: number,
  hall: HallId,
  [awake, keys, guards]: [number, number, number],
  [statueStepA, beamDeg, lampA]: [number, number, number],
  [columns, showcases]: [number, number],
  hints: HintLevel,
  endless = false,
): LevelConfig => ({
  id,
  hall,
  endless,
  awake,
  keys,
  guards,
  statueStepA,
  beamDeg,
  lampA,
  columns,
  showcases,
  hints,
});

/** № · зал · [бродят, ключей, хранителей] · [шаг A, угол°, заряд A] · [колонн, витрин] · подсказки */
export const levels: readonly LevelConfig[] = [
  level(1, 'foyer', [2, 2, 0], [3.0, 100, 4.0], [4, 3], 'all'),
  level(2, 'vases', [2, 2, 1], [2.6, 90, 3.7], [5, 3], 'all'),
  level(3, 'knights', [2, 2, 2], [2.3, 90, 3.5], [6, 4], 'cell'),
  level(4, 'masks', [2, 3, 2], [2.2, 90, 3.3], [6, 4], 'cell'),
  level(5, 'stars', [2, 3, 3], [2.0, 90, 3.1], [7, 4], 'none'),
  level(6, 'throne', [2, 3, 3], [1.8, 85, 2.9], [7, 5], 'none'),
  level(7, 'depot', [3, 3, 2], [1.8, 85, 2.8], [7, 5], 'none', true),
];

export function levelById(id: number): LevelConfig {
  return levels.find((l) => l.id === id) ?? levels[0]!;
}
