/**
 * Шесть статуй музея (план 7.5.6): дама, атлет, рыцарь, флейтист, кухарка и учёный. Фигуры собственные,
 * из простых форм, и узнаются по силуэту. Чем ближе статуя, тем выразительнее поза: издалека —
 * классическая и скучная, на полпути — крадётся на цыпочках, вплотную — руки вверх и пальцы врозь.
 * Все смотрят вправо; к герою их поворачивает спрайт.
 */
import type { StatueKind } from '../../core/hall';
import { Figure, ellipse, limb, place, type P2, type Poly, type Shape } from './figure';

export type Pose = 'far' | 'half' | 'near' | 'asleep';
export const POSES: readonly Pose[] = ['far', 'half', 'near', 'asleep'];

const MOOD = { far: 'bored', half: 'guilty', near: 'grab', asleep: 'asleep' } as const;
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Головы крупнее природы: на телефоне клетка — 43 px, а лицо должно читаться. Растут от подбородка */
const HEAD = 1.17;
function head(f: Figure, x: number, y: number, tilt: number, draw: () => void, chin = 16): void {
  f.at(x, y, tilt, () => f.at(0, chin * (1 - HEAD), 0, draw, HEAD));
}

/** Туфля носком вправо; `up` — на цыпочках */
function shoe(f: Figure, x: number, y: number, size = 1, up = 0, flip = false): void {
  f.stone(
    place(
      'M-7 0 C-8 -7 -3 -9 2 -8 C8 -7 15 -4 16 -1 C16 1 14 1 12 1 L-6 1 Z',
      x,
      y,
      up,
      flip ? -size : size,
      size,
    ),
    { shade: 3, shine: 1.4, w: 2.2 },
  );
}

/** Полоса одинаковых меток вдоль подола */
const row = (from: number, to: number, n: number, y: (x: number) => number, mark: Shape): Poly[] =>
  Array.from({ length: n }, (_, i) => {
    const x = from + ((to - from) * i) / (n - 1);
    return place(mark, x, y(x));
  }).flat();

// ─────────────────────────── дама с веером ───────────────────────────

function fan(f: Figure, x: number, y: number, rot: number, r: number, half = 68): void {
  f.at(x, y, rot, () => {
    const n = 7;
    const rim: P2[] = [];
    for (let i = 0; i <= n * 4; i++) {
      const a = rad(-90 - half + (half * 2 * i) / (n * 4));
      const k = r * (i % 4 === 0 ? 0.94 : i % 4 === 2 ? 1.06 : 1.02);
      rim.push([Math.cos(a) * k, Math.sin(a) * k]);
    }
    const leaf: Poly[] = [{ closed: true, pts: [[-1.5, 2], ...rim, [1.5, 2]] }];
    f.stone(leaf, { shade: 5 });
    const arc = (k: number): Poly[] => [
      { closed: false, pts: rim.map(([px, py]) => [px * k, py * k] as const) },
    ];
    f.carve(arc(0.72), 1.4);
    for (let i = 1; i < n; i++) {
      const a = rad(-90 - half + (half * 2 * i) / n);
      f.carve(
        `M${Math.cos(a) * r * 0.2} ${Math.sin(a) * r * 0.2} L${Math.cos(a) * r * 0.94} ${Math.sin(a) * r * 0.94}`,
        1.2,
      );
    }
  });
}

function dameHead(f: Figure, x: number, y: number, tilt: number, look: number, pose: Pose, hop = 0): void {
  head(f, x, y, tilt, () => {
    // высокая причёска с пучком и локоном
    f.stone(
      `M-20 -6 C-27 -24 -20 -33 -11 -35 C-14 ${-52 - hop} 17 ${-54 - hop} 14 -36 C22 -33 27 -20 20 -6 L12 -20 L-12 -20 Z`,
      { tone: 'side', w: 2.6 },
    );
    f.carve(
      `M-7 -36 C2 -31 8 -33 12 -38 M-3 ${-45 - hop} C2 ${-41 - hop} 6 ${-42 - hop} 8 ${-45 - hop}`,
      1.6,
    );
    f.stone('M-16 -10 C-17 6 -8 16 0 16 C8 16 17 6 16 -10 C15 -22 -15 -22 -16 -10 Z', { shade: 5 });
    f.stone(
      'M-17 -8 C-16 -24 -4 -26 2 -25 C-2 -20 -10 -18 -17 -8 Z M17 -8 C16 -20 8 -25 1 -25 C6 -20 12 -18 17 -8 Z',
      {
        tone: 'side',
        w: 2,
      },
    );
    for (const s of [-1, 1]) f.stone(ellipse(s * 17.5, 7, 2.8, 3.6), { shade: 0, shine: 0, w: 1.7 });
    f.face({ x: 0, y: -5, look, mood: MOOD[pose], size: 0.92 });
  });
}

