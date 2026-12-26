import { clamp, clampTo, innerSize, largest, rowGap } from './fit';
import { isLongOptions, isSentence } from './taskText';

/**
 * Задание генератора на панели: каким размером набрать материал и варианты, столбиком их поставить или
 * сеткой и какой высоты сделать карточки. Меряется настоящий текст, поэтому буквы не касаются края бумаги.
 */
export interface TaskParts {
  /** всё место под материал и варианты */
  body: HTMLElement;
  /** полоса задания и текст на ней */
  sign: HTMLElement;
  sheet: HTMLElement;
  grid: HTMLElement;
  /** карточки, которые видно */
  bars: readonly { face: HTMLElement; text: HTMLElement }[];
  options: readonly string[];
  /** материал стоит один, без инструкции: ему можно быть крупнее */
  alone: boolean;
}

const COUNT = 4;
/** Высота карточки, когда место есть, — в долях панели; `top` — самые крупные буквы на ней */
const SHAPES = {
  stack: { least: 0.118, most: 0.2, top: 20 },
  grid: { least: 0.155, most: 0.25, top: 23 },
} as const;
/** карточка — под палец; у материала, который листается, видно хотя бы две строки */
const LEAST = { bar: 34, sign: 40, sheet: 12, option: 11 } as const;
/** удобный размер материала на панели такой высоты и насколько мельче него варианты */
const COZY = { sheet: 17, option: 0.9, line: 14, body: 283 } as const;
/** так крупно — уже хорошо: менее удобных раскладок не пробуем */
const GOOD = 0.86;
/** слово за краем карточки хуже любой нехватки высоты */
const SPILT = 10;

interface Cut {
  shape: keyof typeof SHAPES;
  /** подсказки клавиш уступили место словам */
  tight: boolean;
  /** уступила и русская инструкция: материал сам говорит, что делать («Verbinde mit …») */
  dense?: boolean;
  /** насколько это хуже удобной раскладки */
  cost: number;
}
interface Look extends Cut {
  /** размер букв материала и вариантов */
  sheet: number;
  option: number;
  /** слово длиннее бумаги: приходится рвать */
  torn: boolean;
  fits: boolean;
  worth: number;
}

/** Раскладки от удобной к тесной; `dense` — для случая, когда не помещается ни одна из обычных */
function cutsOf(options: readonly string[]): { usual: Cut[]; dense: Cut[] } {
  const stack = options.length !== COUNT || isLongOptions(options);
  const shape = stack ? 'stack' : 'grid';
  const usual: Cut[] = [
    { shape, tight: false, cost: 1 },
    { shape, tight: true, cost: 0.97 },
  ];
  // четыре фразы проще сравнить столбиком, но сетка тратит меньше места на неполные строки; а слову, которому
  // узко в сетке, просторнее в столбике
  if (options.length === COUNT)
    usual.push({
      shape: stack ? 'grid' : 'stack',
      tight: true,
      cost: options.some(isSentence) ? 0.8 : 0.9,
    });
  return { usual, dense: usual.filter((c) => c.tight).map((c) => ({ ...c, dense: true })) };
}

/** Самые крупные буквы материала на панели такой высоты */
export const sheetTop = (height: number, alone: boolean): number =>
  clampTo(height * (alone ? 0.09 : 0.066), 18, alone ? 34 : 26);

