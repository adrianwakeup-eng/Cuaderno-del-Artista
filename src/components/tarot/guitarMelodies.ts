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
};

export interface MelodyPreset {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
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
}

export const STRINGS_COUNT = 6;
export const CUSTOM_STAVE_COUNT = 9;
export const CUSTOM_COLUMNS = 19;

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

/* ---------- 2. Interstellar (Tema principal · Arpegio en La menor) ---------- */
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

  // Parte A: Motivo hipnótico delicado (A-E, B-E, C-E, D-E-C-E-B-E)
  pushOsc([5, 1], [2, 2], [0, 0], 3); // Fmaj7: A3-E4
  pushOsc([5, 3], [1, 0], [0, 0], 3); // G6: B3-E4
  pushOsc([4, 0], [1, 1], [0, 0], 3); // Am: C4-E4
  steps.push([[5, 0], [1, 3]], [[0, 0]], [[1, 1]], [[0, 0]], [[1, 0]], [[0, 0]]); // Em/G: D-E-C-E-B-E

  // Repetición con armonía llena
  pushOsc([5, 1], [2, 2], [0, 0], 3, [3, 3]);
  pushOsc([5, 3], [1, 0], [0, 0], 3, [3, 0]);
  pushOsc([4, 0], [1, 1], [0, 0], 3, [3, 2]);
  steps.push([[5, 0], [1, 3], [3, 2]], [[0, 0]], [[1, 1]], [[0, 0]], [[1, 0]], [[0, 0]]);

  // Parte B: Clímax celeste una octava arriba (A4-E5, B4-E5, C5-E5, D5-E5-C5-E5-B4-E5)
  pushOsc([5, 1], [0, 5], [0, 12], 3, [2, 2]);
  pushOsc([5, 3], [0, 7], [0, 12], 3, [1, 0]);
  pushOsc([4, 0], [0, 8], [0, 12], 3, [1, 1]);
  steps.push([[5, 0], [0, 10], [2, 0]], [[0, 12]], [[0, 8]], [[0, 12]], [[0, 7]], [[0, 12]]);

  // Eco brillante y cierre en Am9
  pushOsc([5, 1], [0, 5], [0, 12], 3, [3, 3]);
  pushOsc([5, 3], [0, 7], [0, 12], 3, [3, 0]);
  pushOsc([4, 0], [0, 8], [0, 12], 3, [3, 2]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 0], [0, 5]], [], [], [[4, 0], [2, 2], [1, 1], [0, 0]], [], []);

  return buildFromSteps('Interstellar (First Step)', 18, steps);
}

/* ---------- 3. Nothing Else Matters (Intro y Tema acústico · Mi menor) ---------- */
function buildNothingElseMatters(): StoredScore {
  const steps: Pluck[][] = [];
  const openEm = () => steps.push([[5, 0]], [[2, 0]], [[1, 0]], [[0, 0]], [[1, 0]], [[2, 0]]);

  // Intro icónica de cuerdas al aire (4 compases en 6/8)
  openEm();
  openEm();
  openEm();
  openEm();

  // Entrada melódica en traste 7–8 (Em)
  steps.push([[5, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[1, 0]], [[2, 0]]);
  steps.push([[5, 0], [0, 7]], [[0, 8]], [[0, 7]], [[1, 0]], [[2, 0]], [[0, 0]]);

  // Em -> D -> C
  steps.push([[5, 0], [0, 7]], [[2, 0]], [[1, 0]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 3]], [[2, 2]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);

  // Segunda frase: Em -> D -> C -> G -> B7 -> Em
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[1, 0]], [[2, 0]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]], [[0, 2]], [[1, 3]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);

  steps.push([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[1, 0]], [[0, 3]], [[1, 0]]);
  steps.push([[4, 2], [0, 2]], [[3, 1]], [[2, 2]], [[1, 0]], [[0, 2]], [[2, 2]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [[2, 0]], [[1, 0]], [[0, 0]], []);

  return buildFromSteps('Nothing Else Matters (Intro y Tema)', 18, steps);
}