function dame(f: Figure, pose: Pose): void {
  const near = pose === 'near';
  const half = pose === 'half';
  if (half) {
    shoe(f, 24, 0, 1);
    shoe(f, -26, -3, 1, rad(24));
  } else {
    shoe(f, 12, 0, 0.95);
    shoe(f, -12, 0, 0.95, 0, true);
  }
  const skirt = half
    ? 'M-6 -80 C-12 -60 -38 -40 -42 -10 Q-33 -1 -24 -7 Q-14 1 -4 -5 Q6 1 16 -6 Q26 0 34 -8 C30 -40 16 -60 11 -80 Z'
    : near
      ? 'M-9 -80 C-14 -60 -40 -44 -46 -12 Q-37 -2 -25 -8 Q-13 1 0 -5 Q13 1 25 -8 Q37 -2 46 -12 C40 -44 14 -60 9 -80 Z'
      : 'M-9 -80 C-13 -60 -34 -40 -38 -8 Q-29 0 -19 -6 Q-10 1 0 -5 Q10 1 19 -6 Q29 0 38 -8 C34 -40 13 -60 9 -80 Z';
  if (near)
    f.arm(
      [
        [-13, -100],
        [-34, -112],
        [-36, -140],
      ],
      [10, 8, 7],
    );
  const body = f.stone(skirt, { shade: 12 });
  f.print(body, [row(-44, 44, 9, (x) => -20 + (x * x) / 260, 'M0 -7 L5 0 L0 7 L-5 0 Z')]);
  f.carve(
    half
      ? 'M-2 -72 C-6 -52 -20 -34 -24 -12 M4 -72 C4 -52 -2 -34 -4 -10 M8 -72 C12 -52 16 -34 16 -11'
      : 'M-4 -72 C-7 -52 -17 -34 -19 -11 M0 -72 L0 -9 M4 -72 C7 -52 17 -34 19 -11',
    1.4,
  );
  const lean = half ? rad(9) : 0;
  f.at(half ? 2 : 0, -78, lean, () => {
    if (!near)
      f.arm(
        half
          ? [
              [-13, -20],
              [-26, -12],
              [-34, -22],
            ]
          : [
              [-14, -20],
              [-31, -8],
              [-11, 2],
            ],
        [9, 7],
      );
    if (half) f.hand(-34, -22, rad(-128), 6, 'mitt', true);
    f.stone('M-9 3 L-15 -25 Q0 -33 15 -25 L9 3 Q0 7 -9 3 Z', { shade: 6 });
    f.stone('M-8 -1 Q0 3 8 -1 L8.6 -6 Q0 -2 -8.6 -6 Z', { tone: 'side', w: 1.8 });
    f.stone(ellipse(-16, -20, 7.6, 8), { shade: 3.4 });
    f.stone(ellipse(16, -20, 7.6, 8), { shade: 3.4 });
    f.arm(
      [
        [0, -25],
        [0, -39],
      ],
      8,
    );
    f.carve('M-9 -25 Q0 -17 9 -25', 3);
    f.crack('M-5 -19 l3 5 l-2 4 l3 4');
    if (pose === 'asleep' || pose === 'far') {
      f.arm(
        [
          [15, -20],
          [27, -10],
          [23, -25],
        ],
        [9, 7],
      );
      fan(f, 23, -26, rad(18), 27);
      f.hand(23, -23, rad(-80), 5, 'fist');
    }
    if (half) {
      dameHead(f, 5, -53, rad(5), 0.8, pose);
      f.arm(
        [
          [15, -20],
          [33, -16],
          [24, -26],
        ],
        [9, 7],
      );
      fan(f, 24, -25, rad(-8), 22, 62);
      f.hand(24, -24, rad(-100), 5, 'fist');
    }
  });
  if (!half) dameHead(f, near ? 2 : 0, -131, near ? rad(5) : rad(-3), near ? 0.4 : 0.2, pose, near ? 7 : 0);
  if (near) {
    f.hand(-36, -138, rad(-98), 7.4, 'claw', true);
    f.arm(
      [
        [13, -100],
        [35, -110],
        [38, -136],
      ],
      [10, 8, 7],
    );
    fan(f, 38, -140, rad(14), 27, 60);
    f.hand(38, -136, rad(-80), 5.4, 'fist');
  }
}

// ─────────────────────────── атлет ───────────────────────────

function athletHead(f: Figure, x: number, y: number, tilt: number, look: number, pose: Pose): void {
  head(f, x, y, tilt, () => {
    f.arm(
      [
        [0, 22],
        [0, 10],
      ],
      20,
    );
    // квадратная челюсть и кудри
    f.stone('M-14 -12 C-16 0 -17 10 -12 16 Q0 21 12 16 C17 10 16 0 14 -12 Q0 -20 -14 -12 Z', { shade: 5 });
    f.stone(
      'M-17 -4 C-23 -10 -18 -17 -15 -16 C-15 -24 -7 -25 -5 -21 C-2 -27 6 -26 7 -21 C12 -25 18 -20 15 -16 C21 -14 21 -7 17 -4 C14 -10 8 -12 0 -12 C-8 -12 -14 -10 -17 -4 Z',
      { tone: 'side', w: 2.2 },
    );
    // лавровый венок
    const leaf = 'M0 0 C3 -5 9 -6 13 -4 C10 1 5 3 0 0 Z';
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const a = rad(-26 - i * 15);
        const [lx, ly] = [s * (20 - i * 5.4), -8 - i * 4.4];
        f.stone(place(leaf, lx, ly, s > 0 ? a : Math.PI - a, 0.82, s > 0 ? 0.82 : -0.82), {
          shade: 2,
          shine: 0,
          w: 1.5,
        });
      }
    f.face({ x: 0, y: -1, look, mood: MOOD[pose], size: 0.9 });
  });
}

