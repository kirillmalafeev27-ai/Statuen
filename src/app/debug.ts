/** Отладочная панель (план 13.7): только dev-сборка, клавиша ` */
import { balance } from '../config/balance';
import { palette } from '../config/palette';
import { beamPolygon } from '../core/beam';
import { LateTable } from '../core/answers';
import { botAim, botPlan, type BotPlan } from '../core/bots';
import { dangerRatio } from '../core/danger';
import { CELLS, ptOf } from '../core/hall';
import { chargeOf } from '../core/lamp';
import { beamInput, type GameState } from '../core/state';
import { nextStep } from '../core/statues';
import { AiQuestionProvider } from '../shared/questions/AiQuestionProvider';
import type { App } from './App';

/** То, чем пользуются сквозные тесты: сама игра и бот, который знает хорошие ходы */
export interface DevTools {
  __statuen: App;
  __dev: {
    balance: typeof balance;
    /** что сделал бы внимательный игрок: куда шагнуть и куда светить */
    plan: (s: GameState) => BotPlan & { aim: number };
  };
}

/** Таблица «успею ли» зависит только от темпа игрока */
const tables = new Map<string, LateTable>();
function tableFor({ unitSec, accuracy }: GameState): LateTable {
  const key = `${unitSec}:${accuracy}`;
  let t = tables.get(key);
  const medianSec = unitSec - balance.pace.unitOverheadSec;
  if (!t) tables.set(key, (t = new LateTable({ medianSec, p: accuracy }, unitSec, 6000)));
  return t;
}

