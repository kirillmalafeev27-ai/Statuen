/** Стенд интерфейса: ?sheet=title|posters|paper. Только для разработки */
import '../src/ui/fonts.css';
import '../src/ui/poster.css';
import { levels } from '../src/config/levels';
import { el } from '../src/ui/dom';
import { LivingTitle } from '../src/ui/letters';
import type { Paper } from '../src/ui/paper';
import { posterPair } from '../src/ui/posters';

const q = new URLSearchParams(location.search);
const box = document.getElementById('box')!;
await Promise.all(['400', '700', '900'].map((w) => document.fonts.load(`${w} 40px Rubik`, 'Aя')));
const sheet = q.get('sheet') ?? 'title';
if (sheet === 'title') {
  for (const all of [false, true]) {
    const t = new LivingTitle('Статуи').layout(Number(q.get('size') ?? 96));
    box.append(t.root);
    t.light(() => all);
  }
} else if (sheet === 'posters') {
  for (const l of levels) {
    const { night, lit } = posterPair(
      l.hall,
      l.endless ? '∞' : String(l.id),
      l.id < 6,
      Number(q.get('k') ?? 1),
    );
    box.append(night, lit);
  }
} else {
  const kinds: Paper[] = [
    'panel',
    'header',
    'headerReady',
    'prompt',
    'card',
    'cardGood',
    'cardBad',
    'under',
    'gold',
    'cream',
    'teal',
    'round',
    'roundDark',
    'sheet',
    'sheetPlum',
    'sheetTeal',
    'photo',
    'bubble',
    'hud',
    'strip',
    'stripRed',
    'stripPlum',
    'stripCream',
    'ticket',
    'tag',
    'tagOn',
    'shelf',
    'groove',
  ];
  for (const k of kinds) {
    const big = /panel|sheet|photo|bubble/.test(k);
    const n = el('div', { paper: k, text: k });
    n.style.cssText = `width:${k.startsWith('round') ? 56 : big ? 260 : 180}px;height:${big ? 150 : 56}px;display:grid;place-items:center;font:700 14px Rubik;color:#888`;
    if (k === 'bubble') n.dataset.tail = '40';
    box.append(n);
  }
}
setTimeout(() => (document.title = 'ready'), 300);
