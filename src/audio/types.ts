/** Звуки игры (план 10.4) */
export type SoundName =
  | 'switch'
  | 'dynamo'
  | 'step'
  | 'freeze'
  | 'release'
  | 'heart'
  | 'heartFast'
  | 'sigh'
  | 'keys'
  | 'crack'
  | 'unlock'
  | 'bell'
  | 'blink'
  | 'squeak'
  | 'door'
  | 'birds'
  | 'petrify'
  | 'wrong'
  | 'right'
  | 'deny'
  | 'star'
  | 'paper'
  | 'tick'
  | 'aim'
  | 'press'
  | 'iris';

export interface Play {
  /** −1 — слева, 1 — справа */
  pan?: number;
  gain?: number;
  rate?: number;
  /** с, через сколько */
  delay?: number;
}

/** Всё, что сцена говорит звуку. Без звука — `silence` */
export interface Sound {
  play(name: SoundName, o?: Play): void;
  /** тяжёлый шаг статуи: сторона и близость 0…1 */
  stone(pan: number, near: number): void;
  /** скрежет перед шагом: по нему слышно, кто сейчас шагнёт */
  scrape(id: number, pan: number, near: number, u: number): void;
  /** гул динамо: заряд 0…1; null — молчит */
  lamp(charge: number | null): void;
  /** есть красные глаза: эмбиент отступает */
  tension(on: boolean): void;
}

export const silence: Sound = {
  play: () => undefined,
  stone: () => undefined,
  scrape: () => undefined,
  lamp: () => undefined,
  tension: () => undefined,
};
