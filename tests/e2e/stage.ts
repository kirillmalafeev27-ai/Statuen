import type { Page } from '@playwright/test';
import { levelById } from '../../src/config/levels';
import { isLit } from '../../src/core/beam';
import { CELLS, DIRS, neighbor, ptOf, solidMap, xOf, yOf, type Cell } from '../../src/core/hall';
import { generate } from '../../src/core/levelGen';
import { beamInput, createState } from '../../src/core/state';

/** Кто где стоит на снимке */
interface Staging {
  hero: Cell;
  angle: number;
  /** двое в луче и один в темноте вплотную к сторожу */
  lit: [Cell, Cell];
  near: Cell;
  step: 0 | 1 | 2 | 3;
}

const away = (a: Cell, b: Cell): number => Math.hypot(xOf(a) - xOf(b), yOf(a) - yOf(b));

/**
 * Мизансцена для снимка. Свет считают те же правила, что и в игре, поэтому снимок честный: из всех клеток
 * и поворотов луча берётся тот, где освещено больше всего интересного.
 */
export function bestStage(level: number, seed: number, landscape: boolean): Staging {
  const config = levelById(level);
  const { hall } = generate(config, seed);
  const base = createState(config, hall, { tMedSec: 5, accuracy: 0.8 });
  const solid = solidMap(hall);
  const things = [...hall.keys.map((k) => k.cell), hall.lost.cell, ...hall.showcases.map((s) => s.cell)];
  const taken = new Set([...things, hall.exit, ...hall.statues.filter((s) => s.pattern).map((s) => s.cell)]);
  const free = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !solid[c] && !taken.has(c));
  // кого заслонит высокая вещь перед ним
  const front = (c: Cell): Cell | null => neighbor(c, landscape ? 3 : 2);
  const hidden = (c: Cell): boolean => {
    const f = front(c);
    return f !== null && !!solid[f];
  };
  let best: Staging | null = null;
  let top = -Infinity;
  for (const hero of free) {
    if (yOf(hero) < 4 || yOf(hero) > 8 || hidden(hero)) continue;
    for (let turn = 0; turn < 48; turn++) {
      const angle = (turn / 24 - 1) * Math.PI;
      const beam = beamInput(base, angle, ptOf(hero));
      const inLight = (c: Cell): boolean => isLit(beam, ptOf(c));
      // сбоку от сторожа статую видно лучше, чем за ним
      const near = (landscape ? [0, 2] : [1, 3])
        .map((d) => neighbor(hero, d as 0 | 1 | 2 | 3))
        .find((c) => c !== null && free.includes(c) && !inLight(c) && !hidden(c));
      if (near == null) continue;
      const spots = free.filter((c) => inLight(c) && away(c, hero) >= 2.2 && !hidden(c));
      let pair: [Cell, Cell] | null = null;
      let gap = 1.9;
      for (const a of spots)
        for (const b of spots) if (away(a, b) > gap) [pair, gap] = [[a, b], Math.min(4, away(a, b))];
      if (!pair) continue;
      const step = DIRS.find((d) => {
        const c = neighbor(hero, d);
        return c !== null && c !== near && !solid[c];
      });
      if (step === undefined) continue;
      const area = Array.from({ length: CELLS }, (_, c) => c).filter(inLight).length;
      const score = area + things.filter(inLight).length * 5 + gap * 3;
      if (score > top) [best, top] = [{ hero, angle, lit: pair, near, step }, score];
    }
  }
  if (!best) throw new Error(`Зал ${level}, сид ${seed}: ставить некуда`);
  return best;
}

/** Расставить всех по местам. Часы раунда почти стоят: момент можно снимать сколько угодно */
export const stage = (page: Page, s: Staging): Promise<void> =>
  page.evaluate(({ hero, angle, lit, near, step }) => {
    const app = window.__statuen;
    const round = app.round!;
    round.patch((st) => {
      const { config } = st;
      const awake = st.statues.filter((o) => !o.asleep).map((o) => o.id);
      // первый ключ уже взят, и его хранитель бродит вместе со всеми
      const guard = st.keys[0]!.guard;
      const crew = [...awake, ...(guard === null ? [] : [guard])];
      const cells = new Map([
        [crew[0]!, near],
        [crew[1]!, lit[0]],
        ...(crew[2] === undefined ? [] : [[crew[2], lit[1]] as const]),
      ]);
      return {
        ...st,
        unitSec: 90,
        lamp: config.lampA * 0.62,
        hero: { ...st.hero, cell: hero, intent: step },
        aim: { mode: 'dir' },
        angle,
        keys: st.keys.map((k, i) => (i ? k : { ...k, taken: true })),
        statues: st.statues.map((o) =>
          cells.has(o.id)
            ? {
                ...o,
                cell: cells.get(o.id)!,
                asleep: false,
                wakeAt: null,
                clock: config.statueStepA * 0.5,
                reach: o.id === crew[0] ? 1 : 4,
                moves: 5,
              }
            : o,
        ),
      };
    });
    round.act({ type: 'AIM_DIR', angle });
    app.stage!.scene.showRound(round);
    // взятый ключ уже долетел до плашки
    Object.assign(app, { carried: { keys: 1, lost: false } });
    (app as unknown as { sync: () => void }).sync();
  }, s);
