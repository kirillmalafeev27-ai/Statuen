/**
 * Список всего, что рисуется при запуске (план 7.3.3). У каждой картинки строковый ключ и рамка в
 * единицах рецепта; точка (0, 0) рецепта — точка привязки спрайта. Чтобы заменить процедурный арт
 * рисованным, достаточно положить PNG под тем же ключом.
 */
import { alpha, litPaint, nightPaint, palette, type Paint } from '../config/palette';
import type { HallId } from '../config/levels';
import {
  EXHIBIT_KINDS,
  LOST_KINDS,
  PATTERN_KINDS,
  STATUE_KINDS,
  type ExhibitKind,
  type LostKind,
  type PatternKind,
  type StatueKind,
} from '../core/hall';
import { sfx, SFX, type Sfx, type SfxLang } from '../i18n/sfx.de';
import {
  ellipse,
  fill,
  flatShape,
  ink,
  mulberry32,
  place,
  polygon,
  star,
  titleLetters,
} from '../shared/retroKit';
import {
  doorSize,
  drawDawnWindow,
  drawDoorOpen,
  drawPlaque,
  PLAQUE,
  windowSize,
  type HallPlan,
} from './recipes/hall';
import { Figure, type EyesAt } from './recipes/figure';
import { drawColumn, drawPedestal, drawShowcase, drawSlab } from './recipes/furniture';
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
  type HeroCoat,
  type HeroMood,
  type HeroPose,
} from './recipes/hero';
import { drawStatue, POSES, type Pose } from './recipes/statues';
import {
  drawArrow,
  drawCorners,
  drawCrack,
  drawEyes,
  drawKey,
  drawLost,
  drawPrint,
  drawRing,
  drawSpot,
  EYE_STATES,
  type EyeState,
} from './recipes/things';

type Ctx = CanvasRenderingContext2D;
export type Shade = 'night' | 'lit';
export type Box = readonly [x: number, y: number, w: number, h: number];

export interface Recipe {
  name: string;
  box: Box;
  draw: (ctx: Ctx) => void;
}

export const COLUMN_VARIANTS = 3;
export const CHIPS = 6;

/** Ключи картинок */
export const keys = {
  statue: (kind: StatueKind, pose: Pose, shade: Shade): string => `statue:${kind}:${pose}:${shade}`,
  pedestal: (pattern: PatternKind, shade: Shade): string => `pedestal:${pattern}:${shade}`,
  slab: (pattern: PatternKind, shade: Shade): string => `slab:${pattern}:${shade}`,
  column: (variant: number, shade: Shade): string => `column:${variant % COLUMN_VARIANTS}:${shade}`,
  showcase: (exhibit: ExhibitKind, shade: Shade): string => `showcase:${exhibit}:${shade}`,
  key: (pattern: PatternKind | null): string => `key:${pattern ?? 'plain'}`,
  lost: (kind: LostKind): string => `lost:${kind}`,
  eyes: (state: EyeState): string => `eyes:${state}`,
  ring: (shade: Shade): string => `ring:${shade}`,
  crack: (shade: Shade): string => `crack:${shade}`,
  print: 'print',
  spotKey: 'spot:key',
  spotLost: 'spot:lost',
  mark: 'mark',
  arrow: 'arrow',
  lock: (shade: Shade): string => `lock:${shade}`,
  digit: (n: number): string => `digit:${Math.min(20, n)}`,
  door: 'door:open',
  dawnWindow: 'window:dawn',
  plaque: (on: boolean): string => `plaque:${on ? 'on' : 'off'}`,
  hero: (part: HeroPart, coat: HeroCoat): string => `hero:${part}:${coat}`,
  word: (word: Sfx): string => `word:${word}`,
  chip: (i: number): string => `chip:${i % CHIPS}`,
  confetti: (i: number): string => `confetti:${i % 5}`,
  sparkStar: 'spark:star',
  drop: 'drop',
  puff: 'puff',
  plate: 'plate',
} as const;

export type HeroPart =
  | 'leg'
  | 'body'
  | 'bodyBack'
  | 'arm'
  | 'lamp'
  | 'lampPress'
  | 'knot'
  | 'knotBack'
  | `cap:${HeadView}`
  | `head:${HeadView}:${HeroMood}`
  | `whole:${HeroPose}`;

const paints = (hall: HallId): readonly [Shade, Paint][] => [
  ['night', nightPaint(hall)],
  ['lit', litPaint(hall)],
];

/** Глаза каждой статуи в каждой позе: узнаются при рисовании */
export type EyeMap = Map<string, EyesAt>;
export const eyeKey = (kind: StatueKind, pose: Pose): string => `${kind}:${pose}`;

