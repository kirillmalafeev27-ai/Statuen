import { bellRate } from '../audio/presets';
import { MuseumSound } from '../audio/MuseumSound';
import { balance } from '../config/balance';
import { levelById, levels, type LevelConfig } from '../config/levels';
import { byDanger } from '../core/danger';
import type { GameEvent, Stars, TouchCause } from '../core/events';
import { neighbor, type Dir, type ExhibitKind, type Hall, type StatueKind } from '../core/hall';
import { chargeOf } from '../core/lamp';
import { generate } from '../core/levelGen';
import { starsOf } from '../core/rules';
import { keysLeft, type GameState } from '../core/state';
import { MenuShow } from '../game/MenuShow';
import { Round } from '../game/Round';
import { ru } from '../i18n/ru';
import { wordCanvas } from '../art/manifest';
import { orient } from '../render/orientation';
import { worldSize, type CssRect, type FieldAct, type SceneLook } from '../scenes/GameScene';
import { layoutFor, readInsets, type ScreenLayout } from '../shared/layout';
import { QualityWatch } from '../shared/quality';
import { QuestionPanel, type Answer } from '../shared/QuestionPanel';
import { Speaker } from '../shared/questions/speech';
import type { AiStatus } from '../shared/questions/quizApi';
import type { QuizConfig } from '../shared/questions/topics';
import { kindOf, type QuestionProvider } from '../shared/questions/types';
import { localStorageWith, type Storage } from '../shared/storage';
import { Curtain, type Focus } from '../ui/Curtain';
import { el } from '../ui/dom';
import { Hud } from '../ui/Hud';
import { LivingTitle } from '../ui/letters';
import type { Loading } from '../ui/Loading';
import { POSTER } from '../ui/posters';
import { brewScreen } from '../ui/screens/brew';
import { lessonScreen } from '../ui/screens/lesson';
import { hallsScreen, introScreen, menuScreen } from '../ui/screens/menu';
import { errorScreen, pauseScreen } from '../ui/screens/pause';
import { clock, resultsScreen } from '../ui/screens/results';
import { boxOf, fitTo, pixels, resharpen, scaleOf } from '../ui/scale';
import { ScreenHost, type Screen } from '../ui/screens/Screen';
import { settingsScreen } from '../ui/screens/settings';
import { topicsScreen } from '../ui/screens/topics';
import { applyTheme } from '../ui/theme';
import { Twinkle } from '../ui/Twinkle';
import { BeamKeys } from './BeamKeys';
import { dueLesson, type Lesson } from './lessons';
import { Progress, type Outcome } from './progress';
import { Quiz } from './Quiz';
import { SettingsStore, type Settings } from './settings';
import { Stage, type StageSize } from './Stage';

export interface FinishReport {
  level: number;
  won: boolean;
  stars: Stars;
  steps: number;
  blinks: number;
  lostFound: boolean;
  timeMs: number;
  caughtBy?: StatueKind;
  cause?: TouchCause;
}

export interface StatuenOptions {
  questions: QuestionProvider;
  storage?: Storage;
  level?: number;
  onFinish?: (r: FinishReport) => void;
  /** только для тестов и съёмки: сид зала */
  test?: { seed?: number };
}

type Mode = 'boot' | 'menu' | 'intro' | 'play' | 'finale' | 'results' | 'broken';

const PHOTO_ASPECT = 5 / 3;
const DIRS = { up: 0, right: 1, down: 2, left: 3 } as const;
/** стрелки и WASD — по расположению клавиш, а не по буквам: раскладка может быть немецкой или русской */
const STEP_KEYS: Record<string, Dir> = {
  ArrowUp: DIRS.up,
  ArrowRight: DIRS.right,
  ArrowDown: DIRS.down,
  ArrowLeft: DIRS.left,
  KeyW: DIRS.up,
  KeyD: DIRS.right,
  KeyS: DIRS.down,
  KeyA: DIRS.left,
};
const TURN_KEYS: Record<string, -1 | 1> = { KeyQ: -1, KeyE: 1 };

/** Игра целиком: связывает сцену, раунд, вопросы и экраны */
export class App {
  readonly settings: SettingsStore;
  readonly progress: Progress;
  readonly quiz: Quiz;
  readonly sound = new MuseumSound();
  readonly quality = new QualityWatch(() => this.settings.setForSession({ quality: 'low' }));
  private readonly speaker: Speaker;
  private readonly host: ScreenHost;
  readonly panel: QuestionPanel;
  readonly hud: Hud;
  private readonly curtain = new Curtain(ru.loading);
  private readonly twinkle = new Twinkle();
  private readonly title = new LivingTitle(ru.title);
  private readonly stageBox = el('div', { class: 'statuen__stage' });
  private readonly shade = el('div', { class: 'statuen__shade' });
  private readonly beamKeys = new BeamKeys();

  stage: Stage | null = null;
  layout!: ScreenLayout;

  mode: Mode = 'boot';
  round: Round | null = null;
  private show: MenuShow | null = null;
  private level = 1;
  private offRound: (() => void) | null = null;
  private asking = 0;
  /** верный ответ ждёт, куда шагнуть: следующий вопрос — после шага */
  private holding = false;
  /** раунд рассчитан на задания генератора: панель крупнее, единица времени длиннее */
  private tasks = false;
  /** луч пробежал по ключам, титр можно убирать */
  private landed = false;
  /** первый вопрос раунда на месте (или стало ясно, что его не будет) */
  private served = false;
  /** кто сочиняет задания; null — ещё не ответил */
  private author: AiStatus | null = null;
  /** игрок сам двигал луч: пора рассказать про шаги */
  private aimed = false;
  /** у кого-то пожелтели глаза, а помощь с лучом включена */
  private rescue = false;
  /** что уже долетело до плашки */
  private carried = { keys: 0, lost: false };
  private lessonAt = Infinity;
  /** окно потеряло фокус и его ещё не вернули */
  private away = false;
  /** на общей странице последний тап пришёлся мимо игры: клавиши сейчас не её */
  private elsewhere = false;
  private busy = false;
  private dead = false;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly cleanup: (() => void)[] = [];
  private resizeTimer: ReturnType<typeof setTimeout> | undefined;
  private finaleEnd: (() => void) | null = null;