function athlet(f: Figure, pose: Pose): void {
  const near = pose === 'near';
  const half = pose === 'half';
  if (half) {
    f.arm(
      [
        [-7, -46],
        [-22, -28],
        [-26, -7],
      ],
      [17, 12, 8],
    );
    shoe(f, -27, -3, 1.05, rad(28));
    f.arm(
      [
        [8, -46],
        [22, -26],
        [21, -5],
      ],
      [17, 13, 9],
    );
    shoe(f, 23, 0, 1.1);
  } else {
    const w = near ? 21 : 13;
    f.arm(
      [
        [-9, -46],
        [-w, -24],
        [-w, -5],
      ],
      [18, 13, 9],
    );
    f.arm(
      [
        [9, -46],
        [w, -24],
        [w, -5],
      ],
      [18, 13, 9],
    );
    shoe(f, -w, 0, 1.08, 0, true);
    shoe(f, w, 0, 1.08);
  }
  const lean = half ? rad(10) : 0;
  f.at(0, -50, lean, () => {
    if (near) {
      f.arm(
        [
          [-28, -58],
          [-46, -64],
          [-42, -92],
        ],
        [17, 18, 9],
      );
      f.hand(-42, -91, rad(-88), 8.4, 'spread', true);
      f.arm(
        [
          [28, -58],
          [46, -64],
          [44, -94],
        ],
        [17, 18, 9],
      );
      f.hand(44, -93, rad(-84), 8.4, 'spread');
    } else if (half) {
      f.arm(
        [
          [-26, -56],
          [-34, -34],
          [-14, -36],
        ],
        [16, 14, 9],
      );
    } else {
      f.arm(
        [
          [28, -58],
          [45, -42],
          [22, -14],
        ],
        [17, 14, 9],
      );
      f.arm(
        [
          [-28, -58],
          [-49, -56],
          [-40, -78],
        ],
        [17, 21, 9],
      );
      f.hand(-40, -77, rad(-76), 7, 'fist', true);
    }
    // плечи шкафом, талия рюмочкой
    f.stone('M-14 4 C-19 -16 -34 -42 -34 -56 Q-34 -68 -20 -68 L20 -68 Q34 -68 34 -56 C34 -42 19 -16 14 4 Z', {
      shade: 11,
    });
    f.carve('M-26 -46 Q-13 -34 -1 -44 M26 -46 Q13 -34 1 -44 M0 -44 L0 -12', 1.7);
    f.carve('M-9 -28 Q-5 -25 -2 -28 M9 -28 Q5 -25 2 -28 M-8 -18 Q-5 -15 -2 -18 M8 -18 Q5 -15 2 -18', 1.4);
    f.crack('M17 -62 l-5 7 l4 5 l-6 8 l3 5');
    // набедренная повязка в полоску
    const cloth = f.stone('M-16 -4 L16 -4 L22 17 Q10 12 4 18 Q-8 12 -21 16 Z', { tone: 'side', w: 2.2 });
    f.print(cloth, ['M-14 2 L17 2 L18 5 L-15 5 Z', 'M-17 9 L19 9 L20 12 L-18 12 Z'], 'light');
    if (half) {
      athletHead(f, 9, -88, rad(4), 0.85, pose);
      f.hand(-15, -36, rad(62), 6.6, 'mitt');
      f.arm(
        [
          [27, -56],
          [42, -36],
          [30, -44],
        ],
        [16, 14, 9],
      );
      f.hand(31, -43, rad(74), 6.6, 'mitt');
    }
  });
  if (!half)
    athletHead(f, near ? 1 : 0, near ? -139 : -137, near ? rad(6) : rad(-4), near ? 0.4 : 0.25, pose);
}

// ─────────────────────────── рыцарь ───────────────────────────

function plume(f: Figure, x: number, y: number, rot: number, k = 1): void {
  f.at(
    x,
    y,
    rot,
    () => {
      f.stone(
        'M0 2 C-6 -12 -2 -30 14 -35 C28 -39 38 -28 34 -18 C31 -25 25 -24 22 -18 C20 -12 12 -8 8 -9 C5 -5 4 -1 4 2 Z',
        {
          tone: 'side',
          w: 2.3,
        },
      );
      f.carve('M3 0 C2 -14 10 -27 24 -28 M7 -13 L15 -14 M10 -20 L19 -19', 1.4);
    },
    k,
  );
}

