export type ScorePoint = { x: number; y: number };
export type ScoreMark = ScorePoint & { id: string } & (
  | { kind: 'text'; text: string }
  | { kind: 'ink'; points: ScorePoint[] }
);
export type ScoreBoundary = { stave: number; column: number };
export type StoredScore = {
  title: string;
  tabStart?: ScoreBoundary;
  tabEnd?: ScoreBoundary;
  lines: string[];
  frets: Record<number, string>;
  marks: ScoreMark[];
  capo?: number;
};

export type MelodyGroup = 'clasica' | 'tremolo';

export interface MelodyPreset {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
  group: MelodyGroup;
  tempo: number;
  columns: number;
  staveCount: number;
  sectionHeadings?: Record<number, string>;
  build: () => StoredScore;
}

export interface CustomMelodyEntry {
  id: string;
  title: string;
  createdAt: string;
  tempo: number;
  subtitle?: string;
  staveCount?: number;
}

export interface GuitarScaleDef {
  id: string;
  name: string;
  formula: string;
  character: string;
  intervals: number[];
}

export const STRINGS_COUNT = 6;
export const CUSTOM_STAVE_COUNT = 9;
export const CUSTOM_COLUMNS = 19;
export const OPEN_STRING_MIDI = [64, 59, 55, 50, 45, 40] as const;

const LEGACY_PERSONAL_KEY = 'cuaderno-artista-partitura-guitarra';
const LEGACY_ROMANCE_KEY = 'cuaderno-artista-partitura-guitarra-romance-completo';
const CUSTOM_LIST_KEY = 'cuaderno-artista-mis-melodias-lista';
const SCORE_PREFIX = 'cuaderno-artista-melodia:';

type Pluck = [string: number, fret: number];

/** Helper to write chords into a grid of (staveCount * 6 * columns) cleanly */
function buildFromSteps(
  title: string,
  columns: number,
  steps: Pluck[][]
): StoredScore {
  const staveCount = Math.max(1, Math.ceil(steps.length / columns));
  const frets: Record<number, string> = {};
  steps.forEach((chord, pos) => {
    const stave = Math.floor(pos / columns);
    const col = pos % columns;
    chord.forEach(([str, fret]) => {
      if (str >= 0 && str < STRINGS_COUNT && fret >= 0 && fret <= 19) {
        frets[(stave * STRINGS_COUNT + str) * columns + col] = String(fret);
      }
    });
  });
  const lastPos = Math.max(0, steps.length - 1);
  return {
    title,
    lines: Array<string>(staveCount * STRINGS_COUNT).fill(''),
    frets,
    marks: [],
    tabStart: { stave: 0, column: 0 },
    tabEnd: {
      stave: Math.floor(lastPos / columns),
      column: (lastPos % columns) + 1,
    },
  };
}

/** Helper for classic guitar p - a - m - i tremolo (4 pulses per beat) */
function pushTremoloBeat(steps: Pluck[][], thumb: Pluck, melody: Pluck) {
  steps.push([thumb], [melody], [melody], [melody]);
}

/* ---------- 1. Romance Anónimo (32 compases completos) ---------- */
const romanceMinor = [
  [7, 7, 7], [7, 5, 3], [3, 2, 0], [0, 3, 7],
  [12, 12, 12], [12, 10, 8], [8, 7, 5], [5, 7, 8],
  [7, 8, 7], [11, 8, 7], [7, 5, 3], [3, 2, 0],
  [2, 2, 2], [2, 3, 2], [0, 0, 0], [0],
];
const romanceMajor = [
  [4, 4, 4], [4, 2, 0], [5, 4, 4], [4, 3, 4],
  [9, 9, 9], [9, 11, 9], [9, 7, 7], [7, 9, 11],
  [12, 12, 12], [12, 11, 10], [9, 9, 9], [9, 7, 5],
  [4, 4, 4], [5, 4, 2], [0, 0, 0], [0],
];

function buildRomanceAnonimo(): StoredScore {
  const columns = 18;
  const systems = (romanceMinor.length + romanceMajor.length) / 2;
  const frets: Record<number, string> = {};
  function addBar(bar: number, melody: number[], melodyString: number, inner: [Pluck, Pluck], bass: Pluck) {
    const system = Math.floor(bar / 2);
    const firstColumn = (bar % 2) * 9;
    function write(column: number, [string, fret]: Pluck) {
      frets[(system * STRINGS_COUNT + string) * columns + firstColumn + column] = String(fret);
    }
    write(0, bass);
    melody.forEach((fret, beat) => {
      write(beat * 3, [melodyString, fret]);
      inner.forEach((pluck, index) => write(melody.length === 1 ? 0 : beat * 3 + index + 1, pluck));
    });
  }
  romanceMinor.forEach((melody, bar) => {
    if (bar === 6 || bar === 7) addBar(bar, melody, 0, [[1, 5], [2, 5]], [5, 5]);
    else if (bar === 8 || bar === 9) addBar(bar, melody, 0, [[1, 7], [2, 8]], [5, 7]);
    else if (bar === 12 || bar === 13) addBar(bar, melody, 0, [[1, 0], [2, 2]], [4, 2]);
    else addBar(bar, melody, 0, [[1, 0], [2, 0]], bar === 14 ? [3, 2] : [5, 0]);
  });
  romanceMajor.forEach((melody, bar) => {
    const index = romanceMinor.length + bar;
    if (bar === 2 || bar === 3) addBar(index, melody, 1, [[2, 2], [3, 4]], [4, 0]);
    else if (bar === 4 || bar === 5) addBar(index, melody, 0, [[1, 7], [2, 8]], [5, 7]);
    else if (bar >= 6 && bar <= 9) addBar(index, melody, 0, [[1, 9], [2, 9]], [5, 0]);
    else if (bar === 10 || bar === 11) addBar(index, melody, 0, [[1, 5], [2, 6]], [4, 0]);
    else if (bar === 12 || bar === 13) addBar(index, melody, 0, [[1, 4], [2, 2]], [4, 2]);
    else addBar(index, melody, 0, [[1, 0], [2, 1]], [5, 0]);
  });
  return {
    title: 'Romance anónimo',
    lines: Array<string>(systems * STRINGS_COUNT).fill(''),
    frets,
    marks: [],
    tabStart: { stave: 0, column: 0 },
    tabEnd: { stave: systems - 1, column: columns },
  };
}