  constructor(
    /** место на странице; `root` внутри него на большом экране крупнее */
    private readonly slot: HTMLElement,
    readonly root: HTMLElement,
    private readonly loading: Loading,
    readonly options: StatuenOptions,
  ) {
    const own = options.storage ?? localStorageWith('statues:');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.settings = new SettingsStore(own, { reducedMotion: () => motion.matches });
    this.progress = new Progress(own);
    // темп общий для всей серии: другие игры читают те же ключи
    this.quiz = new Quiz(options.questions, own, options.storage ?? localStorageWith(''));
    this.speaker = new Speaker(this.quiz.topics?.api ?? {}, this.sound.mixer, () =>
      this.settings.now.muted ? 0 : 1,
    );
    this.quiz.feed.onLoad = (q) => {
      if (q.audioText) this.speaker.prepare(q.audioText);
    };

    this.panel = new QuestionPanel(
      {
        label: ru.question.label,
        option: ru.question.option,
        correct: ru.question.correct,
        wrong: ru.question.wrong,
        wait: ru.ready,
        listen: ru.question.listen,
        read: ru.question.read,
      },
      (a) => this.onAnswer(a),
    );
    this.panel.onListen = () => void this.say();
    this.speaker.onSpeaking = (on) => {
      this.sound.speaking(on);
      this.panel.setSpeaking(on);
    };
    this.hud = new Hud({ pause: () => this.pause() });

    const screens = el('div', { class: 'statuen__screens' });
    this.host = new ScreenHost(screens);
    this.host.onChange = (s) => this.onScreen(s);
    applyTheme(root);
    root.append(this.stageBox, this.panel.root, this.hud.root, this.shade, screens, this.curtain.root);
    root.dataset.scene = 'boot';

    this.listen(motion);
    this.settings.onChange((now, before) => this.onSettings(now, before));
    this.applyMotion();
    this.sound.set(this.settings.now);
  }

  // ─────────────────────────── запуск ───────────────────────────

  async start(): Promise<void> {
    const step = (u: number): void => this.loading.progress(u);
    const met = this.meetAuthor();
    await fontsReady();
    if (this.dead) return;
    step(0.08);
    if (!hasWebGL()) return this.fail(ru.error.webgl);

    // темы выбраны в прошлый раз — раскладка сразу под длинные задания
    this.tasks = this.quiz.topics?.expects === 'task';
    this.panel.setTasks(this.tasks);
    this.stage = await Stage.create(this.stageBox, this.measure(), this.low);
    if (this.dead) return this.stage.destroy();
    step(0.2);
    const { scene } = this.stage;
    this.stage.onLost(() => this.fail(ru.error.lost));
    scene.sound_ = this.sound;
    scene.look = this.look;
    scene.onFrame = (ms) => this.frame(ms);
    scene.onAct = (act) => this.act(act);
    scene.buzz = () => {
      if (this.settings.now.buzz) navigator.vibrate?.(balance.anim.buzzMs);
    };
    scene.anchors = {
      key: (i) => this.rectOf(this.hud.keySlot(i)),
      lost: () => this.rectOf(this.hud.lostSlot),
    };

    await this.setMenu((u) => step(0.2 + u * 0.75));
    // к этому времени ответ обычно давно пришёл
    await met;
    if (this.dead) return;
    this.stage.setSize(this.measure(), this.low);
    this.showMenu();
    step(1);
    this.loading.done();
  }

  private get low(): boolean {
    return this.settings.now.quality === 'low';
  }
  private get look(): SceneLook {
    const { calm, hints } = this.settings.now;
    return { calm, hints, low: this.low };
  }

  private fail(text: string): void {
    if (this.mode === 'broken' || this.dead) return;
    this.mode = 'broken';
    this.round?.act({ type: 'PAUSE' });
    this.sound.calmDown();
    this.loading.done();
    this.host.show(errorScreen(text, { text: ru.error.reload, run: () => window.location.reload() }));
  }

  // ─────────────────────────── раскладка ───────────────────────────

  /** Размер раскладки: на просторном экране он меньше самого экрана, а всё нарисованное — крупнее */
  private get box(): { w: number; h: number; k: number } {
    return boxOf(this.slot);
  }

  /** Места панелей и зала при нынешних размерах */
  private plan(): ScreenLayout {
    const { w, h, k } = this.box;
    const old = this.layout as ScreenLayout | undefined;
    // посреди раунда зал не переворачивается, даже если адресная строка телефона уехала
    const keep = this.round && old && !old.landscape ? { wide: old.wide } : {};
    return layoutFor(w, h, readInsets(this.root, k), (wide, compact) => worldSize(orient(wide), compact), {
      task: this.tasks,
      ...keep,
    });
  }

