/** Как показать текст задания генератора: чистые функции, без DOM */

/**
 * Строки задания: переносы из задания сохраняются, а мини-диалог «— Реплика? — Ответ.» в одну
 * строку тоже делится — каждая реплика с новой строки.
 */
export function promptLines(text: string): string[] {
  return text
    .split('\n')
    .flatMap((line) => {
      const t = line.trim();
      const dash = /^([—–-])\s/.exec(t)?.[1];
      return dash ? t.split(new RegExp(`\\s+(?=${dash}\\s)`)) : [t];
    })
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Составные слова длиннее этого в полширины панели не влезают */
const LONG_WORD = 18;

/**
 * Варианты-предложения встают столбиком во всю ширину: четыре фразы, которые отличаются одной
 * деталью, так легко сравнить. Туда же — немецкие составные слова, чтобы не рвать их посреди слога.
 * Короткие — сеткой два на два.
 */
export function isLongOptions(options: readonly string[]): boolean {
  return options.some((o) => {
    const words = o
      .replace(/\u00ad/g, '')
      .trim()
      .split(/\s+/);
    return (
      words.length >= 4 ||
      (words.length === 3 && words.join(' ').length > 24) ||
      words.some((w) => w.length > LONG_WORD)
    );
  });
}

/** Вариант — целое предложение, а не группа слов. Тире между двумя пропусками — не слово */
export const isSentence = (option: string): boolean =>
  option.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length > 6;

/** Кусок строки; `filled` — вставленный ответ */
export interface Piece {
  text: string;
  filled: boolean;
}

/**
 * Верный ответ на своём месте в предложении: «Er ___ nach Hause.» + «geht» → строки задания, где вставка
 * помечена. У задания с двумя пропусками ответ делится тире: «ist – gefahren». null — вставлять некуда.
 */
export function fillGaps(text: string, answer: string): Piece[][] | null {
  const lines = promptLines(text).map((line) => line.split(/_{2,}/));
  const gaps = lines.reduce((n, parts) => n + parts.length - 1, 0);
  if (gaps < 1) return null;
  const words = gaps === 1 ? [answer.trim()] : answer.split(/\s+[–—-]\s+/).map((s) => s.trim());
  if (words.length !== gaps || words.some((w) => !w)) return null;
  return lines.map((parts) =>
    parts
      .flatMap((part, i) => [
        ...(i > 0 ? [{ text: words.shift()!, filled: true }] : []),
        { text: part, filled: false },
      ])
      .filter((p) => p.text !== ''),
  );
}

/**
 * Части предложения для сборки: «ins Kino / heute Abend / ich / gehe» → кубики. Вступление до двоеточия
 * («Bausteine: …») остаётся строкой. null — это не набор частей.
 */
export function bricksOf(text: string): { lead: string; list: string[] } | null {
  const flat = text.replace(/\s+/g, ' ').trim();
  const [, lead = '', rest = flat] = /^([^/]{1,60}:)\s+(.+)$/.exec(flat) ?? [];
  const list = rest
    .split(/\s+\/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 1 ? { lead, list } : null;
}
