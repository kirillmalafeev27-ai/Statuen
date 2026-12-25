import { dress, type Paper } from './paper';

type Child = Node | string | null | undefined | false;

interface Props {
  class?: string;
  text?: string;
  html?: never;
  /** во что одет элемент */
  paper?: Paper;
  attrs?: Record<string, string>;
  on?: { [K in keyof HTMLElementEventMap]?: (e: HTMLElementEventMap[K]) => void };
}

/** Маленький помощник для разметки: без шаблонов и без innerHTML */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  p: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (p.class) node.className = p.class;
  if (p.text !== undefined) node.textContent = p.text;
  for (const [k, v] of Object.entries(p.attrs ?? {})) node.setAttribute(k, v);
  for (const [k, f] of Object.entries(p.on ?? {})) node.addEventListener(k, f as EventListener);
  for (const c of children) if (c) node.append(c);
  if (p.paper) dress(node, p.paper);
  return node;
}

type ButtonProps = Props & { onClick: () => void; label?: string };

/** Кнопка: после клика мышью фокус снимается, чтобы Пробел и Enter остались игровыми клавишами */
export function button(p: ButtonProps, ...children: Child[]): HTMLButtonElement {
  const b = el('button', p, ...children);
  b.type = 'button';
  if (p.label) b.setAttribute('aria-label', p.label);
  b.addEventListener('click', (e) => {
    if (e.detail > 0) b.blur();
    p.onClick();
  });
  return b;
}

/** Вырезанная из бумаги кнопка: лицо съезжает на цветную плашку, когда его нажимают */
export function cutButton(
  p: Omit<ButtonProps, 'paper'> & { face: Paper; under?: Paper },
  ...children: Child[]
): HTMLButtonElement & { face: HTMLElement } {
  const face = el('span', { class: 'cut__face', paper: p.face }, ...children);
  const b = button(
    { ...p, class: `cut ${p.class ?? ''}` },
    el('span', { class: 'cut__under', paper: p.under ?? 'under' }),
    face,
  );
  return Object.assign(b, { face });
}

const NS = 'http://www.w3.org/2000/svg';
/** Нарисованный кистью значок */
export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

