import { balance } from '../../config/balance';

/** Экран поверх живой сцены (план 11.5) */
export interface Screen {
  root: HTMLElement;
  /** первый фокус — на главном действии */
  focus?: HTMLElement | null;
  /** Esc */
  back?: () => void;
  /** элемент уже в документе, размеры известны */
  shown?: () => void;
  /** экран показан: можно начинать представление */
  visible?: () => void;
  closed?: () => void;
  /** затемнить и размыть мир под экраном */
  dim?: boolean;
  blur?: boolean;
  /** у экрана свой фон во всю ширину: сцену под ним можно не рисовать */
  covers?: boolean;
}

/** Игра в чужой рамке, и её ещё не касались: брать фокус браузер не даёт и жалуется в консоль */
const isUntouchedFrame = (): boolean =>
  window !== window.parent && navigator.userActivation?.hasBeenActive === false;

/** Показывает один экран за раз и держит фокус внутри */
export class ScreenHost {
  readonly root: HTMLElement;
  /** последним был нажат не палец, а клавиша: тогда фокус сразу виден на главном действии */
  byKeyboard = false;
  private now: Screen | null = null;
  onChange: (s: Screen | null) => void = () => undefined;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  get current(): Screen | null {
    return this.now;
  }
  /** в фокусе кнопка или ползунок экрана, а не сам экран */
  get holdsFocus(): boolean {
    const a = document.activeElement;
    return !!this.now && a !== this.now.root && this.now.root.contains(a);
  }

  show(s: Screen): void {
    this.close();
    this.now = s;
    this.root.append(s.root);
    this.onChange(s);
    s.shown?.();
    s.visible?.();
    s.root.tabIndex = -1;
    if (this.busyElsewhere || isUntouchedFrame()) return;
    // главное действие может быть ещё недоступно: тогда фокус получает сам экран
    const main = this.byKeyboard && !s.focus?.matches(':disabled') ? s.focus : null;
    (main ?? s.root).focus({ preventScroll: true });
  }

  /** Игрок печатает в другом месте чужой страницы: фокус у него не отбираем */
  private get busyElsewhere(): boolean {
    const a = document.activeElement;
    return !!a && a !== document.body && !this.root.parentElement?.contains(a);
  }

  close(): void {
    const old = this.now;
    if (!old) return;
    this.now = null;
    old.closed?.();
    old.root.classList.add('is-leaving');
    old.root.inert = true;
    setTimeout(() => old.root.remove(), balance.ui.screenOutMs);
    this.onChange(null);
  }

  /** В окошке Tab ходит по кругу; из меню он выпускает дальше по странице */
  trap(e: KeyboardEvent): void {
    if (e.key !== 'Tab' || !this.now?.root.matches('[role$="dialog"]')) return;
    const list = [
      ...this.now.root.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]'),
    ].filter((n) => n.offsetParent !== null && !n.closest('[inert]'));
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    const j = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : i < 0 || i === list.length - 1 ? 0 : i + 1;
    e.preventDefault();
    list[j]!.focus();
  }
}