  /** Посчитать места панелей и расставить DOM */
  private measure(): StageSize {
    fitTo(this.slot, this.root);
    const { w, h } = this.box;
    const l = (this.layout = this.plan());
    this.root.classList.toggle('is-landscape', l.landscape);
    this.root.classList.toggle('is-compact', l.compact);
    this.root.style.setProperty('--gap', `${l.gap}px`);
    const put = (node: HTMLElement, r: CssRect): void => {
      Object.assign(node.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    };
    put(this.hud.root, l.hud);
    put(this.panel.root, l.question);
    this.hud.layout(l.hud.h, l.hud.w);
    this.panel.peeker.scale = l.landscape ? (l.compact ? 0.3 : 0.52) : l.compact ? 0.31 : 0.38;
    this.title.layout(this.titleSize);
    this.raiseRoof();
    return { w, h, landscape: l.wide, low: l.compact, field: l.field };
  }

  /** Сцене под меню нужно знать, где кончается название: сторож не должен попасть под ленту */
  private raiseRoof(): void {
    const top = this.host.current?.root.querySelector<HTMLElement>('.menu__top');
    if (top) this.stage?.scene.setRoof(top.offsetTop + top.offsetHeight);
  }

  private get titleSize(): number {
    const { w, h } = this.box;
    const { landscape } = this.layout;
    return Math.round(Math.min((w - 20) / (landscape ? 7 : 4.9), h * (landscape ? 0.19 : 0.15), 132));
  }

  private rectOf(node: HTMLElement): CssRect | null {
    const r = node.getBoundingClientRect();
    if (r.width === 0) return null;
    const o = this.root.getBoundingClientRect();
    const k = scaleOf(this.root);
    return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k };
  }
  /** Середина прямоугольника: на неё сходится занавес */
  private focusOf(r: CssRect | null): Focus | null {
    return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
  private get heroFocus(): Focus | null {
    // сцену закрыла стена с афишами: занавес сходится на той, что в луче
    if (this.host.current?.covers) {
      const poster = this.root.querySelector<HTMLElement>('.poster.is-lit');
      return poster && this.focusOf(this.rectOf(poster));
    }
    return this.stage && (this.round || this.show) ? this.focusOf(this.stage.scene.heroRect()) : null;
  }

  private onResize(): void {
    if (!this.stage || this.dead || this.mode === 'broken') return;
    const { w, h } = this.box;
    if (w < 40 || h < 40) return;
    const { layout } = this;
    const next = this.plan();
    const turned = next.wide !== layout.wide || next.landscape !== layout.landscape;
    // поворот — это другая картина зала: её показываем уже готовой, а пока зал стоит как стоял
    if (!turned) this.stage.setSize(this.measure(), this.low);
    clearTimeout(this.resizeTimer);
    this.resizeTimer = setTimeout(
      () => void this.settle(turned),
      turned ? balance.ui.settleTurnMs : balance.ui.settleMs,
    );
  }

  /** Размер устоялся: перепечь, что нужно, и расставить заново. Раунд при этом стоит. */
  private async settle(turned: boolean): Promise<void> {
    const { stage, round, show } = this;
    if (!stage || this.dead) return;
    if (this.busy) {
      this.resizeTimer = setTimeout(() => void this.settle(turned), balance.ui.settleMs);
      return;
    }
    const now = round ?? show?.round;
    if (!now) return;
    this.busy = true;
    const held = round !== null && this.mode === 'play' && !round.state.paused;
    if (held) this.freeze(true);
    try {
      if (turned) await this.curtain.cover();
      stage.setSize(this.measure(), this.low);
      const opts = { menu: !round, low: this.low, words: this.settings.now.words };
      if (stage.needs(now.config, now.hall, opts)) {
        await this.curtain.cover(this.heroFocus);
        stage.scene.frozen = true;
        await stage.bake(now.config, now.hall, opts);
        this.rebuild();
        stage.scene.frozen = this.wantsFrozen;
      } else if (turned) this.rebuild();
      resharpen(this.root);
      this.panel.fit();
      this.sync();
      this.refreshScreen();
      this.title.place();
    } finally {
      this.busy = false;
    }
    if (this.dead) return;
    if (held) this.freeze(false);
    void this.curtain.clear(this.heroFocus);
  }

  /** Пересобрать сцену из того же состояния */
  private rebuild(): void {
    const { stage, round, show } = this;
    if (!stage) return;
    if (round) {
      stage.frame(false, this.low);
      stage.scene.showRound(round);
      if (this.mode === 'intro' && !this.landed) stage.scene.intro(400, () => this.los());
    } else if (show) {
      stage.frame(true, this.low);
      stage.scene.showMenu(show);
    }
  }

  /** Экран, который зависит от размеров, проще открыть заново: без представления, сразу целиком */
  private reopen: ((again: boolean) => void) | null = null;
  private refreshScreen(): void {
    if (this.host.current && this.reopen) this.open(this.reopen, true);
  }
  private open(show: (again: boolean) => void, again = false): void {
    show(again);
    // показ нового экрана закрывает старый, а тот забывает, как его открыть, — поэтому запоминаем после
    this.reopen = show;
  }

  // ─────────────────────────── экраны ───────────────────────────

  private onScreen(s: Screen | null): void {
    this.shade.classList.toggle('is-on', !!s?.dim);
    this.stageBox.classList.toggle('is-blurred', this.wantsFrozen);
    this.stageBox.classList.toggle('is-covered', !!s?.covers);
    this.raiseRoof();
    if (this.stage) {
      this.stage.scene.frozen = this.wantsFrozen;
      this.stage.rest(!!s?.covers);
    }
    // плашка и вопрос за открытым экраном не нажимаются и не попадают в фокус
    this.hud.root.inert = this.panel.root.inert = s !== null;
    if (s) this.twinkle.watch(s.root);
    else {
      this.twinkle.stop();
      this.reopen = null;
    }
  }
  /** Размытый зал стоит: размывать живую картинку каждый кадр телефону тяжело */
  private get wantsFrozen(): boolean {
    return !!this.host.current?.blur && this.mode !== 'menu';
  }

  /** Заставка — тот зал, который ждёт игрока */
  private async setMenu(onProgress?: (u: number) => void): Promise<void> {
    const { stage } = this;
    if (!stage) return;
    const config = levelById(this.options.level ?? this.progress.frontier);
    this.show = new MenuShow(config.hall, this.options.test?.seed ?? Math.floor(Math.random() * 1e6));
    const { round } = this.show;
    await stage.bake(
      round.config,
      round.hall,
      { menu: true, low: this.low, words: this.settings.now.words },
      onProgress,
    );
  }

  private showMenu(): void {
    const { stage, show } = this;
    if (!stage || !show) return;
    this.mode = 'menu';
    this.root.dataset.scene = 'menu';
    this.sound.music(true);
    stage.frame(true, this.low);
    stage.scene.showMenu(show);
    this.menu();
  }

  private menu(): void {
    this.open(() =>
      this.host.show(
        menuScreen(
          this.title,
          {
            play: () => this.depart(this.options.level ?? this.progress.frontier),
            halls: () => {
              this.press();
              this.halls();
            },
            settings: () => {
              this.press();
              this.openSettings(() => this.menu());
            },
          },
          this.offersQuiz ? { ...this.quizLabel, open: () => void this.topicList() } : null,
        ),
      ),
    );
  }

  /** Узнать, есть ли кому сочинять задания: без этого в меню нет билета «Вопросы» */
  private async meetAuthor(): Promise<void> {
    const { topics } = this.quiz;
    if (!topics) return;
    const asked = topics.api.status().then((status) => {
      const offered = this.offersQuiz;
      this.author = status;
      // ответ опоздал к открытому меню — билет появится в нём сразу
      if (this.mode !== 'menu' || offered === this.offersQuiz) return;
      if (this.host.current?.root.classList.contains('menu')) this.menu();
    });
    await Promise.race([asked, new Promise((r) => setTimeout(r, balance.ai.statusWaitMs))]);
  }

  /** Темы предлагаем, только если за ними есть живой источник */
  private get offersQuiz(): boolean {
    return !!this.author?.by;
  }

  /** «Играть» и выбор зала. В самый первый раз игрок сначала решает, какие вопросы ему нужны */
  private depart(id: number): void {
    if (this.author?.ready && !this.quiz.chosen) void this.topicList(id);
    else void this.play(id);
  }

  /** Выбор тем. `go` — зал, который ждёт: после выбора сразу туда */
  private async topicList(go: number | null = null): Promise<void> {
    const { quiz } = this;
    if (!quiz.topics || this.busy) return;
    this.press();
    const status = quiz.topics.api.status();
    // подпись об источнике меняет размер афиши, поэтому она должна успеть к показу
    const enough = new Promise((r) => setTimeout(r, balance.ai.statusGlanceMs));
    await Promise.race([status, enough]);
    if (this.mode !== 'menu') return;
    const decide = (config: QuizConfig | null): void => {
      quiz.choose(config);
      if (go !== null) return void this.play(go);
      this.press();
      this.menu();
    };
    const { layout } = this;
    const screen = topicsScreen({
      tall: layout.compact ? 88 : layout.landscape ? 156 : 122,
      initial: quiz.config,
      status,
      go: go !== null,
      calm: this.settings.now.calm,
      sound: {
        pick: () => this.sound.play('press'),
        drop: () => this.sound.play('paper', { rate: 0.8 }),
        hang: () => {
          this.sound.play('paper');
          this.sound.play('tick', { delay: 0.16, gain: 0.8 });
        },
      },
      done: decide,
      bank: () => decide(null),
      back: () => {
        this.press();
        this.menu();
      },
    });
    // места на этом экране держит CSS: при новом размере выбор остаётся
    this.open((again) => {
      if (again) screen.shown?.();
      else this.host.show(screen);
    });
  }

  /** Афиши залов и полка бюро находок */
  private halls(): void {
    this.open(() => {
      const { w, h } = this.box;
      const { landscape, compact } = this.layout;
      // на просторном экране полка находок крупнее
      const wide = Math.max(0.62, Math.min(1, (h - 420) / 330));
      const thing = landscape ? (compact ? 0.4 : wide) : compact ? 0.4 : w >= 700 ? 0.86 : 0.52;
      const shelf = landscape ? 92 * thing + (compact ? 54 : 84) : (92 * thing + 30) * 2 + 60;
      const free = h - 28 - 52 - shelf - 56;
      const card = { w: POSTER.w + 8, h: POSTER.h + 8 };
      const gap = compact ? 10 : 13;
      const byWidth = landscape ? (w - 32 - gap * (levels.length - 1)) / levels.length : w * 0.68;
      const scale = Math.max(0.45, Math.min(1.5, byWidth / card.w, free / card.h));
      const { progress } = this;
      const cards = levels.map((l) => {
        const ms = progress.bestMs(l.id);
        return {
          id: l.id,
          hall: l.hall,
          endless: l.endless,
          open: progress.isOpen(l.id) || l.id === this.options.level,
          stars: progress.stars(l.id),
          best: l.endless
            ? progress.bestStreak > 0
              ? `× ${progress.bestStreak}`
              : null
            : ms === null
              ? null
              : clock(ms),
        };
      });
      this.host.show(
        hallsScreen(
          cards,
          { scale, found: progress.found, thing, current: progress.frontier },
          {
            pick: (id) => this.depart(id),
            back: () => {
              this.press();
              this.menu();
            },
            look: () => this.sound.play('aim'),
          },
        ),
      );
    });
  }

  private openSettings(back: () => void): void {
    this.open(() =>
      this.host.show(
        settingsScreen(
          () => this.settings.now,
          (patch) => {
            this.settings.set(patch);
            this.press();
            if (patch.buzz) navigator.vibrate?.(balance.anim.buzzMs);
          },
          { autoLow: this.settings.autoLow, buzzes: 'vibrate' in navigator && coarse() },
          {
            done: () => {
              this.press();
              back();
            },
          },
        ),
      ),
    );
  }

  private press(): void {
    this.sound.play('press');
  }

  // ─────────────────────────── раунд ───────────────────────────

  /** Новый раунд: круг сжимается на стороже, и в темноте открывается другой зал */
  async play(id: number): Promise<void> {
    const { stage } = this;
    if (this.busy || !stage || this.mode === 'broken') return;
    this.busy = true;
    this.sound.unlock();
    this.press();
    this.sound.play('iris');
    try {
      await this.curtain.cover(this.heroFocus);
      this.host.close();
      this.endRound();
      this.sound.music(false);
      this.show = null;
      this.level = id;
      const config = levelById(id);
      const seed = this.options.test?.seed ?? Math.floor(Math.random() * 2 ** 31);
      const { hall } = generate(config, seed);
      const kind = this.quiz.prepare();
      stage.scene.frozen = true;
      // длинным заданиям — своя раскладка: панель крупнее, зал чуть мельче
      this.tasks = kind === 'task';
      this.panel.setTasks(this.tasks);
      stage.setSize(this.measure(), this.low);
      await stage.bake(config, hall, { menu: false, low: this.low, words: this.settings.now.words });
      if (this.dead) return;
      const round = new Round(config, hall, this.quiz.pace(kind));
      this.round = round;
      this.offRound = round.on((events, state) => this.onRound(events, state));
      this.mode = 'intro';
      this.root.dataset.scene = 'round';
      stage.frame(false, this.low);
      stage.scene.frozen = false;
      stage.scene.showRound(round);
      this.holding = this.aimed = this.rescue = false;
      this.carried = { keys: 0, lost: false };
      this.beamKeys.reset();
      this.panel.wait();
      this.panel.setPaused(false);
      this.sync();
      this.open(() => this.host.show(this.introOf(config)));
      stage.scene.intro(balance.anim.introMs, () => this.los());
      const ticket = this.asking;
      void this.quiz.feed.prime().then(() => {
        if (ticket !== this.asking) return;
        this.served = true;
        this.begin();
      });
    } catch (e) {
      console.error(e);
      this.fail(ru.error.lost);
    } finally {
      this.busy = false;
    }
    void this.curtain.clear(this.heroFocus);
  }

  private introOf(config: LevelConfig): Screen {
    const { id, endless, hall, keys } = config;
    return introScreen(
      { id, endless, hall, keys, place: this.layout.question },
      { skip: () => this.skipIntro() },
    );
  }

  private skipIntro(): void {
    if (this.mode !== 'intro' || !this.stage) return;
    this.stage.scene.skipIntro();
    this.los();
  }

  private los(): void {
    if (this.mode !== 'intro') return;
    this.landed = true;
    this.begin();
  }

  /** Раунд начинается, когда титр отзвучал, а первый вопрос на месте: ожидание времени не стоит */
  private begin(): void {
    const { round, stage, quiz } = this;
    if (this.mode !== 'intro' || !this.landed || !round || !stage) return;
    if (!this.served) return this.later(balance.question.waitNoteMs, () => this.brew());
    const kind = quiz.open();
    // ждали заданий, а пришёл вопрос из банка: думать над ним недолго, и часы пойдут по его мерке
    if ((kind === 'task') !== this.tasks) round.repace(quiz.pace(kind));
    this.mode = 'play';
    this.host.close();
    round.start();
    stage.scene.los();
    void this.ask();
    this.lessonAt = performance.now() + balance.lesson.firstAfterMs;
    // ушёл, пока включался свет, — раунд не начнётся без игрока
    if (document.hidden || this.away) this.pause();
  }

  /** Первые задания ещё сочиняются: зал открыт, раунд ждёт */
  private brew(): void {
    const { quiz } = this;
    const { config } = quiz;
    if (this.mode !== 'intro' || !this.landed || this.served || !config) return;
    this.open(() =>
      this.host.show(
        brewScreen({
          config,
          place: this.layout.question,
          calm: this.settings.now.calm,
          bank: () => {
            this.press();
            quiz.skip();
          },
          menu: () => void this.toMenu(),
        }),
      ),
    );
  }

  /** Что выбрал игрок — строка на билете */
  private get quizLabel(): { text: string; rest: string } {
    const { config } = this.quiz;
    return config ? ru.quiz.summary(config) : { text: ru.quiz.bank, rest: '' };
  }

  private endRound(): void {
    this.offRound?.();
    this.offRound = null;
    this.round = null;
    this.asking++;
    this.landed = this.served = false;
    this.speaker.stop();
    this.finaleEnd = null;
    this.lessonAt = Infinity;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.sound.calmDown();
    this.panel.setPaused(false);
    this.panel.setIdle(false);
    this.panel.peeker.show(null);
    this.beamKeys.reset();
    this.root.classList.remove('is-finale');
  }

  /** Отложить на время раунда */
  private later(ms: number, f: () => void): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      f();
    }, ms);
    this.timers.add(t);
  }

  private async ask(): Promise<void> {
    const { round } = this;
    if (!round || round.over) return;
    const ticket = ++this.asking;
    const { feed } = this.quiz;
    if (!feed.ready) this.hold(true);
    try {
      const q = await feed.take();
      if (ticket !== this.asking || round !== this.round || round.over) return;
      this.hold(false);
      this.panel.show(q);
      this.sync();
      if (q.audioText) void this.say();
    } catch (e) {
      console.warn('Вопрос не загрузился', e);
      if (ticket !== this.asking || round !== this.round) return;
      this.freeze(true);
      this.host.show(
        errorScreen(ru.error.questions, {
          text: ru.error.retry,
          run: () => {
            this.host.close();
            this.freeze(false);
            void this.ask();
          },
        }),
      );
    }
  }

  /** Вопрос ещё в пути: часы раунда стоят сразу, а чуть позже об этом скажет и панель */
  private hold(on: boolean): void {
    const { round } = this;
    if (!round || round.held === on) return;
    round.advance();
    round.held = on;
    if (on)
      this.later(balance.question.waitNoteMs, () => {
        if (!round.held || round !== this.round) return;
        this.panel.wait(ru.question.wait);
        this.sync();
        this.hush();
      });
    else this.hush();
  }

  /** Всё стоит — на паузе или в ожидании вопроса: фонарь молчит */
  private hush(): void {
    const { round } = this;
    this.sound.hold(!!round && (round.state.paused || round.held));
  }

  /** Произнести фразу задания. Услышать нельзя — она станет текстом, и вопрос останется честным */
  private async say(): Promise<void> {
    const { panel, speaker } = this;
    const q = panel.current;
    if (!q?.audioText) return;
    const how = await speaker.speak(q.audioText);
    if (panel.current !== q) return;
    if (how === 'tap') panel.callToListen();
    else if (how === 'silent') panel.reveal(speaker.mute);
  }

  private onAnswer(a: Answer): void {
    const { round } = this;
    if (!round || round.over) return;
    this.speaker.stop();
    this.quiz.answered(a.question, a);
    if (a.correct) this.sound.play('right');
    else this.panel.oops(this.oopsWord);
    round.act({ type: 'ANSWER', correct: a.correct, timeMs: a.timeMs });
    const { rightFlashMs, wrongFeedbackMs, wrongTaskMs } = balance.question;
    const wrongMs = kindOf(a.question) === 'task' ? wrongTaskMs : wrongFeedbackMs;
    this.later(a.correct ? rightFlashMs : wrongMs, () => this.next());
  }

  /** «HOPPLA!» — титр в углу панели */
  private get oopsWord(): HTMLElement {
    const size = this.layout.landscape && !this.layout.compact ? 40 : 30;
    const dpr = pixels();
    const canvas = wordCanvas('hoppla', this.settings.now.words, size * dpr);
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    return canvas;
  }

  /** Следующий вопрос — сразу или, если ответ ждёт направления, после шага */
  private next(): void {
    if (!this.round || this.round.over) return;
    if (this.round.state.hero.ready) this.holding = true;
    else void this.ask();
  }

  private onRound(events: readonly GameEvent[], state: GameState): void {
    for (const e of events) {
      switch (e.type) {
        case 'READY':
          if (!e.on && this.holding) {
            this.holding = false;
            void this.ask();
          }
          break;
        case 'CHARGED':
          this.hud.flash();
          break;
        case 'KEY': {
          const slot = this.carried.keys;
          this.later(balance.anim.keyFlyMs, () => {
            this.carried.keys = Math.max(this.carried.keys, state.keys.length - e.left);
            this.sync();
            this.hud.bumpKey(slot);
          });
          break;
        }
        case 'LOST_FOUND':
          this.later(balance.anim.lostFlyMs, () => {
            this.carried.lost = true;
            this.sync();
            this.hud.bumpLost();
          });
          break;
        case 'DANGER':
          if (e.level !== 'calm') this.rescue ||= this.settings.now.assist;
          this.lessonSoon();
          break;
        case 'STEPPED':
        case 'LAMP':
          this.lessonSoon();
          break;
        case 'DENIED':
          if (e.reason === 'exitLocked') this.hud.missKeys();
          break;
        case 'WON':
        case 'PETRIFIED':
          this.finish(state);
          return;
        default:
          break;
      }
    }
    if (events.length) this.sync();
  }

  /** Привести плашку и шапку вопроса в соответствие состоянию */
  private sync(): void {
    const { round, stage } = this;
    if (!round || !stage) return;
    const { state } = round;
    this.gauge(state);
    const q = ru.question;
    const { intent, ready, cell } = state.hero;
    if (ready) this.panel.setHeader('ready', q.ready);
    else if (intent !== null) {
      const at = neighbor(cell, intent);
      const what = state.keys.some((k) => !k.taken && k.cell === at)
        ? q.stepTo.key
        : !state.lostFound && state.hall.lost.cell === at
          ? q.stepTo.lost
          : at === state.hall.exit
            ? q.stepTo.exit
            : '';
      const turn = stage.scene.o.dir(intent);
      this.panel.setHeader('step', q.step, turn, what, `${q.step} ${q.dirs[turn]} ${what}`.trim());
    } else this.panel.setHeader('free', q.free);
    this.panel.setIdle(ready);
  }

  /** Ключи, заряд и находка — это меняется и само по себе, от времени */
  private gauge(state: GameState): void {
    this.hud.update({
      keys: { have: this.carried.keys, all: state.keys.length },
      charge: chargeOf(state),
      low: state.lampLevel === 'low' && state.status === 'play',
      lost: { kind: state.hall.lost.kind, found: this.carried.lost },
    });
  }

  /** Самая опасная из тех, кто идёт в темноте, выглядывает из-за панели вопроса (план 2.8.3) */
  private peek(state: GameState): void {
    const { stage } = this;
    if (!stage) return;
    const id = byDanger(state).find((i) => state.statues[i]!.danger !== 'calm');
    if (id === undefined || state.status !== 'play') return this.panel.peeker.show(null);
    const { field } = this.layout;
    const st = state.statues[id]!;
    const x = (stage.scene.statueX(id) - field.x) / field.w;
    this.panel.peeker.show({
      kind: st.kind,
      level: st.danger === 'danger' ? 'danger' : 'warn',
      x: Math.max(0, Math.min(1, x)),
    });
  }

  private frame(ms: number): void {
    if (this.dead || !this.stage) return;
    if (this.mode === 'menu' || this.mode === 'play') this.quality.frame(ms);
    const { scene } = this.stage;
    if (this.mode === 'menu') {
      if (!this.host.current?.root.classList.contains('menu')) return;
      this.title.light((x, y) => scene.litAt(x, y));
      return;
    }
    const { round } = this;
    if (!round || this.mode !== 'play' || round.state.paused) return;
    const { state } = round;
    if (this.rescue) {
      this.rescue = false;
      const [id] = byDanger(state);
      if (id !== undefined) round.act({ type: 'AIM_LOCK', id });
    }
    const turn = this.beamKeys.hold(ms);
    if (turn) round.act({ type: 'AIM_DIR', angle: state.angle + turn });
    this.gauge(round.state);
    this.peek(round.state);
    if (performance.now() >= this.lessonAt) {
      this.lessonAt = Infinity;
      this.checkLesson();
    }
  }

  // ─────────────────────────── ход игрока ───────────────────────────

  private get canAct(): boolean {
    return !!this.round && this.mode === 'play' && !this.host.current;
  }

  /** Касание поля: шаг, луч или «стой» (план 2.5.3) */
  private act(a: FieldAct): void {
    const { round } = this;
    if (!round || !this.canAct) return;
    if (a.kind === 'self') return this.stay();
    if (a.kind === 'step') return this.step(a.dir);
    if (a.kind === 'lock') this.lock(a.id);
    else {
      round.act({ type: 'AIM_DIR', angle: a.angle });
      this.onAim();
    }
  }

  private step(dir: Dir): void {
    const { round } = this;
    if (!round) return;
    const before = round.state.hero;
    round.act({ type: 'SET_INTENT', dir });
    if (round.state.hero.intent === dir && before.intent !== dir) this.sound.play('tick');
  }
  private stay(): void {
    const { round } = this;
    if (round?.state.hero.intent == null) return;
    round.act({ type: 'CLEAR_INTENT' });
    this.sound.play('tick', { rate: 0.75 });
  }
  private lock(id: number): void {
    const { round } = this;
    if (!round) return;
    round.act({ type: 'AIM_LOCK', id });
    this.sound.play('aim');
    this.onAim();
  }
  private onAim(): void {
    if (this.aimed) return;
    this.aimed = true;
    this.lessonSoon();
  }

  // ─────────────────────────── пауза и подсказки ───────────────────────────

  /** Остановить раунд и размыть вопрос (план 2.7) */
  private freeze(on: boolean): void {
    const { round } = this;
    if (!round || round.over) return;
    round.act({ type: on ? 'PAUSE' : 'RESUME' });
    this.panel.setPaused(on);
    this.beamKeys.reset();
    this.hush();
    if (on) this.speaker.stop();
  }

  pause(): void {
    const { round } = this;
    if (!round || round.over || this.mode !== 'play' || this.host.current) return;
    this.freeze(true);
    this.press();
    this.pauseMenu();
  }

  private pauseMenu(): void {
    this.open(() =>
      this.host.show(
        pauseScreen(Math.round(this.titleSize * 0.86), {
          resume: () => this.resume(),
          restart: () => void this.play(this.level),
          settings: () => {
            this.press();
            this.openSettings(() => this.pauseMenu());
          },
          menu: () => void this.toMenu(),
        }),
      ),
    );
  }

  private resume(): void {
    this.press();
    this.host.close();
    this.freeze(false);
    this.sync();
  }

  private async toMenu(): Promise<void> {
    const { stage } = this;
    if (this.busy || !stage) return;
    this.busy = true;
    this.press();
    this.sound.play('iris');
    try {
      await this.curtain.cover(this.heroFocus);
      this.host.close();
      this.endRound();
      stage.scene.frozen = true;
      stage.setSize(this.measure(), this.low);
      await this.setMenu();
      if (this.dead) return;
      stage.scene.frozen = false;
      this.showMenu();
      if (!this.offersQuiz) void this.meetAuthor();
    } finally {
      this.busy = false;
    }
    void this.curtain.clear(this.heroFocus);
  }

  private lessonSoon(): void {
    this.lessonAt = Math.min(this.lessonAt, performance.now() + balance.lesson.nextAfterMs);
  }

  private checkLesson(): void {
    const { round, progress } = this;
    if (!round || this.host.current) return;
    const lesson = dueLesson(round.state, (id) => progress.knows(id), this.aimed);
    if (lesson) this.teach(lesson);
  }

  /** Что обвести, пока сторож говорит */
  private targetsOf({ id, cells, statues }: Lesson): CssRect[] {
    const { scene } = this.stage!;
    if (id === 'lamp') return [this.rectOf(this.hud.lamp)].filter((r) => r !== null);
    if (id === 'step') return [scene.heroRect()];
    return [...cells.map((c) => scene.cellRect(c)), ...statues.map((s) => scene.statueBox(s))];
  }

  private teach(lesson: Lesson): void {
    if (!this.stage) return;
    this.freeze(true);
    this.open(() =>
      this.host.show(
        lessonScreen(ru.lesson[lesson.id], this.targetsOf(lesson), this.layout.question, {
          ok: () => {
            this.progress.learn(lesson.id);
            this.press();
            this.host.close();
            this.freeze(false);
            // следующий повод может уже быть на поле
            this.lessonAt = performance.now() + balance.lesson.restMs;
          },
        }),
      ),
    );
  }

  // ─────────────────────────── финал ───────────────────────────

  private finish(state: GameState): void {
    const { round, stage } = this;
    if (!round || !stage || this.mode === 'finale') return;
    this.mode = 'finale';
    this.asking++;
    this.speaker.stop();
    this.holding = false;
    this.panel.peeker.show(null);
    this.sound.lamp(null);
    this.sound.tension(false);
    this.root.classList.add('is-finale');
    const won = state.status === 'won';
    if (won) stage.scene.finaleWon();
    else stage.scene.finaleLost();
    const stars = starsOf(state);
    const timeMs = Math.round(round.playedMs);
    const outcome = this.progress.finish(
      this.level,
      stars,
      timeMs,
      state.lostFound ? state.hall.lost.kind : null,
    );
    const { caught } = state;
    this.options.onFinish?.({
      level: this.level,
      won,
      stars,
      steps: state.stats.steps,
      blinks: state.stats.blinks,
      lostFound: state.lostFound,
      timeMs,
      ...(caught ? { caughtBy: state.statues[caught.id]!.kind, cause: caught.cause } : {}),
    });

    const { photoWonMs, photoLostMs, finaleMs, finaleGuardMs } = balance.anim;
    let shot: Promise<HTMLImageElement | null> | null = null;
    const shoot = (): void => void (shot ??= stage.scene.snapshot(PHOTO_ASPECT));
    this.later(won ? photoWonMs : photoLostMs, shoot);
    const end = (): void => {
      if (this.mode !== 'finale' || this.round !== round) return;
      this.finaleEnd = null;
      shoot();
      void shot!.then((image) => {
        if (this.mode === 'finale' && this.round === round)
          this.results(state, stars, timeMs, outcome, image);
      });
    };
    this.later(finaleMs, end);
    this.later(finaleGuardMs, () => (this.finaleEnd = end));
  }

  private results(
    state: GameState,
    stars: Stars,
    timeMs: number,
    outcome: Outcome,
    shot: HTMLImageElement | null,
  ): void {
    this.mode = 'results';
    this.root.dataset.scene = 'results';
    const { config, stats, caught } = state;
    const won = state.status === 'won';
    // в музее без конца следующий зал — такой же, но другой
    const next = !won
      ? null
      : config.endless
        ? config.id
        : (levels.find((l) => l.id === config.id + 1)?.id ?? null);
    this.open((again) => {
      const { compact, landscape } = this.layout;
      this.host.show(
        resultsScreen(
          {
            hall: config.hall,
            endless: config.endless,
            won,
            stars,
            caught: caught && { kind: state.statues[caught.id]!.kind, cause: caught.cause },
            exhibits: exhibitsSeen(state.hall, stats.exhibits),
            lost: { kind: state.hall.lost.kind, found: state.lostFound },
            stats,
            timeMs,
            outcome,
            shot,
            unlocked: outcome.unlocked === null ? null : levelById(outcome.unlocked).hall,
            next,
          },
          { star: compact ? 42 : landscape ? 76 : 54, exhibit: compact ? 34 : landscape ? 56 : 42 },
          {
            star: (i, node) => {
              this.sound.play('star', { rate: bellRate(i) });
              this.twinkle.burst(node, 8, 26);
            },
            card: () => this.sound.play('paper'),
          },
          {
            again: () => void this.play(this.level),
            next: () => void this.play(next!),
            menu: () => void this.toMenu(),
          },
          again,
        ),
      );
    });
  }

  // ─────────────────────────── настройки ───────────────────────────

  private applyMotion(): void {
    const { calm } = this.settings.now;
    this.root.classList.toggle('is-calm', calm);
    this.curtain.calm = calm;
    this.twinkle.calm = calm;
  }

  private onSettings(now: Settings, before: Settings): void {
    this.sound.set(now);
    this.applyMotion();
    if (now.muted) this.speaker.stop();
    const { stage } = this;
    if (!stage) return;
    stage.scene.applyLook(this.look);
    // чёткость и язык слов требуют перепечки: она пройдёт под занавесом, когда размер «устоится»
    if (now.quality !== before.quality || now.words !== before.words) {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => void this.settle(false), balance.ui.settleMs);
    }
  }

  // ─────────────────────────── ввод ───────────────────────────

  private listen(motion: MediaQueryList): void {
    const on = <T extends EventTarget>(
      target: T,
      type: string,
      f: (e: never) => void,
      o?: AddEventListenerOptions,
    ): void => {
      target.addEventListener(type, f as EventListener, o);
      this.cleanup.push(() => target.removeEventListener(type, f as EventListener, o));
    };
    const resize = new ResizeObserver(() => this.onResize());
    resize.observe(this.slot);
    this.cleanup.push(() => resize.disconnect());

    on(window, 'keydown', (e: KeyboardEvent) => this.onKey(e));
    on(window, 'keyup', (e: KeyboardEvent) => {
      const sign = TURN_KEYS[e.code];
      if (sign) this.beamKeys.release(sign);
    });
    on(
      window,
      'pointerdown',
      (e: PointerEvent) => (this.elsewhere = !this.root.contains(e.target as Node | null)),
      { capture: true, passive: true },
    );
    on(window, 'blur', () => {
      this.away = true;
      this.beamKeys.reset();
      this.pause();
    });
    on(window, 'focus', () => (this.away = false));
    on(document, 'visibilitychange', () => {
      this.sound.sleep(document.hidden);
      if (document.hidden) this.pause();
      else this.quality.reset();
    });
    // звук просыпается от любого жеста: первым может стать и клавиша
    for (const type of ['pointerup', 'click', 'touchend'])
      on(this.root, type, () => this.sound.unlock(), { capture: true, passive: true });
    on(
      this.root,
      'pointerdown',
      () => {
        this.away = false;
        this.host.byKeyboard = false;
        this.finaleEnd?.();
      },
      { capture: true },
    );
    let calm = this.settings.now;
    on(motion, 'change', () => {
      this.settings.refresh(calm);
      calm = this.settings.now;
    });
  }

  private onKey(e: KeyboardEvent): void {
    if (this.dead || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // внутри чужой страницы игра слушает клавиши, только пока игрок занят ею
    const target = e.target as Node | null;
    const nobody = target === document.body || target === document.documentElement;
    if (!this.root.contains(target) && (this.elsewhere || !nobody)) return;
    this.sound.unlock();
    this.away = false;
    this.host.byKeyboard = true;

    const { current } = this.host;
    // титр пропускает любая из главных клавиш; когда он кончился, экран ожидания — обычный экран
    if (current && (this.mode !== 'intro' || this.landed)) {
      this.host.trap(e);
      if (e.code === 'Escape' || (e.code === 'KeyP' && current.root.classList.contains('pause'))) {
        e.preventDefault();
        current.back?.();
      } else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && !this.host.holdsFocus) {
        // ни одна кнопка не в фокусе — Enter жмёт главное действие
        e.preventDefault();
        current.focus?.click();
      }
      return;
    }
    if (this.mode === 'intro' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) {
      e.preventDefault();
      this.skipIntro();
      return;
    }
    if (this.mode === 'finale') return this.finaleEnd?.();
    const { round, stage } = this;
    if (this.mode !== 'play' || e.repeat || !round || !stage) return;

    const focused = document.activeElement;
    const native =
      focused instanceof HTMLButtonElement &&
      this.root.contains(focused) &&
      focused.matches(':focus-visible');
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    const dir = STEP_KEYS[e.code];
    const sign = TURN_KEYS[e.code];
    if (digit) this.panel.press(Number(digit[1]) - 1);
    else if (dir !== undefined) this.step(stage.scene.o.undir(dir));
    else if (sign) {
      round.act({ type: 'AIM_DIR', angle: round.state.angle + this.beamKeys.press(sign) });
      this.onAim();
    } else if (e.code === 'Tab') {
      const id = this.beamKeys.next(round.state, e.shiftKey);
      if (id !== null) this.lock(id);
    } else if (e.code === 'Space' && !native) this.stay();
    else if (e.code === 'KeyL') void this.say();
    else if (e.code === 'KeyP' || e.code === 'Escape') this.pause();
    else return;
    e.preventDefault();
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.endRound();
    clearTimeout(this.resizeTimer);
    this.cleanup.forEach((f) => f());
    this.host.close();
    this.twinkle.stop();
    this.curtain.destroy();
    this.sound.destroy();
    this.stage?.destroy();
    this.stage = null;
  }

  /** Для отладки: сколько ключей осталось и чем занята игра */
  get status(): string {
    const { round } = this;
    return round ? `${this.mode}, ключей ${keysLeft(round.state)}` : this.mode;
  }
}

/** Экспонаты, побывавшие в луче: каждое слово один раз */
const exhibitsSeen = (hall: Hall, ids: readonly number[]): ExhibitKind[] => [
  ...new Set(ids.map((i) => hall.showcases[i]!.exhibit)),
];

const coarse = (): boolean => window.matchMedia('(pointer: coarse)').matches;

function hasWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl', { stencil: true });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Титры вырезаются из шрифта, поэтому он нужен раньше всего */
async function fontsReady(): Promise<void> {
  const faces = [400, 700, 900].flatMap((w) => [
    document.fonts.load(`${w} 32px Rubik`, 'Museum'),
    document.fonts.load(`${w} 32px Rubik`, 'Статуи'),
  ]);
  await Promise.race([Promise.all(faces), new Promise((r) => setTimeout(r, 4000))]);
}