const ICONS = {
  pause: [
    'M7.2 4.6h2.6a1 1 0 0 1 1 1v12.8a1 1 0 0 1-1 1H7.2a1 1 0 0 1-1-1V5.6a1 1 0 0 1 1-1z',
    'M14.2 4.6h2.6a1 1 0 0 1 1 1v12.8a1 1 0 0 1-1 1h-2.6a1 1 0 0 1-1-1V5.6a1 1 0 0 1 1-1z',
  ],
  play: ['M8 4.9c0-1 1-1.6 1.9-1.1l10 6.9c.8.5.8 1.9 0 2.4l-10 6.9c-.9.6-1.9 0-1.9-1.1z'],
  gear: [
    'M10.3 2.6h3.4l.6 2.6 1.9.8 2.3-1.4 2.4 2.4-1.4 2.3.8 1.9 2.6.6v3.4l-2.6.6-.8 1.9 1.4 2.3-2.4 2.4-2.3-1.4-1.9.8-.6 2.6h-3.4l-.6-2.6-1.9-.8-2.3 1.4-2.4-2.4 1.4-2.3-.8-1.9-2.6-.6v-3.4l2.6-.6.8-1.9L3.1 7l2.4-2.4L7.8 6l1.9-.8zM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z',
  ],
  back: [
    'M10.7 5.3a1.3 1.3 0 0 1 0 1.9L7.2 10.7H19a1.3 1.3 0 0 1 0 2.6H7.2l3.5 3.5a1.3 1.3 0 1 1-1.9 1.9l-5.7-5.8a1.3 1.3 0 0 1 0-1.8l5.7-5.8a1.3 1.3 0 0 1 1.9 0z',
  ],
  /** стрелка шага: смотрит вверх, повороты делает CSS */
  step: ['M12 2.6 21 12.4h-5v7.4c0 .9-.6 1.6-1.5 1.6h-5c-.9 0-1.5-.7-1.5-1.6v-7.4H3z'],
  lock: [
    'M12 2.4a5 5 0 0 1 5 5v2.4h.6c1 0 1.8.8 1.8 1.8v8.2c0 1-.8 1.8-1.8 1.8H6.4c-1 0-1.8-.8-1.8-1.8v-8.2c0-1 .8-1.8 1.8-1.8H7V7.4a5 5 0 0 1 5-5zm0 2.6A2.4 2.4 0 0 0 9.600 7.400v2.400h4.800V7.400A2.400 2.400 0 0 0 12 5z',
  ],
  star: ['M12 2.300l2.900 6.300 6.800.8-5 4.700 1.300 6.800-6-3.400-6 3.400 1.300-6.800-5-4.700 6.800-.8z'],
  check: [
    'M9.6 18.7a1.6 1.6 0 0 1-1.2-.5l-4.6-4.8a1.6 1.6 0 0 1 2.3-2.2l3.4 3.5 8.2-8.8a1.6 1.6 0 1 1 2.3 2.2l-9.3 10.1c-.3.3-.7.5-1.1.5z',
  ],
  cross: [
    'M6.3 4.4 12 10l5.7-5.6a1.4 1.4 0 0 1 2 2L14 12l5.6 5.7a1.4 1.4 0 0 1-2 2L12 14l-5.7 5.6a1.4 1.4 0 0 1-2-2L10 12 4.4 6.3a1.4 1.4 0 0 1 1.9-1.9z',
  ],
  sound: [
    'M11.2 4.3c.8-.7 1.9-.1 1.9.9v13.6c0 1-1.1 1.6-1.9.9L6.9 16H4.4A1.4 1.4 0 0 1 3 14.6V9.4A1.4 1.4 0 0 1 4.4 8h2.5z',
    'M15.6 8.5a1.1 1.1 0 0 1 1.6 0 5 5 0 0 1 0 7 1.1 1.1 0 0 1-1.6-1.6 2.7 2.7 0 0 0 0-3.8 1.1 1.1 0 0 1 0-1.6z',
    'M18.3 5.8a1.1 1.1 0 0 1 1.6 0 8.8 8.8 0 0 1 0 12.4 1.1 1.1 0 1 1-1.6-1.6 6.5 6.5 0 0 0 0-9.2 1.1 1.1 0 0 1 0-1.6z',
  ],
  home: [
    'M10.9 3.5a1.7 1.7 0 0 1 2.2 0l7.3 6.3c.8.7.3 2-.7 2h-.9V19a1.6 1.6 0 0 1-1.6 1.6h-2.7a.8.8 0 0 1-.8-.8v-4.3h-3.4v4.3a.8.8 0 0 1-.8.8H6.8A1.6 1.6 0 0 1 5.2 19v-7.2h-.9c-1 0-1.500-1.300-.7-2z',
  ],
  again: [
    'M12 4.200c2.200 0 4.200.9 5.700 2.400l1.300-1.300c.6-.6 1.600-.2 1.600.7v5c0 .5-.4.9-.9.9h-5c-.9 0-1.300-1-.7-1.600l1.700-1.700A5.200 5.200 0 1 0 16.700 15a1.400 1.400 0 0 1 2.500 1.200A8 8 0 1 1 12 4.200z',
  ],
  /** вынести наружу: стрелка вверх из ящика */
  share: [
    'M12 2.500c.4 0 .8.200 1.100.500l3.900 4a1.300 1.300 0 0 1-1.900 1.900l-1.800-1.900v7.600a1.300 1.300 0 0 1-2.600 0V7L8.900 8.900A1.300 1.300 0 0 1 7 7l3.900-4c.3-.3.7-.5 1.100-.5z',
    'M4.700 11.600c.7 0 1.300.600 1.300 1.300v5.300c0 .3.200.5.5.5h11c.3 0 .5-.2.5-.5v-5.300a1.300 1.300 0 0 1 2.600 0v5.500a2.800 2.800 0 0 1-2.800 2.800H6.200a2.800 2.800 0 0 1-2.800-2.800v-5.500c0-.7.6-1.300 1.300-1.300z',
  ],
} as const;
export type IconName = keyof typeof ICONS;