/* ---------- 2. Interstellar (First Step · La menor) ---------- */
function buildInterstellar(): StoredScore {
  const steps: Pluck[][] = [];
  const pushOsc = (bass: Pluck | null, lowNote: Pluck, highNote: Pluck, cycles: number, inner?: Pluck) => {
    for (let c = 0; c < cycles; c++) {
      const first: Pluck[] = [lowNote];
      if (c === 0 && bass) first.push(bass);
      if (c === 0 && inner) first.push(inner);
      steps.push(first, [highNote]);
    }
  };
  pushOsc([5, 1], [2, 2], [0, 0], 3);
  pushOsc([5, 3], [1, 0], [0, 0], 3);
  pushOsc([4, 0], [1, 1], [0, 0], 3);
  steps.push([[5, 0], [1, 3]], [[0, 0]], [[1, 1]], [[0, 0]], [[1, 0]], [[0, 0]]);
  pushOsc([5, 1], [2, 2], [0, 0], 3, [3, 3]);
  pushOsc([5, 3], [1, 0], [0, 0], 3, [3, 0]);
  pushOsc([4, 0], [1, 1], [0, 0], 3, [3, 2]);
  steps.push([[5, 0], [1, 3], [3, 2]], [[0, 0]], [[1, 1]], [[0, 0]], [[1, 0]], [[0, 0]]);
  pushOsc([5, 1], [0, 5], [0, 12], 3, [2, 2]);
  pushOsc([5, 3], [0, 7], [0, 12], 3, [1, 0]);
  pushOsc([4, 0], [0, 8], [0, 12], 3, [1, 1]);
  steps.push([[5, 0], [0, 10], [2, 0]], [[0, 12]], [[0, 8]], [[0, 12]], [[0, 7]], [[0, 12]]);
  pushOsc([5, 1], [0, 5], [0, 12], 3, [3, 3]);
  pushOsc([5, 3], [0, 7], [0, 12], 3, [3, 0]);
  pushOsc([4, 0], [0, 8], [0, 12], 3, [3, 2]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 0], [0, 5]], [], [], [[4, 0], [2, 2], [1, 1], [0, 0]], [], []);
  return buildFromSteps('Interstellar (First Step)', 18, steps);
}

/* ---------- 3. Nothing Else Matters (Intro y Tema · Mi menor) ---------- */
function buildNothingElseMatters(): StoredScore {
  const steps: Pluck[][] = [];
  const openEm = () => steps.push([[5, 0]], [[2, 0]], [[1, 0]], [[0, 0]], [[1, 0]], [[2, 0]]);
  openEm();
  openEm();
  openEm();
  openEm();
  steps.push([[5, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[1, 0]], [[2, 0]]);
  steps.push([[5, 0], [0, 7]], [[0, 8]], [[0, 7]], [[1, 0]], [[2, 0]], [[0, 0]]);
  steps.push([[5, 0], [0, 7]], [[2, 0]], [[1, 0]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 3]], [[2, 2]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[1, 0]], [[2, 0]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]], [[0, 2]], [[1, 3]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);
  steps.push([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[1, 0]], [[0, 3]], [[1, 0]]);
  steps.push([[4, 2], [0, 2]], [[3, 1]], [[2, 2]], [[1, 0]], [[0, 2]], [[2, 2]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [[2, 0]], [[1, 0]], [[0, 0]], []);
  return buildFromSteps('Nothing Else Matters', 18, steps);
}

/* ---------- 4. Balada para Adeline (Arr. en Sol mayor) ---------- */
function buildBaladaParaAdeline(): StoredScore {
  const steps: Pluck[][] = [];
  // Intro arpegiada romántica en Sol mayor (G - D/F# - Em - D)
  steps.push([[5, 3], [1, 0]], [[3, 0]], [[2, 0]], [[1, 3]], [[2, 0]], [[3, 0]]);
  steps.push([[5, 2], [1, 3]], [[3, 0]], [[2, 2]], [[0, 2]], [[2, 2]], [[3, 0]]);
  steps.push([[5, 0], [0, 0]], [[3, 2]], [[2, 0]], [[1, 0]], [[2, 0]], [[3, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 3]], [[2, 2]]);

  // Tema principal cantabile (G -> Bm -> Em -> C -> D7 -> G)
  steps.push([[5, 3], [1, 3]], [[2, 0]], [[0, 3]], [[0, 3]], [[0, 2]], [[0, 0]]); // D4 -> G4-G4-F#4-E4
  steps.push([[4, 2], [1, 3]], [[2, 4]], [[0, 2]], [[0, 2]], [[0, 0]], [[1, 3]]); // Bm: D4 -> F#4-F#4-E4-D4
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[0, 0]], [[0, 3]], [[0, 2]], [[0, 0]]); // Em: E4 -> E4-G4-F#4-E4
  steps.push([[4, 3], [1, 1]], [[2, 0]], [[1, 3]], [[0, 0]], [[1, 3]], [[1, 1]]); // C: C4 -> D4-E4-D4-C4

  // Clímax luminoso ascendente (Am7 -> D7 -> G -> C -> D7 -> G)
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[0, 5]], [[0, 5]], [[0, 3]], [[0, 2]]); // Am: E4 -> A4-A4-G4-F#4
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[0, 3]], [[0, 2]], [[0, 0]], [[1, 3]]); // D7: F#4-G4-F#4-E4-D4
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 7]], [[0, 5]], [[0, 3]]); // G: G4 -> B4-A4-G4
  steps.push([[4, 3], [0, 3]], [[2, 0]], [[0, 5]], [[0, 3]], [[0, 2]], [[0, 0]]); // C -> D
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[5, 3], [3, 0], [2, 0], [1, 0], [0, 3]], [], [[2, 0]], [[1, 0]], [[0, 3]], []);

  return buildFromSteps('Balada para Adeline', 18, steps);
}

