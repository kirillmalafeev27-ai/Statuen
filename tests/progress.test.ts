import { describe, expect, it, vi } from 'vitest';
import { BeamKeys } from '../src/app/BeamKeys';
import { dueLesson, pairAngle } from '../src/app/lessons';
import { Progress, type LessonId } from '../src/app/progress';
import { SettingsStore } from '../src/app/settings';
import { balance } from '../src/config/balance';
import { levels } from '../src/config/levels';
import { isLit } from '../src/core/beam';
import { byDanger } from '../src/core/danger';
import { ptOf } from '../src/core/hall';
import { beamInput } from '../src/core/state';
import { memoryStorage } from '../src/shared/storage';
import { aim, go, lock, right, run, stateOf } from './helpers';

describe('прогресс (план 4.4)', () => {
  it('первый зал открыт, следующий — после выхода с любым числом звёзд', () => {
    const p = new Progress(memoryStorage());
    expect([1, 2, 3].map((i) => p.isOpen(i))).toEqual([true, false, false]);
    expect(p.finish(1, 0, 60_000).unlocked).toBeNull();
    expect(p.isOpen(2)).toBe(false);
    expect(p.finish(1, 1, 60_000).unlocked).toBe(2);
    expect(p.isOpen(2)).toBe(true);
    expect(p.finish(1, 3, 60_000).unlocked).toBeNull();
    expect(p.frontier).toBe(2);
  });

  it('звёзды не убывают, рекорд — лучшее время победы', () => {
    const p = new Progress(memoryStorage());
    expect(p.finish(1, 3, 90_000)).toMatchObject({ record: false, bestMs: 90_000 });
    expect(p.finish(1, 1, 80_000)).toMatchObject({ record: true, bestMs: 80_000 });
    expect(p.finish(1, 0, 10_000)).toMatchObject({ record: false, bestMs: 80_000 });
    expect(p.stars(1)).toBe(3);
  });

  it('в запасниках без конца рекорд — серия залов подряд', () => {
    const endless = levels.find((l) => l.endless)!.id;
    const p = new Progress(memoryStorage());
    expect(p.finish(endless, 1, 1).streak).toBe(1);
    expect(p.finish(endless, 2, 1)).toMatchObject({ streak: 2, bestStreak: 2, record: true, bestMs: null });
    expect(p.finish(endless, 0, 1)).toMatchObject({ streak: 0, bestStreak: 2, record: false });
  });

  it('пропажа попадает в бюро находок, только если сторож вышел, и новая она один раз', () => {
    const p = new Progress(memoryStorage());
    expect(p.finish(1, 0, 1, 'teddy').newThing).toBeNull();
    expect(p.found.size).toBe(0);
    expect(p.finish(1, 2, 1, 'teddy').newThing).toBe('teddy');
    expect(p.finish(1, 2, 1, 'teddy').newThing).toBeNull();
    expect([...p.found]).toEqual(['teddy']);
  });

  it('сохраняется и не верит мусору', () => {
    const s = memoryStorage();
    new Progress(s).finish(1, 2, 50_000, 'camera');
    new Progress(s).learn('start');
    const again = new Progress(s);
    expect(again.stars(1)).toBe(2);
    expect(again.knows('start')).toBe(true);
    expect([...again.found]).toEqual(['camera']);
    s.set('progress', '{"levels":{"1":{"stars":9}}}');
    expect(new Progress(s).stars(1)).toBe(0);
  });
});

describe('настройки (план 11.5.6)', () => {
  it('«меньше движения» следует за системой, пока игрок не решил сам', () => {
    let reduced = true;
    const s = new SettingsStore(memoryStorage(), { reducedMotion: () => reduced });
    expect(s.now.calm).toBe(true);
    reduced = false;
    expect(s.now.calm).toBe(false);
    s.set({ calm: true });
    expect(s.now.calm).toBe(true);
  });

  it('хранится только выбор игрока, а автоматическое «быстро» живёт до конца сессии', () => {
    const store = memoryStorage();
    const s = new SettingsStore(store, { reducedMotion: () => false });
    const heard = vi.fn();
    s.onChange(heard);
    s.setForSession({ quality: 'low' });
    expect(s.now.quality).toBe('low');
    expect(s.autoLow).toBe(true);
    s.set({ effects: 0.3 });
    expect(heard).toHaveBeenCalledTimes(2);
    const later = new SettingsStore(store, { reducedMotion: () => false });
    expect(later.now).toMatchObject({ quality: 'high', effects: 0.3 });
    s.set({ quality: 'high' });
    expect(s.now.quality).toBe('high');
    expect(s.autoLow).toBe(false);
  });

  it('негодные значения из хранилища отбрасываются', () => {
    const store = memoryStorage();
    store.set('settings', '{"effects":7,"ambient":0.2,"words":"fr","muted":"да"}');
    const { now } = new SettingsStore(store, { reducedMotion: () => false });
    expect(now).toMatchObject({ effects: 0.8, ambient: 0.2, words: 'de', muted: false });
  });
});

