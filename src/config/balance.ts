/**
 * Все числа баланса и тайминги. В сценах и логике магических чисел нет (план 0.4).
 * Длительности с суффиксом A — в единицах темпа игрока, Ms/Sec — в реальном времени.
 */
export const balance = {
  /** Зал в своих координатах: 8 клеток в ширину, 10 в глубину (план 2.1) */
  hall: { cols: 8, rows: 10 },

  /** Темп игрока (план 3) */
  pace: {
    tMedDefaultSec: 5,
    tMedMinSec: 3,
    tMedMaxSec: 10,
    tMedWindow: 20,
    accuracyDefault: 0.8,
    accuracyMin: 0.5,
    accuracyMax: 1,
    accuracyWindow: 30,
    unitOverheadSec: 0.45,
  },

  /**
   * Темп заданий генератора: целое предложение читается вдвое дольше слова. Раунд в единицах A тот
   * же самый, просто единица длиннее. Числа общие для серии.
   */
  paceTask: {
    tMedMinSec: 4,
    tMedMaxSec: 30,
    /** пока ученик на этом уровне ещё не отвечал */
    tMedByLevel: { A1: 11, A2: 11, B1: 12, B2: 13, C1: 14 },
    /** свои наборы слов: одно предложение и четыре коротких варианта */
    tMedVocabSec: 7,
    accuracyDefault: 0.7,
    /** запас на больший разброс времени ответа */
    allowance: 1.12,
  },

  /** Луч (план 2.2, 8.2) */
  beam: {
    /** не ровно 5: клетки на расстоянии 5 попали бы точно на границу */
    rangeCells: 5.05,
    /** половина стороны колонны для света */
    columnHalf: 0.42,
    /** Q и E: поворот за нажатие и скорость при удержании */
    keyTurnDeg: 15,
    keyHoldDegPerSec: 130,
    keyHoldAfterMs: 220,
  },

  /** Статуи и хранители (план 2.3) */
  statue: { guardWakeA: 1 },

  /** Глаза и край луча (план 2.8.1): r = нужное / оставшееся */
  danger: { warnFrom: 0.4, dangerFrom: 0.75 },

  /** Фонарь (план 8.4): границы состояний, доля заряда */
  lamp: { dimFrom: 0.6, lowFrom: 0.3, dimAlpha: 0.25, lowAlpha: 0.4 },

  /** Тап по полю (план 2.5.3), в клетках */
  tap: {
    /** ближе этого к центру клетки героя — снять намерение */
    selfCells: 0.35,
    /** круг шага: внутри — шаг, снаружи — луч */
    stepCells: 1.5,
    stepMinPx: 48,
    /** фигура статуи, по которой засчитывается захват: полуширина и рост от пола */
    statueHalfW: 0.42,
    statueH: 1.55,
  },

  /** Вопросы (план 2.5, 2.7, 12) */
  question: {
    wrongFeedbackMs: 1000,
    /** показ ошибки в задании генератора: верное предложение нужно успеть прочитать */
    wrongTaskMs: 1800,
    rightFlashMs: 150,
    swapMs: 150,
    /** защита от двойного тапа */
    guardMs: 120,
    noRepeatWithin: 10,
    retryAfterMin: 4,
    retryAfterMax: 6,
    /** вопрос ещё не пришёл: часы раунда стоят сразу, а надпись появляется с этой задержкой */
    waitNoteMs: 350,
    /** пока готовятся первые задания, факты сменяются через столько */
    factMs: 9000,
  },

  /** Задания от ИИ: очереди и терпение. Общие для серии */
  ai: {
    /** заданий в одном запросе */
    batch: 10,
    /** следующий блок просим, когда в очереди темы осталось столько */
    refillAt: 5,
    /** первый вопрос раунда: столько ждём генерацию, потом берём из банка; игроку это времени не стоит */
    firstWaitMs: 60_000,
    /** Claude на странице сначала думает, а в первый раз ещё и спрашивает разрешение */
    firstWaitClaudeMs: 150_000,
    /** посреди раунда: очередь пуста — столько ждём, прежде чем взять из банка */
    nextWaitMs: 4000,
    requestTimeoutMs: 180_000,
    /** пауза после неудачи: первая, дальше втрое дольше, но не больше предела */
    retryFirstMs: 5000,
    retryMaxMs: 120_000,
    /** столько неудач подряд — и тема молчит до нового выбора: каждый запрос к модели платный */
    maxFailures: 3,
    /** показанные задания, которые просим не повторять */
    excludeLast: 12,
    /** одновременных запросов к Claude со страницы */
    claudeParallel: 2,
    /** сколько меню ждёт ответа, есть ли кому сочинять задания, и когда этот вопрос сдаётся сам */
    statusWaitMs: 2500,
    probeMs: 20_000,
    /** и сколько его ждёт экран тем: обычно ответ уже известен */
    statusGlanceMs: 400,
    /** сколько ждать, откликнется ли Claude на странице */
    claudeProbeMs: 12_000,
  },

  /** Голос немецкой фразы в аудировании */
  voice: {
    requestTimeoutMs: 20_000,
    /** голос браузера молчит столько — значит, его нет, и фраза показывается текстом */
    silentMs: 2500,
    /** сколько озвученных фраз помнить */
    keep: 24,
    /** музей отступает, пока звучит фраза */
    duck: 0.25,
    browserRate: 0.95,
  },

  /** Шаг времени кадра ограничен, чтобы подвисания не съедали секунды (план 2.7.3) */
  maxFrameMs: 100,

  /** Генератор залов (план 5). Расстояния — в шагах или клетках, как в плане */
  levelGen: {
    attempts: 5000,
    keyStepsFromHero: 4,
    keyFromKey: 4,
    guardStepsFromKey: [3, 4] as const,
    guardStepsFromHero: 3,
    statueStepsFromHero: 7,
    statueFromStatue: 3,
    lostStepsFromHero: 4,
    lostFromKey: 3,
    lostFromStatue: 2,
  },

  /** Модель ответа для симуляции и порогов глаз (план 2.8.1, 14.2) */
  sim: {
    sigma: 0.5,
    /** у заданий генератора время ответа разбросано сильнее */
    sigmaTask: 0.65,
    wrongSec: 1,
    swapSec: 0.3,
    /** внимательный бот: крюк за пропажей, цена опасных клеток и риска (план 14.3) */
    lostDetour: 4,
    orderPenalty: 0.18,
    nearCost: [60, 5, 1.6, 0.4] as const,
    sleeperCost: 500,
    riskWeight: 30,
    stayCost: 1.2,
    replanSec: 0.8,
    glanceSec: 1,
    /** прицел на 1° внутри края луча */
    aimMarginDeg: 1,
  },

  /**
   * Длительности анимаций. Ни одна не блокирует ввод и не задерживает статуй, фонарь или следующий
   * вопрос (план 0.5, 9.1).
   */
  anim: {
    /** шаг героя и доворот картинки луча (план 7.5.10, 8.3.4) */
    heroStepMs: 180,
    beamTurnMs: 80,
    /** рука с фонарём вспыхивает после верного ответа */
    chargeFlashMs: 200,
    blinkMs: 120,
    fadeTall: 0.45,
    fadeTallMs: 140,
    markInMs: 140,
    lockInMs: 160,
    denyMs: 320,
    /** ушёл от красных глаз — вытирает лоб */
    reliefMs: 720,
    crackInMs: 180,
    pathStepMs: 35,
    /** глаза: раскрываются и моргают */
    eyesInMs: 90,
    eyesBlinkEveryMs: [2600, 6200] as const,
    /** «моргание» сторожа и озирается раз в несколько секунд */
    lookAroundMs: [2600, 5200] as const,

    wordMs: 850,
    maxWords: 3,
    /** слова, которые иначе не замолкали бы */
    surrEveryMs: 10_000,
    haltEveryMs: 6000,
    tappEveryMs: 1400,

    keyFlyMs: 520,
    lostFlyMs: 640,
    dustMs: 420,
    /** вибрация телефона, когда глаза покраснели */
    buzzMs: 40,
    wakeMs: 700,

    introMs: 2400,
    introSkipMs: 200,
    /** финал — не дольше двух секунд и пропускается тапом (план 2.6.7) */
    finaleMs: 2000,
    finaleGuardMs: 250,
    petrifyMs: 600,
    morningMs: 520,
    photoWonMs: 1250,
    photoLostMs: 1150,
  },

  /** Подсказки героя (план 11.5.7) */
  lesson: { firstAfterMs: 500, nextAfterMs: 420, restMs: 1400, lampBelow: 0.4, lostWithinSteps: 4 },

  /** Экраны и смена сцен; остальные анимации интерфейса — в poster.css */
  ui: {
    screenOutMs: 220,
    irisInMs: 420,
    irisOutMs: 560,
    /** сколько ждать, пока размер окна перестанет меняться; поворот виден сразу */
    settleMs: 180,
    settleTurnMs: 60,
    /** место под билет «Вопросы» в меню, CSS px */
    ticketRow: 62,
    /** глаза на панели: шкала фонаря мигает не чаще двух раз в секунду */
    lampPulseMs: 500,
  },

  /** Мир на экране */
  view: {
    /** единиц мира на клетку (план 13.5.1) */
    unit: 128,
    /** высота задней стены, клеток: обычная и сжатая на невысоких экранах */
    wallCells: 1.72,
    wallCellsLow: 0.62,
    /** обрез передней и боковых стен */
    frontCells: 0.34,
    sideCells: 0.3,
    /** в ландшафте справа ниша с дверью */
    doorCells: 0.94,
    minCellPx: 24,
    maxCellPx: 130,
    /** заставка меню: столько клеток видно по ширине и по высоте, самое большее */
    menuCells: { wide: 10.6, high: 9.4 },
    /** и на сколько сторож ниже середины экрана, доля высоты */
    menuLift: 0.05,
    menuLiftWide: 0.1,
    /** от середины клетки до верха фуражки, клеток, и просвет между ней и названием */
    menuCap: 1.12,
    menuGapPx: 10,
    /** перепекать арт, если нужная чёткость разошлась с текущей сильнее */
    rebakeRatio: 1.3,
  },

  /** Раскладка панелей, CSS px (план 11.1) */
  layout: {
    landscapeRatio: 1.2,
    /** экран просторнее этого — весь интерфейс крупнее во столько же раз */
    roomyLandscape: [1280, 720],
    roomyPortrait: [768, 1024],
    maxScale: 2.5,
    gapMin: 10,
    gapMax: 14,
    hud: 44,
    hudWide: 60,
    hudCompact: 38,
    /** экран ниже этого — тесный; телефон боком — тоже */
    compactHeight: 700,
    compactHeightLandscape: 520,
    /** в ландшафте над панелью вопроса — место для головы, которая из-за неё выглядывает */
    peek: 40,
    peekCompact: 22,
    questionWidth: 0.34,
    questionMinWidth: 340,
    questionMaxWidthLandscape: 480,
    questionMaxWidth: 620,
    questionMaxHeight: 640,
    /** портрет: сколько высоты нужно вопросу, самое меньшее */
    questionMinHeight: 262,
    questionMinHeightCompact: 206,
    /** на планшете вопросу хватает меньшей доли: остальное — залу */
    questionHeightWide: 0.266,
    /** задания генератора: доля экрана под панель — высоты в портрете, ширины в ландшафте */
    taskHeight: 0.43,
    taskHeightCompact: 0.475,
    taskMaxHeight: 480,
    taskWidth: 0.4,
    taskWidthCompact: 0.44,
    taskMaxWidth: 560,
  },

  /** Производительность (план 13.6) */
  quality: {
    maxParticles: 80,
    lowFps: 45,
    lowFpsHoldMs: 3000,
    texelsPerCell: 128,
    texelsPerCellLow: 96,
    maxTexelsPerCell: 224,
    maxDpr: 2,
    lowDpr: 1.5,
    dust: 34,
  },
} as const;

export type Balance = typeof balance;
