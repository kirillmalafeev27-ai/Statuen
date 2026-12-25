import type { HallId } from './levels';

/**
 * Все цвета игры (план 7.2). Каждый предмет рисуется дважды одной функцией: краской `night` — плоский
 * индиговый силуэт — и краской `lit`, где у вещи появляются цвет и контур. Поэтому у обеих красок
 * одинаковый набор ролей.
 *
 * Смысловые цвета больше ни на что на поле не тратим: белый, жёлтый и красный свет — глаза статуй,
 * бирюзовый — ключи, розовый — пропажа, зелёный — выход, оранжевый — шарф героя.
 */
export interface Paint {
  /** шашечки паркета и вставки в нём: тёмная, светлая, цветная */
  floorA: string;
  floorB: string;
  floorBrush: string;
  inlay: string;
  inlayLight: string;
  inlayAccent: string;
  /** кайма по краю пола */
  border: string;
  borderMark: string;
  /** стены */
  wall: string;
  wallStripe: string;
  wallMark: string;
  panel: string;
  panelLine: string;
  skirting: string;
  cornice: string;
  corniceSide: string;
  /** обрез стен: музей показан в разрезе */
  cut: string;
  cutEdge: string;
  /** рамы, картины, шторы, окна */
  frame: string;
  frameSide: string;
  art: readonly [string, string, string, string, string, string];
  drape: string;
  drapeSide: string;
  sky: string;
  skyLow: string;
  skyLight: string;
  /** мебель и детали из металла */
  gold: string;
  goldSide: string;
  wood: string;
  woodSide: string;
  /** камень статуй: свет, тело, тень, царапина */
  statueLight: string;
  statue: string;
  statueSide: string;
  crack: string;
  /** впалые глаза видны только ночью */
  socket: string | null;
  /** румянец, рот и блик в глазу видны только на свету */
  blush: string | null;
  mouth: string | null;
  column: string;
  columnSide: string;
  columnLight: string;
  columnMark: string;
  showcase: string;
  showcaseSide: string;
  showcaseBase: string;
  showcaseMark: string;
  glass: string;
  glassShine: string;
  /** экспонаты: основной, тень, узор, металл */
  exhibits: readonly [string, string, string, string, string, string];
  pedestal: string;
  pedestalSide: string;
  pedestalTop: string;
  pedestalMark: string;
  /** круг под ногами статуи */
  ring: string;
  ringLine: string;
  /** контур, сбитый в сторону; ночью его нет */
  ink: string | null;
}

/** То, чем залы отличаются на свету. Пол у всех охристый: это свет фонаря */
export interface HallPaint {
  floorA: string;
  floorB: string;
  floorBrush: string;
  inlay: string;
  inlayLight: string;
  inlayAccent: string;
  border: string;
  borderMark: string;
  wall: string;
  wallStripe: string;
  wallMark: string;
  panel: string;
  panelLine: string;
  skirting: string;
  cornice: string;
  corniceSide: string;
  drape: string;
  drapeSide: string;
  column: string;
  columnSide: string;
  columnLight: string;
  columnMark: string;
  /** афиша зала и страница вокруг */
  poster: string;
  posterDeep: string;
  posterMark: string;
}