/* ---------- 5. Capricho Árabe — Francisco Tárrega (Re menor / Re mayor) ---------- */
function buildCaprichoArabe(): StoredScore {
  const steps: Pluck[][] = [];
  // Introducción expresiva frigia árabe (A4 - Bb4 - G#4 - A4 - F4 - E4 - D4)
  steps.push([[4, 0]], [[0, 5]], [[0, 6]], [[0, 5]], [[0, 4]], [[0, 5]]);
  steps.push([[0, 1]], [[0, 0]], [[1, 3]], [[1, 2]], [[1, 3]], []);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 1]], [], [[1, 3]], [[0, 0]], [[0, 1]], [[0, 5]]);

  // Tema Habanera en Re menor (bajo sincopado + melodía oriental)
  steps.push([[3, 0], [0, 5]], [[2, 2]], [[1, 3]], [[0, 6]], [[0, 5]], [[0, 1]]);  // Dm
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[0, 1]], [[0, 0]], [[1, 3]]);  // A7
  steps.push([[3, 0], [1, 3]], [[2, 2]], [[0, 1]], [[0, 5]], [[0, 8]], [[0, 6]]);  // Dm
  steps.push([[5, 3], [0, 5]], [[3, 0]], [[2, 3]], [[0, 3]], [[0, 1]], [[0, 0]]);  // Gm
  steps.push([[4, 0], [0, 0]], [[3, 2]], [[2, 2]], [[1, 2]], [[0, 0]], [[1, 2]]);  // A7

  // Sección B: Serenata luminosa en Re mayor
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 7]], [[0, 5]]);  // D
  steps.push([[4, 0], [0, 4]], [[2, 2]], [[1, 2]], [[0, 5]], [[0, 4]], [[0, 2]]);  // A7
  steps.push([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[0, 7]], [[0, 5]], [[0, 3]]);  // G
  steps.push([[4, 0], [0, 2]], [[2, 2]], [[1, 2]], [[0, 0]], [[1, 3]], [[1, 2]]);  // A7
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [[2, 2]], [[1, 3]], [[0, 10]], []); // D final

  return buildFromSteps('Capricho Árabe (Francisco Tárrega)', 18, steps);
}

/* ---------- 6. Claro de Luna — Beethoven (Mi menor) ---------- */
function buildClaroDeLuna(): StoredScore {
  const steps: Pluck[][] = [];
  const triplet = (bass: Pluck | null, a: Pluck, b: Pluck, c: Pluck, melody?: Pluck) => {
    const first: Pluck[] = [a];
    if (bass) first.push(bass);
    if (melody) first.push(melody);
    steps.push(first, [b], [c]);
  };
  const barTriplets = (bass: Pluck, a: Pluck, b: Pluck, c: Pluck, melodies?: (Pluck | undefined)[]) => {
    for (let i = 0; i < 4; i++) triplet(i === 0 ? bass : null, a, b, c, melodies?.[i]);
  };
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0]);
  barTriplets([3, 0], [2, 0], [1, 0], [0, 0]);
  triplet([4, 3], [2, 0], [1, 1], [0, 0]);
  triplet(null, [2, 0], [1, 1], [0, 0]);
  triplet([4, 0], [2, 2], [1, 1], [0, 2]);
  triplet(null, [2, 2], [1, 1], [0, 2]);
  triplet([4, 2], [2, 0], [1, 0], [0, 0]);
  triplet(null, [2, 0], [1, 0], [0, 0]);
  triplet([4, 2], [3, 4], [2, 2], [1, 4]);
  triplet(null, [3, 4], [2, 2], [1, 4]);
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [undefined, undefined, undefined, [0, 7]]);
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [[0, 7], undefined, undefined, [0, 7]]);
  barTriplets([4, 3], [2, 0], [1, 1], [0, 0], [[0, 8], undefined, [0, 7], undefined]);
  barTriplets([4, 2], [2, 2], [1, 0], [0, 2], [[0, 5], undefined, [0, 3], [0, 2]]);
  barTriplets([5, 0], [3, 2], [2, 0], [1, 0], [[0, 0], undefined, undefined, undefined]);
  return buildFromSteps('Claro de Luna (Moonlight Sonata)', 12, steps);
}

/* ---------- 7. Gymnopédie n.º 1 — Erik Satie ---------- */
function buildGymnopedie(): StoredScore {
  const steps: Pluck[][] = [];
  const waltzBar = (bass: Pluck, chord: Pluck[], melody?: Pluck, beat3?: Pluck) => {
    const b2 = melody ? [...chord, melody] : chord;
    steps.push([bass], b2, beat3 ? [beat3] : []);
  };
  const gmaj7: Pluck[] = [[3, 0], [2, 0], [1, 0], [0, 2]];
  const dmaj7: Pluck[] = [[2, 2], [1, 2], [0, 2]];
  waltzBar([5, 3], gmaj7);
  waltzBar([3, 0], dmaj7);
  waltzBar([5, 3], gmaj7);
  waltzBar([3, 0], dmaj7);
  waltzBar([5, 3], [[2, 0], [1, 0]], [0, 2], [0, 5]);
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 3], [0, 2]);
  waltzBar([5, 3], [[2, 0], [1, 0]], [1, 2], [1, 0]);
  waltzBar([3, 0], [[2, 2]], [1, 2], [1, 3]);
  waltzBar([5, 3], [[3, 0], [2, 2]], [2, 2]);
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 2]);
  waltzBar([5, 0], [[3, 2], [2, 0], [1, 0]], [0, 3], [0, 2]);
  waltzBar([4, 0], [[3, 2], [2, 0], [1, 2]], [0, 0], [1, 2]);
  waltzBar([3, 0], [[2, 2], [1, 3], [0, 2]]);
  return buildFromSteps('Gymnopédie n.º 1 (Erik Satie)', 18, steps);
}

/* ---------- 8. Lágrima — Francisco Tárrega ---------- */
function buildLagrima(): StoredScore {
  const steps: Pluck[][] = [];
  steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 4]]);
  steps.push([[4, 0], [0, 5]], [[1, 0]], [[0, 5]]);
  steps.push([[5, 4], [0, 7]], [[1, 0]], [[0, 7]]);
  steps.push([[4, 2], [0, 5]], [[1, 0]], [[0, 4]]);
  steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 2]]);
  steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 0]]);
  steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 7]]);
  steps.push([[4, 0], [0, 9]], [[1, 0]], [[0, 7]]);
  steps.push([[5, 4], [0, 7]], [[1, 0]], [[0, 5]]);
  steps.push([[4, 2], [0, 4]], [[2, 2]], [[0, 2]]);
  steps.push([[5, 0], [2, 1], [1, 0], [0, 0]], [], []);
  steps.push([[5, 0], [0, 3]], [[1, 0]], [[0, 2]]);
  steps.push([[5, 0], [0, 0]], [[1, 0]], [[0, 7]]);
  steps.push([[4, 0], [0, 5]], [[1, 0]], [[0, 3]]);
  steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 3]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], []);
  return buildFromSteps('Lágrima (Francisco Tárrega)', 18, steps);
}