function helmet(f: Figure, x: number, y: number, tilt: number, look: number, pose: Pose): void {
  const near = pose === 'near';
  head(f, x, y, tilt, () => {
    plume(f, -5, -21, rad(-26), 0.92);
    if (near) {
      // забрало откинуто, внутри — рот до ушей
      f.stone('M-18 -14 C-20 14 -12 22 0 22 C12 22 20 14 18 -14 Z', { shade: 6 });
      f.stone('M-20 -8 C-22 -28 22 -28 20 -8 C14 -13 -14 -13 -20 -8 Z', { shade: 6 });
      f.carve('M-15 -17 L15 -17 M0 -23 L0 -12', 1.5);
    } else {
      f.stone('M-19 -4 C-20 -26 20 -26 19 -4 L17 17 Q0 25 -17 17 Z', { shade: 7 });
      f.carve('M0 -21 L0 -10 M-18 9 L18 9', 1.7);
      f.dark('M-16 -9 Q0 -13 16 -9 L15.4 5 Q0 1 -15.4 5 Z');
      for (const [hx, hy] of [
        [-7, 13],
        [0, 14.4],
        [7, 13],
        [-3.4, 18],
        [3.6, 18],
      ] as const)
        f.dark(ellipse(hx, hy, 1.4));
    }
    if (near) f.face({ x: 0, y: 0, look, mood: 'grab', size: 0.9 });
    else f.face({ x: 0, y: -3, look, mood: MOOD[pose], size: 0.8, eyesOnly: true, gap: 9 });
  });
}

function shield(f: Figure, x: number, y: number, rot: number, k = 1): void {
  f.at(
    x,
    y,
    rot,
    () => {
      const s = f.stone('M-20 -23 Q0 -29 20 -23 C22 0 14 18 0 27 C-14 18 -22 0 -20 -23 Z', { shade: 6 });
      f.print(s, ['M-24 -32 L0 -32 L0 0 L-24 0 Z', 'M0 0 L26 0 L26 32 L0 32 Z']);
      f.carve('M0 -26 L0 26 M-21 0 L21 0', 1.7);
      f.stone(ellipse(0, 0, 5), { shade: 2, shine: 1, w: 1.8 });
    },
    k,
  );
}

function ritter(f: Figure, pose: Pose): void {
  const near = pose === 'near';
  const half = pose === 'half';
  const sabaton = (x: number, y: number, up: number, flip: boolean): void => shoe(f, x, y, 1.15, up, flip);
  if (half) {
    f.arm(
      [
        [-10, -38],
        [-22, -24],
        [-25, -7],
      ],
      [14, 12, 10],
    );
    sabaton(-26, -4, rad(24), false);
    f.arm(
      [
        [10, -38],
        [20, -22],
        [20, -5],
      ],
      [14, 12, 10],
    );
    sabaton(21, 0, 0, false);
  } else {
    const w = near ? 19 : 14;
    f.arm(
      [
        [-11, -36],
        [-w, -5],
      ],
      [14, 11],
    );
    f.arm(
      [
        [11, -36],
        [w, -5],
      ],
      [14, 11],
    );
    f.carve(`M${-w - 5} -20 L${-w + 6} -20 M${w - 6} -20 L${w + 5} -20`, 1.5);
    sabaton(-w, 0, 0, true);
    sabaton(w, 0, 0, false);
  }
  if (!near && !half) {
    // алебарда на караул
    f.stone(
      limb(
        [
          [43, 2],
          [43, -128],
        ],
        5,
        false,
      ),
      { shade: 2, shine: 1, amp: 0.3 },
    );
    f.stone('M43 -160 L48.5 -140 L43 -124 L37.5 -140 Z', { shade: 4 });
    f.stone('M46 -138 C54 -146 62 -142 63 -128 C58 -132 52 -130 46 -122 Z', { shade: 4 });
    f.stone('M40 -136 L28 -139 L40 -126 Z', { shade: 2 });
  }
  const lean = half ? rad(8) : 0;
  f.at(0, -58, lean, () => {
    if (near) {
      f.arm(
        [
          [-30, -16],
          [-47, -26],
          [-43, -56],
        ],
        [13, 11, 9],
      );
      f.hand(-43, -55, rad(-90), 8, 'claw', true);
      f.arm(
        [
          [30, -16],
          [47, -26],
          [45, -58],
        ],
        [13, 11, 9],
      );
      f.hand(45, -57, rad(-84), 8, 'claw');
    }
    if (half)
      f.arm(
        [
          [-30, -14],
          [-40, 4],
          [-22, 14],
        ],
        [13, 11, 9],
      );
    // пузо-шар с заклёпками
    const ball = f.stone(ellipse(0, 0, 35, 34), { shade: 12 });
    f.print(ball, ['M-40 -4 Q0 8 40 -4 L40 4 Q0 16 -40 4 Z']);
    f.carve('M-34 -7 Q0 5 34 -7 M-34 2 Q0 14 34 2', 1.6);
    for (const x of [-24, -12, 0, 12, 24]) f.dark(ellipse(x, 3.6 - Math.abs(x) * 0.17, 1.6));
    f.carve('M0 -33 L0 -2', 1.5);
    f.crack('M-17 -24 l5 5 l-4 5 l6 4');
    if (!near) f.stone(ellipse(-29, -18, 11, 10), { shade: 4 });
    else f.stone(ellipse(-28, -19, 11, 10), { shade: 4 });
    f.stone(ellipse(29, -18, 11, 10), { shade: 4 });
    if (half) {
      f.stone(ellipse(4, -31, 15, 6), { shade: 3 });
      helmet(f, 7, -52, rad(5), 0.8, pose);
      f.arm(
        [
          [30, -14],
          [44, 0],
          [30, 8],
        ],
        [12, 10, 9],
      );
      shield(f, 27, -12, rad(6), 1.06);
    }
  });
  if (!half) {
    f.stone(ellipse(0, -90, 16, 6), { shade: 3 });
    helmet(f, near ? 1 : 0, -112, near ? rad(-5) : 0, near ? 0.4 : 0.3, pose);
    if (!near) {
      f.arm(
        [
          [30, -72],
          [47, -62],
          [43, -74],
        ],
        [12, 10, 8],
      );
      f.hand(43, -72, rad(-90), 6, 'fist');
      shield(f, -23, -44, rad(-5), 1.04);
    }
  }
}

