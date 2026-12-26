import audioB1 from './audio-b1.json' with { type: 'json' };
import doppelC1 from './doppel-c1.json' with { type: 'json' };
import kasusA2 from './kasus-a2.json' with { type: 'json' };

/**
 * Ответы живой модели через сервер серии, записанные 26.12.2026 как есть. Образцы настоящих длин и форм:
 * по ним проверяются приём и вёрстка. Немецкому по ним не учиться — у части заданий два верных ответа
 * (docs/GENERATION.md, «Что показала живая модель»).
 */
export interface LiveTask {
  text: string;
  display: string;
  options: string[];
  correct: number;
  format?: string;
  audioText?: string;
}
export const LIVE: Record<'kasus-a2' | 'doppel-c1' | 'audio-b1', LiveTask[]> = {
  'kasus-a2': kasusA2.questions,
  'doppel-c1': doppelC1.questions,
  'audio-b1': audioB1.questions,
};
