import type { Stars } from './events';
import type { GameState } from './state';

/** Звёзды (план 2.6.4): вышел; и нашёл пропажу; и фонарь ни разу не мигнул */
export function starsOf(s: Pick<GameState, 'status' | 'lostFound' | 'stats'>): Stars {
  if (s.status !== 'won') return 0;
  if (!s.lostFound) return 1;
  return s.stats.blinks === 0 ? 3 : 2;
}
