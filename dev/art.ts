/** Стенд арта: ?sheet=statues|hero|things|hall… Только для разработки, в сборку не входит */
import { balance } from '../src/config/balance';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/900.css';
import { litPaint, nightPaint, palette } from '../src/config/palette';
import { EXHIBIT_KINDS, LOST_KINDS, PATTERN_KINDS, STATUE_KINDS, type StatueKind } from '../src/core/hall';
import { drawColumn, drawPedestal, drawShowcase, drawSlab } from '../src/art/recipes/furniture';
import {
  drawCorners,
  drawArrow,
  drawCrack,
  drawExhibit,
  drawEyes,
  drawKey,
  drawLost,
  drawPrint,
  drawRing,
  drawSpot,
  EYE_STATES,
} from '../src/art/recipes/things';
import { levels, type HallId } from '../src/config/levels';
import {
  doorSize,
  drawDoorOpen,
  drawHall,
  drawPlaque,
  hallBounds,
  type HallPlan,
} from '../src/art/recipes/hall';
import { Figure } from '../src/art/recipes/figure';
import { drawStatue, POSES } from '../src/art/recipes/statues';
import {
  HeroPen,
  heroArm,
  heroBody,
  heroCap,
  heroHead,
  heroKnot,
  heroLampArm,
  heroLeg,
  heroWhole,
  type HeadView,
  type HeroMood,
} from '../src/art/recipes/hero';

const q = new URLSearchParams(location.search);
const sheet = q.get('sheet') ?? 'statues';
const k = Number(q.get('k') ?? 1.6);

const canvas = document.createElement('canvas');
document.body.append(canvas);
const ctx = canvas.getContext('2d')!;
const size = (w: number, h: number): void => {
  canvas.width = w;
  canvas.height = h;
};

function statues(): void {
  const only = q.get('kind');
  const kinds: readonly StatueKind[] = only ? (only.split(',') as StatueKind[]) : STATUE_KINDS;
  const [cw, ch] = [135 * k, 200 * k];
  size(cw * 8, ch * kinds.length);
  kinds.forEach((kind, r) =>
    [palette.night, litPaint('foyer')].forEach((p, half) =>
      POSES.forEach((pose, c) => {
        const x = (half * 4 + c) * cw;
        const y = r * ch;
        ctx.fillStyle = (r + c) % 2 ? p.floorA : p.floorB;
        ctx.fillRect(x, y, cw, ch);
        ctx.save();
        ctx.translate(x + cw / 2, y + ch * 0.93);
        ctx.scale(k, k);
        const f = new Figure(ctx, p);
        drawStatue(f, kind, pose);
        if (!half && pose !== 'asleep') {
          ctx.translate(f.eyes.x, f.eyes.y);
          ctx.rotate(f.eyes.tilt);
          ctx.fillStyle = palette.eyes[pose === 'far' ? 'calm' : pose === 'half' ? 'warn' : 'danger'];
          for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(s * 9.5 * f.eyes.size, 0, 5 * f.eyes.size, 3.4 * f.eyes.size, 0, 0, 7);
            ctx.fill();
          }
        }
        ctx.restore();
      }),
    ),
  );
}

/** Собранный сторож: сначала кант всех деталей, потом сами детали */
function rig(view: HeadView, mood: HeroMood, aim: number, flip: boolean): void {
  for (const coat of ['rim', 'color'] as const) {
    const p = new HeroPen(ctx, coat);
    const up = view === 'back';
    const arm = (): void =>
      p.at(flip ? -14 : 14, -64, aim, () => heroLampArm(p, false), 1, Math.cos(aim) < 0 ? -1 : 1);
    p.at(-10, -24, 0.05, () => heroLeg(p), -1, 1);
    p.at(10, -24, -0.05, () => heroLeg(p));
    if (up) arm();
    p.at(flip ? 19 : -19, -65, 0.12, () => heroArm(p), flip ? 1 : -1, 1);
    p.at(0, -26, 0, () => heroBody(p, up));
    p.at(
      0,
      -72,
      0,
      () => {
        heroHead(p, view, mood);
        heroCap(p, view);
        heroKnot(p, up);
      },
      flip ? -1 : 1,
      1,
    );
    if (!up) arm();
  }
}

