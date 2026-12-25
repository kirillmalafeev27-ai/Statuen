import type { HallId } from '../config/levels';
import type { ExhibitKind, LostKind, StatueKind } from '../core/hall';

/** Немецкое слово с артиклем и перевод: так подписано всё, что можно найти в музее */
export interface Named {
  de: string;
  ru: string;
}

export const hallNames: Record<HallId, Named> = {
  foyer: { de: 'Die Eingangshalle', ru: 'Вестибюль' },
  vases: { de: 'Der Vasensaal', ru: 'Зал ваз' },
  knights: { de: 'Der Rittersaal', ru: 'Рыцарский зал' },
  masks: { de: 'Der Maskensaal', ru: 'Зал масок' },
  stars: { de: 'Der Sternensaal', ru: 'Звёздный зал' },
  throne: { de: 'Der Thronsaal', ru: 'Тронный зал' },
  depot: { de: 'Das Depot', ru: 'Запасники' },
};

export const statueNames: Record<StatueKind, Named & { caught: string }> = {
  dame: { de: 'die Dame', ru: 'дама', caught: 'Поймала' },
  athlet: { de: 'der Athlet', ru: 'атлет', caught: 'Поймал' },
  ritter: { de: 'der Ritter', ru: 'рыцарь', caught: 'Поймал' },
  floetist: { de: 'der Flötist', ru: 'флейтист', caught: 'Поймал' },
  koechin: { de: 'die Köchin', ru: 'кухарка', caught: 'Поймала' },
  gelehrter: { de: 'der Gelehrte', ru: 'учёный', caught: 'Поймал' },
};

export const exhibitNames: Record<ExhibitKind, Named> = {
  vase: { de: 'die Vase', ru: 'ваза' },
  mask: { de: 'die Maske', ru: 'маска' },
  helmet: { de: 'der Helm', ru: 'шлем' },
  crown: { de: 'die Krone', ru: 'корона' },
  clock: { de: 'die Uhr', ru: 'часы' },
  egg: { de: 'das Ei', ru: 'яйцо' },
};

export const lostNames: Record<LostKind, Named> = {
  teddy: { de: 'der Teddybär', ru: 'плюшевый мишка' },
  umbrella: { de: 'der Regenschirm', ru: 'зонт' },
  glasses: { de: 'die Brille', ru: 'очки' },
  glove: { de: 'der Handschuh', ru: 'перчатка' },
  cap: { de: 'die Mütze', ru: 'шапка' },
  book: { de: 'das Buch', ru: 'книга' },
  camera: { de: 'die Kamera', ru: 'фотоаппарат' },
  backpack: { de: 'der Rucksack', ru: 'рюкзак' },
};