const HEROES: readonly [HeroPart, Box, (p: HeroPen) => void][] = [
  ['leg', [-14, -10, 36, 40], heroLeg],
  ['body', [-36, -54, 72, 72], (p) => heroBody(p, false)],
  ['bodyBack', [-36, -54, 72, 72], (p) => heroBody(p, true)],
  ['arm', [-14, -12, 36, 56], heroArm],
  ['lamp', [-12, -20, 76, 42], (p) => heroLampArm(p, false)],
  ['lampPress', [-12, -20, 76, 42], (p) => heroLampArm(p, true)],
  ['knot', [-26, -10, 52, 28], (p) => heroKnot(p, false)],
  ['knotBack', [-26, -10, 52, 28], (p) => heroKnot(p, true)],
  ...(['front', 'side', 'back'] as const).map(
    (v) =>
      [`cap:${v}`, [-42, -70, 92, 54], (p: HeroPen) => heroCap(p, v)] as [
        HeroPart,
        Box,
        (p: HeroPen) => void,
      ],
  ),
  ...(['front', 'side', 'back'] as const).flatMap((v) =>
    (['calm', 'blink', 'scared', 'happy'] as const)
      .filter((m) => v !== 'back' || m === 'calm')
      .map(
        (m) =>
          [`head:${v}:${m}`, [-36, -48, 72, 60], (p: HeroPen) => heroHead(p, v, m)] as [
            HeroPart,
            Box,
            (p: HeroPen) => void,
          ],
      ),
  ),
];

/** Всё, что не зависит от зала */
export function baseRecipes(eyes: EyeMap): Recipe[] {
  const out: Recipe[] = [];
  const add = (name: string, box: Box, draw: (ctx: Ctx) => void): void => {
    out.push({ name, box, draw });
  };
  for (const [shade, p] of paints('foyer')) {
    for (const kind of STATUE_KINDS)
      for (const pose of POSES)
        add(keys.statue(kind, pose, shade), [-70, -204, 146, 220], (ctx) => {
          const f = new Figure(ctx, p);
          drawStatue(f, kind, pose);
          eyes.set(eyeKey(kind, pose), f.eyes);
        });
    for (const pattern of PATTERN_KINDS)
      add(keys.pedestal(pattern, shade), [-52, -48, 104, 62], (ctx) => drawPedestal(ctx, p, pattern));
    add(keys.ring(shade), [-40, -22, 80, 44], (ctx) => drawRing(ctx, p));
    add(keys.crack(shade), [-36, -26, 74, 52], (ctx) =>
      drawCrack(ctx, shade === 'lit' ? palette.hero.ink : palette.night.pedestalMark),
    );
    add(keys.lock(shade), [-54, -98, 108, 196], (ctx) =>
      drawCorners(ctx, 47, 91, 18, shade === 'lit' ? palette.hero.ink : palette.ui.prompt, 5),
    );
  }
  for (const pattern of [null, ...PATTERN_KINDS])
    add(keys.key(pattern), [-44, -54, 88, 104], (ctx) => drawKey(ctx, pattern));
  for (const kind of LOST_KINDS) add(keys.lost(kind), [-44, -46, 88, 92], (ctx) => drawLost(ctx, kind));
  for (const state of EYE_STATES) add(keys.eyes(state), [-36, -26, 72, 52], (ctx) => drawEyes(ctx, state));
  add(keys.spotKey, [-50, -32, 100, 64], (ctx) => drawSpot(ctx, palette.key));
  add(keys.spotLost, [-50, -32, 100, 64], (ctx) => drawSpot(ctx, palette.lost));
  add(keys.print, [-14, -20, 34, 40], (ctx) => drawPrint(ctx, palette.ui.prompt));
  add(keys.mark, [-52, -52, 104, 104], (ctx) => {
    ctx.shadowColor = alpha(palette.page.deep, 0.9);
    ctx.shadowBlur = 7;
    drawCorners(ctx, 44, 44, 15, palette.white, 6);
  });
  add(keys.arrow, [-26, -28, 52, 56], (ctx) => {
    ctx.shadowColor = alpha(palette.page.deep, 0.9);
    ctx.shadowBlur = 7;
    drawArrow(ctx, palette.white);
  });
  for (let n = 1; n <= 20; n++)
    add(keys.digit(n), [-22, -18, 44, 36], (ctx) => {
      const w = n > 9 ? 17 : 12.5;
      flatShape(ctx, polygon([-w, -12], [w + 1, -13], [w, 12], [-w - 1, 13]), {
        fill: palette.ui.prompt,
        ink: palette.hero.ink,
        w: 2.2,
        amp: 0,
      });
      ctx.fillStyle = palette.ui.ink;
      ctx.font = '900 20px Rubik, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(n), 0, 7.2);
    });
  for (const on of [false, true])
    add(keys.plaque(on), [-PLAQUE.w / 2 - 5, -PLAQUE.h / 2 - 5, PLAQUE.w + 10, PLAQUE.h + 10], (ctx) =>
      drawPlaque(ctx, on),
    );
  for (const [part, box, draw] of HEROES)
    for (const coat of ['rim', 'color'] as const)
      add(keys.hero(part, coat), box, (ctx) => draw(new HeroPen(ctx, coat)));
  for (const pose of ['caught', 'won', 'hello'] as const)
    for (const coat of ['rim', 'color', 'stone'] as const)
      if (pose === 'caught' || coat !== 'stone')
        add(keys.hero(`whole:${pose}`, coat), [-58, -152, 140, 162], (ctx) =>
          heroWhole(new HeroPen(ctx, coat), pose),
        );
  // табличка «Der Nachtwächter» к финалу
  add(keys.plate, [-66, -26, 132, 54], (ctx) => {
    flatShape(ctx, polygon([-60, -20], [60, -21], [62, 20], [-61, 21]), {
      fill: palette.ui.gold,
      side: palette.ui.goldDeep,
      shade: 4,
      ink: palette.ui.ink,
      w: 2.8,
      amp: 0.5,
    });
    ctx.fillStyle = palette.ui.ink;
    ctx.textAlign = 'center';
    ctx.font = '700 11px Rubik, sans-serif';
    ctx.fillText('Der', 0, -6);
    ctx.font = '900 14.5px Rubik, sans-serif';
    ctx.fillText('Nachtwächter', 0, 11);
  });
  // крошка, конфетти, звёздочки, пыль
  for (let i = 0; i < CHIPS; i++)
    add(keys.chip(i), [-9, -9, 18, 18], (ctx) => {
      const r = mulberry32(i * 31 + 7);
      const a = Array.from({ length: 5 }, (_, k) => {
        const t = (k / 5) * Math.PI * 2 + r() * 0.7;
        const d = 3.6 + r() * 3.6;
        return [Math.cos(t) * d, Math.sin(t) * d] as const;
      });
      flatShape(ctx, polygon(...a), {
        fill: palette.night.statue,
        side: palette.night.statueSide,
        shade: 2.4,
        amp: 0,
      });
    });
  const papers = [
    palette.titles[0],
    palette.titles[1],
    palette.titles[2],
    palette.titles[3],
    palette.ui.card,
  ];
  papers.forEach((c, i) =>
    add(keys.confetti(i), [-9, -9, 18, 18], (ctx) => {
      if (i % 2) fill(ctx, place(star(7.5, 5), 0, 0), c);
      else fill(ctx, polygon([-6, -3.4], [6, -4], [5.4, 3.6], [-6, 3]), c);
    }),
  );
  add(keys.sparkStar, [-12, -12, 24, 24], (ctx) => {
    fill(ctx, star(10, 5, 0.42), palette.white);
  });
  add(keys.drop, [-7, -10, 14, 20], (ctx) => {
    const drop =
      'M0 -8 C3 -3 5.4 0 5.4 3.4 C5.4 6.6 3 8.6 0 8.6 C-3 8.6 -5.4 6.6 -5.4 3.4 C-5.4 0 -3 -3 0 -8 Z';
    fill(ctx, drop, palette.hero.sweat);
    ink(ctx, drop, palette.hero.ink, { w: 1.5, off: [0, 0] });
    fill(ctx, ellipse(-1.8, 3.4, 1.3, 2), palette.white);
  });
  add(keys.puff, [-16, -12, 32, 24], (ctx) => {
    ctx.globalAlpha = 0.85;
    fill(ctx, [...ellipse(-6, 2, 8, 6), ...ellipse(4, 0, 9, 7), ...ellipse(-1, -4, 7, 5)], palette.white);
    ctx.globalAlpha = 1;
    ink(ctx, 'M-8 5 Q0 9 9 4', palette.night.glassShine, { w: 1.4, off: [0, 0] });
  });
  return out;
}