function hero(): void {
  const [cw, ch] = [150 * k, 175 * k];
  size(cw * 8, ch * 3);
  const p0 = [palette.night, litPaint('foyer')];
  const cell = (c: number, r: number, draw: () => void): void => {
    const p = p0[c % 2]!;
    ctx.fillStyle = p.floorB;
    ctx.fillRect(c * cw, r * ch, cw, ch);
    ctx.save();
    ctx.translate(c * cw + cw / 2, r * ch + ch * 0.93);
    ctx.scale(k, k);
    draw();
    ctx.restore();
  };
  const views: [HeadView, HeroMood, number, boolean][] = [
    ['side', 'calm', 0, false],
    ['side', 'blink', Math.PI, true],
    ['back', 'calm', -Math.PI / 2, false],
    ['front', 'scared', Math.PI / 2, false],
  ];
  views.forEach((v, i) => {
    cell(i * 2, 0, () => rig(...v));
    cell(i * 2 + 1, 0, () => rig(...v));
  });
  (['hello', 'caught', 'won'] as const).forEach((pose, i) => {
    for (const c of [0, 1])
      cell(i * 2 + c, 1, () => {
        heroWhole(new HeroPen(ctx, 'rim'), pose);
        heroWhole(new HeroPen(ctx, 'color'), pose);
      });
    for (const c of [0, 1])
      cell(i * 2 + c, 2, () => {
        heroWhole(new HeroPen(ctx, 'rim'), pose);
        heroWhole(new HeroPen(ctx, 'stone'), pose);
      });
  });
}

function things(): void {
  const [cw, ch] = [105 * k, 130 * k];
  size(cw * 14, ch * 2.7 + 680 * k);
  const at = (c: number, y: number, h: number, base: number, lit: boolean, draw: () => void, w = 1): void => {
    const p = lit ? litPaint('foyer') : palette.night;
    ctx.fillStyle = p.floorB;
    ctx.fillRect(c * cw, y, cw * w, h);
    ctx.save();
    ctx.translate((c + w / 2) * cw, y + h * base);
    ctx.scale(k, k);
    draw();
    ctx.restore();
  };
  const paintOf = (lit: boolean): (typeof palette)['night'] => (lit ? litPaint('foyer') : palette.night);
  EXHIBIT_KINDS.forEach((e, i) =>
    [false, true].forEach((lit, j) =>
      at(i + j * 7, 0, ch, 0.9, lit, () => {
        ctx.scale(1.7, 1.7);
        drawExhibit(ctx, paintOf(lit), e);
      }),
    ),
  );
  LOST_KINDS.forEach((e, i) =>
    at(i, ch, ch, 0.5, i % 2 > 0, () => {
      drawSpot(ctx, palette.lost);
      drawLost(ctx, e);
    }),
  );
  [null, ...PATTERN_KINDS].forEach((e, i) =>
    at(8 + i, ch, ch, 0.5, i % 2 > 0, () => {
      drawSpot(ctx, palette.key);
      drawKey(ctx, e);
    }),
  );
  EYE_STATES.forEach((e, i) =>
    at(i, ch * 2, ch * 0.6, 0.5, false, () => {
      ctx.scale(2, 2);
      drawEyes(ctx, e);
    }),
  );
  [false, true].forEach((lit, j) => {
    const p = paintOf(lit);
    at(3 + j, ch * 2, ch * 0.6, 0.5, lit, () => drawRing(ctx, p));
    at(5 + j, ch * 2, ch * 0.6, 0.5, lit, () => drawCrack(ctx, p.ringLine));
    at(7 + j, ch * 2, ch * 0.6, 0.5, lit, () => drawPrint(ctx, p.ringLine));
    at(9 + j, ch * 2, ch * 0.6, 0.5, lit, () => {
      drawCorners(ctx, 40, 34, 14, palette.white);
      drawArrow(ctx, palette.white);
    });
    at(11 + j, ch * 2, ch * 0.6, 0.5, lit, () => drawSlab(ctx, p, 'star'));
  });
  const y0 = ch * 2.7;
  levels.forEach((l, i) =>
    [false, true].forEach((lit, j) =>
      at(i + j * 7, y0, 250 * k, 0.94, lit, () => {
        const p = lit ? litPaint(l.hall) : palette.night;
        ctx.fillStyle = p.floorA;
        ctx.fillRect(-60, -300, 120, 300);
        drawColumn(ctx, p, l.hall, i);
      }),
    ),
  );
  const y1 = y0 + 250 * k;
  EXHIBIT_KINDS.forEach((e, i) =>
    [false, true].forEach((lit, j) =>
      at(i + j * 7, y1, 170 * k, 0.94, lit, () => drawShowcase(ctx, paintOf(lit), e)),
    ),
  );
  PATTERN_KINDS.forEach((e, i) =>
    [false, true].forEach((lit, j) => {
      at(
        i + j * 7 + 0.3,
        y1 + 170 * k,
        250 * k,
        0.9,
        lit,
        () => {
          const p = paintOf(lit);
          drawPedestal(ctx, p, e);
          ctx.translate(0, -36);
          drawStatue(new Figure(ctx, p), STATUE_KINDS[i + 3 * j]!, 'asleep');
        },
        1.3,
      );
    }),
  );
}