/* ---------- 4. Claro de Luna — Beethoven (Arr. guitarra clásica · Mi menor) ---------- */
function buildClaroDeLuna(): StoredScore {
  const steps: Pluck[][] = [];
  const triplet = (bass: Pluck | null, a: Pluck, b: Pluck, c: Pluck, melody?: Pluck) => {
    const first: Pluck[] = [a];
    if (bass) first.push(bass);
    if (melody) first.push(melody);
    steps.push(first, [b], [c]);
  };
  const barTriplets = (bass: Pluck, a: Pluck, b: Pluck, c: Pluck, melodies?: (Pluck | undefined)[]) => {
    for (let i = 0; i < 4; i++) {
      triplet(i === 0 ? bass : null, a, b, c, melodies?.[i]);
    }
  };

  // Compases 1-4: Preludio hipnótico
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0]); // Em
  barTriplets([3, 0], [2, 0], [1, 0], [0, 0]); // Em/D
  triplet([4, 3], [2, 0], [1, 1], [0, 0]); // C
  triplet(null, [2, 0], [1, 1], [0, 0]);
  triplet([4, 0], [2, 2], [1, 1], [0, 2]); // Am6
  triplet(null, [2, 2], [1, 1], [0, 2]);
  triplet([4, 2], [2, 0], [1, 0], [0, 0]); // Em/B
  triplet(null, [2, 0], [1, 0], [0, 0]);
  triplet([4, 2], [3, 4], [2, 2], [1, 4]); // B7
  triplet(null, [3, 4], [2, 2], [1, 4]);

  // Compases 5-8: Entrada de la melodía célebre sobre los tresillos
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [undefined, undefined, undefined, [0, 7]]);
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [[0, 7], undefined, undefined, [0, 7]]);
  barTriplets([4, 3], [2, 0], [1, 1], [0, 0], [[0, 8], undefined, [0, 7], undefined]);
  barTriplets([4, 2], [2, 2], [1, 0], [0, 2], [[0, 5], undefined, [0, 3], [0, 2]]);
  barTriplets([5, 0], [3, 2], [2, 0], [1, 0], [[0, 0], undefined, undefined, undefined]);

  return buildFromSteps('Claro de Luna (Moonlight Sonata)', 12, steps);
}

/* ---------- 5. Gymnopédie n.º 1 — Erik Satie (Arr. Re mayor) ---------- */
function buildGymnopedie(): StoredScore {
  const steps: Pluck[][] = [];
  const waltzBar = (bass: Pluck, chord: Pluck[], melody?: Pluck, beat3?: Pluck) => {
    const b2 = melody ? [...chord, melody] : chord;
    steps.push([bass], b2, beat3 ? [beat3] : []);
  };
  const gmaj7: Pluck[] = [[3, 0], [2, 0], [1, 0], [0, 2]];
  const dmaj7: Pluck[] = [[2, 2], [1, 2], [0, 2]];

  // Intro flotante (4 compases)
  waltzBar([5, 3], gmaj7);
  waltzBar([3, 0], dmaj7);
  waltzBar([5, 3], gmaj7);
  waltzBar([3, 0], dmaj7);

  // Melodía principal lírica
  waltzBar([5, 3], [[2, 0], [1, 0]], [0, 2], [0, 5]); // F#4 - A4
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 3], [0, 2]); // G4 - F#4
  waltzBar([5, 3], [[2, 0], [1, 0]], [1, 2], [1, 0]); // C#4 - B3
  waltzBar([3, 0], [[2, 2]], [1, 2], [1, 3]);         // C#4 - D4
  waltzBar([5, 3], [[3, 0], [2, 2]], [2, 2]);         // A3
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 2]);         // F#4

  // Cadencia luminosa
  waltzBar([5, 0], [[3, 2], [2, 0], [1, 0]], [0, 3], [0, 2]); // Em7: G4-F#4
  waltzBar([4, 0], [[3, 2], [2, 0], [1, 2]], [0, 0], [1, 2]); // A7: E4-C#4
  waltzBar([3, 0], [[2, 2], [1, 3], [0, 2]]);                  // Dmaj7

  return buildFromSteps('Gymnopédie n.º 1 (Erik Satie)', 18, steps);
}