/* ---------- 9. Canon en Re — Pachelbel ---------- */
function buildCanonEnRe(): StoredScore {
  const steps: Pluck[][] = [];
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[2, 2]]);
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[2, 2]]);
  steps.push([[4, 2], [1, 3]], [[2, 4]], [[0, 2]], [[2, 4]]);
  steps.push([[5, 2], [1, 2]], [[2, 2]], [[0, 2]], [[2, 2]]);
  steps.push([[5, 3], [1, 0]], [[2, 0]], [[0, 3]], [[2, 0]]);
  steps.push([[3, 0], [2, 2]], [[1, 3]], [[0, 2]], [[1, 3]]);
  steps.push([[5, 3], [1, 0]], [[2, 0]], [[0, 3]], [[1, 0]]);
  steps.push([[4, 0], [1, 2]], [[2, 2]], [[0, 0]], [[1, 2]]);
  steps.push([[3, 0], [0, 10]], [[2, 2]], [[1, 3]], [[0, 9]]);
  steps.push([[4, 0], [0, 9]], [[2, 2]], [[1, 2]], [[0, 7]]);
  steps.push([[4, 2], [0, 7]], [[2, 4]], [[1, 3]], [[0, 5]]);
  steps.push([[5, 2], [0, 5]], [[2, 2]], [[1, 2]], [[0, 3]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 5]]);
  steps.push([[4, 0], [0, 5]], [[2, 2]], [[1, 2]], [[0, 0]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [], []);
  return buildFromSteps('Canon en Re (Pachelbel)', 16, steps);
}

/* ---------- 10. Greensleeves ---------- */
function buildGreensleeves(): StoredScore {
  const steps: Pluck[][] = [];
  steps.push([[2, 2]], [], [], [[4, 0], [1, 1]], [], [[1, 3]]);
  steps.push([[4, 0], [0, 0]], [], [[0, 1]], [[0, 0]], [], [[1, 3]]);
  steps.push([[5, 3], [1, 0]], [], [], [[2, 0]], [[2, 2]], [[1, 0]]);
  steps.push([[4, 0], [1, 1]], [], [], [[2, 2]], [], [[2, 2]]);
  steps.push([[5, 0], [2, 2]], [], [[2, 1]], [[2, 2]], [], [[1, 0]]);
  steps.push([[5, 0], [2, 1]], [], [], [[3, 2]], [], [[2, 2]]);
  steps.push([[5, 3], [0, 3]], [], [], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[5, 3], [1, 3]], [], [], [[1, 0]], [[2, 0]], [[2, 2]]);
  steps.push([[4, 0], [1, 1]], [], [[1, 0]], [[2, 2]], [], [[2, 1]]);
  steps.push([[5, 0], [2, 1]], [], [[3, 4]], [[2, 1]], [], [[2, 2]]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Greensleeves (Balada Renacentista)', 18, steps);
}

/* ==================== TRÉMOLOS MÁS POPULARES (p - a - m - i) ==================== */

/* ---------- 11. Recuerdos de la Alhambra — Francisco Tárrega ---------- */
function buildRecuerdosAlhambra(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · La menor (p - a - m - i)
  pushTremoloBeat(steps, [4, 0], [0, 0]);
  pushTremoloBeat(steps, [3, 2], [0, 0]);
  pushTremoloBeat(steps, [2, 2], [0, 0]);
  pushTremoloBeat(steps, [4, 0], [0, 1]);
  pushTremoloBeat(steps, [3, 2], [0, 0]);
  pushTremoloBeat(steps, [2, 2], [1, 3]);

  // C -> G7 -> C
  pushTremoloBeat(steps, [4, 3], [1, 1]);
  pushTremoloBeat(steps, [3, 2], [0, 0]);
  pushTremoloBeat(steps, [2, 0], [0, 3]);
  pushTremoloBeat(steps, [5, 3], [0, 5]);
  pushTremoloBeat(steps, [3, 0], [0, 3]);
  pushTremoloBeat(steps, [2, 0], [0, 1]);

  // Am -> E7 -> Am
  pushTremoloBeat(steps, [4, 0], [0, 0]);
  pushTremoloBeat(steps, [3, 2], [0, 5]);
  pushTremoloBeat(steps, [2, 2], [0, 8]);
  pushTremoloBeat(steps, [5, 0], [0, 7]);
  pushTremoloBeat(steps, [3, 2], [0, 5]);
  pushTremoloBeat(steps, [2, 1], [0, 4]);

  // Parte B · La mayor luminoso
  pushTremoloBeat(steps, [4, 0], [0, 9]);
  pushTremoloBeat(steps, [3, 2], [0, 9]);
  pushTremoloBeat(steps, [2, 2], [0, 10]);
  pushTremoloBeat(steps, [4, 0], [0, 12]);
  pushTremoloBeat(steps, [3, 2], [0, 10]);
  pushTremoloBeat(steps, [2, 2], [0, 9]);
  pushTremoloBeat(steps, [5, 0], [0, 7]);
  pushTremoloBeat(steps, [3, 2], [0, 5]);
  pushTremoloBeat(steps, [2, 1], [0, 4]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 2], [0, 5]], [], [], []);

  return buildFromSteps('Recuerdos de la Alhambra (Trémolo)', 16, steps);
}