// ─────────────────────────── флейтист ───────────────────────────

function flute(f: Figure, x: number, y: number, rot: number, len = 54): void {
  f.at(x, y, rot, () => {
    f.stone(
      limb(
        [
          [-len / 2, 0],
          [len / 2, 0],
        ],
        [6.4, 5.2],
        false,
      ),
      { shade: 2, shine: 1.2, amp: 0, w: 2 },
    );
    for (let i = 0; i < 4; i++) f.dark(ellipse(-len * 0.08 + i * len * 0.12, -0.3, 1.3));
    f.carve(`M${-len * 0.32} -3 L${-len * 0.32} 3`, 1.6);
  });
}

function floetistHead(
  f: Figure,
  x: number,
  y: number,
  tilt: number,
  look: number,
  pose: Pose,
  noMouth = false,
): void {
  head(f, x, y, tilt, () => {
    // длинное лицо, шапка пирожком и перо
    f.stone('M-14 -10 C-15 8 -8 19 1 19 C9 19 15 8 14 -10 Z', { shade: 5 });
    f.stone('M-14 -8 C-20 0 -19 8 -17 12 C-14 10 -13 2 -12 -8 Z M14 -8 C19 0 19 7 17 10 C14 8 13 2 12 -8 Z', {
      tone: 'side',
      w: 1.8,
    });
    f.stone('M-10 -20 C-20 -34 -24 -46 -21 -56 C-13 -50 -5 -38 -2 -21 Z', { shade: 4, w: 2.2 });
    f.carve('M-6 -22 C-11 -34 -16 -44 -19 -51 M-10 -31 L-15 -30 M-13 -38 L-18 -38', 1.3);
    f.stone('M-18 -9 C-19 -20 -10 -26 2 -25 C15 -25 24 -17 32 -9 C20 -13 -4 -14 -18 -9 Z', {
      tone: 'side',
      w: 2.4,
    });
    f.carve('M-15 -14 C-4 -18 12 -18 24 -13', 1.5);
    f.face({ x: 0, y: -1, look, mood: MOOD[pose], size: 0.86, noMouth });
  });
}

