import { Fragment } from 'react';

import { HOLD_COLORS } from '../data/holds';

// Every shape is a list of corners, "x,y x,y …"; a thick round outline softens them.
type Hold = {
  color: string;
  shape: string;
  /** faces turned to the light, and away from it */
  light: string[];
  dark: string[];
  /** a hole: x, y and size */
  pocket?: [x: number, y: number, rx: number, ry: number];
  bolt: [x: number, y: number];
  /** where hands have left chalk */
  chalk: [x: number, y: number, tilt: number];
};

const HOLDS: Hold[] = [
  // T: a crimp rail on a pinch
  {
    color: HOLD_COLORS.Yellow,
    shape: '8,19 22,10 52,13 80,7 95,17 91,32 66,38 63,60 70,92 60,101 38,100 30,90 36,62 35,40 12,36',
    light: ['8,19 22,10 52,13 80,7 95,17 78,14 52,19 24,17'],
    dark: ['10,31 36,33 64,32 92,27 91,32 66,38 35,40 12,36', '56,42 66,38 63,60 70,92 60,101 55,99 57,70'],
    bolt: [48, 58],
    chalk: [66, 19, -6],
  },
  // o: a pocket
  {
    color: HOLD_COLORS.Green,
    shape: '110,38 133,32 155,38 167,58 164,84 148,100 122,102 102,90 97,66',
    light: ['97,66 110,38 133,32 155,38 136,40 116,46 104,66'],
    dark: ['167,58 164,84 148,100 122,102 102,90 122,94 144,91 157,78'],
    pocket: [131, 67, 14, 14],
    bolt: [153, 88],
    chalk: [133, 49, -4],
  },
  // p: a pinch with a pocket
  {
    color: HOLD_COLORS.Blue,
    shape: '182,41 194,33 206,39 224,32 242,44 248,68 239,91 221,101 208,99 209,121 200,130 186,127 180,112 184,80',
    light: ['182,41 194,33 206,39 224,32 242,44 224,39 206,46 193,40'],
    dark: ['248,68 239,91 221,101 208,99 209,121 200,130 186,127 199,122 200,92 220,93 236,80'],
    pocket: [215, 66, 12, 12],
    bolt: [193, 104],
    chalk: [221, 48, 10],
  },
  // o: a volume, all flat faces
  {
    color: HOLD_COLORS.Pink,
    shape: '292,34 324,50 325,85 293,101 261,85 260,51',
    light: ['261,85 260,51 292,34 292,53 279,60 279,76'],
    dark: ['325,85 293,101 261,85 279,78 293,85 305,78'],
    pocket: [292, 68, 12, 13],
    bolt: [314, 68],
    chalk: [280, 46, -28],
  },
  // u: a jug, with the lip you pull on
  {
    color: HOLD_COLORS.Purple,
    shape: '339,39 350,33 361,40 361,62 368,77 379,77 385,62 385,40 396,33 407,41 406,72 397,93 380,102 358,100 344,87 338,64',
    light: ['339,39 350,33 361,40 350,38', '385,40 396,33 407,41 396,38', '361,62 368,77 379,77 385,62 382,81 365,81'],
    dark: ['406,72 397,93 380,102 358,100 344,87 361,95 380,95 396,80'],
    bolt: [349, 66],
    chalk: [374, 83, 3],
  },
  // t: a pinch with an edge on either side
  {
    color: HOLD_COLORS.Red,
    shape: '432,21 443,13 454,20 455,37 471,37 477,46 471,56 455,58 455,75 465,80 475,86 472,97 456,102 439,99 431,86 432,58 419,55 416,45 424,38 432,37',
    light: ['432,21 443,13 454,20 443,18', '416,45 424,38 432,37 430,42', '455,38 471,37 477,46 464,42'],
    dark: ['419,55 432,54 432,58', '471,56 455,58 456,53', '431,86 446,94 472,92 472,97 456,102 439,99'],
    bolt: [443, 73],
    chalk: [443, 46, -4],
  },
];

const ROUND = 7;
const face = (points: string, color: string) => <polygon key={points} points={points} fill={color} stroke={color} strokeWidth={ROUND} strokeLinejoin="round" />;

// the same uneven smudge and grit on every hold, moved into place
const SMUDGE = 'M-14 1L-11 -2L-12 -4L-5 -3L-2 -5L3 -3L9 -5L8 -2L14 0L9 2L10 4L3 3L-1 5L-5 3L-11 4L-10 2Z';
const DUST = [[-18, -1, 1.1], [-15, 5, 0.8], [6, 7, 1], [17, -4, 0.9], [19, 3, 1.2], [-7, -7, 0.8]];
const GRIT = [[-14, 14], [-6, 24], [5, 16], [13, 26], [-10, 34], [2, 32], [-20, 4], [17, 9]];

/** The app's name, each letter a climbing hold bolted to the wall. Set its height with a class. */
export function Logo({ className = 'h-10' }: { className?: string }) {
  return (
    <svg role="img" aria-label="Topout" viewBox="0 0 486 142" className={`block w-auto shrink-0 ${className}`}>
      {HOLDS.map(({ color, shape, light, dark, pocket, bolt: [x, y], chalk: [cx, cy, tilt] }) => (
        <Fragment key={shape}>
          {/* the hold's side, so it stands off the wall */}
          <g transform="translate(1 7)">{face(shape, `color-mix(in srgb, ${color} 42%, #0a0c10)`)}</g>
          {face(shape, `color-mix(in srgb, ${color} 90%, #0a0c10)`)}
          {light.map((points) => <g key={points} opacity={0.34}>{face(points, '#fff')}</g>)}
          {dark.map((points) => <g key={points} opacity={0.2}>{face(points, '#000')}</g>)}
          {GRIT.map(([dx, dy], i) => (
            <circle key={i} cx={x + dx * 0.6} cy={y + (dy - 18) * 0.9} r={1} fill={i % 2 ? '#fff' : '#000'} opacity={0.28} />
          ))}
          {pocket && (
            <>
              <ellipse cx={pocket[0]} cy={pocket[1] + 3} rx={pocket[2] + 2} ry={pocket[3] + 1} fill="#fff" opacity={0.35} />
              <ellipse cx={pocket[0]} cy={pocket[1]} rx={pocket[2]} ry={pocket[3]} fill="#0a0c10" />
            </>
          )}
          <g transform={`translate(${cx} ${cy}) rotate(${tilt})`} fill="#fff">
            <path d={SMUDGE} opacity={0.42} />
            {DUST.map(([dx, dy, r]) => (
              <circle key={dx} cx={dx} cy={dy} r={r} opacity={0.5} />
            ))}
          </g>
          {/* a six-sided bolt, sunk into the hold */}
          <circle cx={x} cy={y} r={6.2} fill="#0a0c10" opacity={0.75} />
          <polygon points="3.6,0 1.8,3.1 -1.8,3.1 -3.6,0 -1.8,-3.1 1.8,-3.1" transform={`translate(${x} ${y}) rotate(12)`} fill="#94a3b8" />
        </Fragment>
      ))}
    </svg>
  );
}
