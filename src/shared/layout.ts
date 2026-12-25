import { balance } from '../config/balance';

/** Раскладка экрана — общая для серии; эта игра надевает на неё тему «афиша» (план 11.1) */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface ScreenLayout {
  landscape: boolean;
  /** поле лежит на боку: десять клеток в ширину, восемь в высоту */
  wide: boolean;
  /** тесный экран: шрифты и панели мельче, задняя стена сжата */
  compact: boolean;
  gap: number;
  hud: Rect;
  field: Rect;
  question: Rect;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** Сколько клеток занимает поле вместе со стенами */
export interface FieldSpan {
  w: number;
  h: number;
}
/** Размеры стоящего (портрет) и лежащего (ландшафт) поля; на тесном экране стена ниже */
export type SpanOf = (wide: boolean, compact: boolean) => FieldSpan;

export interface LayoutOptions {
  /** вопросы длинные, целыми предложениями: панель крупнее, поле уступает ей место */
  task?: boolean;
  /** раунд уже идёт: поле остаётся лежать, как лежало */
  wide?: boolean;
}

export function layoutFor(
  w: number,
  h: number,
  inset: Insets,
  span: SpanOf,
  { task = false, wide }: LayoutOptions = {},
): ScreenLayout {
  const L = balance.layout;
  const landscape = w / h >= L.landscapeRatio;
  const gap = Math.min(w, h) < 480 ? L.gapMin : L.gapMax;
  const x0 = inset.left + gap;
  const y0 = inset.top + gap;
  const W = w - inset.left - inset.right - gap * 2;
  const H = h - inset.top - inset.bottom - gap * 2;

  if (landscape) {
    const compact = h < L.compactHeightLandscape;
    const hudH = compact ? L.hudCompact : clamp(h * 0.084, L.hud, L.hudWide);
    const least = Math.min(L.questionMinWidth, w * 0.42);
    const qw = task
      ? clamp(w * (compact ? L.taskWidthCompact : L.taskWidth), least, L.taskMaxWidth)
      : clamp(w * L.questionWidth, least, L.questionMaxWidthLandscape);
    // над панелью остаётся место для головы, которая из-за неё выглядывает
    const head = compact ? L.peekCompact : L.peek;
    const qh = Math.min(H - head, L.questionMaxHeight);
    const worldW = W - qw - gap * 1.6;
    const field = {
      x: inset.left + 4,
      y: y0 + hudH + 4,
      w: worldW + gap * 2 - 8,
      h: h - inset.bottom - 4 - y0 - hudH - 4,
    };
    return {
      landscape,
      wide: true,
      compact,
      gap,
      hud: { x: x0, y: y0, w: worldW, h: hudH },
      field,
      question: { x: x0 + W - qw - 3, y: y0 + head + (H - head - qh) / 2, w: qw, h: qh },
    };
  }

  const compact = h < L.compactHeight;
  const hudH = compact ? L.hudCompact : w >= 700 ? L.hudWide : L.hud;
  const rest = H - hudH - gap;
  const fieldW = w - inset.left - inset.right - 2;
  /** Поле во всю ширину; что осталось — вопросу, но не меньше нужного */
  const share = (lying: boolean): { lying: boolean; panel: number; cell: number } => {
    const f = span(lying, compact);
    const spare = rest - (fieldW * f.h) / f.w - gap;
    let panel: number;
    if (!task) {
      const least = compact
        ? clamp(h * 0.335, L.questionMinHeightCompact, L.questionMinHeight)
        : clamp(h * (w >= 700 ? L.questionHeightWide : 0.312), L.questionMinHeight, 340);
      panel = clamp(spare, least, 430);
    } else {
      const least = clamp(h * (compact ? L.taskHeightCompact : L.taskHeight), 240, 470);
      panel = clamp(spare, least, L.taskMaxHeight);
      // стоящему полю — не меньше половины: клетки должны остаться под палец
      if (!lying) panel = Math.min(panel, rest * 0.5);
    }
    return { lying, panel, cell: Math.min(fieldW / f.w, (rest - panel - gap) / f.h) };
  };
  // длинным заданиям на невысоком экране тесно: поле ложится на бок, если клетки от этого не мельче
  const standing = share(false);
  const lying = share(true);
  const pick = (wide ?? (task && lying.cell >= standing.cell)) ? lying : standing;
  const qh = pick.panel;
  const qw = Math.min(W, L.questionMaxWidth);
  return {
    landscape,
    wide: pick.lying,
    compact,
    gap,
    hud: { x: x0, y: y0, w: W, h: hudH },
    // шапка вопроса чуть вылезает за верх панели — под неё и просвет
    field: { x: inset.left + 1, y: y0 + hudH + gap * 0.6, w: fieldW, h: rest - qh - gap * 0.6 },
    question: {
      x: inset.left + (w - inset.left - inset.right - qw) / 2,
      y: h - inset.bottom - gap - qh,
      w: qw,
      h: qh,
    },
  };
}

/** Отступы выреза и полосы жестов в пикселях раскладки; `scale` — во сколько раз она растянута */
export function readInsets(root: HTMLElement, scale = 1): Insets {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:absolute;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  root.append(probe);
  const s = getComputedStyle(probe);
  const px = (v: string): number => (parseFloat(v) || 0) / scale;
  const out = {
    top: px(s.paddingTop),
    right: px(s.paddingRight),
    bottom: px(s.paddingBottom),
    left: px(s.paddingLeft),
  };
  probe.remove();
  return out;
}
