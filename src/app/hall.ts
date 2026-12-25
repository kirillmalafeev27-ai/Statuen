/**
 * Тест света и контраста (план 8.5), только в dev-сборке: `/?scene=hall`. В зале колонны и витрины, три
 * статуи в темноте с разными глазами и две в луче. Контрасты считаются по WCAG с настоящего кадра:
 * пиксели предмета находятся сравнением двух кадров — с ним и без него.
 */
import '../ui/fonts.css';
import { palette } from '../config/palette';
import type { HallId, LevelConfig } from '../config/levels';
import { isLit } from '../core/beam';
import type { DangerLevel } from '../core/events';
import { cellAt, ptOf, type Hall } from '../core/hall';
import { beamInput } from '../core/state';
import { Round } from '../game/Round';
import { Stage } from './Stage';

const level: LevelConfig = {
  id: 99,
  hall: 'foyer',
  endless: false,
  awake: 5,
  keys: 2,
  guards: 0,
  statueStepA: 2,
  beamDeg: 90,
  lampA: 3,
  columns: 4,
  showcases: 3,
  hints: 'none',
};

const hall: Hall = {
  seed: 7,
  start: cellAt(4, 7),
  exit: cellAt(5, 0),
  columns: [cellAt(1, 5), cellAt(6, 5), cellAt(2, 2), cellAt(6, 9)],
  showcases: [
    { cell: cellAt(4, 2), exhibit: 'vase' },
    { cell: cellAt(1, 7), exhibit: 'crown' },
    { cell: cellAt(7, 7), exhibit: 'helmet' },
  ],
  keys: [
    { cell: cellAt(6, 8), pattern: 'rhomb', guard: null },
    { cell: cellAt(2, 9), pattern: 'star', guard: null },
  ],
  statues: [
    { kind: 'dame', cell: cellAt(3, 4), pattern: null },
    { kind: 'athlet', cell: cellAt(5, 4), pattern: null },
    { kind: 'ritter', cell: cellAt(1, 6), pattern: null },
    { kind: 'gelehrter', cell: cellAt(6, 6), pattern: null },
    { kind: 'koechin', cell: cellAt(4, 9), pattern: null },
  ],
  lost: { cell: cellAt(3, 8), kind: 'teddy' },
};
/** глаза тёмных статуй: заданы вручную, чтобы в кадре были все три вида */
const EYES: Record<number, DangerLevel> = { 2: 'calm', 3: 'warn', 4: 'danger' };

export interface Contrasts {
  statueToFloor: number;
  statueToColumn: number;
  beamToFloor: number;
  inkToBeam: number;
  eyesCalm: number;
  eyesWarn: number;
  eyesDanger: number;
  keyToFloor: number;
  lostToFloor: number;
}

export interface HallTools {
  contrasts: () => Promise<Contrasts>;
  /** у каких статуй сейчас световая картинка и кто в луче по правилам */
  agreement: () => { drawn: number[]; rules: number[] };
  /** сколько пикселей освещённой статуи изменилось за `ms` */
  stillness: (ms: number) => Promise<number>;
}

type Rgb = [number, number, number];
const lum = ([r, g, b]: Rgb): number => {
  const f = (v: number): number =>
    v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: Rgb, b: Rgb): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const mean = (list: readonly Rgb[]): Rgb => {
  const s: Rgb = [0, 0, 0];
  for (const c of list) for (let i = 0; i < 3; i++) s[i]! += c[i]!;
  return s.map((v) => v / Math.max(1, list.length)) as Rgb;
};
const fromHex = (c: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16)) as Rgb;

const differs = (a: ImageData, b: ImageData, i: number): number =>
  Math.abs(a.data[i]! - b.data[i]!) +
  Math.abs(a.data[i + 1]! - b.data[i + 1]!) +
  Math.abs(a.data[i + 2]! - b.data[i + 2]!);

interface Showable {
  setVisible: (on: boolean) => unknown;
}