/* ---------- 12. El Último Trémolo (Una Limosna por el Amor de Dios) — Agustín Barrios ---------- */
function buildUltimoTremolo(): StoredScore {
  const steps: Pluck[][] = [];
  // Compases iniciales espirituales en Mi menor (bajo descendente E - D# - D - C - B)
  pushTremoloBeat(steps, [5, 0], [0, 7]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);
  pushTremoloBeat(steps, [2, 0], [0, 8]);
  pushTremoloBeat(steps, [5, 0], [0, 7]);
  pushTremoloBeat(steps, [3, 1], [0, 7]);
  pushTremoloBeat(steps, [2, 0], [0, 5]);

  pushTremoloBeat(steps, [3, 0], [0, 5]);
  pushTremoloBeat(steps, [2, 0], [0, 7]);
  pushTremoloBeat(steps, [1, 0], [0, 5]);
  pushTremoloBeat(steps, [4, 3], [0, 3]);
  pushTremoloBeat(steps, [3, 2], [0, 5]);
  pushTremoloBeat(steps, [2, 0], [0, 3]);

  // Cadencia emotiva B7 -> Em -> E mayor
  pushTremoloBeat(steps, [4, 2], [0, 2]);
  pushTremoloBeat(steps, [3, 1], [0, 3]);
  pushTremoloBeat(steps, [2, 2], [0, 2]);
  pushTremoloBeat(steps, [5, 0], [0, 0]);
  pushTremoloBeat(steps, [3, 2], [0, 4]);
  pushTremoloBeat(steps, [2, 1], [0, 7]);
  pushTremoloBeat(steps, [4, 0], [0, 9]);
  pushTremoloBeat(steps, [4, 2], [0, 7]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 12]], [], [], []);

  return buildFromSteps('El Último Trémolo (Agustín Barrios)', 16, steps);
}

/* ---------- 13. Sueño en la Floresta (Trémolo) — Agustín Barrios ---------- */
function buildSuenoFloresta(): StoredScore {
  const steps: Pluck[][] = [];
  // Tema romántico soñador en Mi mayor
  pushTremoloBeat(steps, [5, 0], [0, 4]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);
  pushTremoloBeat(steps, [2, 1], [0, 9]);
  pushTremoloBeat(steps, [4, 0], [0, 12]);
  pushTremoloBeat(steps, [3, 2], [0, 11]);
  pushTremoloBeat(steps, [2, 2], [0, 9]);

  pushTremoloBeat(steps, [4, 2], [0, 7]);
  pushTremoloBeat(steps, [3, 4], [0, 9]);
  pushTremoloBeat(steps, [2, 4], [0, 7]);
  pushTremoloBeat(steps, [5, 0], [0, 4]);
  pushTremoloBeat(steps, [3, 2], [0, 5]);
  pushTremoloBeat(steps, [2, 1], [0, 4]);

  pushTremoloBeat(steps, [4, 0], [0, 5]);
  pushTremoloBeat(steps, [4, 2], [0, 4]);
  pushTremoloBeat(steps, [4, 2], [0, 2]);
  steps.push([[5, 0], [3, 2], [2, 1], [1, 0], [0, 4]], [], [], []);

  return buildFromSteps('Sueño en la Floresta (Trémolo)', 16, steps);
}

/* ---------- 14. Campanas del Alba (Trémolo) — Eduardo Sainz de la Maza ---------- */
function buildCampanasDelAlba(): StoredScore {
  const steps: Pluck[][] = [];
  // Bajos resonantes como campanas matutinas sobre trémolo etéreo en Mi menor
  pushTremoloBeat(steps, [5, 0], [0, 12]);
  pushTremoloBeat(steps, [4, 2], [0, 12]);
  pushTremoloBeat(steps, [3, 2], [0, 10]);
  pushTremoloBeat(steps, [5, 0], [0, 7]);

  pushTremoloBeat(steps, [4, 3], [0, 8]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);
  pushTremoloBeat(steps, [4, 0], [0, 5]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);

  pushTremoloBeat(steps, [4, 2], [0, 5]);
  pushTremoloBeat(steps, [3, 1], [0, 3]);
  pushTremoloBeat(steps, [2, 2], [0, 2]);
  pushTremoloBeat(steps, [5, 0], [0, 0]);
  steps.push([[5, 0], [4, 2], [2, 0], [1, 0], [0, 12]], [], [], []);

  return buildFromSteps('Campanas del Alba (Trémolo)', 16, steps);
}

/* ---------- 15. Estudio de Trémolo en Mi menor (p-a-m-i clásico) ---------- */
function buildEstudioTremolo(): StoredScore {
  const steps: Pluck[][] = [];
  // Progresión melódica clásica Em -> Am -> D7 -> G -> C -> B7 -> Em
  pushTremoloBeat(steps, [5, 0], [0, 0]);
  pushTremoloBeat(steps, [3, 2], [0, 3]);
  pushTremoloBeat(steps, [4, 0], [0, 5]);
  pushTremoloBeat(steps, [3, 2], [0, 3]);
  pushTremoloBeat(steps, [3, 0], [0, 2]);
  pushTremoloBeat(steps, [2, 2], [0, 5]);
  pushTremoloBeat(steps, [5, 3], [0, 7]);
  pushTremoloBeat(steps, [3, 0], [0, 3]);

  pushTremoloBeat(steps, [4, 3], [0, 8]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);
  pushTremoloBeat(steps, [4, 2], [0, 5]);
  pushTremoloBeat(steps, [3, 1], [0, 2]);
  pushTremoloBeat(steps, [5, 0], [0, 0]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], []);

  return buildFromSteps('Estudio de Trémolo en Mi menor (p-a-m-i)', 16, steps);
}

