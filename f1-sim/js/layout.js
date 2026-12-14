// Circuit layout inspired by the Nürburgring GP-Strecke (clockwise).
// Control points: [x (east, m), z (south, m), elevation (m)]. Scaled to ~5.1 km.
export const LAYOUT_SCALE = 1.2;

export const CONTROL = [
  // Start / finish straight (heading east, slightly downhill to T1)
  [-130, 0, 12],
  [0, 0, 11],
  [260, 0, 9],
  [440, 3, 6],
  // T1 – tight right hairpin (downhill braking)
  [505, 12, 4],
  [532, 36, 3],
  [534, 70, 2],
  [508, 92, 1],
  [455, 108, -1],
  // T2 left, down into the arena
  [395, 150, -3],
  [358, 205, -5],
  // T3 – arena left hairpin
  [350, 262, -7],
  [366, 298, -8],
  [405, 312, -8],
  [462, 312, -8],
  // T4 right
  [515, 330, -9],
  [550, 385, -11],
  // T5 – long left sweeper
  [610, 455, -13],
  [690, 490, -15],
  [770, 500, -17],
  // T6 – right, then the long descent
  [850, 530, -20],
  [895, 600, -24],
  [915, 720, -30],
  [935, 850, -37],
  [952, 975, -42],
  // T7 – hairpin right at the bottom
  [955, 1035, -45],
  [938, 1068, -46],
  [902, 1078, -46],
  [868, 1062, -45],
  [830, 1025, -43],
  // T8/T9 – fast left-right esses, climbing
  [755, 985, -39],
  [690, 975, -36],
  [625, 990, -33],
  [560, 970, -30],
  [505, 925, -27],
  // T10 – right
  [470, 860, -24],
  [465, 790, -21],
  // T11 – fast left
  [440, 725, -18],
  [380, 680, -14],
  // Long climb westwards
  [250, 620, -8],
  [90, 555, -2],
  [-60, 490, 4],
  [-170, 430, 8],
  // T12 – fast right
  [-235, 360, 11],
  [-255, 285, 13],
  // T13/T14 – chicane (left-right)
  [-258, 228, 14],
  [-286, 196, 14],
  [-289, 158, 14],
  [-263, 122, 14],
  // T15 – right onto the straight
  [-264, 70, 13],
  [-246, 28, 13],
  [-200, 6, 12]
];
