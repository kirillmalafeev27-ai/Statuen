import { balance } from '../config/balance';
import { isLit } from '../core/beam';
import { manhattan, ptOf, type Cell } from '../core/hall';
import { chargeOf } from '../core/lamp';
import { beamInput, isOver, type GameState } from '../core/state';
import type { LessonId } from './progress';

export interface Lesson {
  id: LessonId;
  /** куда посветить: клетки и статуи */
  cells: readonly Cell[];
  statues: readonly number[];
}

/** Угол, при котором луч накрывает сразу двух бродячих статуй; null — так не поставить */
export function pairAngle(s: GameState): { angle: number; ids: readonly [number, number] } | null {
  const awake = s.statues.filter((st) => !st.asleep);
  const hero = ptOf(s.hero.cell);
  for (let i = 0; i < awake.length; i++)
    for (let j = i + 1; j < awake.length; j++) {
      const at = [awake[i]!, awake[j]!].map((st) => {
        const p = ptOf(st.cell);
        return Math.atan2(p.y - hero.y, p.x - hero.x);
      });
      const half = Math.atan2(Math.sin(at[1]! - at[0]!), Math.cos(at[1]! - at[0]!)) / 2;
      const angle = at[0]! + half;
      const beam = beamInput(s, angle);
      if (isLit(beam, ptOf(awake[i]!.cell)) && isLit(beam, ptOf(awake[j]!.cell)))
        return { angle, ids: [awake[i]!.id, awake[j]!.id] };
    }
  return null;
}

/**
 * Какую подсказку сторожу пора дать (план 11.5.7). Каждая звучит один раз, и у каждой есть свой повод
 * на поле. `turned` — игрок уже сам поворачивал луч.
 */
export function dueLesson(s: GameState, knows: (id: LessonId) => boolean, turned: boolean): Lesson | null {
  if (s.paused || isOver(s)) return null;
  const awake = s.statues.filter((st) => !st.asleep);
  const lesson = (id: LessonId, statues: readonly number[] = [], cells: readonly Cell[] = []): Lesson => ({
    id,
    statues,
    cells,
  });
  if (!knows('start')) {
    const near = [...awake].sort((a, b) => a.reach - b.reach).slice(0, 2);
    return lesson(
      'start',
      near.map((st) => st.id),
    );
  }
  if (!knows('step')) return turned ? lesson('step') : null;

  const yellow = awake.find((st) => st.danger !== 'calm');
  if (!knows('yellow') && yellow) return lesson('yellow', [yellow.id]);
  if (!knows('lamp') && chargeOf(s) < balance.lesson.lampBelow) return lesson('lamp');

  const { aim } = s;
  if (!knows('column') && aim.mode === 'lock') {
    const target = s.statues[aim.id]!;
    const d = Math.hypot(
      ptOf(target.cell).x - ptOf(s.hero.cell).x,
      ptOf(target.cell).y - ptOf(s.hero.cell).y,
    );
    if (!target.lit && !target.asleep && d < balance.beam.rangeCells) return lesson('column', [target.id]);
  }
  if (!knows('both') && s.stats.steps > 0) {
    const pair = pairAngle(s);
    const lit = awake.filter((st) => st.lit).length;
    if (pair && lit < 2) return lesson('both', pair.ids);
  }
  if (!knows('guard')) {
    const key = s.keys.find(
      (k) => !k.taken && k.guard !== null && manhattan(k.cell, s.hero.cell) <= balance.lesson.lostWithinSteps,
    );
    if (key) return lesson('guard', [key.guard!], [key.cell]);
  }
  if (
    !knows('lost') &&
    !s.lostFound &&
    manhattan(s.hall.lost.cell, s.hero.cell) < balance.lesson.lostWithinSteps
  )
    return lesson('lost', [], [s.hall.lost.cell]);
  return null;
}