describe('подсказки сторожа (план 11.5.7)', () => {
  const knows =
    (...ids: LessonId[]) =>
    (id: LessonId) =>
      ids.includes(id);
  const HALL = `
    E.......
    ........
    ....S...
    ........
    ........
    ........
    ........
    ........
    ........
    ....H...
  `;

  it('первая — сразу и показывает ближайших статуй; повторно не звучит', () => {
    const s = stateOf(HALL);
    expect(dueLesson(s, knows(), false)).toEqual({ id: 'start', statues: [0], cells: [] });
    expect(dueLesson(s, knows('start'), false)).toBeNull();
  });

  it('вторая — после первого поворота луча', () => {
    expect(dueLesson(stateOf(HALL), knows('start'), true)?.id).toBe('step');
  });

  it('первые жёлтые глаза', () => {
    const { state } = run(stateOf(HALL), aim(90), 18.2);
    const yellow = state.statues.find((st) => st.danger !== 'calm');
    expect(yellow).toBeDefined();
    expect(dueLesson(state, knows('start', 'step'), true)).toMatchObject({ id: 'yellow', statues: [0] });
  });

  it('первый заряд ниже 40 %', () => {
    const { state } = run(stateOf(HALL), 2.5);
    expect(dueLesson(state, knows('start', 'step', 'yellow'), true)?.id).toBe('lamp');
  });

  it('захваченная статуя скрылась за колонной', () => {
    const s = stateOf(`
      E.......
      ........
      ........
      ........
      ........
      ....S...
      ........
      ....#...
      ........
      ....H...
    `);
    const { state } = run(s, lock(0));
    expect(state.statues[0]!.lit).toBe(false);
    expect(dueLesson(state, knows('start', 'step', 'yellow', 'lamp'), true)).toMatchObject({
      id: 'column',
      statues: [0],
    });
  });

  it('две статуи помещаются в один луч — подсказка светит на обеих', () => {
    const s = stateOf(`
      E.......
      ........
      ........
      ........
      ........
      ........
      ..S...S.
      ........
      ........
      ....H...
    `);
    const pair = pairAngle(s)!;
    const beam = beamInput(s, pair.angle);
    for (const id of pair.ids) expect(isLit(beam, ptOf(s.statues[id]!.cell))).toBe(true);
    const { state } = run(s, lock(0), go(0), right);
    expect(dueLesson(state, knows('start', 'step', 'yellow', 'lamp', 'column'), true)).toMatchObject({
      id: 'both',
      statues: [0, 1],
    });
  });

  it('узорный ключ рядом — показывает и ключ, и его хранителя', () => {
    const s = stateOf(`
      E.......
      ........
      ........
      S.......
      ........
      ....a...
      ........
      ....1...
      ........
      ....H...
    `);
    const due = dueLesson(s, knows('start', 'step', 'yellow', 'lamp', 'column', 'both'), true);
    expect(due).toEqual({ id: 'guard', statues: [s.keys[0]!.guard], cells: [s.keys[0]!.cell] });
  });

  it('пропажа ближе четырёх шагов', () => {
    const s = stateOf(`
      E.......
      ........
      S.......
      ........
      ........
      ........
      ........
      ....L...
      ........
      ....H...
    `);
    const all = knows('start', 'step', 'yellow', 'lamp', 'column', 'both', 'guard');
    expect(dueLesson(s, all, true)).toEqual({ id: 'lost', statues: [], cells: [s.hall.lost.cell] });
  });

  it('на паузе сторож молчит', () => {
    expect(dueLesson({ ...stateOf(HALL), paused: true }, knows(), true)).toBeNull();
  });
});

describe('луч с клавиатуры (план 11.4)', () => {
  const s = stateOf(`
    E.......
    ........
    S.......
    ........
    .......S
    ........
    ...S....
    ........
    ........
    ....H...
  `);

  it('Tab перебирает статуй по опасности, Shift+Tab — назад, а потом начинает сначала', () => {
    const order = byDanger(s);
    expect(order).toHaveLength(3);
    const k = new BeamKeys();
    const free = { ...s, aim: { mode: 'dir' as const } };
    expect([0, 100, 200, 300].map((t) => k.next(free, false, t))).toEqual([...order, order[0]]);
    expect(k.next(free, true, 400)).toBe(order[2]);
    // игрок отвлёкся — снова самая опасная
    expect(k.next(free, false, 10_000)).toBe(order[0]);
  });

  it('луч уже на самой опасной — Tab берёт следующую', () => {
    const order = byDanger(s);
    const held = run(s, lock(order[0]!)).state;
    expect(new BeamKeys().next(held, false, 0)).not.toBe(order[0]);
  });

  it('нажатие поворачивает на 15°, удержание — плавно, отпустил — встал', () => {
    const k = new BeamKeys();
    expect(k.press(1, 0)).toBeCloseTo((balance.beam.keyTurnDeg * Math.PI) / 180);
    expect(k.hold(16, 100)).toBe(0);
    const turned = k.hold(16, balance.beam.keyHoldAfterMs + 1);
    expect(turned).toBeCloseTo((balance.beam.keyHoldDegPerSec * Math.PI * 0.016) / 180);
    // отпустили другую клавишу — эта ещё держится
    k.release(-1);
    expect(k.hold(16, 1000)).toBeGreaterThan(0);
    k.release(1);
    expect(k.hold(16, 1000)).toBe(0);
  });
});