export function fitTask({ body, sign, sheet, grid, bars, options, alone }: TaskParts): void {
  const height = body.clientHeight;
  if (height <= 0 || !bars.length) return;
  sheet.classList.remove('is-long');
  grid.dataset.text = options.some(isSentence) ? 'sentences' : 'words';
  const texts = bars.map((b) => b.text);
  const cozy = COZY.sheet * clamp(height / COZY.body, 1, 1.35);
  const top = sheetTop(height, alone);
  // место у раскладки, которую примеряем
  let paper = innerSize(sign);
  let face = paper;
  let rows = 1;
  let gaps = 0;

  const wear = (cut: Cut, torn: boolean): void => {
    grid.dataset.shape = cut.shape;
    grid.classList.toggle('is-tight', cut.tight);
    body.classList.toggle('is-dense', !!cut.dense);
    paper = innerSize(sign);
    rows = cut.shape === 'stack' ? bars.length : Math.ceil(bars.length / 2);
    grid.style.setProperty('--rows', String(rows));
    gaps = rowGap(body) + rowGap(grid) * (rows - 1);
    face = innerSize(bars[0]!.face);
    for (const t of [sheet, ...texts]) t.style.overflowWrap = torn ? '' : 'normal';
  };
  /** слово не помещается на строку — в материале или на карточке */
  const spilt = (): boolean =>
    sheet.scrollWidth > paper.w + 1 || texts.some((t) => t.scrollWidth > face.w + 1);
  /** Сколько места просит задание, набранное так: высота карточки и всего вместе */
  const measure = (material: number, option: number): { bar: number; all: number } => {
    sheet.style.setProperty('--sheet', `${material}px`);
    for (const t of texts) t.style.fontSize = `${option}px`;
    const bar = Math.max(LEAST.bar, face.pad + Math.max(...texts.map((t) => t.offsetHeight)));
    return { bar, all: sheet.scrollHeight + paper.pad + gaps + bar * rows };
  };
  const fits = (material: number, option: number): boolean =>
    measure(material, option).all <= height && !spilt();

  /**
   * Материал и варианты растут вместе: самый крупный размер, при котором всё видно целиком. `torn` — на самый
   * крайний случай: буквы самые мелкие, а слово всё равно длиннее строки и рвётся.
   */
  const attempt = (cut: Cut, torn: boolean): Look => {
    wear(cut, torn);
    const optionFor = (material: number): number =>
      clamp(Math.floor(material * COZY.option), LEAST.option, SHAPES[cut.shape].top);
    const good = (material: number): boolean => fits(material, optionFor(material));
    // не помещаются и самые мелкие буквы — перебирать размеры незачем
    if (!good(LEAST.sheet)) {
      const option = optionFor(LEAST.sheet);
      const over = measure(LEAST.sheet, option).all / height;
      // листать материал можно, а слово, которое торчит за край, не прочтёшь
      return { ...cut, sheet: LEAST.sheet, option, torn, fits: false, worth: -over - (spilt() ? SPILT : 0) };
    }
    const material = torn ? LEAST.sheet : largest(LEAST.sheet, top, good);
    const worth = Math.min(material / cozy, 1.1) * cut.cost;
    return { ...cut, sheet: material, option: optionFor(material), torn, fits: true, worth };
  };

  const { usual, dense } = cutsOf(options);
  let best = attempt(usual[0]!, false);
  const pick = (cuts: readonly Cut[], torn: boolean, enough: () => boolean): void => {
    for (const cut of cuts) {
      if (enough()) return;
      const look = attempt(cut, torn);
      if (look.worth > best.worth) best = look;
    }
  };
  pick(usual.slice(1), false, () => best.worth >= GOOD);
  pick(dense, false, () => best.fits);
  if (best.worth <= -SPILT) pick([...usual.filter((c) => c.tight), ...dense], true, () => best.fits);
  let { sheet: material, option } = best;
  wear(best, best.torn);

  if (best.fits && !best.torn) {
    // подрастает то, чему ещё есть куда; фразы при этом не крупнее материала
    const phrases = options.some((o) => o.includes(' '));
    const most = SHAPES[best.shape].top;
    const growSheet = (): boolean => {
      if (material >= top || !fits(material + 1, option)) return false;
      material++;
      return true;
    };
    const growOption = (): boolean => {
      if (option >= (phrases ? Math.min(most, material) : most) || !fits(material, option + 1)) return false;
      option++;
      return true;
    };
    while (growOption() || growSheet());
    // варианты, которые отличаются одной деталью, проще сравнить, когда каждый — в одну строку
    const line = oneLine(texts, face.w);
    if (line >= COZY.line && option > line && option < line * 1.25) {
      option = line;
      while (growSheet());
    }
  }

  const { bar, all } = measure(material, option);
  const { least, most } = SHAPES[best.shape];
  let tall = Math.min(bar, (height - gaps - LEAST.sign) / rows);
  if (best.fits) {
    // свободное место — сперва карточкам до удобных, остальное пополам с материалом
    const room = bar + Math.max(0, height - all) / rows;
    const cosy = Math.min(room, Math.max(bar, height * least));
    tall = Math.max(cosy, Math.min((cosy + room) / 2, height * most));
  }
  grid.style.setProperty('--bar', `${Math.floor(tall)}px`);
  sheet.classList.toggle('is-long', sheet.scrollHeight > innerSize(sign).h + 1);
  sheet.scrollTop = 0;
}

/** Самые крупные буквы, с которыми каждый вариант — в одну строку */
function oneLine(texts: readonly HTMLElement[], width: number): number {
  const probe = 20;
  for (const { style } of texts) Object.assign(style, { whiteSpace: 'nowrap', fontSize: `${probe}px` });
  const widest = Math.max(...texts.map((t) => t.scrollWidth));
  for (const { style } of texts) style.whiteSpace = '';
  return widest > 0 ? Math.floor((probe * width) / widest) : Infinity;
}