/** ?sheet=hall&hall=foyer,vases&land=1&low=1&seed=3 */
function hall(): void {
  const names = (q.get('hall') ?? 'foyer').split(',') as HallId[];
  const land = q.has('land');
  const plans = names.map((name): HallPlan => ({
    hall: name,
    cols: land ? 10 : 8,
    rows: land ? 8 : 10,
    wall: q.has('low') ? 62 : 172,
    side: 30,
    front: 34,
    door: land ? { wall: 'right', at: 3 } : { wall: 'top', at: 4 },
    doorDepth: balance.view.doorCells * 100,
    seed: Number(q.get('seed') ?? 1),
  }));
  const b = hallBounds(plans[0]!);
  size((b.w + 20) * k * (q.has('one') || q.has('dark') ? 1 : 2) * plans.length, (b.h + 20) * k);
  ctx.scale(k, k);
  let x = 10;
  for (const plan of plans)
    for (const [i, p] of [nightPaint(plan.hall), litPaint(plan.hall)].entries()) {
      if (q.has(i ? 'dark' : 'one')) continue;
      ctx.save();
      ctx.translate(x - b.x, 10 - b.y);
      drawHall(ctx, p, plan);
      if (!land) {
        ctx.translate(plan.door.at * 100 + 50, 0);
        const size = doorSize(plan);
        if (p.ink) drawDoorOpen(ctx, size);
        ctx.translate(0, -size.h - 28);
        drawPlaque(ctx, p.ink !== null);
      }
      ctx.restore();
      x += b.w + 20;
      if (q.has('objects')) {
        ctx.save();
        ctx.translate(x - b.w - 20 - b.x, 10 - b.y);
        const at = (cx: number, cy: number, draw: () => void): void => {
          ctx.save();
          ctx.translate(cx * 100 + 50, cy * 100 + 50);
          draw();
          ctx.restore();
        };
        at(1, 2, () => (ctx.translate(0, 40), drawColumn(ctx, p, plan.hall, 1)));
        at(6, 4, () => (ctx.translate(0, 40), drawColumn(ctx, p, plan.hall, 2)));
        at(3, 3, () => (ctx.translate(0, 38), drawShowcase(ctx, p, 'vase')));
        at(
          5,
          7,
          () => (drawRing(ctx, p), ctx.translate(0, 10), drawStatue(new Figure(ctx, p), 'dame', 'half')),
        );
        at(
          2,
          6,
          () => (drawRing(ctx, p), ctx.translate(0, 10), drawStatue(new Figure(ctx, p), 'ritter', 'near')),
        );
        at(4, 5, () => (drawSpot(ctx, palette.key), drawKey(ctx, 'star')));
        ctx.restore();
      }
    }
}

await document.fonts.load('900 40px Rubik');
const t0 = performance.now();
const sheets: Record<string, () => void> = { statues, hero, things, hall };
sheets[sheet]!();
document.title = `ready ${Math.round(performance.now() - t0)} ms`;