export async function showHall(box: HTMLElement, q: URLSearchParams): Promise<void> {
  await Promise.all(['400', '700', '900'].map((w) => document.fonts.load(`${w} 32px Rubik`, 'Aя')));
  // контрасты должны держаться в каждом зале: у каждого свой оттенок ночи и свой пол
  const id = (q.get('hall') ?? 'foyer') as HallId;
  const config: LevelConfig = { ...level, hall: id };
  const w = box.clientWidth;
  const h = box.clientHeight;
  const landscape = w / h >= 1.2;
  const stage = await Stage.create(
    box,
    { w, h, landscape, low: false, field: { x: 0, y: 4, w, h: h - 8 } },
    q.has('low'),
  );
  const { scene } = stage;
  // `live` — всё движется, как в игре: пыль, дымка, фонарь садится
  const live = q.has('live');
  scene.look = { calm: !live, low: false, hints: false };
  await stage.bake(config, hall, { menu: false, low: q.has('low'), words: 'de' });
  const round = new Round(config, hall, { tMedSec: 5, accuracy: 0.8 });
  round.act({ type: 'AIM_DIR', angle: -Math.PI / 2 });
  round.patch((s) => ({
    ...s,
    statues: s.statues.map((st) => ({ ...st, danger: EYES[st.id] ?? 'calm', reach: 3 })),
  }));
  scene.showRound(round);
  if (live) round.start();

  const shot = async (): Promise<ImageData> => {
    const image = await scene.picture();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  };
  const frames = (n: number): Promise<void> =>
    new Promise((done) => {
      const tick = (left: number): void => void (left ? requestAnimationFrame(() => tick(left - 1)) : done());
      tick(n);
    });

  /** Кадр с предметом и без него. Пиксели, которые изменились сильнее всего, и есть предмет */
  const compare = async (
    parts: readonly (Showable | null | undefined)[],
    share = 0.75,
  ): Promise<{ on: Rgb[]; off: Rgb[] }> => {
    const show = (on: boolean): void => parts.forEach((p) => p?.setVisible(on));
    show(true);
    await frames(2);
    const a = await shot();
    show(false);
    await frames(2);
    const b = await shot();
    show(true);
    const list: { i: number; d: number }[] = [];
    for (let i = 0; i < a.data.length; i += 4) {
      const d = differs(a, b, i);
      if (d > 40) list.push({ i, d });
    }
    list.sort((x, y) => y.d - x.d);
    const best = list.slice(0, Math.max(12, Math.round(list.length * share)));
    const px = (f: ImageData, i: number): Rgb => [f.data[i]!, f.data[i + 1]!, f.data[i + 2]!];
    return { on: best.map(({ i }) => px(a, i)), off: best.map(({ i }) => px(b, i)) };
  };
  const tools: HallTools = {
    async contrasts() {
      const { statues, world, beam } = scene as unknown as {
        statues: { body: Showable; eyes: Showable }[];
        world: {
          columns: { image: Showable }[];
          keys: ({ image: Showable } | null)[];
          lost: { image: Showable } | null;
        };
        beam: { power: number };
      };
      const [dame, , ritter, gelehrter, koechin] = statues;
      // за кухаркой только пол: колонна или круг под ногами подсветили бы фон
      const night = await compare([koechin!.body, koechin!.eyes]);
      const column = await compare([world.columns[3]!.image]);
      const lit = await compare([dame!.body], 1);
      // контур — самые тёмные пиксели освещённой статуи
      const dark = [...lit.on].sort((x, y) => lum(x) - lum(y)).slice(0, Math.round(lit.on.length * 0.08));
      // пол в луче и тот же пол, когда фонарь погас: клетки, которых ничто не заслоняет и на боку
      const cells = [cellAt(4, 6), cellAt(4, 5), cellAt(3, 5), cellAt(4, 3)].map((c) => scene.cellRect(c));
      const floor = async (): Promise<Rgb> => {
        await frames(3);
        const f = await shot();
        const k = f.width / w;
        const list: Rgb[] = [];
        for (const r of cells)
          for (let y = r.y + r.h * 0.2; y < r.y + r.h * 0.8; y += 2)
            for (let x = r.x + r.w * 0.2; x < r.x + r.w * 0.8; x += 2) {
              const i = (Math.round(y * k) * f.width + Math.round(x * k)) * 4;
              list.push([f.data[i]!, f.data[i + 1]!, f.data[i + 2]!]);
            }
        return mean(list);
      };
      const bright = await floor();
      beam.power = 0;
      const black = await floor();
      beam.power = 1;
      await frames(2);
      const socket = fromHex(palette.night.socket!);
      // ореол вокруг глаз — не сами глаза: берутся пиксели, которые изменились сильнее всех
      const eyes = async (s: { eyes: Showable }): Promise<number> =>
        ratio(mean((await compare([s.eyes], 0.22)).on), socket);
      // свет под ключом нарисован ради ключа: сравнивается он с обычным ночным полом
      const thing = async (t: { image: Showable }): Promise<number> =>
        ratio(mean((await compare([t.image], 0.6)).on), black);
      return {
        statueToFloor: ratio(mean(night.on), mean(night.off)),
        statueToColumn: ratio(mean(night.on), mean(column.on)),
        beamToFloor: ratio(bright, black),
        inkToBeam: ratio(mean(dark), bright),
        eyesCalm: await eyes(ritter!),
        eyesWarn: await eyes(gelehrter!),
        eyesDanger: await eyes(koechin!),
        keyToFloor: await thing(world.keys[1]!),
        lostToFloor: await thing(world.lost!),
      };
    },
    agreement: () => {
      const input = beamInput(round.state);
      return {
        drawn: scene.drawn.statues.filter((s) => s.lit).map((s) => s.id),
        rules: round.state.statues.filter((s) => isLit(input, ptOf(s.cell))).map((s) => s.id),
      };
    },
    async stillness(ms) {
      // пиксели самой статуи: там, где без неё кадр другой
      const { statues } = scene as unknown as { statues: { body: Showable }[] };
      const a = await shot();
      statues[0]!.body.setVisible(false);
      const bare = await shot();
      statues[0]!.body.setVisible(true);
      const mine = new Set<number>();
      for (let i = 0; i < a.data.length; i += 4) if (differs(a, bare, i) > 60) mine.add(i);
      // край полупрозрачный: сквозь него виден пол, а он темнеет вместе с фонарём
      const row = a.width * 4;
      const own = [...mine].filter((i) => [-8, 8, -2 * row, 2 * row].every((d) => mine.has(i + d)));
      await new Promise((done) => setTimeout(done, ms));
      const b = await shot();
      return own.length < 200 ? NaN : own.filter((i) => differs(a, b, i) > 6).length;
    },
  };
  Object.assign(window, { __hall: tools });
  setTimeout(() => (document.title = 'ready: зал'), 700);
}