function floetist(f: Figure, pose: Pose): void {
  const near = pose === 'near';
  const half = pose === 'half';
  if (half) {
    f.arm(
      [
        [-3, -72],
        [-14, -44],
        [-30, -30],
        [-30, -9],
      ],
      [12, 10, 9, 7],
    );
    shoe(f, -31, -5, 0.95, rad(30));
    f.arm(
      [
        [5, -72],
        [26, -50],
        [22, -28],
        [24, -6],
      ],
      [12, 10, 9, 7],
    );
    shoe(f, 26, 0, 1);
  } else if (near) {
    f.arm(
      [
        [-5, -70],
        [-22, -42],
        [-18, -6],
      ],
      [12, 10, 7],
    );
    shoe(f, -20, 0, 1, 0, true);
    f.arm(
      [
        [5, -70],
        [22, -42],
        [18, -6],
      ],
      [12, 10, 7],
    );
    shoe(f, 20, 0, 1);
  } else {
    // нога за ногу: ему скучно
    f.arm(
      [
        [4, -72],
        [6, -38],
        [3, -6],
      ],
      [12, 10, 7],
    );
    shoe(f, 4, 0, 1);
    f.arm(
      [
        [-5, -72],
        [-12, -44],
        [9, -26],
        [15, -8],
      ],
      [12, 10, 9, 7],
    );
    shoe(f, 15, -2, 1, rad(42));
  }
  const lean = half ? rad(11) : near ? 0 : rad(-3);
  f.at(0, -70, lean, () => {
    if (near) {
      f.arm(
        [
          [-11, -32],
          [-30, -40],
          [-31, -68],
        ],
        [9, 8, 7],
      );
      f.hand(-31, -67, rad(-94), 7.4, 'spread', true);
    }
    if (half)
      f.arm(
        [
          [-9, -34],
          [-27, -22],
          [-20, -8],
        ],
        [9, 8, 7],
      );
    // камзол-боб с поясом
    const coat = f.stone(
      'M-13 6 C-17 -8 -9 -22 -12 -36 Q0 -43 12 -36 C10 -22 19 -10 17 8 C8 13 -5 12 -13 6 Z',
      { shade: 8 },
    );
    f.print(coat, ['M-20 -30 L20 -36 L20 -31 L-20 -25 Z', 'M-20 -20 L20 -26 L20 -21 L-20 -15 Z']);
    f.stone('M-13.6 -9 Q1 -4 15 -10 L15.6 -4.6 Q1 1 -14.2 -3.6 Z', { tone: 'side', w: 1.8 });
    f.stone('M-14 4 L-8 15 L-3 8 L3 17 L8 8 L15 15 L18 5 Q2 11 -14 4 Z', { shade: 4, w: 2.1 });
    f.crack('M4 -33 l-4 5 l4 4 l-3 4');
    f.arm(
      [
        [0, -38],
        [1, -47],
      ],
      8,
    );
    if (half) {
      floetistHead(f, 7, -62, rad(6), 0.85, pose);
      // флейта — дубинка за спиной, палец у губ: «тс-с»
      flute(f, -24, -16, rad(-62), 50);
      f.hand(-21, -9, rad(-150), 5.4, 'fist');
      f.arm(
        [
          [11, -33],
          [31, -24],
          [18, -42],
        ],
        [9, 8, 7],
      );
      f.hand(18, -40, rad(-118), 5.4, 'point');
    } else if (near) {
      floetistHead(f, 1, -63, rad(5), 0.4, pose);
      f.arm(
        [
          [11, -32],
          [31, -40],
          [33, -66],
        ],
        [9, 8, 7],
      );
      flute(f, 40, -86, rad(-66), 56);
      f.hand(33, -65, rad(-86), 6, 'fist');
    } else {
      floetistHead(f, -1, -62, rad(7), 0.3, pose, true);
      f.arm(
        [
          [-11, -32],
          [-22, -16],
          [8, -38],
          [16, -45],
        ],
        [9, 8, 7, 7],
      );
      flute(f, 26, -45, rad(12), 56);
      f.arm(
        [
          [11, -33],
          [30, -22],
          [33, -40],
        ],
        [9, 8, 7],
      );
      f.hand(33, -39, rad(-90), 5.4, 'fist');
      f.hand(16, -43, rad(-80), 5.4, 'fist');
    }
  });
}

// ─────────────────────────── кухарка ───────────────────────────

function koechinHead(f: Figure, x: number, y: number, tilt: number, look: number, pose: Pose, hop = 0): void {
  head(f, x, y, tilt, () => {
    // колпак облаком
    f.stone(
      `M-15 -16 C-31 ${-20 - hop} -32 ${-42 - hop} -16 ${-44 - hop} C-14 ${-58 - hop} 10 ${-60 - hop} 13 ${-46 - hop} C30 ${-48 - hop} 33 ${-24 - hop} 15 -16 Z`,
      { shade: 9 },
    );
    f.carve(
      `M-9 -18 C-9 ${-26 - hop} -12 ${-32 - hop} -14 ${-34 - hop} M1 -18 L1 ${-38 - hop} M10 -18 C10 ${-26 - hop} 13 ${-32 - hop} 16 ${-34 - hop}`,
      1.5,
    );
    f.stone('M-19 -6 C-21 10 -11 18 0 18 C11 18 21 10 19 -6 Z', { shade: 6 });
    f.stone('M-18 -7 L-16 -20 Q0 -25 16 -20 L18 -7 Q0 -13 -18 -7 Z', { tone: 'side', w: 2.2 });
    for (const s of [-1, 1]) f.stone(ellipse(s * 19, -1, 4, 5), { tone: 'side', w: 1.7 });
    f.face({ x: 0, y: 0.5, look, mood: MOOD[pose], size: 0.94 });
  });
}

function ladle(f: Figure, x: number, y: number, rot: number): void {
  f.at(x, y, rot, () => {
    f.stone(
      limb(
        [
          [0, 12],
          [0, -30],
        ],
        4.4,
        false,
      ),
      { shade: 1.6, shine: 1, amp: 0.2, w: 2 },
    );
    f.stone('M-10 -36 C-11 -26 11 -26 10 -36 C6 -40 -6 -40 -10 -36 Z', { shade: 4 });
    f.dark(ellipse(0, -36.6, 7, 2.2));
  });
}