const night: Paint = {
  floorA: '#232448',
  floorB: '#1e1f40',
  floorBrush: '#292a53',
  inlay: '#1a1b38',
  inlayLight: '#2d2e5b',
  inlayAccent: '#282a56',
  border: '#1a1b38',
  borderMark: '#2f3060',
  wall: '#2b2a55',
  wallStripe: '#312f5e',
  wallMark: '#37356a',
  panel: '#242348',
  panelLine: '#35346a',
  skirting: '#1d1c3d',
  cornice: '#3d3c74',
  corniceSide: '#302f60',
  cut: '#15152e',
  cutEdge: '#3d3c74',
  frame: '#45447f',
  frameSide: '#33326a',
  art: ['#2a2953', '#3b3a72', '#33326a', '#403f7a', '#2f2e60', '#4a4986'],
  drape: '#353468',
  drapeSide: '#292850',
  sky: '#3f4488',
  skyLow: '#5a61ac',
  skyLight: '#c9cdfb',
  gold: '#4b4c8c',
  goldSide: '#3a3a74',
  wood: '#34356a',
  woodSide: '#292a56',
  statueLight: '#a6aae6',
  statue: '#8d91d2',
  statueSide: '#7074ba',
  crack: '#7a7ec2',
  socket: '#1a1a38',
  blush: null,
  mouth: null,
  column: '#3d4076',
  columnSide: '#323468',
  columnLight: '#4a4d89',
  columnMark: '#383a70',
  showcase: '#41447c',
  showcaseSide: '#33356a',
  showcaseBase: '#2c2e5e',
  showcaseMark: '#393b72',
  glass: '#4d5190',
  glassShine: '#6167a8',
  exhibits: ['#343668', '#3b3d74', '#2f3060', '#5a5e9e', '#3b3d74', '#2c2e5e'],
  pedestal: '#4c4f8c',
  pedestalSide: '#3a3d76',
  pedestalTop: '#5d60a0',
  pedestalMark: '#7579bd',
  ring: '#4a4d8c',
  ringLine: '#5d60a0',
  ink: null,
};

const lit: Omit<Paint, keyof HallPaint> = {
  cut: '#2a1a34',
  cutEdge: '#ffe9bd',
  frame: '#f0bf58',
  frameSide: '#b97a2c',
  art: ['#d9534a', '#3e7f9e', '#8a3f6a', '#e8b13c', '#f6e7c8', '#33284a'],
  sky: '#2b3f86',
  skyLow: '#4a68b4',
  skyLight: '#fff1c4',
  gold: '#f2bd4c',
  goldSide: '#bd7f26',
  wood: '#b5713c',
  woodSide: '#8a4f2b',
  statueLight: '#ffffff',
  statue: '#fffaf0',
  statueSide: '#dccdb4',
  crack: '#c2ae90',
  socket: null,
  blush: '#f3b79c',
  mouth: '#a83f45',
  showcase: '#8a3f6a',
  showcaseSide: '#6b2d56',
  showcaseBase: '#7a3f2e',
  showcaseMark: '#b0628e',
  glass: '#cfeee6',
  glassShine: '#ffffff',
  exhibits: ['#d9534a', '#3e7f9e', '#8a3f6a', '#e8b13c', '#c2ae90', '#33284a'],
  pedestal: '#e3bf8b',
  pedestalSide: '#b98a56',
  pedestalTop: '#f8e2b8',
  pedestalMark: '#8a3f3a',
  ring: '#fff6dc',
  ringLine: '#d8a85c',
  ink: '#3a2740',
};