/* ---------- 16. Sueño — Trémolo de Concierto (F. Tárrega) ---------- */
function buildSuenoTarrega(): StoredScore {
  const steps: Pluck[][] = [];
  // Dulce trémolo romántico en Do mayor / La menor
  pushTremoloBeat(steps, [4, 3], [0, 8]);
  pushTremoloBeat(steps, [3, 2], [0, 7]);
  pushTremoloBeat(steps, [2, 0], [0, 5]);
  pushTremoloBeat(steps, [4, 0], [0, 3]);
  pushTremoloBeat(steps, [3, 2], [0, 5]);
  pushTremoloBeat(steps, [2, 2], [0, 7]);

  pushTremoloBeat(steps, [5, 1], [0, 5]);
  pushTremoloBeat(steps, [3, 3], [0, 3]);
  pushTremoloBeat(steps, [5, 3], [0, 3]);
  pushTremoloBeat(steps, [3, 0], [0, 1]);
  pushTremoloBeat(steps, [4, 3], [0, 0]);
  pushTremoloBeat(steps, [3, 2], [0, 3]);
  steps.push([[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [], [], []);

  return buildFromSteps('Sueño — Trémolo de Concierto (Tárrega)', 16, steps);
}

export const CLASSIC_MELODIES: MelodyPreset[] = [
  // Obras Clásicas, Baladas y Cine
  {
    id: 'romance-anonimo',
    title: 'Romance anónimo',
    composer: 'Tradicional español',
    subtitle: '32 compases completos (Mi menor y Mi mayor)',
    group: 'clasica',
    tempo: 108,
    columns: 18,
    staveCount: 16,
    sectionHeadings: { 0: 'A · Mi menor', 8: 'B · Mi mayor' },
    build: buildRomanceAnonimo,
  },
  {
    id: 'interstellar',
    title: 'Interstellar (First Step)',
    composer: 'Arreglo cinematográfico',
    subtitle: 'Arpegio hipnótico y clímax celeste en La menor',
    group: 'clasica',
    tempo: 118,
    columns: 18,
    staveCount: 6,
    sectionHeadings: { 0: 'A · Motivo inicial', 3: 'B · Clímax celeste' },
    build: buildInterstellar,
  },
  {
    id: 'nothing-else-matters',
    title: 'Nothing Else Matters',
    composer: 'Balada acústica · Mi menor',
    subtitle: 'Intro clásica de cuerdas al aire y tema en 6/8',
    group: 'clasica',
    tempo: 136,
    columns: 18,
    staveCount: 5,
    sectionHeadings: { 0: 'Intro · Cuerdas al aire', 2: 'Tema principal' },
    build: buildNothingElseMatters,
  },
  {
    id: 'balada-para-adeline',
    title: 'Balada para Adeline',
    composer: 'Arreglo solista · Sol mayor',
    subtitle: 'Arpegio romántico y melodía cantabile luminosa',
    group: 'clasica',
    tempo: 114,
    columns: 18,
    staveCount: 5,
    sectionHeadings: { 0: 'Intro y Tema principal', 3: 'Clímax romántico' },
    build: buildBaladaParaAdeline,
  },
  {
    id: 'capricho-arabe',
    title: 'Capricho Árabe',
    composer: 'Francisco Tárrega',
    subtitle: 'Introducción frigia y serenata habanera en Re menor/mayor',
    group: 'clasica',
    tempo: 92,
    columns: 18,
    staveCount: 5,
    sectionHeadings: { 0: 'Introducción y Habanera (Re menor)', 3: 'Serenata (Re mayor)' },
    build: buildCaprichoArabe,
  },
  {
    id: 'claro-de-luna',
    title: 'Claro de Luna (Op. 27 n.º 2)',
    composer: 'L. v. Beethoven',
    subtitle: 'Tresillos nocturnos y melodía cantabile en Mi menor',
    group: 'clasica',
    tempo: 96,
    columns: 12,
    staveCount: 9,
    sectionHeadings: { 0: 'Preludio en tresillos', 4: 'Entrada de la melodía' },
    build: buildClaroDeLuna,
  },
  {
    id: 'gymnopedie-1',
    title: 'Gymnopédie n.º 1',
    composer: 'Erik Satie',
    subtitle: 'Vals impresionista flotante en Re mayor',
    group: 'clasica',
    tempo: 84,
    columns: 18,
    staveCount: 3,
    build: buildGymnopedie,
  },
  {
    id: 'lagrima-tarrega',
    title: 'Lágrima (Preludio)',
    composer: 'Francisco Tárrega',
    subtitle: 'Miniatura romántica española en Mi mayor y Mi menor',
    group: 'clasica',
    tempo: 88,
    columns: 18,
    staveCount: 3,
    build: buildLagrima,
  },
  {
    id: 'canon-en-re',
    title: 'Canon en Re',
    composer: 'Johann Pachelbel',
    subtitle: 'Bajo continuo clásico y variación arpegiada estilo arpa',
    group: 'clasica',
    tempo: 100,
    columns: 16,
    staveCount: 5,
    build: buildCanonEnRe,
  },
  {
    id: 'greensleeves',
    title: 'Greensleeves',
    composer: 'Tradicional renacentista',
    subtitle: 'Balada medieval en La menor para laúd, arpa o guitarra',
    group: 'clasica',
    tempo: 104,
    columns: 18,
    staveCount: 4,
    build: buildGreensleeves,
  },

  // Trémolos Más Populares
  {
    id: 'recuerdos-alhambra',
    title: 'Recuerdos de la Alhambra',
    composer: 'Francisco Tárrega · Trémolo',
    subtitle: 'Obra cumbre del trémolo clásico (p-a-m-i) en La menor y La mayor',
    group: 'tremolo',
    tempo: 216,
    columns: 16,
    staveCount: 7,
    sectionHeadings: { 0: 'A · La menor (p-a-m-i)', 4: 'B · La mayor luminoso' },
    build: buildRecuerdosAlhambra,
  },
  {
    id: 'ultimo-tremolo',
    title: 'El Último Trémolo',
    composer: 'Agustín Barrios Mangoré',
    subtitle: '«Una Limosna por el Amor de Dios» · Trémolo espiritual en Mi menor',
    group: 'tremolo',
    tempo: 210,
    columns: 16,
    staveCount: 6,
    sectionHeadings: { 0: 'Tema en Mi menor', 4: 'Resolución luminosa' },
    build: buildUltimoTremolo,
  },
  {
    id: 'sueno-floresta',
    title: 'Sueño en la Floresta',
    composer: 'Agustín Barrios Mangoré · Trémolo',
    subtitle: 'Trémolo romántico de concierto en Mi mayor',
    group: 'tremolo',
    tempo: 214,
    columns: 16,
    staveCount: 4,
    build: buildSuenoFloresta,
  },
  {
    id: 'campanas-del-alba',
    title: 'Campanas del Alba',
    composer: 'Eduardo Sainz de la Maza · Trémolo',
    subtitle: 'Bajos de campana y trémolo etéreo en Mi menor',
    group: 'tremolo',
    tempo: 204,
    columns: 16,
    staveCount: 4,
    build: buildCampanasDelAlba,
  },
  {
    id: 'estudio-tremolo-em',
    title: 'Estudio de Trémolo en Mi menor',
    composer: 'Técnica clásica p-a-m-i',
    subtitle: 'Estudio melódico ideal para dominar el trémolo fluido',
    group: 'tremolo',
    tempo: 200,
    columns: 16,
    staveCount: 4,
    build: buildEstudioTremolo,
  },
  {
    id: 'sueno-tarrega',
    title: 'Sueño (Trémolo de Concierto)',
    composer: 'Francisco Tárrega',
    subtitle: 'Melodía dulce en trémolo en Do mayor y La menor',
    group: 'tremolo',
    tempo: 206,
    columns: 16,
    staveCount: 4,
    build: buildSuenoTarrega,
  },
];

/* ==================== ESCALAS DE GUITARRA ==================== */

export const SCALE_ROOTS = [
  { semitone: 4, label: 'Mi (E)' },
  { semitone: 9, label: 'La (A)' },
  { semitone: 2, label: 'Re (D)' },
  { semitone: 7, label: 'Sol (G)' },
  { semitone: 0, label: 'Do (C)' },
  { semitone: 5, label: 'Fa (F)' },
  { semitone: 11, label: 'Si (B)' },
  { semitone: 1, label: 'Do♯' },
  { semitone: 3, label: 'Re♯' },
  { semitone: 6, label: 'Fa♯' },
  { semitone: 8, label: 'Sol♯' },
  { semitone: 10, label: 'La♯' },
] as const;

export const GUITAR_SCALES: GuitarScaleDef[] = [
  {
    id: 'mayor',
    name: 'Escala Mayor (Jónica)',
    formula: '1 · 2 · 3 · 4 · 5 · 6 · 7',
    character: 'Luminosa, equilibrada y base de toda la armonía clásica',
    intervals: [0, 2, 4, 5, 7, 9, 11],
  },
  {
    id: 'menor-natural',
    name: 'Menor Natural (Eólica)',
    formula: '1 · 2 · ♭3 · 4 · 5 · ♭6 · ♭7',
    character: 'Nostálgica, expresiva y cinematográfica (Interstellar, Romance)',
    intervals: [0, 2, 3, 5, 7, 8, 10],
  },
  {
    id: 'menor-armonica',
    name: 'Menor Armónica',
    formula: '1 · 2 · ♭3 · 4 · 5 · ♭6 · 7',
    character: 'Clásica, barroca y dramática con tensión de sensible',
    intervals: [0, 2, 3, 5, 7, 8, 11],
  },
  {
    id: 'pentatonica-menor',
    name: 'Pentatónica Menor',
    formula: '1 · ♭3 · 4 · 5 · ♭7',
    character: 'Esencial en guitarra para solos, melodías e improvisación',
    intervals: [0, 3, 5, 7, 10],
  },
  {
    id: 'pentatonica-mayor',
    name: 'Pentatónica Mayor',
    formula: '1 · 2 · 3 · 5 · 6',
    character: 'Dulce, abierta y cantabile estilo arpa y música folclórica',
    intervals: [0, 2, 4, 7, 9],
  },
  {
    id: 'blues',
    name: 'Escala de Blues',
    formula: '1 · ♭3 · 4 · ♭5 · 5 · ♭7',
    character: 'Cálida y expresiva con la quinta disminuida (nota azul)',
    intervals: [0, 3, 5, 6, 7, 10],
  },
  {
    id: 'frigia-dominante',
    name: 'Frigia Española / Flamenca',
    formula: '1 · ♭2 · 3 · 4 · 5 · ♭6 · ♭7',
    character: 'Aire andaluz y morisco (Capricho Árabe, flamenco)',
    intervals: [0, 1, 4, 5, 7, 8, 10],
  },
  {
    id: 'dorica',
    name: 'Modo Dórico',
    formula: '1 · 2 · ♭3 · 4 · 5 · 6 · ♭7',
    character: 'Menor místico, celta y elegante (Greensleeves, arpa)',
    intervals: [0, 2, 3, 5, 7, 9, 10],
  },
  {
    id: 'lidia',
    name: 'Modo Lidio',
    formula: '1 · 2 · 3 · ♯4 · 5 · 6 · 7',
    character: 'Etéreo, soñador y luminoso de bandas sonoras',
    intervals: [0, 2, 4, 6, 7, 9, 11],
  },
  {
    id: 'cromatica',
    name: 'Cromática (Digitación 1-2-3-4)',
    formula: '12 semitonos consecutivos',
    character: 'Calentamiento técnico clásico para agilidad y precisión',
    intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  },
];

/** Converts a MIDI pitch to an ergonomic guitar string/fret position within 0..12 */
export function midiToGuitarPluck(midi: number): Pluck {
  // Prefer lower frets (0..7) across strings 5..0
  for (let str = 5; str >= 0; str--) {
    const fret = midi - OPEN_STRING_MIDI[str];
    if (fret >= 0 && fret <= (str === 0 ? 15 : 5)) {
      return [str, fret];
    }
  }
  const topFret = Math.max(0, Math.min(19, midi - OPEN_STRING_MIDI[0]));
  return [0, topFret];
}

/** Returns ascending 2-octave scale MIDI notes starting cleanly on the guitar neck */
export function buildScaleMidiNotes(scale: GuitarScaleDef, rootSemitone: number): number[] {
  // Start in comfortable low guitar register (MIDI 40..51)
  let base = 40 + ((rootSemitone - 4 + 12) % 12);
  if (base > 48) base -= 12;
  if (base < 40) base += 12;
  const octaves = scale.intervals.length >= 10 ? 1 : 2;
  const notes: number[] = [];
  for (let oct = 0; oct < octaves; oct++) {
    for (const iv of scale.intervals) {
      notes.push(base + oct * 12 + iv);
    }
  }
  notes.push(base + octaves * 12);
  return notes;
}

/** Builds a full playable ascending + descending sheet score for any guitar scale */
export function buildScaleScore(scale: GuitarScaleDef, rootSemitone: number, rootLabel: string): StoredScore {
  const asc = buildScaleMidiNotes(scale, rootSemitone);
  const full = [...asc, ...asc.slice(0, -1).reverse()];
  const steps: Pluck[][] = full.map((midi) => [midiToGuitarPluck(midi)]);
  return buildFromSteps(`Escala: ${scale.name} en ${rootLabel}`, CUSTOM_COLUMNS, steps);
}

/** Computes frets (0..12) belonging to a scale on each of the 6 guitar strings */
export function getScaleFretsByString(scale: GuitarScaleDef, rootSemitone: number) {
  const pitchSet = new Set(scale.intervals.map((iv) => (rootSemitone + iv) % 12));
  return OPEN_STRING_MIDI.map((openMidi, stringIndex) => {
    const frets: Array<{ fret: number; midi: number; isRoot: boolean }> = [];
    for (let fret = 0; fret <= 12; fret++) {
      const midi = openMidi + fret;
      if (pitchSet.has(midi % 12)) {
        frets.push({ fret, midi, isRoot: midi % 12 === rootSemitone });
      }
    }
    return { stringIndex, frets };
  });
}

function readBoundary(value: unknown, staveCount: number, columns: number): ScoreBoundary | undefined {
  if (!value || typeof value !== 'object' || !('stave' in value) || !('column' in value)) return;
  const { stave, column } = value as { stave: unknown; column: unknown };
  if (
    typeof stave === 'number' &&
    Number.isInteger(stave) &&
    stave >= 0 &&
    stave < staveCount &&
    typeof column === 'number' &&
    Number.isInteger(column) &&
    column >= 0 &&
    column <= columns
  ) {
    return { stave, column };
  }
}

export function createEmptyCustomScore(title = 'Mi partitura'): StoredScore {
  return {
    title,
    lines: Array<string>(CUSTOM_STAVE_COUNT * STRINGS_COUNT).fill(''),
    frets: {},
    marks: [],
  };
}

export function loadCustomMelodies(): CustomMelodyEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_LIST_KEY) ?? 'null');
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter(
        (item): item is CustomMelodyEntry =>
          Boolean(item && typeof item.id === 'string' && typeof item.title === 'string')
      );
    }
  } catch {
    // Fallback below
  }
  const initial: CustomMelodyEntry[] = [
    {
      id: 'personal-default',
      title: 'Mi partitura',
      createdAt: new Date().toISOString(),
      tempo: 100,
    },
  ];
  try {
    localStorage.setItem(CUSTOM_LIST_KEY, JSON.stringify(initial));
  } catch {
    // Ignore storage error
  }
  return initial;
}

