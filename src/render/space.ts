import { balance } from '../config/balance';

/** Единиц мира на клетку: столько же, сколько px в текстурах обычной чёткости (план 13.5.1) */
export const UNIT = balance.view.unit;
/** Рецепты рисуют в единицах «100 на клетку» */
export const ART = 100;
/** единиц мира в единице рецепта */
export const K = UNIT / ART;

/** Клетка экрана → середина в мире */
export const wx = (sx: number): number => (sx + 0.5) * UNIT;
export const wy = wx;

export interface Spot {
  x: number;
  y: number;
}

/** На столько ниже середины клетки стоят ноги и низ мебели, единиц рецепта */
export const FEET = 12;
export const BASE = 40;
