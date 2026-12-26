/** Подгонка текста под бумагу: общие мелочи */

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const clampTo = (v: number, lo: number, hi: number): number => Math.round(clamp(v, lo, hi));

/** Место внутри бумаги — без отступов; `pad` — сами отступы по высоте */
export function innerSize(box: HTMLElement): { w: number; h: number; pad: number } {
  const s = getComputedStyle(box);
  const pad = parseFloat(s.paddingTop) + parseFloat(s.paddingBottom);
  return {
    w: box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
    h: box.clientHeight - pad,
    pad,
  };
}

export const rowGap = (box: HTMLElement): number => parseFloat(getComputedStyle(box).rowGap) || 0;

/** Наибольший размер, который подходит; примеряет его последним. Не подходит ни один — наименьший. */
export function largest(min: number, max: number, fits: (size: number) => boolean): number {
  let lo = min;
  let hi = max;
  if (fits(max)) return max;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  fits(lo);
  return lo;
}

/** Ужать шрифт, пока текст не поместится. Вернёт false, если не помог и самый мелкий. */
export function shrink(text: HTMLElement, box: HTMLElement, max: number, min: number): boolean {
  const { w, h } = innerSize(box);
  if (w <= 0 || h <= 0) return true;
  for (let size = max; size >= min; size--) {
    text.style.fontSize = `${size}px`;
    if (text.scrollWidth <= w + 1 && text.offsetHeight <= h + 1) return true;
  }
  return false;
}