function koechin(f: Figure, pose: Pose): void {
  const near = pose === 'near';
  const half = pose === 'half';
  if (half) {
    shoe(f, 22, 0, 1.05);
    shoe(f, -26, -3, 1.05, rad(24));
  } else {
    shoe(f, near ? 17 : 13, 0, 1.05);
    shoe(f, near ? -17 : -13, 0, 1.05, 0, true);
  }
  const lean = half ? rad(7) : 0;
  f.at(0, -6, lean, () => {
    if (near) {
      f.arm(
        [
          [-20, -72],
          [-42, -84],
          [-41, -110],
        ],
        [14, 11, 9],
      );
      f.hand(-41, -108, rad(-92), 8, 'spread', true);
    }
    if (half) {
      f.arm(
        [
          [-20, -70],
          [-41, -80],
          [-38, -100],
        ],
        [14, 11, 9],
      );
      ladle(f, -38, -108, rad(-14));
      f.hand(-38, -98, rad(-88), 6.2, 'fist', true);
    }
    // платье грушей
    f.stone(
      'M-14 -86 C-22 -70 -28 -58 -36 -34 C-43 -14 -36 2 -30 3 Q0 9 30 3 C36 2 43 -14 36 -34 C28 -58 22 -70 14 -86 Q0 -92 -14 -86 Z',
      {
        shade: 12,
      },
    );
    // фартук в горох
    const apron = f.stone(
      'M-12 -72 L12 -72 L14 -48 C26 -36 28 -14 22 -4 Q0 2 -22 -4 C-28 -14 -26 -36 -14 -48 Z',
      {
        shade: 6,
        w: 2.1,
      },
    );
    f.print(
      apron,
      [
        [-9, -34],
        [3, -38],
        [13, -28],
        [-16, -20],
        [-3, -22],
        [10, -13],
        [-11, -8],
        [19, -17],
        [-4, -62],
        [6, -58],
      ].map(([x, y]) => ellipse(x!, y!, 2.7)),
    );
    f.carve('M-14 -49 Q0 -44 14 -49', 1.8);
    f.stone('M-13 -86 L-3 -76 L-15 -72 Z M13 -86 L3 -76 L15 -72 Z', { shade: 2, w: 1.9 });
    f.crack('M21 -56 l-4 6 l4 5 l-4 6');
    if (half) {
      koechinHead(f, 5, -104, rad(5), 0.85, pose);
      f.arm(
        [
          [19, -70],
          [40, -62],
          [27, -82],
        ],
        [14, 11, 8],
      );
      f.hand(27, -80, rad(-128), 5.6, 'point');
    } else if (near) {
      koechinHead(f, 1, -104, rad(-4), 0.4, pose, 6);
      f.arm(
        [
          [20, -72],
          [42, -84],
          [43, -108],
        ],
        [14, 11, 9],
      );
      ladle(f, 44, -120, rad(16));
      f.hand(43, -107, rad(-86), 6.4, 'fist');
    } else {
      koechinHead(f, 0, -104, rad(-3), 0.25, pose);
      // пудинг на блюде
      f.arm(
        [
          [-19, -70],
          [-40, -54],
          [-32, -66],
        ],
        [14, 11, 8],
      );
      f.stone('M-50 -73 Q-33 -66 -16 -73 L-20 -69 Q-33 -62 -46 -69 Z', { shade: 2, w: 2 });
      f.stone('M-44 -74 C-46 -92 -20 -92 -22 -74 Q-33 -70 -44 -74 Z', { tone: 'side', w: 2.1 });
      f.carve('M-41 -78 Q-38 -84 -36 -78 Q-33 -84 -30 -78 Q-28 -84 -25 -78', 1.5);
      f.stone(ellipse(-33, -91, 3.4), { shade: 1, shine: 0, w: 1.6 });
      f.hand(-33, -64, rad(-90), 5.6, 'mitt');
      f.arm(
        [
          [19, -70],
          [38, -48],
          [26, -44],
        ],
        [14, 11, 8],
      );
      ladle(f, 29, -34, rad(170));
      f.hand(27, -44, rad(150), 5.8, 'fist');
    }
  });
}

// ─────────────────────────── учёный ───────────────────────────

function gelehrterHead(
  f: Figure,
  x: number,
  y: number,
  tilt: number,
  look: number,
  pose: Pose,
  beard: string,
): void {
  head(f, x, y, tilt, () => {
    // лысый купол и пучки волос над ушами
    f.stone('M-19 0 C-22 -34 22 -34 19 0 L15 12 L-15 12 Z', { shade: 7 });
    f.carve('M-7 -20 Q0 -23 7 -20 M-9 -15 Q0 -18 9 -15', 1.3, true);
    f.stone(
      'M-17 4 C-31 8 -34 -4 -26 -7 C-34 -16 -22 -22 -17 -12 Z M17 4 C31 8 34 -4 26 -7 C34 -16 22 -22 17 -12 Z',
      {
        tone: 'side',
        w: 2.1,
      },
    );
    f.stone(beard, { shade: 10 });
    f.carve(
      'M-6 20 C-10 38 -6 50 -8 64 M4 20 C2 38 6 50 3 70 M12 18 C14 32 12 44 13 54 M-14 18 C-17 30 -14 40 -16 50',
      1.5,
    );
    // усы
    f.stone('M0 10 C-6 5 -18 8 -21 16 C-14 14 -5 20 0 15 C5 20 14 14 21 16 C18 8 6 5 0 10 Z', {
      tone: 'side',
      w: 2,
    });
    f.face({ x: 0, y: -4, look, mood: MOOD[pose], size: 0.92, noMouth: true });
    if (pose === 'near') f.mouth(look, 'grab', 0, 16);
  });
}