const halls: Record<HallId, HallPaint> = {
  // вестибюль: терракота, солнце на полу
  foyer: {
    floorA: '#f2cf8e',
    floorB: '#e8b96c',
    floorBrush: '#d9a255',
    inlay: '#c58a45',
    inlayLight: '#fbe5b8',
    inlayAccent: '#cf6a43',
    border: '#a9502f',
    borderMark: '#f6d391',
    wall: '#d9713c',
    wallStripe: '#cf6433',
    wallMark: '#eb9258',
    panel: '#8f3d35',
    panelLine: '#c2603f',
    skirting: '#6a2b34',
    cornice: '#f6cf86',
    corniceSide: '#c58a45',
    drape: '#a93a3c',
    drapeSide: '#7e2a35',
    column: '#c9785a',
    columnSide: '#a85a42',
    columnLight: '#e09a78',
    columnMark: '#94492f',
    poster: '#d9713c',
    posterDeep: '#8f3d35',
    posterMark: '#f6cf86',
  },
  // зал ваз: олива и чёрная глина
  vases: {
    floorA: '#f3d59b',
    floorB: '#e6bd76',
    floorBrush: '#d2a45c',
    inlay: '#a8683c',
    inlayLight: '#fdebc3',
    inlayAccent: '#b4532f',
    border: '#4b4a2c',
    borderMark: '#e9c987',
    wall: '#8f9142',
    wallStripe: '#838538',
    wallMark: '#b0b161',
    panel: '#4f562c',
    panelLine: '#858a45',
    skirting: '#363c22',
    cornice: '#efd28b',
    corniceSide: '#a88443',
    drape: '#b4532f',
    drapeSide: '#87391f',
    column: '#8b9150',
    columnSide: '#666c37',
    columnLight: '#aeb272',
    columnMark: '#515629',
    poster: '#8f9142',
    posterDeep: '#3f4524',
    posterMark: '#f3d59b',
  },
  // рыцарский зал: кирпич и сталь
  knights: {
    floorA: '#efca8c',
    floorB: '#dfae6a',
    floorBrush: '#c99550',
    inlay: '#8f6a55',
    inlayLight: '#fae0b0',
    inlayAccent: '#a8443a',
    border: '#5b3038',
    borderMark: '#e6b56c',
    wall: '#ad4139',
    wallStripe: '#9f3834',
    wallMark: '#c65a4c',
    panel: '#5b2a35',
    panelLine: '#8f434a',
    skirting: '#3f1e2b',
    cornice: '#e2ae57',
    corniceSide: '#a5722f',
    drape: '#3f5a87',
    drapeSide: '#2c4066',
    column: '#8a86a0',
    columnSide: '#686480',
    columnLight: '#aaa6bd',
    columnMark: '#56526e',
    poster: '#ad4139',
    posterDeep: '#4a2230',
    posterMark: '#efca8c',
  },
  // зал масок: слива и бумеранги
  masks: {
    floorA: '#f4d090',
    floorB: '#eab770',
    floorBrush: '#d79c58',
    inlay: '#a9637a',
    inlayLight: '#fde6b9',
    inlayAccent: '#8a3f6a',
    border: '#5a2a54',
    borderMark: '#efb765',
    wall: '#8f4270',
    wallStripe: '#823a66',
    wallMark: '#b0628e',
    panel: '#4f2549',
    panelLine: '#8a4a7c',
    skirting: '#371a36',
    cornice: '#eeb562',
    corniceSide: '#b0743a',
    drape: '#c9573c',
    drapeSide: '#973c2c',
    column: '#a45c8c',
    columnSide: '#7c416c',
    columnLight: '#c482ae',
    columnMark: '#64325a',
    poster: '#8f4270',
    posterDeep: '#40203c',
    posterMark: '#f4d090',
  },
  // звёздный зал: синь и золото
  stars: {
    floorA: '#f1d597',
    floorB: '#e3be78',
    floorBrush: '#cda35a',
    inlay: '#7f83a0',
    inlayLight: '#fdeec6',
    inlayAccent: '#36589c',
    border: '#25376d',
    borderMark: '#edc762',
    wall: '#38599f',
    wallStripe: '#305091',
    wallMark: '#edc762',
    panel: '#213163',
    panelLine: '#4b69ab',
    skirting: '#172349',
    cornice: '#edc762',
    corniceSide: '#ac8433',
    drape: '#6b4a96',
    drapeSide: '#4c3371',
    column: '#5878b8',
    columnSide: '#3d5a96',
    columnLight: '#7f9bd2',
    columnMark: '#304a80',
    poster: '#38599f',
    posterDeep: '#1b2a56',
    posterMark: '#edc762',
  },
  // тронный зал: малина и корона
  throne: {
    floorA: '#f6d188',
    floorB: '#ebb75e',
    floorBrush: '#d69a43',
    inlay: '#b5564c',
    inlayLight: '#fff0c2',
    inlayAccent: '#a02a47',
    border: '#6f1c37',
    borderMark: '#f3bd4a',
    wall: '#a42c49',
    wallStripe: '#95243f',
    wallMark: '#e5ab42',
    panel: '#5c1a35',
    panelLine: '#a14a5c',
    skirting: '#401228',
    cornice: '#f5c456',
    corniceSide: '#b98526',
    drape: '#6b2a63',
    drapeSide: '#4b1b47',
    column: '#b8475c',
    columnSide: '#8d2f45',
    columnLight: '#d5707f',
    columnMark: '#f0bb52',
    poster: '#a42c49',
    posterDeep: '#4b1530',
    posterMark: '#f5c456',
  },
  // запасники: хаки, ящики, трафарет на бетоне
  depot: {
    floorA: '#ead3a2',
    floorB: '#d9bd86',
    floorBrush: '#c3a469',
    inlay: '#a08a5c',
    inlayLight: '#f8e8c2',
    inlayAccent: '#b8623a',
    border: '#565540',
    borderMark: '#e4c070',
    wall: '#918d66',
    wallStripe: '#86825b',
    wallMark: '#aaa67d',
    panel: '#5c5b45',
    panelLine: '#87845f',
    skirting: '#3f3f33',
    cornice: '#d3c890',
    corniceSide: '#958a57',
    drape: '#7f6a4d',
    drapeSide: '#5f4e39',
    column: '#a2805a',
    columnSide: '#7b5d3f',
    columnLight: '#c09f77',
    columnMark: '#604630',
    poster: '#918d66',
    posterDeep: '#3b3b2f',
    posterMark: '#ead3a2',
  },
};