export function saveCustomMelodies(list: CustomMelodyEntry[]) {
  try {
    localStorage.setItem(CUSTOM_LIST_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage error
  }
}

function storageKeyForMelody(melodyId: string): string {
  if (melodyId === 'romance-anonimo') return LEGACY_ROMANCE_KEY;
  if (melodyId === 'personal-default') return LEGACY_PERSONAL_KEY;
  return `${SCORE_PREFIX}${melodyId}`;
}

export function loadMelodyScore(
  melodyId: string,
  preset?: MelodyPreset,
  fallbackTitle = 'Mi partitura'
): StoredScore {
  const defaultStaveCount = preset ? preset.staveCount : CUSTOM_STAVE_COUNT;
  const columns = preset ? preset.columns : CUSTOM_COLUMNS;
  const defaultLineCount = defaultStaveCount * STRINGS_COUNT;

  try {
    const value = JSON.parse(localStorage.getItem(storageKeyForMelody(melodyId)) ?? 'null');
    const lines = Array.isArray(value) ? value : value?.lines;
    const isValidCustomMultiStave =
      !preset &&
      Array.isArray(lines) &&
      lines.length >= STRINGS_COUNT &&
      lines.length % STRINGS_COUNT === 0 &&
      lines.length <= 60 * STRINGS_COUNT;
    if (
      Array.isArray(lines) &&
      (lines.length === defaultLineCount || isValidCustomMultiStave) &&
      lines.every((line) => typeof line === 'string')
    ) {
      const lineCount = lines.length;
      const staveCount = Math.round(lineCount / STRINGS_COUNT);
      const frets: Record<number, string> = {};
      if (value?.frets && typeof value.frets === 'object') {
        for (const [key, fret] of Object.entries(value.frets)) {
          const index = Number(key);
          if (
            Number.isInteger(index) &&
            index >= 0 &&
            index < lineCount * columns &&
            typeof fret === 'string' &&
            /^(?:[0-9]|1[0-9])$/.test(fret)
          ) {
            frets[index] = fret;
          }
        }
      }
      const remaining = lines.map((line, index) => {
        const numbers = line.trim().split(/[\s,–—-]+/);
        if (
          value?.frets ||
          numbers.length > columns ||
          !numbers.every((fret) => /^(?:[0-9]|1[0-9])$/.test(fret))
        ) {
          return line;
        }
        numbers.forEach((fret, column) => {
          frets[index * columns + column] = fret;
        });
        return '';
      });
      const tabEnd = value?.tabEnd;
      const capo =
        typeof value?.capo === 'number' && Number.isInteger(value.capo) && value.capo >= 1 && value.capo <= 7
          ? value.capo
          : undefined;
      return {
        title: typeof value?.title === 'string' ? value.title : preset?.title ?? fallbackTitle,
        tabStart:
          value?.tabStart === true
            ? { stave: 0, column: 0 }
            : readBoundary(value?.tabStart, staveCount, columns),
        tabEnd: readBoundary(
          typeof tabEnd === 'number' ? { stave: tabEnd, column: columns } : tabEnd,
          staveCount,
          columns
        ),
        lines: remaining,
        frets,
        marks: Array.isArray(value?.marks) ? value.marks : [],
        ...(capo ? { capo } : {}),
      };
    }
  } catch {
    // Fallback to preset/empty
  }

  return preset ? preset.build() : createEmptyCustomScore(fallbackTitle);
}

export function saveMelodyScore(melodyId: string, score: StoredScore): boolean {
  try {
    localStorage.setItem(storageKeyForMelody(melodyId), JSON.stringify(score));
    return true;
  } catch {
    return false;
  }
}

export function resetPresetScore(melodyId: string) {
  try {
    localStorage.removeItem(storageKeyForMelody(melodyId));
  } catch {
    // Ignore storage error
  }
}

export function deleteCustomMelodyScore(melodyId: string) {
  try {
    localStorage.removeItem(storageKeyForMelody(melodyId));
  } catch {
    // Ignore storage error
  }
}