/* ---------- 6. Lágrima — Francisco Tárrega (Preludio en Mi mayor / Mi menor) ---------- */
function buildLagrima(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A: Mi mayor (melodía ascendente con pedal de Si al aire)
  steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 4]]);
  steps.push([[4, 0], [0, 5]], [[1, 0]], [[0, 5]]);
  steps.push([[5, 4], [0, 7]], [[1, 0]], [[0, 7]]);
  steps.push([[4, 2], [0, 5]], [[1, 0]], [[0, 4]]);
  steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 2]]);
  steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 0]]);

  // Segunda frase Mi mayor
  steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 7]]);
  steps.push([[4, 0], [0, 9]], [[1, 0]], [[0, 7]]);
  steps.push([[5, 4], [0, 7]], [[1, 0]], [[0, 5]]);
  steps.push([[4, 2], [0, 4]], [[2, 2]], [[0, 2]]);
  steps.push([[5, 0], [2, 1], [1, 0], [0, 0]], [], []);

  // Parte B: Mi menor nostálgico
  steps.push([[5, 0], [0, 3]], [[1, 0]], [[0, 2]]);
  steps.push([[5, 0], [0, 0]], [[1, 0]], [[0, 7]]);
  steps.push([[4, 0], [0, 5]], [[1, 0]], [[0, 3]]);
  steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 3]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], []);

  return buildFromSteps('Lágrima (Francisco Tárrega)', 18, steps);
}

/* ---------- 7. Canon en Re — Johann Pachelbel (Arr. guitarra arpa) ---------- */
function buildCanonEnRe(): StoredScore {
  const steps: Pluck[][] = [];
  // Pasada 1: Arpegio cristalino (D - A - Bm - F#m - G - D - G - A)
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[2, 2]]); // D
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[2, 2]]); // A
  steps.push([[4, 2], [1, 3]], [[2, 4]], [[0, 2]], [[2, 4]]); // Bm
  steps.push([[5, 2], [1, 2]], [[2, 2]], [[0, 2]], [[2, 2]]); // F#m
  steps.push([[5, 3], [1, 0]], [[2, 0]], [[0, 3]], [[2, 0]]); // G
  steps.push([[3, 0], [2, 2]], [[1, 3]], [[0, 2]], [[1, 3]]); // D
  steps.push([[5, 3], [1, 0]], [[2, 0]], [[0, 3]], [[1, 0]]); // G
  steps.push([[4, 0], [1, 2]], [[2, 2]], [[0, 0]], [[1, 2]]); // A

  // Pasada 2: Melodía descendente célebre
  steps.push([[3, 0], [0, 10]], [[2, 2]], [[1, 3]], [[0, 9]]);  // D: D5 -> C#5
  steps.push([[4, 0], [0, 9]], [[2, 2]], [[1, 2]], [[0, 7]]);   // A: C#5 -> B4
  steps.push([[4, 2], [0, 7]], [[2, 4]], [[1, 3]], [[0, 5]]);   // Bm: B4 -> A4
  steps.push([[5, 2], [0, 5]], [[2, 2]], [[1, 2]], [[0, 3]]);   // F#m: A4 -> G4
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 2]]);   // G: G4 -> F#4
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]]);   // D: F#4 -> G4
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 5]]);   // G: G4 -> A4
  steps.push([[4, 0], [0, 5]], [[2, 2]], [[1, 2]], [[0, 0]]);   // A
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [], []);     // D final

  return buildFromSteps('Canon en Re (Pachelbel)', 16, steps);
}

