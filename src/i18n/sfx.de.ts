/** Слова-титры (план 9.3). Немецкие — как во всей серии; язык слов переключается в настройках */
export const sfx = {
  los: { de: 'LOS!', ru: 'ВПЕРЁД!' },
  surr: { de: 'SURR!', ru: 'ВЖИК!' },
  tapp: { de: 'TAPP', ru: 'ТОП' },
  bumm: { de: 'BUMM!', ru: 'БУМ!' },
  halt: { de: 'HALT!', ru: 'СТОЙ!' },
  achtung: { de: 'ACHTUNG!', ru: 'БЕРЕГИСЬ!' },
  knapp: { de: 'KNAPP!', ru: 'УСПЕЛ!' },
  klimper: { de: 'KLIMPER!', ru: 'ЗВЯК!' },
  krack: { de: 'KRACK!', ru: 'ХРУСТЬ!' },
  offen: { de: 'OFFEN!', ru: 'ОТКРЫТО!' },
  gefunden: { de: 'GEFUNDEN!', ru: 'НАШЛОСЬ!' },
  flacker: { de: 'FLACKER!', ru: 'МИГ-МИГ!' },
  huch: { de: 'HUCH!', ru: 'ОЙ!' },
  hoppla: { de: 'HOPPLA!', ru: 'ОПА!' },
  geschafft: { de: 'GESCHAFFT!', ru: 'УРА!' },
  versteinert: { de: 'VERSTEINERT!', ru: 'ОКАМЕНЕЛ!' },
} as const;

export type Sfx = keyof typeof sfx;
export type SfxLang = 'de' | 'ru';
export const SFX = Object.keys(sfx) as Sfx[];
