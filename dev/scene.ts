/** Стенд сцены без интерфейса: ?level=1&seed=3&menu&t=2000. Только для разработки */
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/900.css';
import '@fontsource/rubik/cyrillic-900.css';
import { Stage, type StageSize } from '../src/app/Stage';
import { levelById } from '../src/config/levels';
import { generate } from '../src/core/levelGen';
import { MenuShow } from '../src/game/MenuShow';
import { Round } from '../src/game/Round';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => Number(q.get(k) ?? d);
const box = document.getElementById('game')!;
const [w, h] = [innerWidth, innerHeight];
const landscape = w / h >= 1.2;
const size: StageSize = {
  w,
  h,
  landscape,
  low: h < 700,
  field: landscape ? { x: 12, y: 10, w: w * 0.64, h: h - 20 } : { x: 0, y: 48, w, h: h - 48 - 262 },
};
const stage = await Stage.create(box, size, q.has('low'));
const config = levelById(num('level', 1));
if (q.has('menu')) {
  const show = new MenuShow(config.hall, num('seed', 3));
  await stage.bake(show.round.config, show.round.hall, { menu: true, low: false, words: 'de' });
  stage.scene.showMenu(show);
} else {
  const { hall } = generate(config, num('seed', 3));
  const round = new Round(config, hall, { tMedSec: 5, accuracy: 0.8 });
  await stage.bake(config, hall, { menu: false, low: false, words: 'de' });
  stage.scene.onAct = (a) => {
    if (a.kind === 'self') round.act({ type: 'CLEAR_INTENT' });
    else if (a.kind === 'step') {
      round.act({ type: 'SET_INTENT', dir: a.dir });
      if (q.has('walk')) round.act({ type: 'ANSWER', correct: true, timeMs: 900 });
    } else if (a.kind === 'lock') round.act({ type: 'AIM_LOCK', id: a.id });
    else round.act({ type: 'AIM_DIR', angle: a.angle });
  };
  stage.scene.showRound(round);
  if (!q.has('stop')) round.start();
  if (q.has('skip')) round.skip(num('skip', 0));
  if (q.has('intent')) round.act({ type: 'SET_INTENT', dir: num('intent', 0) as 0 });
  if (q.has('hero')) round.patch((s) => ({ ...s, hero: { ...s.hero, cell: num('hero', 0) } }));
  if (q.has('aim')) round.act({ type: 'AIM_DIR', angle: (num('aim', 0) * Math.PI) / 180 });
  if (q.has('hero')) stage.scene.showRound(round);
  Object.assign(window, { round });
}
Object.assign(window, { stage });
setTimeout(
  () => (document.title = `ready bake ${Math.round(stage.shop.spentMs)} ms, density ${stage.shop.density}`),
  num('t', 900),
);