/* ---------- 8. Greensleeves — Balada Renacentista (La menor) ---------- */
function buildGreensleeves(): StoredScore {
  const steps: Pluck[][] = [];
  // Estrofa en 6/8
  steps.push([[2, 2]], [], [], [[4, 0], [1, 1]], [], [[1, 3]]);               // A3 -> C4 - D4
  steps.push([[4, 0], [0, 0]], [], [[0, 1]], [[0, 0]], [], [[1, 3]]);         // E4 - F4 - E4 - D4
  steps.push([[5, 3], [1, 0]], [], [], [[2, 0]], [[2, 2]], [[1, 0]]);         // B3 -> G3-A3-B3
  steps.push([[4, 0], [1, 1]], [], [], [[2, 2]], [], [[2, 2]]);               // C4 -> A3 - A3
  steps.push([[5, 0], [2, 2]], [], [[2, 1]], [[2, 2]], [], [[1, 0]]);         // A3 - G#3 - A3 - B3
  steps.push([[5, 0], [2, 1]], [], [], [[3, 2]], [], [[2, 2]]);               // G#3 -> E3 - A3

  // Coro luminoso
  steps.push([[5, 3], [0, 3]], [], [], [[0, 3]], [[0, 2]], [[0, 0]]);         // G4 -> G4-F#4-E4
  steps.push([[5, 3], [1, 3]], [], [], [[1, 0]], [[2, 0]], [[2, 2]]);         // D4 -> B3-G3-A3
  steps.push([[4, 0], [1, 1]], [], [[1, 0]], [[2, 2]], [], [[2, 1]]);         // C4-B3-A3-G#3
  steps.push([[5, 0], [2, 1]], [], [[3, 4]], [[2, 1]], [], [[2, 2]]);         // G#3-F#3-G#3-A3
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 0]], [], [], [], [], []);   // Am final

  return buildFromSteps('Greensleeves (Balada Renacentista)', 18, steps);
}

export const CLASSIC_MELODIES: MelodyPreset[] = [
  {
    id: 'romance-anonimo',
    title: 'Romance anónimo',
    composer: 'Tradicional español',
    subtitle: 'Versión completa para guitarra sola · 32 compases (Mi menor y Mi mayor)',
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
    subtitle: 'Arpegio hipnótico y clímax celeste en La menor · ideal en tono Arpa & Eco',
    tempo: 118,
    columns: 18,
    staveCount: 6,
    sectionHeadings: { 0: 'A · Motivo inicial', 3: 'B · Clímax celeste (octava alta)' },
    build: buildInterstellar,
  },
  {
    id: 'nothing-else-matters',
    title: 'Nothing Else Matters',
    composer: 'Balada acústica en Mi menor',
    subtitle: 'Intro clásica de cuerdas al aire y tema principal en compás de 6/8',
    tempo: 136,
    columns: 18,
    staveCount: 5,
    sectionHeadings: { 0: 'Intro · Cuerdas al aire', 2: 'Tema principal' },
    build: buildNothingElseMatters,
  },
  {
    id: 'claro-de-luna',
    title: 'Claro de Luna (Op. 27 n.º 2)',
    composer: 'L. v. Beethoven',
    subtitle: 'Tresillos nocturnos y melodía cantabile adaptados a guitarra clásica',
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
    subtitle: 'Vals impresionista flotante en Re mayor · ideal con Pedal y Eco',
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
    tempo: 100,
    columns: 16,
    staveCount: 5,
    build: buildCanonEnRe,
  },
  {
    id: 'greensleeves',
    title: 'Greensleeves',
    composer: 'Tradicional renacentista',
    subtitle: 'Balada medieval en La menor para laúd, arpa o guitarra clásica',
    tempo: 104,
    columns: 18,
    staveCount: 4,
    build: buildGreensleeves,
  },
];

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
  const staveCount = preset ? preset.staveCount : CUSTOM_STAVE_COUNT;
  const columns = preset ? preset.columns : CUSTOM_COLUMNS;
  const lineCount = staveCount * STRINGS_COUNT;

  try {
    const value = JSON.parse(localStorage.getItem(storageKeyForMelody(melodyId)) ?? 'null');
    const lines = Array.isArray(value) ? value : value?.lines;
    if (
      Array.isArray(lines) &&
      lines.length === lineCount &&
      lines.every((line) => typeof line === 'string')
    ) {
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