export const palette = {
  night,
  halls,

  // смысловые цвета
  eyes: { calm: '#e8eaff', warn: '#ffd23f', danger: '#ff4a3d', glow: '#9fa8ff' },
  beam: {
    rim: '#fff3cf',
    warn: '#ffd23f',
    danger: '#ff4a3d',
    dust: '#fff0c8',
    hot: '#fff4cc',
    warm: '#ffcf7a',
    fall: '#8a3a4c',
  },
  key: '#45d6c4',
  keySide: '#2ba89d',
  keyLight: '#b6fff3',
  lost: '#ff8fc0',
  lostSide: '#d95f98',
  lostLight: '#ffd3e6',
  exit: '#3ddc84',
  exitText: '#0d2a1a',
  exitDim: '#12241f',
  dawn: ['#ffd8a0', '#ff9f7a', '#8f6fb8'] as const,

  hero: {
    sweat: '#d8ecff',
    coat: '#2f4f86',
    coatSide: '#22396a',
    coatLight: '#4670b4',
    cap: '#22396a',
    capSide: '#1a2c55',
    visor: '#141a30',
    badge: '#ffd9a0',
    skin: '#f6caa0',
    skinSide: '#e0a87c',
    blush: '#ef9a86',
    scarf: '#ff7a1a',
    scarfSide: '#d95a0c',
    lamp: '#8a93a8',
    lampSide: '#626b82',
    boot: '#2a2036',
    trousers: '#3a3a58',
    ink: '#141a30',
    rim: '#fff3cf',
    stone: '#e9e4dc',
    stoneSide: '#bdb4ac',
  },

  /** всё за стенами зала: страница, чертёж музея, лунный свет, дымка */
  page: { base: '#1a1a38', deep: '#121228', line: '#262750', moon: '#7f8cf0', mist: '#4a52a8' },

  ui: {
    page: '#1a1a38',
    pageDeep: '#111126',
    panel: '#2b2a55',
    panelDeep: '#222146',
    panelLine: '#4a4986',
    header: '#22706c',
    headerDeep: '#174f4f',
    card: '#fffaf0',
    cardShadow: '#c9785a',
    cardShadowDeep: '#a85a42',
    prompt: '#fbe9c6',
    promptDeep: '#e9c98d',
    ink: '#3a2740',
    inkSoft: '#6b5570',
    text: '#fbe9c6',
    textSoft: '#b9b3dc',
    gold: '#f2bd4c',
    goldDeep: '#bd7f26',
    red: '#d9534a',
    redDeep: '#a33a3c',
    blue: '#3e7f9e',
    plum: '#8a3f6a',
  },
  /** плашки слов-титров */
  titles: ['#d9534a', '#e8b13c', '#3e7f9e', '#8a3f6a', '#d9713c', '#22706c'] as const,
  titleInk: '#fffaf0',
  good: '#3ddc84',
  goodDeep: '#1f8a55',
  bad: '#ff4a3d',
  badDeep: '#b52a2a',
  white: '#ffffff',
  black: '#000000',
} as const;