function book(f: Figure, x: number, y: number, rot: number, k = 1): void {
  f.at(
    x,
    y,
    rot,
    () => {
      f.stone('M-22 -13 Q-10 -17 0 -11 Q10 -17 22 -13 L22 11 Q10 7 0 13 Q-10 7 -22 11 Z', {
        tone: 'side',
        w: 2.3,
      });
      f.stone('M-18 -15 Q-8 -19 0 -13 Q8 -19 18 -15 L18 7 Q8 3 0 9 Q-8 3 -18 7 Z', { shade: 3, w: 1.9 });
      f.carve(
        'M0 -13 L0 9 M-14 -9 Q-8 -11 -4 -8 M-14 -3 Q-8 -5 -4 -2 M14 -9 Q8 -11 4 -8 M14 -3 Q8 -5 4 -2',
        1.3,
      );
    },
    k,
  );
}

function gelehrter(f: Figure, pose: Pose): void {
  const near = pose === 'near';
  const half = pose === 'half';
  if (half) {
    shoe(f, 22, 0, 1.05);
    shoe(f, -24, -3, 1.05, rad(24));
  } else {
    shoe(f, near ? 16 : 11, 0, 1.05);
    shoe(f, near ? -16 : -11, 0, 1.05, 0, true);
  }
  const lean = half ? rad(9) : 0;
  f.at(0, -6, lean, () => {
    if (near) {
      f.arm(
        [
          [-20, -74],
          [-42, -86],
          [-42, -112],
        ],
        [17, 15, 9],
      );
      f.hand(-42, -110, rad(-94), 8, 'spread', true);
      f.arm(
        [
          [20, -74],
          [42, -86],
          [42, -112],
        ],
        [17, 15, 9],
      );
    }
    if (half)
      f.arm(
        [
          [-20, -74],
          [-34, -56],
          [-24, -46],
        ],
        [16, 15, 9],
      );
    // мантия с каймой
    const gown = f.stone('M-19 -86 C-28 -60 -30 -30 -33 0 Q-16 6 0 2 Q16 6 33 0 C30 -30 28 -60 19 -86 Z', {
      shade: 12,
    });
    f.print(gown, ['M-40 -14 L40 -14 L40 -9 L-40 -9 Z']);
    f.carve('M-31 -15 Q0 -10 31 -15 M-32 -8 Q0 -3 32 -8', 1.5);
    if (pose === 'far' || pose === 'asleep') {
      f.arm(
        [
          [20, -76],
          [38, -58],
          [33, -92],
        ],
        [16, 13, 8],
      );
      f.hand(33, -91, rad(-88), 6.2, 'point');
      f.arm(
        [
          [-20, -76],
          [-37, -52],
          [-20, -46],
        ],
        [16, 13, 8],
      );
    }
    const beard = near
      ? 'M-18 6 C-30 34 -34 48 -28 62 C-22 56 -18 58 -14 72 C-8 62 -4 62 0 78 C5 62 9 62 15 72 C18 58 23 56 29 60 C34 46 28 30 18 6 C10 16 -10 16 -18 6 Z'
      : 'M-18 6 C-27 28 -25 50 -13 66 C-9 72 -4 78 0 88 C5 78 10 72 14 66 C25 50 27 28 18 6 C10 16 -10 16 -18 6 Z';
    f.at(half ? 5 : 0, -112, 0, () => {
      gelehrterHead(
        f,
        0,
        0,
        near ? rad(-4) : half ? rad(5) : rad(-2),
        half ? 0.85 : near ? 0.4 : 0.2,
        pose,
        beard,
      );
    });
    if (half) {
      f.arm(
        [
          [20, -74],
          [40, -60],
          [27, -58],
        ],
        [16, 14, 8],
      );
      book(f, 13, -70, rad(4), 1);
      f.hand(30, -62, rad(-150), 5.4, 'mitt');
      f.hand(-8, -64, rad(-20), 5.4, 'mitt', true);
    } else if (near) {
      book(f, 43, -128, rad(16), 0.92);
      f.hand(42, -112, rad(-86), 6.4, 'fist');
    } else {
      book(f, -21, -52, rad(-10), 0.86);
      f.hand(-22, -42, rad(-90), 5.6, 'mitt');
    }
  });
}

const RECIPES: Record<StatueKind, (f: Figure, pose: Pose) => void> = {
  dame,
  athlet,
  ritter,
  floetist,
  koechin,
  gelehrter,
};

export function drawStatue(f: Figure, kind: StatueKind, pose: Pose): void {
  RECIPES[kind](f, pose);
}