/** Вернёт функцию «убрать за собой» */
export function attachDebug(app: App): () => void {
  const plan = (s: GameState): BotPlan & { aim: number } => ({
    ...botPlan(s, 'careful', tableFor(s)),
    aim: botAim(s, 'careful', tableFor(s)),
  });
  Object.assign(window, { __statuen: app, __dev: { balance, plan } } satisfies DevTools);
  const { ui, black } = palette;
  const box = document.createElement('div');
  box.hidden = true;
  box.style.cssText = `position:absolute;left:6px;top:70px;z-index:9;padding:8px 10px;background:${black}d8;color:${ui.text};font:12px/1.45 ui-monospace,monospace;user-select:text;pointer-events:auto;max-width:290px`;
  const text = document.createElement('pre');
  text.style.cssText = 'margin:0 0 6px;white-space:pre-wrap';
  box.append(text);
  app.root.append(box);

  const btn = (label: string, f: () => void): void => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = `margin:2px;padding:3px 7px;background:${ui.header};color:${ui.text};font:inherit;cursor:pointer`;
    b.addEventListener('click', () => {
      f();
      b.blur();
    });
    box.append(b);
  };

  let halted = false;
  let showBeam = false;
  let showBot = false;
  const over = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  over.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:8';
  app.root.append(over);

  btn('стоп статуи', () => {
    halted = !halted;
  });
  btn('мигнуть', () => app.round?.patch((s) => ({ ...s, lamp: 0.001 })));
  btn('разбудить всех', () =>
    app.round?.patch((s) => ({
      ...s,
      statues: s.statues.map((st) => (st.asleep ? { ...st, wakeAt: s.time + 0.05 } : st)),
    })),
  );
  btn('все ключи', () =>
    app.round?.patch(
      (s) => ({ ...s, keys: s.keys.map((k) => ({ ...k, taken: true })) }),
      [{ type: 'EXIT_OPEN' }],
    ),
  );
  btn('луч и центры', () => {
    showBeam = !showBeam;
  });
  btn('путь бота', () => {
    showBot = !showBot;
  });
  btn('открыть залы', () => app.progress.openAll());
  btn('забыть уроки', () => window.localStorage.removeItem('statues:progress'));
  btn('тест света и контраста', () => window.open('?scene=hall', '_blank'));

  const mark = (tag: string, attrs: Record<string, string>): void => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    over.append(n);
  };
  /** Многоугольник луча берётся из тех же функций, что и правила: расхождение с картинкой видно сразу */
  const drawOver = (): void => {
    over.replaceChildren();
    const { round, stage } = app;
    if (!round || !stage || (!showBeam && !showBot)) return;
    const { scene } = stage;
    const { state } = round;
    const at = (x: number, y: number): [number, number] => {
      const p = scene.o.at({ x, y });
      const r = scene.cellRect(0);
      const z = scene.o.at(ptOf(0));
      return [r.x + (p.x - z.x + 0.5) * r.w, r.y + (p.y - z.y + 0.5) * r.h];
    };
    if (showBeam) {
      const pts = beamPolygon(beamInput(state)).map((p) => at(p.x, p.y).join(','));
      mark('polygon', { points: pts.join(' '), fill: 'none', stroke: palette.key, 'stroke-width': '1.5' });
      for (let c = 0; c < CELLS; c++) {
        const [x, y] = at(ptOf(c).x, ptOf(c).y);
        mark('circle', { cx: String(x), cy: String(y), r: '1.6', fill: palette.white });
      }
    }
    if (showBot) {
      const { path } = plan(state);
      path.forEach((c, i) => {
        const [x, y] = at(ptOf(c).x, ptOf(c).y);
        mark('circle', {
          cx: String(x),
          cy: String(y),
          r: String(9 - Math.min(5, i)),
          fill: `${palette.exit}aa`,
        });
      });
    }
  };

  const refresh = (): void => {
    const { round } = app;
    if (halted && round?.running && !round.state.paused)
      // статуи и фонарь стоят, а отвечать и ходить можно
      round.patch((s) => ({
        ...s,
        lamp: s.config.lampA,
        statues: s.statues.map((st) => ({ ...st, clock: 0 })),
      }));
    drawOver();
    if (box.hidden) return;
    const { quiz } = app;
    const book = quiz.paces.bookOf(quiz.topics?.expects ?? 'bank', quiz.config);
    const pace = quiz.paces.tracker(book).pace;
    const lines = [
      `FPS   ${app.quality.fps.toFixed(0)}   арт ${Math.round(app.stage?.shop.spentMs ?? 0)} мс, ${app.stage?.shop.density ?? 0} px`,
      `T_med ${pace.tMedSec.toFixed(2)} с   p ${pace.accuracy.toFixed(2)}   (${book})`,
    ];
    if (quiz.topics instanceof AiQuestionProvider) {
      const { queues, lastError } = quiz.topics;
      for (const s of queues) lines.push(`${s.key}: ${s.size}${s.busy ? ' …' : ''}${s.dead ? ' ✕' : ''}`);
      if (lastError) lines.push(lastError);
    }
    if (round) {
      const { state } = round;
      lines.push(
        `сид   ${state.hall.seed}`,
        `A     ${state.unitSec.toFixed(2)} с`,
        `заряд ${Math.round(chargeOf(state) * 100)}%  (${state.lamp.toFixed(2)} A)`,
        ...state.statues.map(
          (st) =>
            `${st.id} ${st.kind.padEnd(9)} ${st.asleep ? 'спит' : `${st.lit ? 'свет' : 'тьма'} ${st.clock.toFixed(2)}`}  ${nextStep(state, st.id).steps} ш  r ${dangerRatio(state, st.id).toFixed(2)}`,
        ),
        `${app.status}${halted ? '  СТОП' : ''}`,
      );
    }
    text.textContent = lines.join('\n');
  };
  const timer = setInterval(refresh, 120);
  const toggle = (e: KeyboardEvent): void => {
    if (e.code !== 'Backquote') return;
    box.hidden = !box.hidden;
    refresh();
  };
  window.addEventListener('keydown', toggle);
  return () => {
    clearInterval(timer);
    window.removeEventListener('keydown', toggle);
  };
}