/** Мебель зала и слова: пекутся заново, когда меняется зал или язык */
export function hallRecipes(plan: HallPlan): Recipe[] {
  const { hall, wall } = plan;
  const out: Recipe[] = [];
  for (const [shade, p] of paints(hall)) {
    for (let v = 0; v < COLUMN_VARIANTS; v++)
      out.push({
        name: keys.column(v, shade),
        box: [-52, -208, 104, 216],
        draw: (ctx) => drawColumn(ctx, p, hall, v),
      });
    for (const pattern of PATTERN_KINDS)
      out.push({
        name: keys.slab(pattern, shade),
        box: [-48, -28, 96, 56],
        draw: (ctx) => drawSlab(ctx, p, pattern),
      });
    for (const e of EXHIBIT_KINDS)
      out.push({
        name: keys.showcase(e, shade),
        box: [-48, -130, 96, 136],
        draw: (ctx) => drawShowcase(ctx, p, e),
      });
  }
  const door = doorSize(plan);
  const high = door.h * (door.arch ? 1.06 : 1) + 5;
  out.push({
    name: keys.door,
    box: [-door.w / 2 - 4, -high, door.w + 8, high + 6],
    draw: (ctx) => drawDoorOpen(ctx, door),
  });
  const [w, tall] = windowSize(wall);
  out.push({
    name: keys.dawnWindow,
    box: [-w / 2 - 14, -tall / 2 - 20, w + 28, tall + 36],
    draw: (ctx) => drawDawnWindow(ctx, litPaint(hall), wall),
  });
  return out;
}

/** Слово-титр: картинка под своим размером шрифта */
export const WORD_SIZE = 40;
export const wordCanvas = (word: Sfx, lang: SfxLang, px: number): HTMLCanvasElement =>
  titleLetters(sfx[word][lang], {
    size: px,
    colors: palette.titles,
    letter: palette.titleInk,
    shadow: palette.ui.ink,
  });
export { SFX };