/** Краска зала на свету: общие вещи и цвета этого зала */
export function litPaint(hall: HallId): Paint {
  return { ...lit, ...halls[hall] };
}

/** Сумрак в каждом зале свой: на сколько градусов сдвинут оттенок и во сколько раз он гуще */
const dusk: Record<HallId, readonly [turn: number, dense: number]> = {
  foyer: [0, 1],
  vases: [-34, 0.9],
  knights: [-20, 0.74],
  masks: [36, 0.9],
  stars: [-12, 1.2],
  throne: [58, 0.7],
  depot: [-62, 0.56],
};
const DUSKY = [
  ['floorA', 'floorB', 'floorBrush', 'inlay', 'inlayLight', 'inlayAccent', 'border', 'borderMark'],
  ['wall', 'wallStripe', 'wallMark', 'panel', 'panelLine', 'skirting', 'cornice', 'corniceSide', 'cutEdge'],
  ['frame', 'frameSide', 'drape', 'drapeSide', 'gold', 'goldSide', 'wood', 'woodSide'],
  ['column', 'columnSide', 'columnLight', 'columnMark'],
  ['showcase', 'showcaseSide', 'showcaseBase', 'showcaseMark', 'glass', 'glassShine'],
].flat() as (keyof Paint)[];

/** Ночная краска зала. Меняется только оттенок: яркость та же, поэтому контрасты во всех залах одни */
export function nightPaint(hall: HallId): Paint {
  const [turn, dense] = dusk[hall];
  if (!turn && dense === 1) return night;
  const all = (list: readonly string[]): string[] => list.map((c) => shift(c, turn, dense));
  const out: Record<string, unknown> = { ...night, art: all(night.art), exhibits: all(night.exhibits) };
  for (const role of DUSKY) out[role] = shift(night[role] as string, turn, dense);
  return out as unknown as Paint;
}

/** Повернуть оттенок, сохранив светлоту на глаз */
function shift(c: string, turn: number, dense: number): string {
  const n = hex(c);
  const rgb = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255) as [number, number, number];
  const light = (v: readonly number[]): number => 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
  const [hi, lo] = [Math.max(...rgb), Math.min(...rgb)];
  const span = hi - lo;
  if (!span) return c;
  const [r, g, b] = rgb;
  const sector = hi === r ? ((g - b) / span + 6) % 6 : hi === g ? (b - r) / span + 2 : (r - g) / span + 4;
  const hue = (((sector * 60 + turn) % 360) + 360) % 360;
  const chroma = span * dense;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const at = Math.floor(hue / 60);
  const pure = (
    [
      [chroma, x, 0],
      [x, chroma, 0],
      [0, chroma, x],
      [0, x, chroma],
      [x, 0, chroma],
      [chroma, 0, x],
    ] as const
  )[at]!;
  const lift = light(rgb) - light(pure);
  return `#${pure
    .map((v) =>
      Math.round(Math.max(0, Math.min(1, v + lift)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** '#rrggbb' → 0xrrggbb для Phaser */
export const hex = (c: string): number => Number.parseInt(c.slice(1), 16);

/** '#rrggbb' с прозрачностью для Canvas 2D */
export function alpha(c: string, a: number): string {
  const n = hex(c);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Смесь двух цветов: t = 0 — первый, 1 — второй */
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  const ch = (s: number): number => {
    const u = (x >> s) & 255;
    const v = (y >> s) & 255;
    return Math.round(u + (v - u) * t);
  };
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
