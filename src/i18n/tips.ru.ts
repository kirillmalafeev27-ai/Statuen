/** Факты для экрана загрузки (план 11.5.8). Немецкие слова размечаются отдельно: у них свой `lang`. */
export interface Tip {
  /** куски текста: `de` — немецкий */
  parts: readonly (string | { de: string })[];
}

export const tips: readonly Tip[] = [
  {
    parts: ['Первая ', { de: '„Lange Nacht der Museen“' }, ', ночь музеев, прошла в Берлине в 1997 году.'],
  },
  {
    parts: [
      'Игра, где надо замирать, когда на тебя смотрят, в Германии называется ',
      { de: '„Ochs am Berg“' },
      ', а ещё ',
      { de: '„Donner, Wetter, Blitz“' },
      ' и ',
      { de: '„Zeitung lesen“' },
      '.',
    ],
  },
  {
    parts: [
      { de: 'Die Taschenlampe' },
      ' — карманный фонарик: ',
      { de: 'die Tasche' },
      ' (карман, сумка) + ',
      { de: 'die Lampe' },
      '. Последнее слово решает, какой артикль.',
    ],
  },
  {
    parts: [
      { de: 'Der Nachtwächter' },
      ' — ночной сторож: ',
      { de: 'die Nacht' },
      ' + ',
      { de: 'der Wächter' },
      '.',
    ],
  },
  {
    parts: [
      { de: 'Nachts sind alle Katzen grau' },
      ' — «ночью все кошки серы». По-немецки говорят точно так же.',
    ],
  },
  {
    parts: [
      { de: 'Bitte nicht berühren!' },
      ' — «Пожалуйста, не трогать!» В этом музее табличка висит не для посетителей.',
    ],
  },
  {
    parts: [
      { de: 'Das Fundbüro' },
      ' — бюро находок: ',
      { de: 'der Fund' },
      ' (находка) + ',
      { de: 'das Büro' },
      '.',
    ],
  },
];
