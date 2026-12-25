import './ui/fonts.css';
import './ui/poster.css';
import type { App, StatuenOptions } from './app/App';
import { ru } from './i18n/ru';
import { el } from './ui/dom';
import { Loading } from './ui/Loading';
import { fitTo } from './ui/scale';
import { applyTheme } from './ui/theme';

export type { FinishReport, StatuenOptions } from './app/App';
export type { Question, QuestionProvider } from './shared/questions/types';

/**
 * Встроить игру в контейнер (план 13.4). Экран загрузки появляется сразу, движок и всё остальное
 * подгружаются следом. `destroy()` освобождает канву, текстуры, звук и слушателей.
 */
export function mountStatues(container: HTMLElement, options: StatuenOptions): { destroy(): void } {
  const loading = new Loading();
  const root = el('div', { class: 'statuen', attrs: { lang: 'ru' } }, loading.root);
  applyTheme(root);
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  // рамка — место на странице; сама игра внутри неё на большом экране крупнее
  const slot = el('div', { class: 'statuen-slot' }, root);
  container.append(slot);
  fitTo(slot, root);

  let app: App | null = null;
  let offDebug: (() => void) | undefined;
  let dead = false;
  const start = async (): Promise<void> => {
    const { App: Game } = await import('./app/App');
    if (dead) return;
    app = new Game(slot, root, loading, options);
    if (import.meta.env.DEV) offDebug = (await import('./app/debug')).attachDebug(app);
    // убрать игру могли, пока подгружались её части
    if (dead) return offDebug?.();
    await app.start();
  };
  start().catch((e: unknown) => {
    if (dead) return;
    console.error(e);
    loading.fail(ru.error.webgl);
  });

  return {
    destroy() {
      dead = true;
      offDebug?.();
      app?.destroy();
      slot.remove();
    },
  };
}
