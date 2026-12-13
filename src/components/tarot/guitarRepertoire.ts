import type {
  MelodyGroup,
  MelodyPreset,
  StoredScore,
} from './guitarMelodies';
import { CLASSICAL_ARPEGGIOS } from './guitarArpeggios';

const STRINGS_COUNT = 6;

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

/** Helper to repeat a sequence of tremolo pairs cleanly */
function pushTremoloSeq(steps: Pluck[][], pairs: Array<[Pluck, Pluck]>) {
  for (const [thumb, melody] of pairs) {
    pushTremoloBeat(steps, thumb, melody);
  }
}

/** Auto-calculates exact staveCount from build() so presets never clip or pad unevenly */
function makePreset(
  meta: Omit<MelodyPreset, 'staveCount'>
): MelodyPreset {
  const built = meta.build();
  const staveCount = Math.max(1, Math.round(built.lines.length / STRINGS_COUNT));
  return { ...meta, staveCount };
}

/* ============================================================================
 * GRUPO 1 · OBRAS CLÁSICAS, ESPAÑOLAS Y BARROCAS (14 obras completas)
 * ============================================================================ */

/* ---------- 1. Romance Anónimo (Completo A · B · Coda) ---------- */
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
const romanceCoda = [
  [7, 7, 7], [7, 5, 3], [3, 2, 0], [0, 3, 7],
  [2, 2, 2], [2, 3, 2], [0, 0, 0], [0],
];

function buildRomanceAnonimo(): StoredScore {
  const columns = 18;
  const totalBars = romanceMinor.length + romanceMajor.length + romanceCoda.length;
  const systems = Math.ceil(totalBars / 2);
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
  romanceCoda.forEach((melody, bar) => {
    const index = romanceMinor.length + romanceMajor.length + bar;
    if (bar === 4 || bar === 5) addBar(index, melody, 0, [[1, 0], [2, 2]], [4, 2]);
    else addBar(index, melody, 0, [[1, 0], [2, 0]], bar === 6 ? [3, 2] : [5, 0]);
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

/* ---------- 2. Capricho Árabe — Francisco Tárrega (Completo) ---------- */
function buildCaprichoArabe(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Introducción recitativo frigio y cadencia árabe
  steps.push([[4, 0]], [[0, 5]], [[0, 6]], [[0, 5]], [[0, 4]], [[0, 5]]);
  steps.push([[0, 1]], [[0, 0]], [[1, 3]], [[1, 2]], [[1, 3]], []);
  steps.push([[4, 0]], [[2, 2]], [[1, 2]], [[1, 3]], [[0, 0]], [[0, 1]]);
  steps.push([[0, 5]], [[0, 6]], [[0, 8]], [[0, 6]], [[0, 5]], [[0, 1]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 1]], [], [[1, 3]], [[0, 0]], [[0, 1]], [[0, 5]]);
  // II. Tema Habanera en Re menor (1ª exposición)
  steps.push([[3, 0], [0, 5]], [[2, 2]], [[1, 3]], [[0, 6]], [[0, 5]], [[0, 1]]);
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[0, 1]], [[0, 0]], [[1, 3]]);
  steps.push([[3, 0], [1, 3]], [[2, 2]], [[0, 1]], [[0, 5]], [[0, 8]], [[0, 6]]);
  steps.push([[5, 3], [0, 5]], [[3, 0]], [[2, 3]], [[0, 3]], [[0, 1]], [[0, 0]]);
  steps.push([[4, 0], [0, 0]], [[3, 2]], [[2, 2]], [[1, 2]], [[0, 0]], [[1, 2]]);
  // Respuesta modulante a Fa mayor y regreso a Re menor
  steps.push([[5, 1], [0, 5]], [[3, 3]], [[2, 2]], [[0, 8]], [[0, 5]], [[0, 1]]);
  steps.push([[4, 3], [0, 3]], [[3, 2]], [[2, 0]], [[0, 5]], [[0, 3]], [[0, 0]]);
  steps.push([[5, 1], [0, 1]], [[3, 3]], [[2, 2]], [[0, 5]], [[0, 3]], [[0, 1]]);
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[0, 1]], [[0, 0]], [[1, 2]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 1]], [], [[2, 2]], [[1, 3]], [[0, 5]], []);
  // III. Serenata luminosa en Re mayor
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 7]], [[0, 5]]);
  steps.push([[4, 0], [0, 4]], [[2, 2]], [[1, 2]], [[0, 5]], [[0, 4]], [[0, 2]]);
  steps.push([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[0, 7]], [[0, 5]], [[0, 3]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 2]], [[1, 3]]);
  steps.push([[4, 2], [0, 7]], [[2, 4]], [[1, 3]], [[0, 10]], [[0, 9]], [[0, 7]]);
  steps.push([[5, 3], [0, 7]], [[3, 0]], [[2, 0]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[4, 0], [0, 2]], [[2, 2]], [[1, 2]], [[0, 4]], [[0, 5]], [[0, 0]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 10]], [[0, 9]]);
  // IV. Reprise melancólico y Coda final en Re mayor
  steps.push([[3, 0], [0, 5]], [[2, 2]], [[1, 3]], [[0, 6]], [[0, 5]], [[0, 1]]);
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[0, 1]], [[0, 0]], [[1, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 2]], [[1, 3]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 10]], [], [[2, 2]], [[1, 3]], [[0, 2]], []);
  return buildFromSteps('Capricho Árabe (Francisco Tárrega)', 18, steps);
}

/* ---------- 3. Lágrima — Francisco Tárrega (Completa A · B · A') ---------- */
function buildLagrima(): StoredScore {
  const steps: Pluck[][] = [];
  const sectionA = () => {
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
    steps.push([[5, 0], [2, 1], [1, 0], [0, 0]], [[1, 0]], [[2, 1]]);
    steps.push([[5, 0], [0, 4]], [[1, 0]], [[0, 0]]);
  };
  const sectionB = () => {
    steps.push([[5, 0], [0, 3]], [[1, 0]], [[0, 2]]);
    steps.push([[5, 0], [0, 0]], [[1, 0]], [[0, 7]]);
    steps.push([[4, 0], [0, 5]], [[1, 0]], [[0, 3]]);
    steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 3]]);
    steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]]);
    steps.push([[5, 0], [0, 3]], [[1, 0]], [[0, 5]]);
    steps.push([[4, 3], [0, 7]], [[2, 0]], [[0, 5]]);
    steps.push([[4, 2], [0, 3]], [[2, 2]], [[0, 2]]);
    steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]]);
    steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 4]]);
  };
  sectionA();
  sectionB();
  sectionA();
  steps.push([[5, 0], [3, 2], [2, 1], [1, 0], [0, 4]], [], []);
  return buildFromSteps('Lágrima (Francisco Tárrega)', 18, steps);
}

/* ---------- 4. Adelita — Francisco Tárrega (Mazurca completa A · B · A) ---------- */
function buildAdelita(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · Mi menor (Mazurca nostálgica en 3/4)
  const partA = () => {
    steps.push([[5, 0], [0, 12]], [[0, 11]], [[0, 12]]);
    steps.push([[5, 0], [0, 7]], [[1, 0]], [[0, 8]]);
    steps.push([[4, 0], [0, 5]], [[1, 5]], [[0, 7]]);
    steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 3]]);
    steps.push([[5, 0], [0, 7]], [[0, 5]], [[0, 3]]);
    steps.push([[4, 0], [0, 5]], [[0, 3]], [[0, 2]]);
    steps.push([[4, 2], [0, 2]], [[2, 2]], [[1, 0]]);
    steps.push([[5, 0], [2, 0], [1, 0], [0, 0]], [[1, 0]], [[0, 0]]);
  };
  // Parte B · Mi mayor (Dulce y luminosa)
  const partB = () => {
    steps.push([[5, 0], [0, 4]], [[0, 5]], [[0, 4]]);
    steps.push([[4, 0], [0, 9]], [[1, 5]], [[0, 7]]);
    steps.push([[4, 2], [0, 7]], [[2, 4]], [[0, 5]]);
    steps.push([[5, 0], [0, 4]], [[2, 1]], [[1, 0]]);
    steps.push([[5, 4], [0, 7]], [[0, 9]], [[0, 7]]);
    steps.push([[4, 0], [0, 5]], [[1, 2]], [[0, 4]]);
    steps.push([[4, 2], [0, 2]], [[2, 2]], [[0, 4]]);
    steps.push([[5, 0], [2, 1], [1, 0], [0, 0]], [], []);
  };
  partA();
  partA();
  partB();
  partB();
  partA();
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 12]], [], []);
  return buildFromSteps('Adelita (Francisco Tárrega)', 18, steps);
}

/* ---------- 5. Asturias (Leyenda) — Isaac Albéniz ---------- */
function buildAsturias(): StoredScore {
  const steps: Pluck[][] = [];
  // Motivo icónico: bajo melódico en 5ª/4ª cuerda alternado con pedal Si (2ª cuerda al aire)
  const motif = (bassSeq: Pluck[]) => {
    for (const b of bassSeq) {
      steps.push([b], [[1, 0]], [[1, 0]]);
    }
  };
  // Sección A · Tema principal en Mi menor
  motif([[4, 7], [3, 9], [3, 10], [3, 9], [3, 7], [4, 10], [4, 9], [4, 7]]);
  motif([[4, 7], [3, 9], [3, 10], [3, 12], [3, 10], [3, 9], [3, 7], [4, 10]]);
  motif([[4, 9], [3, 7], [3, 9], [3, 10], [3, 9], [3, 7], [4, 10], [4, 9]]);
  // Crescendo dramático con acordes rasgueados Em - C - B7 - Em
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [[1, 0]], [[0, 0]]);
  steps.push([[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [[1, 1]], [[0, 0]]);
  steps.push([[4, 2], [3, 1], [2, 2], [1, 0], [0, 2]], [[1, 0]], [[0, 2]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 7]], [[0, 5]], [[0, 3]]);
  steps.push([[4, 2], [0, 2]], [[0, 3]], [[0, 2]]);
  steps.push([[5, 0], [0, 0]], [[1, 0]], [[2, 0]]);
  // Sección B · Copla andaluza cantabile
  steps.push([[5, 0], [0, 7]], [], [[0, 8]], [[0, 7]], [[0, 5]], [[0, 3]]);
  steps.push([[4, 0], [0, 5]], [], [[0, 7]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[4, 2], [0, 2]], [], [[0, 3]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[5, 0], [0, 0]], [], [[2, 0]], [[1, 0]], [[0, 7]], []);
  // Reprise rápido + acorde final Mi menor
  motif([[4, 7], [3, 9], [3, 10], [3, 9], [3, 7], [4, 10], [4, 9], [4, 7]]);
  steps.push([[4, 2], [3, 1], [2, 2], [1, 0], [0, 2]], [], []);
  steps.push([[5, 0], [4, 2], [3, 2], [2, 0], [1, 0], [0, 0]], [], []);
  return buildFromSteps('Asturias · Leyenda (Isaac Albéniz)', 18, steps);
}

/* ---------- 6. Claro de Luna (Op. 27 n.º 2) — Beethoven (Completo) ---------- */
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
  // Preludio nocturno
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
  // Entrada de la melodía cantabile
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [undefined, undefined, undefined, [0, 7]]);
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [[0, 7], undefined, undefined, [0, 7]]);
  barTriplets([4, 3], [2, 0], [1, 1], [0, 0], [[0, 8], undefined, [0, 7], undefined]);
  barTriplets([4, 2], [2, 2], [1, 0], [0, 2], [[0, 5], undefined, [0, 3], [0, 2]]);
  // Desarrollo hacia Sol mayor y Si menor
  barTriplets([5, 3], [2, 0], [1, 0], [0, 3], [[0, 7], undefined, undefined, [0, 7]]);
  barTriplets([3, 0], [2, 2], [1, 3], [0, 2], [[0, 10], undefined, [0, 9], [0, 7]]);
  barTriplets([5, 3], [2, 0], [1, 0], [0, 3], [[0, 7], undefined, [0, 5], undefined]);
  barTriplets([4, 2], [2, 4], [1, 3], [0, 2], [[0, 5], undefined, [0, 3], [0, 2]]);
  // Tensión dramática sobre pedal de Si7 y retorno solemne
  barTriplets([4, 2], [3, 1], [2, 2], [1, 0], [[0, 2], undefined, [0, 5], [0, 3]]);
  barTriplets([4, 2], [3, 1], [2, 2], [1, 0], [[0, 2], undefined, [0, 0], undefined]);
  barTriplets([5, 0], [2, 0], [1, 0], [0, 0], [[0, 7], undefined, [0, 5], [0, 3]]);
  barTriplets([4, 2], [2, 2], [1, 0], [0, 2], [[0, 2], undefined, [0, 3], [0, 2]]);
  barTriplets([5, 0], [3, 2], [2, 0], [1, 0], [[0, 0], undefined, undefined, undefined]);
  steps.push([[5, 0], [4, 2], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], [], [], [], [], [], [], [], [], []);
  return buildFromSteps('Claro de Luna (Moonlight Sonata)', 12, steps);
}

/* ---------- 7. Para Elisa (Für Elise) — L. v. Beethoven (Completa A · B · A · C · A) ---------- */
function buildParaElisa(): StoredScore {
  const steps: Pluck[][] = [];
  // Motivo principal en La menor
  const motifA = () => {
    steps.push([[0, 12]], [[0, 11]], [[0, 12]], [[0, 11]], [[0, 12]], [[0, 7]]);
    steps.push([[0, 10]], [[0, 8]], [[4, 0], [0, 5]], [[3, 2]], [[2, 2]], [[1, 1]]);
    steps.push([[2, 2]], [[1, 1]], [[1, 0]], [[5, 0], [0, 0]], [[3, 2]], [[2, 1]]);
    steps.push([[1, 0]], [[0, 4]], [[0, 7]], [[4, 0], [0, 5]], [[3, 2]], [[2, 2]]);
    // 2ª frase conclusiva
    steps.push([[0, 12]], [[0, 11]], [[0, 12]], [[0, 11]], [[0, 12]], [[0, 7]]);
    steps.push([[0, 10]], [[0, 8]], [[4, 0], [0, 5]], [[3, 2]], [[2, 2]], [[1, 1]]);
    steps.push([[2, 2]], [[1, 1]], [[1, 0]], [[5, 0], [0, 0]], [[3, 2]], [[2, 1]]);
    steps.push([[0, 4]], [[0, 8]], [[0, 7]], [[4, 0], [0, 5]], [], []);
  };
  // Sección B · Luminosa en Do mayor / Sol mayor
  const sectionB = () => {
    steps.push([[1, 0]], [[0, 8]], [[0, 10]], [[4, 3], [0, 12]], [[3, 2]], [[2, 0]]);
    steps.push([[0, 3]], [[0, 13]], [[0, 12]], [[5, 3], [0, 10]], [[3, 0]], [[2, 0]]);
    steps.push([[0, 1]], [[0, 12]], [[0, 10]], [[4, 0], [0, 8]], [[3, 2]], [[2, 2]]);
    steps.push([[0, 0]], [[0, 10]], [[0, 8]], [[5, 0], [0, 7]], [[3, 2]], [[2, 1]]);
    steps.push([[5, 0], [0, 0]], [[0, 12]], [[0, 0]], [[0, 12]], [[0, 11]], [[0, 12]]);
  };
  // Sección C · Episodio dramático en Fa mayor / Re menor
  const sectionC = () => {
    steps.push([[5, 1], [0, 5]], [[3, 3]], [[2, 2]], [[0, 5]], [[0, 8]], [[0, 5]]);
    steps.push([[4, 3], [0, 3]], [[3, 2]], [[2, 0]], [[0, 7]], [[0, 5]], [[0, 3]]);
    steps.push([[3, 0], [0, 1]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 3]], [[0, 1]]);
    steps.push([[5, 0], [0, 0]], [[3, 2]], [[2, 1]], [[0, 4]], [[0, 7]], [[0, 11]]);
  };
  motifA();
  sectionB();
  motifA();
  sectionC();
  motifA();
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 5]], [], [], [], [], []);
  return buildFromSteps('Para Elisa · Für Elise (Beethoven)', 18, steps);
}

/* ---------- 8. Canon en Re — Johann Pachelbel (Completo con 4 variaciones) ---------- */
function buildCanonEnRe(): StoredScore {
  const steps: Pluck[][] = [];
  // Var. 1 · Bajo continuo y arpegio sereno
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[2, 2]]);
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[2, 2]]);
  steps.push([[4, 2], [1, 3]], [[2, 4]], [[0, 2]], [[2, 4]]);
  steps.push([[5, 2], [1, 2]], [[2, 2]], [[0, 2]], [[2, 2]]);
  steps.push([[5, 3], [1, 0]], [[2, 0]], [[0, 3]], [[2, 0]]);
  steps.push([[3, 0], [2, 2]], [[1, 3]], [[0, 2]], [[1, 3]]);
  steps.push([[5, 3], [1, 0]], [[2, 0]], [[0, 3]], [[1, 0]]);
  steps.push([[4, 0], [1, 2]], [[2, 2]], [[0, 0]], [[1, 2]]);
  // Var. 2 · Melodía clásica descendente en agudos
  steps.push([[3, 0], [0, 10]], [[2, 2]], [[1, 3]], [[0, 9]]);
  steps.push([[4, 0], [0, 9]], [[2, 2]], [[1, 2]], [[0, 7]]);
  steps.push([[4, 2], [0, 7]], [[2, 4]], [[1, 3]], [[0, 5]]);
  steps.push([[5, 2], [0, 5]], [[2, 2]], [[1, 2]], [[0, 3]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 5]]);
  steps.push([[4, 0], [0, 5]], [[2, 2]], [[1, 2]], [[0, 0]]);
  // Var. 3 · Cascada barroca fluida (corcheas enlazadas)
  steps.push([[3, 0], [0, 2]], [[0, 5]], [[0, 10]], [[0, 9]]);
  steps.push([[4, 0], [0, 7]], [[0, 5]], [[0, 4]], [[0, 5]]);
  steps.push([[4, 2], [0, 2]], [[1, 3]], [[0, 2]], [[0, 5]]);
  steps.push([[5, 2], [0, 5]], [[0, 2]], [[1, 2]], [[0, 2]]);
  steps.push([[5, 3], [0, 3]], [[0, 2]], [[0, 3]], [[0, 7]]);
  steps.push([[3, 0], [0, 5]], [[0, 2]], [[1, 3]], [[0, 2]]);
  steps.push([[5, 3], [0, 3]], [[0, 5]], [[0, 7]], [[0, 10]]);
  steps.push([[4, 0], [0, 9]], [[0, 7]], [[0, 5]], [[0, 4]]);
  // Var. 4 · Reprise luminoso y acorde final en Re mayor
  steps.push([[3, 0], [0, 14]], [[0, 10]], [[0, 14]], [[0, 12]]);
  steps.push([[4, 0], [0, 12]], [[0, 9]], [[0, 12]], [[0, 10]]);
  steps.push([[4, 2], [0, 10]], [[0, 7]], [[0, 10]], [[0, 9]]);
  steps.push([[5, 2], [0, 9]], [[0, 5]], [[0, 9]], [[0, 7]]);
  steps.push([[5, 3], [0, 7]], [[0, 3]], [[0, 7]], [[0, 5]]);
  steps.push([[3, 0], [0, 5]], [[0, 2]], [[0, 5]], [[0, 7]]);
  steps.push([[5, 3], [0, 7]], [[0, 3]], [[0, 5]], [[0, 7]]);
  steps.push([[4, 0], [0, 5]], [[0, 4]], [[0, 2]], [[0, 0]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [], []);
  return buildFromSteps('Canon en Re (Pachelbel)', 16, steps);
}

/* ---------- 9. Bourrée en Mi menor (BWV 996) — J. S. Bach (A + B) ---------- */
function buildBourreeBach(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · Contrapunto clásico en Mi menor
  steps.push([[0, 0]], [[0, 2]]);
  steps.push([[5, 0], [0, 3]], [[4, 2], [0, 2]], [[3, 2], [0, 0]], [[3, 1], [1, 3]]);
  steps.push([[5, 3], [0, 0]], [[4, 2], [1, 3]], [[4, 0], [1, 1]], [[5, 3], [1, 0]]);
  steps.push([[4, 3], [1, 1]], [[4, 2], [1, 0]], [[4, 0], [2, 2]], [[5, 3], [2, 0]]);
  steps.push([[5, 2], [2, 2]], [[4, 2], [1, 0]], [[4, 2], [0, 2]], [[4, 2], [0, 0]]);
  steps.push([[5, 0], [0, 3]], [[4, 2], [0, 2]], [[3, 2], [0, 0]], [[3, 1], [0, 2]]);
  steps.push([[5, 3], [0, 3]], [[3, 0], [0, 5]], [[3, 0], [0, 7]], [[3, 0], [0, 5]]);
  steps.push([[4, 0], [0, 3]], [[3, 2], [0, 2]], [[4, 2], [0, 0]], [[4, 2], [1, 3]]);
  steps.push([[5, 3], [0, 3]], [], [[2, 0]], [[1, 0]]);
  // Parte B · Desarrollo barroco y cadencia final en Mi menor
  steps.push([[5, 3], [0, 7]], [[3, 0], [0, 5]], [[3, 0], [0, 3]], [[4, 2], [0, 2]]);
  steps.push([[4, 3], [0, 3]], [[3, 2], [0, 2]], [[3, 0], [0, 0]], [[4, 2], [1, 3]]);
  steps.push([[4, 0], [1, 1]], [[3, 2], [1, 3]], [[3, 2], [0, 0]], [[3, 0], [0, 2]]);
  steps.push([[5, 3], [0, 3]], [[4, 2], [0, 2]], [[4, 0], [0, 0]], [[5, 2], [1, 3]]);
  steps.push([[5, 0], [0, 0]], [[4, 2], [1, 3]], [[4, 3], [0, 0]], [[4, 0], [0, 2]]);
  steps.push([[4, 2], [0, 3]], [[3, 1], [0, 2]], [[4, 2], [0, 0]], [[4, 2], [1, 4]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], []);
  return buildFromSteps('Bourrée en Mi menor · BWV 996 (J. S. Bach)', 16, steps);
}

/* ---------- 10. Preludio en Re menor (BWV 999) — J. S. Bach ---------- */
function buildPreludioBach999(): StoredScore {
  const steps: Pluck[][] = [];
  const barArp = (bass: Pluck, low: Pluck, mid: Pluck, high: Pluck) => {
    steps.push([bass], [low], [mid], [high], [mid], [low]);
  };
  barArp([3, 0], [2, 2], [1, 3], [0, 1]); // Dm
  barArp([3, 0], [2, 2], [1, 3], [0, 1]);
  barArp([3, 0], [2, 3], [1, 3], [0, 3]); // Gm/D
  barArp([3, 0], [2, 3], [1, 3], [0, 3]);
  barArp([3, 0], [2, 2], [1, 2], [0, 0]); // A7/D
  barArp([3, 0], [2, 2], [1, 2], [0, 3]);
  barArp([3, 0], [2, 2], [1, 3], [0, 5]); // Dm alto
  barArp([4, 3], [2, 0], [1, 1], [0, 3]); // C
  barArp([5, 1], [2, 2], [1, 1], [0, 5]); // F
  barArp([4, 1], [2, 3], [1, 3], [0, 1]); // Bb
  barArp([4, 0], [2, 0], [1, 2], [0, 3]); // A7
  barArp([3, 0], [2, 2], [1, 3], [0, 1]); // Dm
  barArp([5, 3], [3, 0], [2, 3], [0, 3]); // Gm
  barArp([4, 0], [3, 2], [2, 2], [1, 2]); // A7
  barArp([4, 0], [3, 2], [2, 0], [0, 0]); // A7 resolución
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [], [], [], []); // D Picardía final
  return buildFromSteps('Preludio en Re menor · BWV 999 (J. S. Bach)', 18, steps);
}

/* ---------- 11. Minueto en Sol mayor (BWV Anh. 114) — Bach / Petzold ---------- */
function buildMinuetoSol(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · Sol mayor (3/4, 2 pulsos por tiempo = 6 por compás)
  steps.push([[5, 3], [1, 3]], [], [[2, 0]], [[2, 2]], [[1, 0]], [[1, 1]]);
  steps.push([[4, 2], [1, 3]], [], [[2, 0]], [], [[2, 0]], []);
  steps.push([[4, 3], [0, 0]], [], [[1, 1]], [[1, 3]], [[0, 0]], [[0, 2]]);
  steps.push([[5, 3], [0, 3]], [], [[2, 0]], [], [[2, 0]], []);
  steps.push([[4, 3], [1, 1]], [], [[1, 3]], [[1, 1]], [[1, 0]], [[2, 2]]);
  steps.push([[5, 3], [1, 0]], [], [[1, 1]], [[1, 0]], [[2, 2]], [[2, 0]]);
  steps.push([[3, 0], [2, 2]], [], [[2, 0]], [[2, 2]], [[1, 0]], [[2, 0]]);
  steps.push([[3, 0], [2, 2]], [], [], [], [], []);
  // Parte B · Clímax agudo y retorno
  steps.push([[5, 3], [0, 7]], [], [[0, 3]], [[0, 5]], [[0, 7]], [[0, 5]]);
  steps.push([[3, 0], [0, 3]], [], [[0, 2]], [[0, 3]], [[0, 5]], [[0, 2]]);
  steps.push([[5, 0], [0, 3]], [], [[0, 2]], [[0, 0]], [[1, 3]], [[0, 0]]);
  steps.push([[4, 0], [1, 2]], [], [[1, 0]], [[1, 2]], [[1, 3]], [[1, 0]]);
  steps.push([[4, 3], [0, 0]], [], [[1, 3]], [[1, 1]], [[1, 0]], [[2, 2]]);
  steps.push([[5, 3], [1, 0]], [], [[2, 0]], [[1, 3]], [[2, 2]], [[0, 2]]);
  steps.push([[5, 3], [2, 0], [1, 0], [0, 3]], [], [], [], [], []);
  return buildFromSteps('Minueto en Sol mayor · BWV Anh. 114 (Bach)', 18, steps);
}

/* ---------- 12. Gymnopédie n.º 1 — Erik Satie (Completa) ---------- */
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
  // Tema A · 1ª frase
  waltzBar([5, 3], [[2, 0], [1, 0]], [0, 2], [0, 5]);
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 3], [0, 2]);
  waltzBar([5, 3], [[2, 0], [1, 0]], [1, 2], [1, 0]);
  waltzBar([3, 0], [[2, 2]], [1, 2], [1, 3]);
  waltzBar([5, 3], [[3, 0], [2, 2]], [2, 2]);
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 2]);
  waltzBar([5, 0], [[3, 2], [2, 0], [1, 0]], [0, 3], [0, 2]);
  waltzBar([4, 0], [[3, 2], [2, 0], [1, 2]], [0, 0], [1, 2]);
  // Episodio modal (Fa#m -> Bm -> Em -> A7 -> Dm)
  waltzBar([5, 2], [[3, 4], [2, 2], [1, 2]], [0, 2]);
  waltzBar([4, 2], [[3, 4], [2, 4], [1, 3]], [0, 2], [0, 5]);
  waltzBar([5, 0], [[3, 2], [2, 0], [1, 0]], [0, 3], [0, 0]);
  waltzBar([4, 0], [[3, 2], [2, 0], [1, 2]], [0, 0], [1, 3]);
  waltzBar([3, 0], [[2, 2], [1, 3], [0, 1]], [0, 5], [0, 3]);
  waltzBar([5, 1], [[3, 3], [2, 2], [1, 1]], [0, 1], [0, 0]);
  waltzBar([4, 0], [[3, 2], [2, 0], [1, 2]], [1, 3], [1, 2]);
  // Reprise A' y resolución final en Re mayor
  waltzBar([5, 3], gmaj7);
  waltzBar([3, 0], dmaj7);
  waltzBar([5, 3], [[2, 0], [1, 0]], [0, 2], [0, 5]);
  waltzBar([3, 0], [[2, 2], [1, 2]], [0, 3], [0, 2]);
  waltzBar([5, 3], [[2, 0], [1, 0]], [1, 2], [1, 0]);
  waltzBar([3, 0], [[2, 2]], [1, 2], [1, 3]);
  waltzBar([5, 0], [[3, 2], [2, 0], [1, 0]], [0, 3], [0, 2]);
  waltzBar([4, 0], [[3, 2], [2, 0], [1, 2]], [0, 0], [1, 2]);
  waltzBar([3, 0], [[2, 2], [1, 3], [0, 2]]);
  return buildFromSteps('Gymnopédie n.º 1 (Erik Satie)', 18, steps);
}

/* ---------- 13. Greensleeves — Completa (Verso + Estribillo + Variación) ---------- */
function buildGreensleeves(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · Verso tradicional en La menor
  steps.push([[2, 2]], [], [], [[4, 0], [1, 1]], [], [[1, 3]]);
  steps.push([[4, 0], [0, 0]], [], [[0, 1]], [[0, 0]], [], [[1, 3]]);
  steps.push([[5, 3], [1, 0]], [], [], [[2, 0]], [[2, 2]], [[1, 0]]);
  steps.push([[4, 0], [1, 1]], [], [], [[2, 2]], [], [[2, 2]]);
  steps.push([[5, 0], [2, 2]], [], [[2, 1]], [[2, 2]], [], [[1, 0]]);
  steps.push([[5, 0], [2, 1]], [], [], [[3, 2]], [], [[2, 2]]);
  // 2ª mitad del verso con cierre auténtico
  steps.push([[4, 0], [1, 1]], [], [], [[1, 3]], [], [[0, 0]]);
  steps.push([[4, 0], [0, 0]], [], [[0, 1]], [[0, 0]], [], [[1, 3]]);
  steps.push([[5, 3], [1, 0]], [], [], [[2, 0]], [[2, 2]], [[1, 0]]);
  steps.push([[4, 0], [1, 1]], [], [[1, 0]], [[2, 2]], [], [[2, 1]]);
  steps.push([[5, 0], [2, 1]], [], [[3, 4]], [[2, 1]], [], [[2, 2]]);
  steps.push([[4, 0], [2, 2], [1, 1]], [], [], [], [], []);
  // Parte B · Estribillo («Greensleeves was all my joy»)
  steps.push([[4, 3], [0, 3]], [], [], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[5, 3], [1, 3]], [], [], [[1, 0]], [[2, 0]], [[2, 2]]);
  steps.push([[4, 0], [1, 1]], [], [], [[2, 2]], [], [[2, 2]]);
  steps.push([[5, 0], [2, 2]], [], [[2, 1]], [[2, 2]], [], [[1, 0]]);
  steps.push([[5, 0], [2, 1]], [], [], [[3, 2]], [], []);
  steps.push([[4, 3], [0, 3]], [], [], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[5, 3], [1, 3]], [], [], [[1, 0]], [[2, 0]], [[2, 2]]);
  steps.push([[4, 0], [1, 1]], [], [[1, 0]], [[2, 2]], [], [[2, 1]]);
  steps.push([[5, 0], [2, 1]], [], [[3, 4]], [[2, 1]], [], [[2, 2]]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Greensleeves (Balada Renacentista)', 18, steps);
}

/* ---------- 14. Estudio en Si menor (Op. 35 n.º 22) — Fernando Sor ---------- */
function buildEstudioSorBm(): StoredScore {
  const steps: Pluck[][] = [];
  const waltzArp = (bass: Pluck, low: Pluck, mel: Pluck, inner: Pluck) => {
    steps.push([bass], [low], [mel], [inner], [low], [inner]);
  };
  // Sección A · Si menor expresivo
  waltzArp([4, 2], [2, 4], [1, 3], [3, 4]);
  waltzArp([4, 2], [2, 4], [0, 2], [1, 3]);
  waltzArp([5, 0], [2, 0], [0, 3], [1, 0]);
  waltzArp([5, 2], [2, 3], [0, 2], [1, 2]);
  waltzArp([4, 2], [2, 4], [1, 3], [3, 4]);
  waltzArp([3, 0], [2, 2], [0, 5], [1, 3]);
  waltzArp([5, 3], [2, 0], [0, 3], [1, 0]);
  waltzArp([5, 2], [2, 3], [0, 2], [1, 2]);
  // Sección B · Modulación a Re mayor y regreso
  waltzArp([3, 0], [2, 2], [0, 2], [1, 3]);
  waltzArp([4, 0], [2, 2], [0, 0], [1, 2]);
  waltzArp([3, 0], [2, 2], [0, 5], [1, 3]);
  waltzArp([5, 3], [2, 0], [0, 3], [1, 0]);
  waltzArp([5, 0], [2, 0], [0, 0], [1, 0]);
  waltzArp([5, 2], [2, 3], [0, 2], [1, 2]);
  waltzArp([4, 2], [2, 4], [1, 3], [3, 4]);
  steps.push([[4, 2], [3, 4], [2, 4], [1, 3], [0, 2]], [], [], [], [], []);
  return buildFromSteps('Estudio en Si menor · Op. 35 n.º 22 (F. Sor)', 18, steps);
}

/* ============================================================================
 * GRUPO 2 · BALADAS, CINE Y MELODÍAS LATINAS / INOLVIDABLES (10 obras completas)
 * ============================================================================ */

/* ---------- 15. Interstellar (First Step · Completa) ---------- */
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
  // I. Motivo inicial en el espacio (F - G - Am - Em)
  pushOsc([5, 1], [2, 2], [0, 0], 3);
  pushOsc([5, 3], [1, 0], [0, 0], 3);
  pushOsc([4, 0], [1, 1], [0, 0], 3);
  steps.push([[5, 0], [1, 3]], [[0, 0]], [[1, 1]], [[0, 0]], [[1, 0]], [[0, 0]]);
  // II. Segunda vuelta con armonía interior
  pushOsc([5, 1], [2, 2], [0, 0], 3, [3, 3]);
  pushOsc([5, 3], [1, 0], [0, 0], 3, [3, 0]);
  pushOsc([4, 0], [1, 1], [0, 0], 3, [3, 2]);
  steps.push([[5, 0], [1, 3], [3, 2]], [[0, 0]], [[1, 1]], [[0, 0]], [[1, 0]], [[0, 0]]);
  // III. Expansión emocional (arpegio amplio ascendente)
  pushOsc([5, 1], [0, 5], [0, 12], 3, [2, 2]);
  pushOsc([5, 3], [0, 7], [0, 12], 3, [1, 0]);
  pushOsc([4, 0], [0, 8], [0, 12], 3, [1, 1]);
  steps.push([[5, 0], [0, 10], [2, 0]], [[0, 12]], [[0, 8]], [[0, 12]], [[0, 7]], [[0, 12]]);
  // IV. Clímax celeste a plena resonancia
  pushOsc([5, 1], [0, 5], [0, 12], 3, [3, 3]);
  pushOsc([5, 3], [0, 7], [0, 12], 3, [3, 0]);
  pushOsc([4, 0], [0, 8], [0, 12], 3, [3, 2]);
  steps.push([[5, 0], [0, 10], [3, 2]], [[0, 12]], [[0, 15]], [[0, 12]], [[0, 10]], [[0, 12]]);
  pushOsc([5, 1], [0, 13], [0, 12], 3, [3, 3]);
  pushOsc([5, 3], [0, 15], [0, 12], 3, [3, 0]);
  pushOsc([4, 0], [0, 17], [0, 12], 3, [3, 2]);
  // V. Retorno sereno y Coda final
  pushOsc([5, 1], [2, 2], [0, 0], 3);
  pushOsc([5, 3], [1, 0], [0, 0], 3);
  pushOsc([4, 0], [1, 1], [0, 0], 3);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 0], [0, 5]], [], [], [[4, 0], [2, 2], [1, 1], [0, 0]], [], []);
  return buildFromSteps('Interstellar (First Step)', 18, steps);
}

/* ---------- 16. Nothing Else Matters (Completa: Intro, Verso, Coro y Outro) ---------- */
function buildNothingElseMatters(): StoredScore {
  const steps: Pluck[][] = [];
  const openEm = () => steps.push([[5, 0]], [[2, 0]], [[1, 0]], [[0, 0]], [[1, 0]], [[2, 0]]);
  // I. Intro icónica de cuerdas al aire
  openEm();
  openEm();
  openEm();
  openEm();
  // II. Melodía de la introducción en 7º y 8º traste
  steps.push([[5, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[1, 0]], [[2, 0]]);
  steps.push([[5, 0], [0, 7]], [[0, 8]], [[0, 7]], [[1, 0]], [[2, 0]], [[0, 0]]);
  steps.push([[5, 0], [0, 7]], [[2, 0]], [[1, 0]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 3]], [[2, 2]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[1, 0]], [[2, 0]]);
  // III. Verso completo («So close, no matter how far…») Em - D - C - Em
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]], [[0, 2]], [[1, 3]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 0]], [[1, 0]], [[2, 0]]);
  steps.push([[5, 0], [0, 3]], [[2, 0]], [[1, 0]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[4, 3], [0, 0]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 3]], [[1, 1]]);
  // IV. Pre-coro y Estribillo («Trust I seek and I find in you…») G - B7 - Em - C - A - D
  steps.push([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[1, 0]], [[0, 3]], [[1, 0]]);
  steps.push([[4, 2], [0, 2]], [[3, 1]], [[2, 2]], [[1, 0]], [[0, 2]], [[2, 2]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 7]], [[0, 5]], [[0, 3]]);
  steps.push([[4, 3], [0, 3]], [[2, 0]], [[1, 1]], [[0, 0]], [[1, 1]], [[2, 0]]);
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[1, 2]], [[0, 0]], [[1, 2]], [[2, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 3]], [[0, 2]], [[0, 0]]);
  // V. Outro acústico
  openEm();
  steps.push([[5, 0], [0, 7]], [[0, 5]], [[0, 3]], [[0, 2]], [[0, 0]], [[1, 0]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Nothing Else Matters', 18, steps);
}

/* ---------- 17. Balada para Adeline (Completa en Sol mayor) ---------- */
function buildBaladaParaAdeline(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Intro romántica arpegiada
  steps.push([[5, 3], [1, 0]], [[3, 0]], [[2, 0]], [[1, 3]], [[2, 0]], [[3, 0]]);
  steps.push([[5, 2], [1, 3]], [[3, 0]], [[2, 2]], [[0, 2]], [[2, 2]], [[3, 0]]);
  steps.push([[5, 0], [0, 0]], [[3, 2]], [[2, 0]], [[1, 0]], [[2, 0]], [[3, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 3]], [[2, 2]]);
  // II. Tema principal cantabile (1ª exposición)
  steps.push([[5, 3], [1, 3]], [[2, 0]], [[0, 3]], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[4, 2], [1, 3]], [[2, 4]], [[0, 2]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[0, 0]], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[4, 3], [1, 1]], [[2, 0]], [[1, 3]], [[0, 0]], [[1, 3]], [[1, 1]]);
  // III. Clímax luminoso ascendente
  steps.push([[4, 0], [0, 0]], [[2, 2]], [[0, 5]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[0, 3]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[1, 0]], [[0, 7]], [[0, 5]], [[0, 3]]);
  steps.push([[4, 3], [0, 3]], [[2, 0]], [[0, 5]], [[0, 3]], [[0, 2]], [[0, 0]]);
  // IV. Puente romántico de octavas altas
  steps.push([[5, 3], [0, 10]], [[2, 0]], [[0, 7]], [[0, 10]], [[0, 12]], [[0, 10]]);
  steps.push([[4, 0], [0, 8]], [[2, 2]], [[0, 5]], [[0, 8]], [[0, 7]], [[0, 5]]);
  steps.push([[3, 0], [0, 5]], [[2, 2]], [[0, 7]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[5, 0], [0, 3]], [[2, 0]], [[0, 2]], [[0, 0]], [[1, 3]], [[1, 0]]);
  // V. Reprise dulce y final en Sol mayor
  steps.push([[5, 3], [1, 3]], [[2, 0]], [[0, 3]], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[4, 3], [1, 1]], [[2, 0]], [[0, 0]], [[0, 2]], [[0, 3]], [[0, 0]]);
  steps.push([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[5, 3], [3, 0], [2, 0], [1, 0], [0, 3]], [], [[2, 0]], [[1, 0]], [[0, 7]], []);
  return buildFromSteps('Balada para Adeline', 18, steps);
}

/* ---------- 17b. Mariage d'Amour — Paul de Senneville (Completa en Mi menor · 6/8) ---------- */
function buildMariageDAmour(): StoredScore {
  const steps: Pluck[][] = [];
  // Compás arpegiado romántico (6 corcheas) con bajo + voces interiores + melodía cantabile
  const waltzBar = (
    bass: Pluck,
    inner1: Pluck,
    inner2: Pluck,
    m1?: Pluck,
    m2?: Pluck,
    m3?: Pluck,
    m4?: Pluck,
    m5?: Pluck,
    m6?: Pluck
  ) => {
    steps.push(
      m1 ? [bass, m1] : [bass],
      m2 ? [inner1, m2] : [inner1],
      m3 ? [inner2, m3] : [inner2],
      m4 ? [inner1, m4] : [inner1],
      m5 ? [inner2, m5] : [inner2],
      m6 ? [inner1, m6] : [inner1]
    );
  };

  // I. Introducción arpegiada (3 compases en Mi menor · Stave 0)
  steps.push([[5, 0]], [[4, 2]], [[3, 2]], [[2, 0]], [[1, 0]], [[2, 0]]);
  steps.push([[5, 0]], [[4, 2]], [[3, 2]], [[2, 0]], [[1, 0]], [[0, 0]]);
  steps.push([[5, 0], [0, 0]], [[3, 2]], [[2, 0], [0, 2]], [[1, 0], [0, 3]], [[2, 0], [0, 2]], [[1, 0], [0, 0]]);

  // II. Tema Principal A — Mi menor lírico (12 compases · Staves 1–4)
  // Frase A1: Em - Em - Am - D7
  waltzBar([5, 0], [2, 0], [1, 0], [0, 3], undefined, [0, 7], [0, 5], [0, 7], undefined);
  waltzBar([5, 0], [2, 0], [1, 0], [0, 3], undefined, [0, 7], [0, 5], [0, 7], [0, 8]);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 5], undefined, [0, 8], [0, 7], [0, 8], undefined);
  waltzBar([3, 0], [2, 2], [1, 3], [0, 10], undefined, [0, 8], [0, 7], [0, 5], undefined);

  // Frase A2: G - C - Am - B7
  waltzBar([5, 3], [2, 0], [1, 0], [0, 7], undefined, [0, 5], [0, 3], [0, 5], [0, 7]);
  waltzBar([4, 3], [2, 0], [1, 1], [0, 0], [0, 3], [0, 5], [0, 7], [0, 5], [0, 3]);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 2], undefined, [0, 5], [0, 3], [0, 2], [0, 0]);
  waltzBar([4, 2], [3, 1], [2, 2], [0, 2], undefined, [1, 4], [0, 2], [0, 5], [0, 7]);

  // Frase A3 (Variación ornamentada): Em - Am - B7 - Em
  waltzBar([5, 0], [2, 0], [1, 0], [0, 7], [0, 8], [0, 7], [0, 5], [0, 3], [0, 2]);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 5], [0, 7], [0, 5], [0, 3], [0, 2], [0, 0]);
  waltzBar([4, 2], [3, 1], [2, 2], [1, 4], undefined, [0, 2], [0, 5], [0, 7], [0, 11]);
  waltzBar([5, 0], [2, 0], [1, 0], [0, 12], undefined, [0, 7], [0, 3], [0, 7], undefined);

  // III. Tema B — Clímax apasionado en octava alta (12 compases · Staves 5–8)
  // Gran secuencia descendente: Em - Am - D7 - G
  waltzBar([5, 0], [2, 0], [1, 0], [0, 12], [0, 12], [0, 10], [0, 8], [0, 7], [0, 5]);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 8], [0, 8], [0, 7], [0, 5], [0, 3], [0, 2]);
  waltzBar([3, 0], [2, 2], [1, 3], [0, 10], [0, 10], [0, 8], [0, 7], [0, 5], [0, 3]);
  waltzBar([5, 3], [2, 0], [1, 0], [0, 7], [0, 7], [0, 5], [0, 3], [0, 2], [0, 0]);

  // Expansión emotiva: C - Am - B7 - Em
  waltzBar([4, 3], [2, 0], [1, 1], [0, 12], undefined, [0, 10], [0, 8], [0, 7], [0, 5]);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 8], undefined, [0, 7], [0, 5], [0, 3], [0, 2]);
  waltzBar([4, 2], [3, 1], [2, 2], [0, 11], undefined, [0, 8], [0, 7], [0, 5], [0, 2]);
  waltzBar([5, 0], [2, 0], [1, 0], [0, 12], undefined, [0, 7], [0, 3], [0, 7], [0, 12]);

  // Cúspide brillante hasta traste 15: Em - Am - B7 - Em
  waltzBar([5, 0], [2, 0], [1, 0], [0, 15], undefined, [0, 14], [0, 12], [0, 10], [0, 12]);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 12], undefined, [0, 10], [0, 8], [0, 7], [0, 8]);
  waltzBar([4, 2], [3, 1], [2, 2], [0, 11], undefined, [0, 12], [0, 14], [0, 11], [0, 7]);
  waltzBar([5, 0], [2, 0], [1, 0], [0, 12], undefined, [0, 10], [0, 7], [0, 3], [0, 0]);

  // IV. Interludio luminoso en Sol mayor (6 compases · Staves 9–10)
  waltzBar([5, 3], [2, 0], [1, 0], [0, 3], undefined, [0, 7], [0, 10], [0, 7], [0, 3]);
  waltzBar([4, 3], [2, 0], [1, 1], [0, 8], undefined, [0, 7], [0, 5], [0, 3], [0, 5]);
  waltzBar([3, 0], [2, 2], [1, 3], [0, 7], undefined, [0, 5], [0, 3], [0, 2], [0, 5]);
  waltzBar([5, 3], [2, 0], [1, 0], [0, 3], undefined, [0, 7], [0, 5], [0, 3], [0, 2]);
  waltzBar([5, 0], [2, 0], [1, 0], [0, 0], undefined, [0, 3], [0, 7], [0, 5], [0, 3]);
  waltzBar([4, 2], [3, 1], [2, 2], [0, 2], undefined, [1, 4], [0, 2], [0, 5], [0, 7]);

  // V. Reprise expresivo y Coda celeste en Mi menor (9 compases · Staves 11–13)
  waltzBar([5, 0], [2, 0], [1, 0], [0, 3], undefined, [0, 7], [0, 5], [0, 7], undefined);
  waltzBar([4, 0], [2, 2], [1, 1], [0, 5], undefined, [0, 8], [0, 7], [0, 8], undefined);
  waltzBar([3, 0], [2, 2], [1, 3], [0, 10], undefined, [0, 8], [0, 7], [0, 5], undefined);
  waltzBar([5, 3], [2, 0], [1, 0], [0, 7], undefined, [0, 5], [0, 3], [0, 5], [0, 7]);
  waltzBar([4, 3], [2, 0], [1, 1], [0, 8], undefined, [0, 7], [0, 5], [0, 3], [0, 2]);
  waltzBar([4, 2], [3, 1], [2, 2], [0, 2], undefined, [1, 4], [0, 2], [0, 5], [0, 7]);
  // Coda arpegiada de cierre
  steps.push([[5, 0], [0, 7]], [[3, 2]], [[2, 0]], [[1, 0]], [[0, 3]], [[0, 0]]);
  steps.push([[5, 0]], [[4, 2]], [[3, 2]], [[2, 0]], [[1, 0]], [[0, 12]]);
  steps.push([[5, 0], [4, 2], [3, 2], [2, 0], [1, 0], [0, 12]], [], [], [[5, 0], [2, 0], [1, 0], [0, 0]], [], []);

  return buildFromSteps("Mariage d'Amour (Paul de Senneville)", 18, steps);
}

/* ---------- 18. Ave María — Franz Schubert (Completa en Sol mayor) ---------- */
function buildAveMaria(): StoredScore {
  const steps: Pluck[][] = [];
  const harpBar = (bass: Pluck, inner1: Pluck, inner2: Pluck, mel1?: Pluck, mel2?: Pluck) => {
    steps.push(
      mel1 ? [bass, mel1] : [bass],
      [inner1],
      [inner2],
      mel2 ? [inner1, mel2] : [inner1],
      [inner2],
      [inner1]
    );
  };
  // Intro arpegiada estilo arpa
  harpBar([5, 3], [2, 0], [1, 0]);
  harpBar([5, 3], [2, 0], [1, 0]);
  // Frase A · «Ave María…»
  harpBar([5, 3], [2, 0], [1, 0], [0, 3], [0, 2]);
  harpBar([5, 2], [2, 2], [1, 3], [0, 3], [0, 5]);
  harpBar([5, 3], [2, 0], [1, 0], [0, 3], [0, 0]);
  harpBar([4, 3], [2, 0], [1, 1], [0, 0], [1, 3]);
  harpBar([3, 0], [2, 2], [1, 3], [0, 2], [0, 0]);
  harpBar([5, 3], [2, 0], [1, 0], [1, 3], [1, 0]);
  // Frase B · Clímax devoto
  harpBar([4, 0], [2, 2], [1, 1], [0, 5], [0, 7]);
  harpBar([3, 0], [2, 2], [1, 3], [0, 5], [0, 3]);
  harpBar([5, 0], [2, 0], [1, 0], [0, 7], [0, 5]);
  harpBar([4, 3], [2, 0], [1, 1], [0, 3], [0, 2]);
  harpBar([3, 0], [2, 2], [1, 3], [0, 5], [0, 2]);
  harpBar([5, 3], [2, 0], [1, 0], [0, 3], [0, 7]);
  // Reprise final sereno
  harpBar([4, 3], [2, 0], [1, 1], [0, 3], [0, 0]);
  harpBar([3, 0], [2, 2], [1, 3], [0, 2], [1, 3]);
  steps.push([[5, 3], [3, 0], [2, 0], [1, 0], [0, 3]], [], [], [], [], []);
  return buildFromSteps('Ave María (Franz Schubert)', 18, steps);
}

/* ---------- 19. Nocturno Op. 9 n.º 2 — Frédéric Chopin (Arr. guitarra en Sol) ---------- */
function buildNocturnoChopin(): StoredScore {
  const steps: Pluck[][] = [];
  const nocturneBar = (bass: Pluck, chord: Pluck[], m1: Pluck, m2: Pluck, m3?: Pluck) => {
    steps.push([bass, m1], chord, m3 ? [m2] : chord, [bass, m2], chord, m3 ? [m3] : chord);
  };
  nocturneBar([5, 3], [[2, 0], [1, 0]], [0, 3], [0, 7], [0, 5]);
  nocturneBar([4, 2], [[2, 4], [1, 3]], [0, 5], [0, 3], [0, 2]);
  nocturneBar([4, 3], [[2, 0], [1, 1]], [0, 3], [0, 5], [0, 3]);
  nocturneBar([3, 0], [[2, 2], [1, 3]], [0, 2], [0, 0], [1, 3]);
  nocturneBar([5, 3], [[2, 0], [1, 0]], [0, 3], [0, 10], [0, 8]);
  nocturneBar([5, 0], [[2, 0], [1, 0]], [0, 7], [0, 5], [0, 3]);
  nocturneBar([4, 0], [[2, 2], [1, 1]], [0, 5], [0, 3], [0, 2]);
  nocturneBar([3, 0], [[2, 2], [1, 3]], [0, 2], [0, 5], [0, 3]);
  // Sección expresiva adornada
  nocturneBar([5, 3], [[2, 0], [1, 0]], [0, 7], [0, 10], [0, 12]);
  nocturneBar([4, 3], [[2, 0], [1, 1]], [0, 12], [0, 10], [0, 8]);
  nocturneBar([3, 0], [[2, 2], [1, 3]], [0, 7], [0, 5], [0, 3]);
  nocturneBar([5, 3], [[2, 0], [1, 0]], [0, 3], [0, 2], [0, 3]);
  steps.push([[5, 3], [3, 0], [2, 0], [1, 0], [0, 7]], [], [], [[5, 3], [2, 0], [1, 0], [0, 3]], [], []);
  return buildFromSteps('Nocturno Op. 9 n.º 2 (Chopin)', 18, steps);
}

/* ---------- 20. Aleluya (Hallelujah) — Versión Fingerstyle Completa en Sol mayor (6/8) ---------- */
function buildHallelujah(): StoredScore {
  const steps: Pluck[][] = [];
  // Compás de 6/8 con melodía vocal cantada sobre arpegio estilo arpa
  const bar6 = (
    p1: Pluck[],
    p2: Pluck[],
    p3: Pluck[],
    p4: Pluck[],
    p5: Pluck[],
    p6: Pluck[]
  ) => {
    steps.push(p1, p2, p3, p4, p5, p6);
  };

  // === INTRO · Arpegio sereno en Sol mayor y Mi menor (4 compases de 6/8) ===
  bar6([[5, 3], [1, 0]], [[3, 0]], [[2, 0]], [[1, 3]], [[2, 0]], [[3, 0]]);
  bar6([[5, 0], [1, 0]], [[3, 2]], [[2, 0]], [[0, 0]], [[2, 0]], [[3, 2]]);
  bar6([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[1, 3]], [[1, 0]], [[2, 0]]);
  bar6([[5, 0], [0, 0]], [[3, 2]], [[2, 0]], [[1, 0]], [[1, 0]], [[1, 3]]);

  // === VERSO 1 · «I heard there was a secret chord…» (8 compases) ===
  // G: D4 - D4 - D4 | D4 - E4 - E4
  bar6([[5, 3], [1, 3]], [[2, 0], [1, 3]], [[3, 0], [1, 3]], [[2, 0], [1, 3]], [[1, 0], [0, 0]], [[2, 0], [0, 0]]);
  // Em: E4 sostenida -> pickup D4 - D4
  bar6([[5, 0], [0, 0]], [[3, 2]], [[2, 0]], [[1, 0]], [[2, 0], [1, 3]], [[3, 2], [1, 3]]);
  // G: D4 - D4 - D4 | D4 - E4 - E4
  bar6([[5, 3], [1, 3]], [[2, 0], [1, 3]], [[3, 0], [1, 3]], [[2, 0], [1, 3]], [[1, 0], [0, 0]], [[2, 0], [0, 0]]);
  // Em: E4 sostenida -> pickup D4 - E4
  bar6([[5, 0], [0, 0]], [[3, 2]], [[2, 0]], [[1, 0]], [[2, 0], [1, 3]], [[3, 2], [0, 0]]);
  // C: E4 - E4 - E4 | E4 - E4 - D4
  bar6([[4, 3], [0, 0]], [[3, 2], [0, 0]], [[2, 0], [0, 0]], [[1, 1], [0, 0]], [[2, 0], [0, 0]], [[3, 2], [1, 3]]);
  // D: D4 - C4 - D4 | C4 - B3 - A3
  bar6([[3, 0], [1, 3]], [[2, 2], [1, 1]], [[1, 3]], [[2, 2], [1, 1]], [[1, 0]], [[2, 2]]);
  // G: B3 resonante con respuesta dulce
  bar6([[5, 3], [1, 0]], [[3, 0]], [[2, 0]], [[1, 3]], [[1, 0]], [[2, 0]]);
  // D: sus4 -> D con pickup B3 - D4
  bar6([[3, 0], [0, 3]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 0]], [[1, 3]]);

  // === SUBIDA ARMÓNICA · «The fourth, the fifth, the minor fall, the major lift…» (8 compases) ===
  // G: D4 - D4 - D4 | D4 - E4 - F#4
  bar6([[5, 3], [1, 3]], [[2, 0], [1, 3]], [[3, 0], [1, 3]], [[2, 0], [1, 3]], [[0, 0]], [[0, 2]]);
  // C -> D: G4 - G4 - G4 | A4 - A4 - A4
  bar6([[4, 3], [0, 3]], [[2, 0], [0, 3]], [[1, 1], [0, 3]], [[3, 0], [0, 5]], [[2, 2], [0, 5]], [[1, 3], [0, 5]]);
  // Em: G4 - G4 - G4 | G4 - A4 - B4
  bar6([[5, 0], [0, 3]], [[3, 2], [0, 3]], [[2, 0], [0, 3]], [[1, 0], [0, 3]], [[0, 5]], [[0, 7]]);
  // C: B4 - B4 - B4 | B4 - B4 - A4
  bar6([[4, 3], [0, 7]], [[3, 2], [0, 7]], [[2, 0], [0, 7]], [[1, 1], [0, 7]], [[2, 0], [0, 7]], [[0, 5]]);
  // D: A4 - G4 - F#4 | A4 - G4 - F#4
  bar6([[3, 0], [0, 5]], [[2, 2], [0, 3]], [[1, 3], [0, 2]], [[3, 0], [0, 5]], [[2, 2], [0, 3]], [[1, 3], [0, 2]]);
  // B7: F#4 - G4 - A4 | B4 - A4 - F#4 (clímax expresivo de dominante secundaria)
  bar6([[4, 2], [0, 2]], [[3, 1], [0, 3]], [[2, 2], [0, 5]], [[4, 2], [0, 7]], [[3, 1], [0, 5]], [[2, 2], [0, 2]]);
  // Em: G4 sostenida -> descenso tierno a E4
  bar6([[5, 0], [0, 3]], [[3, 2]], [[2, 0]], [[1, 0], [0, 0]], [[2, 0]], [[3, 2]]);
  // Em (preparación al Estribillo): pickup D4 - E4
  bar6([[5, 0], [0, 0]], [[3, 2]], [[2, 0]], [[1, 0]], [[1, 3]], [[0, 0]]);

  // === ESTRIBILLO 1 · «Aleluya» (6 compases) ===
  // C: G4 - A4 - G4 - E4 («Ha-lle-lu-jah»)
  bar6([[4, 3], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 3]], [[1, 1], [0, 0]], [[2, 0]], [[3, 2], [0, 0]]);
  // Em: G4 - A4 - G4 - E4 («Ha-lle-lu-jah»)
  bar6([[5, 0], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 3]], [[1, 0], [0, 0]], [[2, 0]], [[3, 2], [0, 0]]);
  // C: G4 - A4 - G4 - E4 («Ha-lle-lu-jah»)
  bar6([[4, 3], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 3]], [[1, 1], [0, 0]], [[2, 0]], [[3, 2], [1, 3]]);
  // G: D4 - B3 - A3 - G3 («Ha-lle-lu-u-»)
  bar6([[5, 3], [1, 3]], [[3, 0]], [[2, 0], [1, 0]], [[5, 3], [2, 2]], [[3, 0], [2, 0]], [[2, 0]]);
  // D: A3 - B3 - A3 - F#3 («-jah…»)
  bar6([[3, 0], [2, 2]], [[1, 0]], [[2, 2]], [[3, 0], [0, 2]], [[2, 2]], [[1, 3]]);
  // G: reposo cálido con puente arpegiado hacia el Verso 2
  bar6([[5, 3], [2, 0], [0, 3]], [[3, 0]], [[2, 0]], [[1, 0]], [[0, 3]], [[0, 7]]);

  // === VERSO 2 · Elevado y Luminoso en Registro Cantabile (8 compases) ===
  // G: B4 - B4 - B4 | B4 - C5 - B4 -> G4
  bar6([[5, 3], [0, 7]], [[3, 0], [0, 7]], [[2, 0], [0, 7]], [[1, 0], [0, 7]], [[0, 8]], [[0, 7]]);
  // Em: G4 - E4 -> pickup G4 - B4
  bar6([[5, 0], [0, 3]], [[3, 2]], [[2, 0], [0, 0]], [[1, 0]], [[0, 3]], [[0, 7]]);
  // G: D5 - D5 - D5 | D5 - E5 - D5
  bar6([[5, 3], [0, 10]], [[3, 0], [0, 10]], [[2, 0], [0, 10]], [[1, 0], [0, 10]], [[0, 12]], [[0, 10]]);
  // Em: B4 sostenida -> pickup A4 - B4
  bar6([[5, 0], [0, 7]], [[3, 2]], [[2, 0]], [[1, 0]], [[0, 5]], [[0, 7]]);
  // C: C5 - C5 - C5 | C5 - B4 - A4
  bar6([[4, 3], [0, 8]], [[3, 2], [0, 8]], [[2, 0], [0, 8]], [[1, 1], [0, 8]], [[0, 7]], [[0, 5]]);
  // D: A4 - G4 - A4 | G4 - F#4 - D4
  bar6([[3, 0], [0, 5]], [[2, 2], [0, 3]], [[1, 3], [0, 5]], [[2, 2], [0, 3]], [[0, 2]], [[1, 3]]);
  // G -> Em7 -> D7: transición expresiva hacia el clímax
  bar6([[5, 3], [0, 3]], [[3, 0]], [[2, 0]], [[1, 0], [0, 7]], [[0, 5]], [[0, 3]]);
  bar6([[3, 0], [0, 2]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 3]], [[0, 2]]);

  // === CLÍMAX DE CONCIERTO · Subida Emotiva (8 compases) ===
  bar6([[5, 3], [0, 3]], [[3, 0], [0, 3]], [[2, 0], [0, 3]], [[1, 0], [0, 3]], [[0, 5]], [[0, 7]]);
  bar6([[4, 3], [0, 8]], [[2, 0], [0, 8]], [[1, 1], [0, 8]], [[3, 0], [0, 10]], [[2, 2], [0, 10]], [[1, 3], [0, 10]]);
  bar6([[5, 0], [0, 7]], [[3, 2], [0, 7]], [[2, 0], [0, 7]], [[1, 0], [0, 7]], [[0, 10]], [[0, 12]]);
  bar6([[4, 3], [0, 12]], [[3, 2], [0, 12]], [[2, 0], [0, 12]], [[1, 1], [0, 12]], [[0, 12]], [[0, 10]]);
  bar6([[3, 0], [0, 10]], [[2, 2], [0, 8]], [[1, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 2], [0, 8]], [[1, 3], [0, 7]]);
  bar6([[4, 2], [0, 7]], [[3, 1], [0, 8]], [[2, 2], [0, 10]], [[4, 2], [0, 11]], [[3, 1], [0, 10]], [[2, 2], [0, 7]]);
  bar6([[5, 0], [0, 12]], [[3, 2]], [[2, 0], [0, 7]], [[1, 0], [0, 3]], [[2, 0]], [[3, 2]]);
  bar6([[5, 0], [0, 7]], [[3, 2]], [[2, 0]], [[1, 0], [0, 3]], [[0, 5]], [[0, 7]]);

  // === GRAN ESTRIBILLO FINAL Y CODA CELESTE (9 compases) ===
  // C: G4 - A4 - G4 - E4 (con sexta armonizada)
  bar6([[4, 3], [1, 1], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 3]], [[1, 1], [0, 0]], [[2, 0]], [[3, 2], [0, 0]]);
  // Em: G4 - A4 - G4 - E4
  bar6([[5, 0], [1, 0], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 3]], [[1, 0], [0, 0]], [[2, 0]], [[3, 2], [0, 0]]);
  // C: B4 - C5 - B4 - G4 (eco elevado celeste!)
  bar6([[4, 3], [0, 7]], [[3, 2], [0, 8]], [[2, 0], [0, 7]], [[1, 1], [0, 3]], [[2, 0]], [[3, 2], [0, 3]]);
  // G -> D: D4 - B3 - A3 - G3 -> F#4
  bar6([[5, 3], [1, 3]], [[3, 0]], [[2, 0], [1, 0]], [[5, 3], [2, 2]], [[3, 0], [2, 0]], [[2, 0]]);
  bar6([[3, 0], [2, 2]], [[2, 2]], [[1, 3]], [[3, 0], [0, 2]], [[1, 3]], [[2, 2]]);
  // Coda tierna: G - C - G - D - G (cascada luminosa final)
  bar6([[5, 3], [0, 15]], [[3, 0]], [[2, 0]], [[0, 10]], [[0, 7]], [[0, 3]]);
  bar6([[4, 3], [0, 8]], [[3, 2]], [[2, 0]], [[0, 7]], [[0, 5]], [[0, 3]]);
  bar6([[3, 0], [0, 5]], [[2, 2]], [[1, 3]], [[0, 2]], [[1, 3]], [[2, 2]]);
  steps.push([[5, 3], [3, 0], [2, 0], [1, 0], [0, 3]], [], [], [[5, 3], [2, 0], [1, 0], [0, 7]], [], []);
  return buildFromSteps('Aleluya · Hallelujah (Versión Fingerstyle Completa)', 18, steps);
}

/* ---------- 20b. Twinkling Lights (Reimagined) — Auni (Re mayor · Arreglo Mágico Completo · 6/8) ---------- */
function buildTwinklingLightsReimagined(): StoredScore {
  const steps: Pluck[][] = [];
  const bar6 = (
    p1: Pluck[],
    p2: Pluck[],
    p3: Pluck[],
    p4: Pluck[],
    p5: Pluck[],
    p6: Pluck[]
  ) => {
    steps.push(p1, p2, p3, p4, p5, p6);
  };

  // === INTRO · Destellos de luces invernales (Campanella en Re mayor · 4 compases) ===
  bar6([[3, 0], [0, 10]], [[2, 2]], [[1, 3]], [[0, 5]], [[1, 3]], [[0, 2]]);
  bar6([[5, 3], [0, 10]], [[3, 0]], [[2, 0]], [[0, 7]], [[1, 3]], [[0, 5]]);
  bar6([[4, 2], [0, 10]], [[3, 4]], [[2, 4]], [[0, 9]], [[0, 7]], [[0, 5]]);
  bar6([[4, 0], [0, 5]], [[3, 2]], [[2, 2]], [[0, 0]], [[1, 2]], [[0, 2]]);

  // === TEMA A · Melodía nostálgica y mágica en Re mayor (8 compases: D - G - Bm - A) ===
  // D: F#4 - A4 - D5 | C#5 - B4 - A4
  bar6([[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]], [[3, 0], [0, 9]], [[2, 2], [0, 7]], [[1, 3], [0, 5]]);
  // G: G4 - B4 - D5 | C#5 - B4 - A4
  bar6([[5, 3], [0, 3]], [[3, 0], [0, 7]], [[2, 0], [0, 10]], [[5, 3], [0, 9]], [[3, 0], [0, 7]], [[2, 0], [0, 5]]);
  // Bm: F#4 - G4 - A4 | B4 - A4 - F#4
  bar6([[4, 2], [0, 2]], [[3, 4], [0, 3]], [[2, 4], [0, 5]], [[4, 2], [0, 7]], [[3, 4], [0, 5]], [[2, 4], [0, 2]]);
  // A: E4 - F#4 - A4 | G4 - F#4 - E4
  bar6([[4, 0], [0, 0]], [[3, 2], [0, 2]], [[2, 2], [0, 5]], [[4, 0], [0, 3]], [[3, 2], [0, 2]], [[2, 2], [0, 0]]);
  // D: D4 - F#4 - A4 | D5 - E5 - F#5 (vuelo brillante)
  bar6([[3, 0], [1, 3]], [[2, 2], [0, 2]], [[1, 3], [0, 5]], [[3, 0], [0, 10]], [[2, 2], [0, 12]], [[1, 3], [0, 14]]);
  // G: E5 - D5 - B4 | A4 - G4 - B4
  bar6([[5, 3], [0, 12]], [[3, 0], [0, 10]], [[2, 0], [0, 7]], [[5, 3], [0, 5]], [[3, 0], [0, 3]], [[2, 0], [0, 7]]);
  // Em7 -> A7: G4 - A4 - B4 | A4 - G4 - E4
  bar6([[5, 0], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 7]], [[4, 0], [0, 5]], [[3, 2], [0, 3]], [[2, 2], [0, 0]]);
  // D: F#4 - A4 - D5 -> reposo cristalino
  bar6([[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]], [[2, 2]], [[1, 3]], [[0, 5]]);

  // === INTERLUDIO CENTELLEANTE · Cascada de luces (8 compases: G - A - D - F#m - G - A) ===
  // Gmaj7: B4 - D5 - F#5 | D5 - B4 - A4
  bar6([[5, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 0], [0, 14]], [[3, 0], [0, 10]], [[2, 0], [0, 7]], [[1, 0], [0, 5]]);
  // A: C#5 - E5 - A5? No, C#5 - E5 - G5 -> E5 - C#5 - A4
  bar6([[4, 0], [0, 9]], [[3, 2], [0, 12]], [[2, 2], [0, 15]], [[3, 2], [0, 12]], [[2, 2], [0, 9]], [[1, 2], [0, 5]]);
  // D/F#: F#5 - E5 - D5 | A4 - D5 - F#5
  bar6([[5, 2], [0, 14]], [[3, 0], [0, 12]], [[2, 2], [0, 10]], [[3, 0], [0, 5]], [[1, 3], [0, 10]], [[2, 2], [0, 14]]);
  // Bm7: D5 - C#5 - B4 | A4 - F#4 - D4
  bar6([[4, 2], [0, 10]], [[3, 4], [0, 9]], [[2, 4], [0, 7]], [[3, 4], [0, 5]], [[2, 4], [0, 2]], [[1, 3]]);
  // G: G4 - B4 - D5 | G5 - F#5 - D5
  bar6([[5, 3], [0, 3]], [[3, 0], [0, 7]], [[2, 0], [0, 10]], [[5, 3], [0, 15]], [[3, 0], [0, 14]], [[2, 0], [0, 10]]);
  // A: E5 - D5 - C#5 | B4 - C#5 - E5
  bar6([[4, 0], [0, 12]], [[3, 2], [0, 10]], [[2, 2], [0, 9]], [[4, 0], [0, 7]], [[3, 2], [0, 9]], [[2, 2], [0, 12]]);
  // Bm -> G: D5 - B4 - F#4 | G4 - B4 - D5
  bar6([[4, 2], [0, 10]], [[3, 4], [0, 7]], [[2, 4], [0, 2]], [[5, 3], [0, 3]], [[3, 0], [0, 7]], [[2, 0], [0, 10]]);
  // Asus4 -> A: E5 - D5 - C#5 | A4 - E4 - A4
  bar6([[4, 0], [0, 12]], [[3, 2], [0, 10]], [[2, 2], [0, 9]], [[4, 0], [0, 5]], [[3, 2], [0, 0]], [[2, 2], [0, 5]]);

  // === CLÍMAX «REIMAGINED» · Reprise con Armonías Ricas en Agudos (8 compases) ===
  // Dmaj7: F#5 - E5 - D5 | C#5 - D5 - A4
  bar6([[3, 0], [0, 14]], [[2, 2], [0, 12]], [[1, 3], [0, 10]], [[3, 0], [0, 9]], [[2, 2], [0, 10]], [[1, 3], [0, 5]]);
  // Gmaj7: B4 - D5 - G5 | F#5 - E5 - D5
  bar6([[5, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 0], [0, 15]], [[5, 3], [0, 14]], [[3, 0], [0, 12]], [[2, 0], [0, 10]]);
  // Bm7: D5 - E5 - F#5 | A5 - F#5 - D5 (punto más luminoso!)
  bar6([[4, 2], [0, 10]], [[3, 4], [0, 12]], [[2, 4], [0, 14]], [[4, 2], [0, 17]], [[3, 4], [0, 14]], [[2, 4], [0, 10]]);
  // A: E5 - C#5 - A4 | B4 - C#5 - A4
  bar6([[4, 0], [0, 12]], [[3, 2], [0, 9]], [[2, 2], [0, 5]], [[4, 0], [0, 7]], [[3, 2], [0, 9]], [[2, 2], [0, 5]]);
  // G: G4 - B4 - D5 | E5 - D5 - B4
  bar6([[5, 3], [0, 3]], [[3, 0], [0, 7]], [[2, 0], [0, 10]], [[5, 3], [0, 12]], [[3, 0], [0, 10]], [[2, 0], [0, 7]]);
  // D/F#: A4 - F#4 - D4 | F#4 - A4 - D5
  bar6([[5, 2], [0, 5]], [[3, 0], [0, 2]], [[1, 3]], [[5, 2], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]]);
  // Em7 -> A7sus4: G4 - B4 - A4 | G4 - F#4 - E4
  bar6([[5, 0], [0, 3]], [[3, 2], [0, 7]], [[2, 0], [0, 5]], [[4, 0], [0, 3]], [[3, 2], [0, 2]], [[2, 2], [0, 0]]);
  // D: F#4 - A4 - D5 -> E5 - D5 - A4
  bar6([[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]], [[3, 0], [0, 12]], [[2, 2], [0, 10]], [[1, 3], [0, 5]]);

  // === CODA · Caja de música invernal desvaneciéndose (5 compases) ===
  bar6([[5, 3], [0, 10]], [[3, 0]], [[2, 0]], [[0, 7]], [[1, 3]], [[0, 5]]);
  bar6([[4, 0], [0, 9]], [[3, 2]], [[2, 2]], [[0, 5]], [[1, 2]], [[0, 0]]);
  bar6([[3, 0], [0, 14]], [[2, 2]], [[1, 3]], [[0, 10]], [[0, 5]], [[0, 2]]);
  bar6([[3, 0], [0, 10]], [[2, 2]], [[1, 3]], [[0, 5]], [[2, 2]], [[0, 2]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [], [[3, 0], [2, 2], [1, 3], [0, 10]], [], []);
  return buildFromSteps('Twinkling Lights (Reimagined) · Auni', 18, steps);
}

/* ---------- 21. Vals Venezolano n.º 2 — Antonio Lauro (A · B · A) ---------- */
function buildValsVenezolano(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · Vals criollo sincopado en La menor
  const partA = () => {
    steps.push([[4, 0], [0, 5]], [[2, 2]], [[0, 8]], [[1, 5]], [[0, 7]], [[0, 5]]);
    steps.push([[3, 0], [0, 5]], [[2, 2]], [[0, 10]], [[1, 6]], [[0, 8]], [[0, 5]]);
    steps.push([[5, 0], [0, 4]], [[2, 1]], [[0, 7]], [[1, 0]], [[0, 5]], [[0, 4]]);
    steps.push([[4, 0], [0, 5]], [[2, 2]], [[1, 1]], [[0, 0]], [[1, 3]], [[1, 1]]);
    steps.push([[5, 1], [0, 1]], [[2, 2]], [[0, 5]], [[1, 1]], [[0, 3]], [[0, 1]]);
    steps.push([[5, 0], [0, 0]], [[2, 1]], [[0, 4]], [[1, 0]], [[0, 5]], [[0, 7]]);
    steps.push([[4, 0], [0, 5]], [[3, 2]], [[2, 2]], [[1, 1]], [[0, 0]], []);
  };
  // Parte B · Aire luminoso en La mayor
  const partB = () => {
    steps.push([[4, 0], [0, 9]], [[2, 6]], [[0, 12]], [[1, 5]], [[0, 10]], [[0, 9]]);
    steps.push([[3, 0], [0, 10]], [[2, 7]], [[0, 14]], [[1, 7]], [[0, 12]], [[0, 10]]);
    steps.push([[5, 0], [0, 7]], [[2, 4]], [[0, 11]], [[1, 5]], [[0, 9]], [[0, 7]]);
    steps.push([[4, 0], [0, 5]], [[2, 2]], [[1, 2]], [[0, 4]], [[0, 5]], [[0, 9]]);
    steps.push([[3, 0], [0, 7]], [[2, 2]], [[1, 3]], [[0, 5]], [[0, 4]], [[0, 2]]);
    steps.push([[5, 0], [0, 4]], [[2, 1]], [[1, 0]], [[0, 2]], [[0, 0]], [[1, 2]]);
  };
  partA();
  partB();
  partA();
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 5]], [], [], [], [], []);
  return buildFromSteps('Vals Venezolano n.º 2 (Antonio Lauro)', 18, steps);
}

/* ---------- 22. Malagueña (Fantasía Andaluza completa) ---------- */
function buildMalaguena(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Llamada flamenca: pulgar melódico + cuerda Mi aguda al aire
  const thumbAlt = (seq: Pluck[]) => {
    for (const p of seq) steps.push([p], [[0, 0]]);
  };
  thumbAlt([[5, 0], [4, 2], [3, 2], [2, 1], [3, 2], [4, 2]]);
  thumbAlt([[5, 0], [4, 2], [3, 2], [2, 1], [2, 2], [2, 1]]);
  thumbAlt([[5, 1], [4, 3], [3, 3], [2, 2], [3, 3], [4, 3]]);
  thumbAlt([[5, 0], [4, 2], [3, 2], [2, 1], [3, 2], [4, 2]]);
  // II. Cadencia andaluza (Am - G - F - E)
  steps.push([[4, 0], [2, 2], [1, 1], [0, 0]], [[0, 0]], [[1, 1]], [[0, 0]], [[2, 2]], [[0, 0]]);
  steps.push([[5, 3], [2, 0], [1, 0], [0, 3]], [[0, 3]], [[1, 0]], [[0, 3]], [[2, 0]], [[0, 3]]);
  steps.push([[5, 1], [2, 2], [1, 1], [0, 1]], [[0, 1]], [[1, 1]], [[0, 1]], [[2, 2]], [[0, 1]]);
  steps.push([[5, 0], [2, 1], [1, 0], [0, 0]], [[0, 0]], [[0, 1]], [[0, 0]], [[1, 3]], [[1, 1]]);
  // III. Picado andaluz brillante en modo frigio
  steps.push([[5, 0], [0, 0]], [[0, 1]], [[0, 4]], [[0, 5]], [[0, 4]], [[0, 1]]);
  steps.push([[5, 1], [0, 5]], [[0, 7]], [[0, 8]], [[0, 7]], [[0, 5]], [[0, 4]]);
  steps.push([[5, 3], [0, 7]], [[0, 8]], [[0, 10]], [[0, 8]], [[0, 7]], [[0, 5]]);
  steps.push([[5, 0], [0, 4]], [[0, 5]], [[0, 4]], [[0, 1]], [[0, 0]], [[1, 3]]);
  // IV. Reprise rápido y remate flamenco en Mi mayor
  thumbAlt([[5, 0], [4, 2], [3, 2], [2, 1], [2, 2], [2, 1]]);
  thumbAlt([[5, 1], [4, 3], [3, 3], [2, 2], [3, 3], [2, 1]]);
  steps.push([[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 0]], [[0, 1]], [[0, 4]], [[0, 5]], [[0, 4]], [[0, 0]]);
  steps.push([[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Malagueña (Fantasía Andaluza)', 18, steps);
}

/* ---------- 23. La Llorona (Arreglo clásico en La menor · Vals) ---------- */
function buildLaLlorona(): StoredScore {
  const steps: Pluck[][] = [];
  // Intro de cadencia andaluza en vals (Am - G - F - E7)
  steps.push([[4, 0]], [[2, 2], [1, 1]], [[0, 0]]);
  steps.push([[5, 3]], [[2, 0], [1, 0]], [[0, 3]]);
  steps.push([[5, 1]], [[2, 2], [1, 1]], [[0, 1]]);
  steps.push([[5, 0]], [[2, 1], [1, 0]], [[0, 0]]);
  // Verso A · «Todos me dicen el negro, Llorona…»
  steps.push([[4, 0], [0, 5]], [[2, 2]], [[0, 5]]);
  steps.push([[4, 0], [0, 5]], [[0, 7]], [[0, 8]]);
  steps.push([[5, 3], [0, 7]], [[2, 0]], [[0, 5]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[0, 5]]);
  steps.push([[5, 1], [0, 5]], [[2, 2]], [[0, 3]]);
  steps.push([[5, 1], [0, 1]], [[2, 2]], [[0, 3]]);
  steps.push([[5, 0], [0, 4]], [[2, 1]], [[0, 0]]);
  steps.push([[5, 0], [2, 1], [1, 0]], [[0, 0]], [[0, 4]]);
  // Estribillo B · «¡Ay de mí, Llorona!»
  steps.push([[4, 0], [0, 12]], [[2, 2]], [[0, 12]]);
  steps.push([[4, 0], [0, 12]], [[0, 10]], [[0, 8]]);
  steps.push([[5, 3], [0, 10]], [[2, 0]], [[0, 7]]);
  steps.push([[5, 3], [0, 7]], [[0, 8]], [[0, 7]]);
  steps.push([[5, 1], [0, 8]], [[2, 2]], [[0, 5]]);
  steps.push([[5, 1], [0, 5]], [[0, 7]], [[0, 5]]);
  steps.push([[5, 0], [0, 4]], [[2, 1]], [[0, 0]]);
  steps.push([[5, 0], [0, 4]], [[0, 5]], [[0, 4]]);
  // Cierre expresivo en La menor
  steps.push([[4, 0], [0, 5]], [[2, 2]], [[0, 8]]);
  steps.push([[5, 3], [0, 7]], [[2, 0]], [[0, 3]]);
  steps.push([[5, 1], [0, 5]], [[2, 2]], [[0, 1]]);
  steps.push([[5, 0], [0, 4]], [[2, 1]], [[0, 0]]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 5]], [], []);
  return buildFromSteps('La Llorona (Arreglo clásico en La menor)', 18, steps);
}

/* ---------- 24. El Cóndor Pasa (Arreglo andino completo) ---------- */
function buildElCondorPasa(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Introducción andina lenta en Mi menor
  steps.push([[5, 0], [1, 0]], [], [[0, 0]], [[0, 2]], [[0, 3]], [[0, 2]]);
  steps.push([[5, 0], [0, 0]], [], [[2, 0]], [[1, 0]], [[0, 7]], [[0, 5]]);
  steps.push([[5, 3], [0, 3]], [], [[2, 0]], [[1, 0]], [[0, 7]], [[0, 10]]);
  steps.push([[5, 0], [0, 7]], [], [[2, 0]], [[1, 0]], [[0, 7]], []);
  // II. Tema principal («Si pudiera…»)
  steps.push([[5, 0], [0, 7]], [[0, 5]], [[0, 3]], [[0, 7]], [[0, 5]], [[0, 3]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[0, 3]], [[0, 2]], [[0, 0]], [[1, 3]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 0]], [[0, 3]], [[0, 7]]);
  steps.push([[4, 3], [0, 8]], [[2, 0]], [[0, 7]], [[0, 5]], [[0, 3]], [[0, 0]]);
  steps.push([[5, 3], [0, 3]], [[2, 0]], [[0, 7]], [[0, 5]], [[0, 3]], [[0, 2]]);
  steps.push([[5, 0], [0, 0]], [[2, 0]], [[1, 0]], [[0, 0]], [], []);
  // III. Fuga rítmica andina (huayno alegre)
  steps.push([[5, 0], [0, 12]], [[0, 12]], [[0, 10]], [[0, 7]], [[0, 10]], [[0, 7]]);
  steps.push([[5, 3], [0, 7]], [[0, 7]], [[0, 5]], [[0, 3]], [[0, 5]], [[0, 7]]);
  steps.push([[4, 3], [0, 8]], [[0, 8]], [[0, 7]], [[0, 5]], [[0, 7]], [[0, 3]]);
  steps.push([[4, 2], [0, 2]], [[0, 3]], [[0, 5]], [[0, 3]], [[0, 2]], [[0, 0]]);
  steps.push([[5, 0], [0, 7]], [[0, 5]], [[0, 3]], [[0, 2]], [[0, 0]], [[1, 0]]);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], [], [], []);
  return buildFromSteps('El Cóndor Pasa (Arreglo andino)', 18, steps);
}

/* ============================================================================
 * GRUPO 3 · TRÉMOLOS CLÁSICOS DE CONCIERTO (p - a - m - i)
 * 8 obras maestras únicas, completas y con melodía realista (cero repeticiones)
 * ============================================================================ */

/* ---------- 25. Recuerdos de la Alhambra — F. Tárrega (La menor -> La mayor -> Coda · 3/4) ---------- */
function buildRecuerdosAlhambra(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · La menor (18 compases completos en 3/4 · 3 pulsos p-a-m-i por compás)
  pushTremoloSeq(steps, [
    // m.1–2 (Am): tema inmortal E4 sostenido -> F4 - E4 - D4
    [[4, 0], [0, 0]], [[3, 2], [0, 0]], [[2, 2], [0, 0]],
    [[4, 0], [0, 1]], [[3, 2], [0, 0]], [[2, 2], [1, 3]],
    // m.3–4 (Am/G -> G7): C4 cantabile -> D4 - C4 - B3
    [[5, 3], [1, 1]], [[3, 0], [1, 1]], [[2, 0], [1, 1]],
    [[5, 3], [1, 3]], [[3, 0], [1, 1]], [[2, 0], [1, 0]],
    // m.5–6 (C -> G7): ascenso luminoso E4 -> G4 -> F4 -> E4 -> D4
    [[4, 3], [0, 0]], [[3, 2], [0, 0]], [[2, 0], [0, 3]],
    [[5, 3], [0, 1]], [[3, 0], [0, 0]], [[2, 0], [1, 3]],
    // m.7–8 (C -> E7): reposo en C4 y giro expresivo hacia Sol#
    [[4, 3], [1, 1]], [[3, 2], [1, 1]], [[2, 0], [0, 0]],
    [[5, 0], [1, 0]], [[3, 2], [0, 0]], [[2, 1], [0, 4]],
    // m.9–10 (Am -> A7): vuelo lírico A4 -> C5 -> B4 -> A4 -> G4
    [[4, 0], [0, 5]], [[3, 2], [0, 5]], [[2, 2], [0, 8]],
    [[4, 0], [0, 7]], [[3, 2], [0, 5]], [[2, 0], [0, 3]],
    // m.11–12 (Dm): clímax melancólico F4 -> A4 -> D5 -> C5 -> B4
    [[3, 0], [0, 1]], [[2, 2], [0, 5]], [[1, 3], [0, 10]],
    [[3, 0], [0, 10]], [[2, 2], [0, 8]], [[1, 3], [0, 7]],
    // m.13–14 (Am/E -> E7): descenso suspirante A4 -> E4 -> F4 -> E4 -> D4 -> C4
    [[5, 0], [0, 5]], [[3, 2], [0, 0]], [[2, 2], [0, 1]],
    [[5, 0], [0, 0]], [[3, 2], [1, 3]], [[2, 1], [1, 1]],
    // m.15–16 (Dm6 -> E7): cadencia andaluza interior B3 -> D4 -> C4 -> B3 -> G#3
    [[3, 0], [1, 0]], [[2, 2], [1, 3]], [[1, 1], [1, 1]],
    [[5, 0], [1, 0]], [[3, 2], [1, 0]], [[2, 1], [0, 4]],
    // m.17–18 (Am): resolución serena de Parte A en La menor
    [[4, 0], [0, 5]], [[3, 2], [0, 0]], [[2, 2], [1, 1]],
    [[4, 0], [0, 0]], [[3, 2], [0, 0]], [[2, 2], [0, 0]],
  ]);
  // Parte B · La mayor luminoso (16 compases completos en 3/4)
  pushTremoloSeq(steps, [
    // m.19–20 (A): rayo de sol C#5 - C#5 - D5 | E5 - D5 - C#5
    [[4, 0], [0, 9]], [[3, 2], [0, 9]], [[2, 2], [0, 10]],
    [[4, 0], [0, 12]], [[3, 2], [0, 10]], [[2, 2], [0, 9]],
    // m.21–22 (E7): B4 - C#5 - B4 | G#4 - A4 - B4
    [[5, 0], [0, 7]], [[3, 2], [0, 9]], [[2, 1], [0, 7]],
    [[5, 0], [0, 4]], [[3, 2], [0, 5]], [[2, 1], [0, 7]],
    // m.23–24 (A -> F#m): A4 - B4 - C#5 | A4 - G#4 - F#4
    [[4, 0], [0, 5]], [[3, 2], [0, 7]], [[2, 2], [0, 9]],
    [[5, 2], [0, 5]], [[3, 4], [0, 4]], [[2, 2], [0, 2]],
    // m.25–26 (Bm -> E7): D5 - C#5 - B4 | G#4 - B4 - E5
    [[4, 2], [0, 10]], [[3, 4], [0, 9]], [[2, 4], [0, 7]],
    [[5, 0], [0, 4]], [[3, 2], [0, 7]], [[2, 1], [0, 12]],
    // m.27–28 (A -> A7): C#5 - E5 - G5 | F#5 - E5 - D5
    [[4, 0], [0, 9]], [[3, 2], [0, 12]], [[2, 2], [0, 15]],
    [[4, 0], [0, 14]], [[3, 2], [0, 12]], [[2, 0], [0, 10]],
    // m.29–30 (D -> Dm6): F#5 - D5 - A4 | F5 - D5 - A4 (color agridulce característico de Tárrega)
    [[3, 0], [0, 14]], [[2, 2], [0, 10]], [[1, 3], [0, 5]],
    [[3, 0], [0, 13]], [[2, 2], [0, 10]], [[1, 3], [0, 5]],
    // m.31–32 (A/E -> E7): C#5 - B4 - A4 | G#4 - A4 - B4
    [[5, 0], [0, 9]], [[3, 2], [0, 7]], [[2, 2], [0, 5]],
    [[5, 0], [0, 4]], [[3, 2], [0, 5]], [[2, 1], [0, 7]],
    // m.33–34 (A): tema final sereno A4 -> C#5 -> E5 -> C#5 -> A4
    [[4, 0], [0, 5]], [[3, 2], [0, 9]], [[2, 2], [0, 12]],
    [[4, 0], [0, 9]], [[3, 2], [0, 5]], [[2, 2], [0, 5]],
  ]);
  // Coda celeste en La mayor (2 compases + acorde arpegiado final)
  pushTremoloSeq(steps, [
    [[4, 0], [0, 12]], [[3, 2], [0, 9]], [[2, 2], [0, 5]],
    [[4, 0], [0, 5]], [[3, 2], [0, 5]], [[2, 2], [0, 5]],
  ]);
  steps.push(
    [[4, 0], [3, 2], [2, 2], [1, 2], [0, 5]], [], [], [],
    [[4, 0], [1, 2], [0, 5]], [], [], [],
    [[4, 0], [3, 2], [2, 2], [1, 2], [0, 5]], [], [], []
  );
  return buildFromSteps('Recuerdos de la Alhambra (F. Tárrega)', 12, steps);
}

/* ---------- 26. Una Limosna por el Amor de Dios (El Último Trémolo) — A. Barrios (Mi menor -> Mi mayor · 3/4) ---------- */
function buildUltimoTremolo(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Llamada espiritual en Mi menor (ritmo de golpe en la puerta con pedal grave E2 y descenso cromático)
  pushTremoloSeq(steps, [
    // m.1–2 (Em): pedal insistente E2-E2-E2 bajo melodía B4 - B4 - C5 | B4 - A4 - G4
    [[5, 0], [0, 7]], [[5, 0], [0, 7]], [[3, 2], [0, 8]],
    [[5, 0], [0, 7]], [[3, 2], [0, 5]], [[2, 0], [0, 3]],
    // m.3–4 (Em/D# -> Em/D): bajo cromático descendente característico de Barrios
    [[3, 1], [0, 7]], [[3, 1], [0, 7]], [[2, 0], [0, 8]],
    [[3, 0], [0, 7]], [[3, 0], [0, 5]], [[2, 0], [0, 3]],
    // m.5–6 (C -> Am6): suspiro devoto E4 -> G4 -> C5 -> B4 -> A4 -> G4
    [[4, 3], [0, 0]], [[3, 2], [0, 3]], [[2, 0], [0, 8]],
    [[4, 0], [0, 7]], [[3, 2], [0, 5]], [[2, 2], [0, 3]],
    // m.7–8 (B7 -> Em): cadencia doliente F#4 -> G4 -> A4 -> F#4 -> E4
    [[4, 2], [0, 2]], [[3, 1], [0, 3]], [[2, 2], [0, 5]],
    [[4, 2], [0, 2]], [[5, 0], [0, 0]], [[3, 2], [0, 0]],
    // m.9–10 (Em -> E7): segunda frase ascendente hacia registro medio-agudo
    [[5, 0], [0, 7]], [[3, 2], [0, 8]], [[2, 0], [0, 10]],
    [[5, 0], [0, 12]], [[3, 2], [0, 10]], [[2, 1], [0, 8]],
    // m.11–12 (Am -> B7): lamento en La menor C5 -> A4 -> E4 -> F#4 -> G4 -> F#4
    [[4, 0], [0, 8]], [[3, 2], [0, 5]], [[2, 2], [0, 0]],
    [[4, 2], [0, 2]], [[3, 1], [0, 3]], [[2, 2], [0, 2]],
  ]);
  // II. Episodio central en Sol mayor y Do mayor (luz interior)
  pushTremoloSeq(steps, [
    // m.13–14 (G): D5 - C5 - B4 | A4 - B4 - G4
    [[5, 3], [0, 10]], [[3, 0], [0, 8]], [[2, 0], [0, 7]],
    [[5, 3], [0, 5]], [[3, 0], [0, 7]], [[2, 0], [0, 3]],
    // m.15–16 (C -> D7): G4 - A4 - C5 | B4 - A4 - F#4
    [[4, 3], [0, 3]], [[3, 2], [0, 5]], [[2, 0], [0, 8]],
    [[3, 0], [0, 7]], [[2, 2], [0, 5]], [[1, 3], [0, 2]],
    // m.17–18 (G -> B7): G4 - B4 - D5 | C5 - B4 - A4
    [[5, 3], [0, 3]], [[3, 0], [0, 7]], [[2, 0], [0, 10]],
    [[4, 2], [0, 8]], [[3, 1], [0, 7]], [[2, 2], [0, 5]],
    // m.19–20 (Em -> B7): retorno solemne B4 - G4 - E4 | F#4 - D#4 - B3
    [[5, 0], [0, 7]], [[3, 2], [0, 3]], [[2, 0], [0, 0]],
    [[4, 2], [0, 2]], [[3, 1], [1, 4]], [[2, 2], [1, 0]],
  ]);
  // III. Transfiguración en Mi mayor y Coda en paz (8 compases + final)
  pushTremoloSeq(steps, [
    // m.21–22 (E): G#4 - A4 - B4 | C#5 - B4 - G#4
    [[5, 0], [0, 4]], [[3, 2], [0, 5]], [[2, 1], [0, 7]],
    [[5, 0], [0, 9]], [[3, 2], [0, 7]], [[2, 1], [0, 4]],
    // m.23–24 (A -> B7): A4 - C#5 - E5 | D#5 - C#5 - B4
    [[4, 0], [0, 5]], [[3, 2], [0, 9]], [[2, 2], [0, 12]],
    [[4, 2], [0, 11]], [[3, 4], [0, 9]], [[2, 2], [0, 7]],
    // m.25–26 (C#m -> F#m7 -> B7): G#4 - B4 - G#4 | F#4 - A4 - F#4
    [[4, 4], [0, 4]], [[3, 6], [0, 7]], [[2, 6], [0, 4]],
    [[5, 2], [0, 2]], [[3, 2], [0, 5]], [[4, 2], [0, 2]],
    // m.27–28 (E): plegaria final luminosa E4 -> G#4 -> B4 -> E5
    [[5, 0], [0, 0]], [[3, 2], [0, 4]], [[2, 1], [0, 7]],
    [[5, 0], [0, 12]], [[3, 2], [0, 7]], [[2, 1], [0, 4]],
  ]);
  steps.push(
    [[5, 0], [3, 2], [2, 1], [1, 0], [0, 12]], [], [], [],
    [[5, 0], [2, 1], [0, 4]], [], [], [],
    [[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 0]], [], [], []
  );
  return buildFromSteps('Una Limosna por el Amor de Dios (A. Barrios)', 12, steps);
}

/* ---------- 27. Un Sueño en la Floresta — A. Barrios (Sol mayor · Virtuosismo hasta traste 19 · 3/4) ---------- */
function buildSuenoFloresta(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Vals soñador de la floresta en Sol mayor (tonalidad original de Barrios)
  pushTremoloSeq(steps, [
    // m.1–2 (G): apertura lírica B4 - D5 - G5 | F#5 - E5 - D5
    [[5, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 0], [0, 15]],
    [[5, 3], [0, 14]], [[3, 0], [0, 12]], [[2, 0], [0, 10]],
    // m.3–4 (Am7 -> D7): C5 - E5 - D5 | C5 - B4 - A4
    [[4, 0], [0, 8]], [[3, 2], [0, 12]], [[2, 0], [0, 10]],
    [[3, 0], [0, 8]], [[2, 2], [0, 7]], [[1, 3], [0, 5]],
    // m.5–6 (G -> Em): B4 - C5 - D5 | B4 - A4 - G4
    [[5, 3], [0, 7]], [[3, 0], [0, 8]], [[2, 0], [0, 10]],
    [[5, 0], [0, 7]], [[3, 2], [0, 5]], [[2, 0], [0, 3]],
    // m.7–8 (C -> D7): E4 - G4 - C5 | B4 - A4 - F#4
    [[4, 3], [0, 0]], [[3, 2], [0, 3]], [[2, 0], [0, 8]],
    [[3, 0], [0, 7]], [[2, 2], [0, 5]], [[1, 3], [0, 2]],
    // m.9–10 (G): frase florida con giro romántico G4 -> B4 -> D5 -> E5 -> D5 -> B4
    [[5, 3], [0, 3]], [[3, 0], [0, 7]], [[2, 0], [0, 10]],
    [[5, 3], [0, 12]], [[3, 0], [0, 10]], [[2, 0], [0, 7]],
  ]);
  // II. Clímax virtuoso en registro sobreagudo (Do mayor -> Sol mayor · hasta traste 19!)
  pushTremoloSeq(steps, [
    // m.11–12 (C -> Am): ascenso brillante E5 - G5 - A5 | B5 - A5 - G5
    [[4, 3], [0, 12]], [[3, 2], [0, 15]], [[2, 0], [0, 17]],
    [[4, 0], [0, 19]], [[3, 2], [0, 17]], [[2, 2], [0, 15]],
    // m.13–14 (D7 -> G): cascada descendente F#5 - A5 - G5 | F#5 - E5 - D5
    [[3, 0], [0, 14]], [[2, 2], [0, 17]], [[1, 3], [0, 15]],
    [[5, 3], [0, 14]], [[3, 0], [0, 12]], [[2, 0], [0, 10]],
    // m.15–16 (C -> D7): segundo impulso C5 - E5 - G5 | F#5 - D5 - A4
    [[4, 3], [0, 8]], [[3, 2], [0, 12]], [[2, 0], [0, 15]],
    [[3, 0], [0, 14]], [[2, 2], [0, 10]], [[1, 3], [0, 5]],
  ]);
  // III. Sombra poética del bosque en Mi menor y regreso radiante a Sol mayor
  pushTremoloSeq(steps, [
    // m.17–18 (Em -> Am): B4 - G4 - E4 | A4 - C5 - B4
    [[5, 0], [0, 7]], [[3, 2], [0, 3]], [[2, 0], [0, 0]],
    [[4, 0], [0, 5]], [[3, 2], [0, 8]], [[2, 2], [0, 7]],
    // m.19–20 (B7 -> Em): A4 - G4 - F#4 | G4 - B4 - E5
    [[4, 2], [0, 5]], [[3, 1], [0, 3]], [[2, 2], [0, 2]],
    [[5, 0], [0, 3]], [[3, 2], [0, 7]], [[2, 0], [0, 12]],
    // m.21–22 (C -> D7 -> G): regreso a la luz D5 - C5 - B4 | A4 - F#4 - G4
    [[4, 3], [0, 10]], [[3, 2], [0, 8]], [[2, 0], [0, 7]],
    [[3, 0], [0, 5]], [[2, 2], [0, 2]], [[5, 3], [0, 3]],
    // m.23–24 (G): coda brillante B4 -> D5 -> G5 -> D5 -> B4 -> G4
    [[5, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 0], [0, 15]],
    [[5, 3], [0, 10]], [[3, 0], [0, 7]], [[2, 0], [0, 3]],
  ]);
  steps.push(
    [[5, 3], [3, 0], [2, 0], [1, 0], [0, 15]], [], [], [],
    [[5, 3], [2, 0], [0, 7]], [], [], [],
    [[5, 3], [4, 2], [3, 0], [2, 0], [1, 0], [0, 3]], [], [], []
  );
  return buildFromSteps('Un Sueño en la Floresta (A. Barrios)', 12, steps);
}

/* ---------- 28. Campanas del Alba — Eduardo Sainz de la Maza (Si menor -> Re mayor · 3/4) ---------- */
function buildCampanasDelAlba(): StoredScore {
  const steps: Pluck[][] = [];
  // Intro · Tañido cristalino de campanas matutinas (intervalos resonantes en Si menor)
  steps.push(
    [[4, 2], [1, 0], [0, 7]], [], [[0, 14]], [],
    [[4, 2], [0, 10]], [], [[0, 7]], [],
    [[5, 2], [0, 14]], [], [[0, 10]], [],
    [[4, 2], [2, 4], [1, 3], [0, 7]], [], [], [],
    [[5, 0], [0, 12]], [], [[0, 7]], [],
    [[4, 2], [0, 7]], [], [], []
  );
  // I. Trémolo impresionista en Si menor (tonalidad auténtica de Sainz de la Maza)
  pushTremoloSeq(steps, [
    // m.3–4 (Bm): F#5 - D5 - B4 | C#5 - B4 - A4
    [[4, 2], [0, 14]], [[3, 4], [0, 10]], [[2, 4], [0, 7]],
    [[4, 2], [0, 9]], [[3, 4], [0, 7]], [[2, 2], [0, 5]],
    // m.5–6 (Em -> F#7): G4 - B4 - E5 | D5 - C#5 - A#4
    [[5, 0], [0, 3]], [[3, 2], [0, 7]], [[2, 0], [0, 12]],
    [[5, 2], [0, 10]], [[3, 4], [0, 9]], [[2, 3], [0, 6]],
    // m.7–8 (Bm -> G): B4 - C#5 - D5 | B4 - A4 - G4
    [[4, 2], [0, 7]], [[3, 4], [0, 9]], [[2, 4], [0, 10]],
    [[5, 3], [0, 7]], [[3, 0], [0, 5]], [[2, 0], [0, 3]],
    // m.9–10 (Em6 -> F#7 -> Bm): E4 - G4 - B4 | A#4 - F#4 - B4
    [[5, 0], [0, 0]], [[3, 2], [0, 3]], [[2, 0], [0, 7]],
    [[5, 2], [0, 6]], [[3, 4], [0, 2]], [[4, 2], [0, 7]],
  ]);
  // II. Amanecer en Re mayor y Sol mayor (campanas radiantes)
  pushTremoloSeq(steps, [
    // m.11–12 (D): F#4 - A4 - D5 | E5 - D5 - A4
    [[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]],
    [[3, 0], [0, 12]], [[2, 2], [0, 10]], [[1, 3], [0, 5]],
    // m.13–14 (G -> A7): B4 - D5 - G5 | F#5 - E5 - C#5
    [[5, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 0], [0, 15]],
    [[4, 0], [0, 14]], [[3, 2], [0, 12]], [[2, 2], [0, 9]],
    // m.15–16 (D -> F#7): D5 - C#5 - B4 | A#4 - C#5 - F#5
    [[3, 0], [0, 10]], [[2, 2], [0, 9]], [[1, 3], [0, 7]],
    [[5, 2], [0, 6]], [[3, 4], [0, 9]], [[2, 3], [0, 14]],
  ]);
  // III. Retorno a Si menor y campanas lejanas finales
  pushTremoloSeq(steps, [
    // m.17–18 (Bm -> Em): F#5 - D5 - B4 | G4 - B4 - G4
    [[4, 2], [0, 14]], [[3, 4], [0, 10]], [[2, 4], [0, 7]],
    [[5, 0], [0, 3]], [[3, 2], [0, 7]], [[2, 0], [0, 3]],
    // m.19–20 (F#7 -> Bm): F#4 - A#4 - C#5 | D5 - B4 - F#4
    [[5, 2], [0, 2]], [[3, 4], [0, 6]], [[2, 3], [0, 9]],
    [[4, 2], [0, 10]], [[3, 4], [0, 7]], [[2, 4], [0, 2]],
  ]);
  // Eco final de campanas desvaneciéndose
  steps.push(
    [[4, 2], [0, 7]], [], [[0, 14]], [],
    [[4, 2], [0, 10]], [], [[0, 7]], [],
    [[4, 2], [3, 4], [2, 4], [1, 3], [0, 7]], [], [], []
  );
  return buildFromSteps('Campanas del Alba (E. Sainz de la Maza)', 12, steps);
}

/* ---------- 29. Nocturne Op. 19 («Rêverie») — Giulio Regondi (Mi mayor -> Do# menor · 4/4) ---------- */
function buildReverieRegondi(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Tema bel canto romántico en Mi mayor (4/4 · 4 pulsos p-a-m-i por compás · estilo Chopin/Liszt)
  pushTremoloSeq(steps, [
    // m.1 (E): G#4 - A4 - B4 - G#4 sobre bajo arpegiado E2 - B2 - E3 - G#3
    [[5, 0], [0, 4]], [[4, 2], [0, 5]], [[3, 2], [0, 7]], [[2, 1], [0, 4]],
    // m.2 (B7/E): F#4 - G#4 - A4 - F#4
    [[5, 0], [0, 2]], [[4, 2], [0, 4]], [[3, 1], [0, 5]], [[2, 2], [0, 2]],
    // m.3 (E -> G#7): G#4 - B4 - E5 - D#5
    [[5, 0], [0, 4]], [[3, 2], [0, 7]], [[2, 1], [0, 12]], [[5, 4], [0, 11]],
    // m.4 (C#m -> B7): C#5 - B4 - A4 - F#4
    [[4, 4], [0, 9]], [[3, 6], [0, 7]], [[4, 2], [0, 5]], [[3, 4], [0, 2]],
    // m.5 (A -> E/G#): A4 - C#5 - E5 - C#5
    [[4, 0], [0, 5]], [[3, 2], [0, 9]], [[2, 2], [0, 12]], [[5, 4], [0, 9]],
    // m.6 (F#m7 -> B7): B4 - A4 - G#4 - F#4
    [[5, 2], [0, 7]], [[3, 2], [0, 5]], [[4, 2], [0, 4]], [[3, 1], [0, 2]],
    // m.7 (E): canto dulce E4 - G#4 - B4 - G#4
    [[5, 0], [0, 0]], [[4, 2], [0, 4]], [[3, 2], [0, 7]], [[2, 1], [0, 4]],
  ]);
  // II. Episodio apasionado en Do# menor (tormenta romántica)
  pushTremoloSeq(steps, [
    // m.8 (C#m): G#4 - C#5 - E5 - D#5
    [[4, 4], [0, 4]], [[3, 6], [0, 9]], [[2, 6], [0, 12]], [[3, 6], [0, 11]],
    // m.9 (G#7): C#5 - B#4(C5) - G#4 - D#5
    [[5, 4], [0, 9]], [[3, 6], [0, 8]], [[2, 5], [0, 4]], [[3, 6], [0, 11]],
    // m.10 (C#m -> A): E5 - F#5 - G#5 - E5
    [[4, 4], [0, 12]], [[3, 6], [0, 14]], [[2, 6], [0, 16]], [[4, 0], [0, 12]],
    // m.11 (F#m -> B7): D#5 - C#5 - B4 - A4
    [[5, 2], [0, 11]], [[3, 4], [0, 9]], [[4, 2], [0, 7]], [[3, 4], [0, 5]],
    // m.12 (E -> B7): G#4 - B4 - D#5 - B4
    [[5, 0], [0, 4]], [[3, 2], [0, 7]], [[4, 2], [0, 11]], [[3, 4], [0, 7]],
  ]);
  // III. Reprise poético en Mi mayor y Coda luminosa
  pushTremoloSeq(steps, [
    // m.13 (E): G#4 - A4 - B4 - E5
    [[5, 0], [0, 4]], [[4, 2], [0, 5]], [[3, 2], [0, 7]], [[2, 1], [0, 12]],
    // m.14 (A -> B7): C#5 - A4 - B4 - G#4
    [[4, 0], [0, 9]], [[3, 2], [0, 5]], [[4, 2], [0, 7]], [[3, 4], [0, 4]],
    // m.15 (E): F#4 - G#4 - B4 - E5 -> reposo en G#4
    [[5, 0], [0, 2]], [[3, 2], [0, 4]], [[2, 1], [0, 7]], [[5, 0], [0, 12]],
  ]);
  steps.push(
    [[5, 0], [3, 2], [2, 1], [1, 0], [0, 12]], [], [], [],
    [[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 4]], [], [], [],
    [[5, 0], [3, 2], [2, 1], [1, 0], [0, 0]], [], [], [],
    [], [], [], []
  );
  return buildFromSteps('Nocturne Op. 19 «Rêverie» (G. Regondi)', 16, steps);
}

/* ---------- 30. Vals de Concierto en Trémolo — Napoléon Coste (Re mayor -> Si menor · 3/4) ---------- */
function buildValsTremoloCoste(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Vals elegante en Re mayor (3/4 con bajo danzante D3 - A3 - F#3)
  pushTremoloSeq(steps, [
    // m.1–2 (D): F#4 - A4 - D5 | C#5 - B4 - A4
    [[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]],
    [[3, 0], [0, 9]], [[2, 2], [0, 7]], [[1, 3], [0, 5]],
    // m.3–4 (A7 -> D): G4 - B4 - A4 | G4 - F#4 - E4
    [[4, 0], [0, 3]], [[3, 2], [0, 7]], [[2, 0], [0, 5]],
    [[4, 0], [0, 3]], [[3, 2], [0, 2]], [[2, 2], [0, 0]],
    // m.5–6 (D -> G): F#4 - A4 - D5 | G5 - F#5 - E5
    [[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]],
    [[5, 3], [0, 15]], [[3, 0], [0, 14]], [[2, 0], [0, 12]],
    // m.7–8 (A7 -> D): D5 - C#5 - B4 | A4 - G4 - F#4
    [[4, 0], [0, 10]], [[3, 2], [0, 9]], [[2, 0], [0, 7]],
    [[3, 0], [0, 5]], [[2, 2], [0, 3]], [[1, 3], [0, 2]],
  ]);
  // II. Trío expresivo en Si menor (contraste lírico de salón romántico)
  pushTremoloSeq(steps, [
    // m.9–10 (Bm): B4 - D5 - F#5 | E5 - D5 - C#5
    [[4, 2], [0, 7]], [[3, 4], [0, 10]], [[2, 4], [0, 14]],
    [[4, 2], [0, 12]], [[3, 4], [0, 10]], [[2, 4], [0, 9]],
    // m.11–12 (Em -> F#7): B4 - G4 - E4 | F#4 - A#4 - C#5
    [[5, 0], [0, 7]], [[3, 2], [0, 3]], [[2, 0], [0, 0]],
    [[5, 2], [0, 2]], [[3, 4], [0, 6]], [[2, 3], [0, 9]],
    // m.13–14 (Bm -> G -> A7): D5 - C#5 - B4 | A4 - G4 - E4
    [[4, 2], [0, 10]], [[3, 4], [0, 9]], [[5, 3], [0, 7]],
    [[4, 0], [0, 5]], [[3, 2], [0, 3]], [[2, 0], [0, 0]],
  ]);
  // III. Reprise brillante en Re mayor y Coda festiva
  pushTremoloSeq(steps, [
    // m.15–16 (D): F#4 - A4 - D5 | E5 - F#5 - D5
    [[3, 0], [0, 2]], [[2, 2], [0, 5]], [[1, 3], [0, 10]],
    [[3, 0], [0, 12]], [[2, 2], [0, 14]], [[1, 3], [0, 10]],
    // m.17–18 (G -> A7): B4 - D5 - B4 | A4 - C#5 - E5
    [[5, 3], [0, 7]], [[3, 0], [0, 10]], [[2, 0], [0, 7]],
    [[4, 0], [0, 5]], [[3, 2], [0, 9]], [[2, 0], [0, 12]],
    // m.19–20 (D): final luminoso D5 -> A4 -> F#4 -> D5
    [[3, 0], [0, 10]], [[2, 2], [0, 5]], [[1, 3], [0, 2]],
    [[3, 0], [0, 10]], [[2, 2], [0, 10]], [[1, 3], [0, 10]],
  ]);
  steps.push(
    [[3, 0], [2, 2], [1, 3], [0, 10]], [], [], [],
    [[3, 0], [2, 2], [1, 3], [0, 2]], [], [], [],
    [[3, 0], [2, 2], [1, 3], [0, 2]], [], [], []
  );
  return buildFromSteps('Vals de Concierto en Trémolo (N. Coste)', 12, steps);
}

/* ---------- 31. Fantasía Andaluza (Trémolo Frigio Español · Mi frigio · 3/4) ---------- */
function buildFantasiaAndaluzaTremolo(): StoredScore {
  const steps: Pluck[][] = [];
  // Llamada española con acordes rasgueados frigios (Am -> G -> F -> E)
  steps.push(
    [[4, 0], [3, 2], [2, 2], [1, 1], [0, 0]], [], [[0, 5]], [[0, 3]],
    [[5, 3], [3, 0], [2, 0], [1, 0], [0, 3]], [], [[0, 1]], [[0, 0]],
    [[5, 1], [3, 3], [2, 2], [1, 1], [0, 1]], [], [[0, 0]], [[1, 3]],
    [[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 0]], [], [], [],
    [[5, 0], [2, 1], [0, 4]], [], [[0, 1]], [],
    [[5, 0], [3, 2], [2, 1], [0, 0]], [], [], []
  );
  // I. Cadencia Andaluza en Trémolo (Am -> G -> F -> E · melodía jonda frigia)
  pushTremoloSeq(steps, [
    // m.3–4 (Am -> G): E4 - F4 - G#4? No, frigio puro: A4 - G4 - F4 | G4 - F4 - E4
    [[4, 0], [0, 5]], [[3, 2], [0, 3]], [[2, 2], [0, 1]],
    [[5, 3], [0, 3]], [[3, 0], [0, 1]], [[2, 0], [0, 0]],
    // m.5–6 (F -> E): F4 - E4 - D4 | E4 - G#4 - E4
    [[5, 1], [0, 1]], [[3, 3], [0, 0]], [[2, 2], [1, 3]],
    [[5, 0], [0, 0]], [[3, 2], [0, 4]], [[2, 1], [0, 0]],
    // m.7–8 (Am -> G): segunda copla en registro agudo C5 - B4 - A4 | B4 - A4 - G4
    [[4, 0], [0, 8]], [[3, 2], [0, 7]], [[2, 2], [0, 5]],
    [[5, 3], [0, 7]], [[3, 0], [0, 5]], [[2, 0], [0, 3]],
    // m.9–10 (F -> E): A4 - G4 - F4 | G#4 - F4 - E4 (giro morisco inconfundible!)
    [[5, 1], [0, 5]], [[3, 3], [0, 3]], [[2, 2], [0, 1]],
    [[5, 0], [0, 4]], [[3, 2], [0, 1]], [[2, 1], [0, 0]],
  ]);
  // II. Falseta apasionada en Dm -> E7 -> Am -> F -> E
  pushTremoloSeq(steps, [
    // m.11–12 (Dm -> E7): D5 - C5 - B4 | G#4 - B4 - E5
    [[3, 0], [0, 10]], [[2, 2], [0, 8]], [[1, 3], [0, 7]],
    [[5, 0], [0, 4]], [[3, 2], [0, 7]], [[2, 1], [0, 12]],
    // m.13–14 (Am -> G): E5 - D5 - C5 | B4 - A4 - G4
    [[4, 0], [0, 12]], [[3, 2], [0, 10]], [[2, 2], [0, 8]],
    [[5, 3], [0, 7]], [[3, 0], [0, 5]], [[2, 0], [0, 3]],
    // m.15–16 (F -> E): F4 - A4 - C5 | B4 - G#4 - E4
    [[5, 1], [0, 1]], [[3, 3], [0, 5]], [[2, 2], [0, 8]],
    [[5, 0], [0, 7]], [[3, 2], [0, 4]], [[2, 1], [0, 0]],
  ]);
  // III. Remate flamenco final con cadencia frigia (F -> E)
  pushTremoloSeq(steps, [
    [[5, 1], [0, 5]], [[3, 3], [0, 1]], [[2, 2], [0, 0]],
    [[5, 0], [0, 4]], [[3, 2], [0, 1]], [[2, 1], [0, 0]],
  ]);
  steps.push(
    [[5, 1], [3, 3], [2, 2], [1, 1], [0, 1]], [], [], [],
    [[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 0]], [], [], [],
    [[5, 0], [3, 2], [2, 1], [1, 0], [0, 4]], [], [], []
  );
  return buildFromSteps('Fantasía Andaluza (Trémolo Frigio)', 12, steps);
}

/* ---------- 32. Aria de Concierto en Do mayor — Mauro Giuliani (Trémolo clásico bel canto · 4/4) ---------- */
function buildAriaConciertoGiuliani(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Exposición clásica en Do mayor (4/4 con bajo Alberti C3 - G3 - E3 - G3)
  pushTremoloSeq(steps, [
    // m.1 (C): E4 - G4 - C5 - G4
    [[4, 3], [0, 0]], [[2, 0], [0, 3]], [[3, 2], [0, 8]], [[2, 0], [0, 3]],
    // m.2 (G7): F4 - D4 - B4 - G4
    [[5, 3], [0, 1]], [[3, 0], [1, 3]], [[2, 0], [0, 7]], [[3, 0], [0, 3]],
    // m.3 (C -> Am): E4 - G4 - C5 - E5
    [[4, 3], [0, 0]], [[3, 2], [0, 3]], [[2, 0], [0, 8]], [[4, 0], [0, 12]],
    // m.4 (Dm7 -> G7): D5 - C5 - B4 - A4
    [[3, 0], [0, 10]], [[2, 2], [0, 8]], [[5, 3], [0, 7]], [[3, 0], [0, 5]],
    // m.5 (C -> F): G4 - A4 - C5 - A4
    [[4, 3], [0, 3]], [[3, 2], [0, 5]], [[5, 1], [0, 8]], [[3, 3], [0, 5]],
    // m.6 (C/G -> G7 -> C): G4 - E4 - D4 - C4
    [[5, 3], [0, 3]], [[3, 2], [0, 0]], [[5, 3], [1, 3]], [[4, 3], [1, 1]],
  ]);
  // II. Cantabile cálido en Fa mayor y Re menor
  pushTremoloSeq(steps, [
    // m.7 (F): A4 - C5 - F5 - C5
    [[5, 1], [0, 5]], [[3, 3], [0, 8]], [[2, 2], [0, 13]], [[3, 3], [0, 8]],
    // m.8 (C7 -> F): B4? No, Bb4! [0,6] -> A4 -> G4 -> A4 (auténtico Fa mayor!)
    [[4, 3], [0, 6]], [[3, 2], [0, 5]], [[2, 0], [0, 3]], [[5, 1], [0, 5]],
    // m.9 (Dm -> A7): D5 - C5 - A4 - G4
    [[3, 0], [0, 10]], [[2, 2], [0, 8]], [[4, 0], [0, 5]], [[3, 2], [0, 3]],
    // m.10 (Dm -> G7): F4 - A4 - D5 - B4
    [[3, 0], [0, 1]], [[2, 2], [0, 5]], [[1, 3], [0, 10]], [[5, 3], [0, 7]],
  ]);
  // III. Reprise brillante y cadencia de concierto en Do mayor
  pushTremoloSeq(steps, [
    // m.11 (C): E4 - G4 - C5 - D5
    [[4, 3], [0, 0]], [[3, 2], [0, 3]], [[2, 0], [0, 8]], [[3, 2], [0, 10]],
    // m.12 (F -> G7): E5 - D5 - C5 - B4
    [[5, 1], [0, 12]], [[3, 3], [0, 10]], [[5, 3], [0, 8]], [[3, 0], [0, 7]],
    // m.13 (C): C5 - G4 - E4 - C5
    [[4, 3], [0, 8]], [[3, 2], [0, 3]], [[2, 0], [0, 0]], [[4, 3], [0, 8]],
  ]);
  steps.push(
    [[4, 3], [3, 2], [2, 0], [1, 1], [0, 8]], [], [], [],
    [[5, 3], [3, 0], [2, 0], [1, 0], [0, 7]], [], [], [],
    [[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [], [], [],
    [], [], [], []
  );
  return buildFromSteps('Aria de Concierto en Do mayor (M. Giuliani)', 16, steps);
}

export const CLASSIC_MELODIES: MelodyPreset[] = [
  /* ==================== CLÁSICAS, ESPAÑOLAS Y BARROCAS ==================== */
  makePreset({
    id: 'romance-anonimo',
    title: 'Romance anónimo',
    composer: 'Tradicional español',
    subtitle: 'Completa · Mi menor, Mi mayor y Coda tradicional',
    group: 'clasica' as MelodyGroup,
    tempo: 112,
    columns: 18,
    sectionHeadings: { 0: 'A · Mi menor', 8: 'B · Mi mayor', 16: 'Coda · Retorno en Mi menor' },
    build: buildRomanceAnonimo,
  }),
  makePreset({
    id: 'capricho-arabe',
    title: 'Capricho Árabe',
    composer: 'Francisco Tárrega',
    subtitle: 'Completa · Recitativo frigio, Habanera, Serenata en Re mayor y Coda',
    group: 'clasica' as MelodyGroup,
    tempo: 96,
    columns: 18,
    sectionHeadings: { 0: 'Introducción Recitativo', 2: 'Habanera (Re menor)', 5: 'Serenata (Re mayor)' },
    build: buildCaprichoArabe,
  }),
  makePreset({
    id: 'lagrima-tarrega',
    title: 'Lágrima (Preludio)',
    composer: 'Francisco Tárrega',
    subtitle: 'Completa (A–B–A) · Mi mayor, Mi menor y reprise final',
    group: 'clasica' as MelodyGroup,
    tempo: 88,
    columns: 18,
    sectionHeadings: { 0: 'A · Mi mayor', 2: 'B · Mi menor', 4: 'A’ · Reprise en Mi mayor' },
    build: buildLagrima,
  }),
  makePreset({
    id: 'adelita-tarrega',
    title: 'Adelita (Mazurca)',
    composer: 'Francisco Tárrega',
    subtitle: 'Completa (A–B–A) · Mazurca romántica en Mi menor y Mi mayor',
    group: 'clasica' as MelodyGroup,
    tempo: 102,
    columns: 18,
    sectionHeadings: { 0: 'A · Mi menor', 3: 'B · Mi mayor', 6: 'A’ · Reprise' },
    build: buildAdelita,
  }),
  makePreset({
    id: 'asturias-albeniz',
    title: 'Asturias (Leyenda)',
    composer: 'Isaac Albéniz',
    subtitle: 'Completa · Motivo flamenco, acordes dramáticos, copla y cierre',
    group: 'clasica' as MelodyGroup,
    tempo: 184,
    columns: 18,
    sectionHeadings: { 0: 'A · Motivo Leyenda', 4: 'Acordes y Copla Andaluza', 7: 'Reprise final' },
    build: buildAsturias,
  }),
  makePreset({
    id: 'claro-de-luna',
    title: 'Claro de Luna (Op. 27 n.º 2)',
    composer: 'L. v. Beethoven',
    subtitle: 'Completa · Preludio, melodía cantabile, modulación y coda',
    group: 'clasica' as MelodyGroup,
    tempo: 100,
    columns: 12,
    sectionHeadings: { 0: 'Preludio en tresillos', 4: 'Tema principal', 8: 'Desarrollo y Coda' },
    build: buildClaroDeLuna,
  }),
  makePreset({
    id: 'para-elisa',
    title: 'Para Elisa (Für Elise)',
    composer: 'L. v. Beethoven',
    subtitle: 'Completa (A–B–A–C–A) · Arreglo íntegro en La menor',
    group: 'clasica' as MelodyGroup,
    tempo: 138,
    columns: 18,
    sectionHeadings: { 0: 'A · Tema en La menor', 3: 'B · Do mayor', 7: 'C · Episodio dramático' },
    build: buildParaElisa,
  }),
  makePreset({
    id: 'canon-en-re',
    title: 'Canon en Re',
    composer: 'Johann Pachelbel',
    subtitle: 'Completa · 4 variaciones progresivas desde bajo hasta cascada barroca',
    group: 'clasica' as MelodyGroup,
    tempo: 104,
    columns: 16,
    sectionHeadings: { 0: 'Var. I · Arpegio', 2: 'Var. II · Melodía', 4: 'Var. III · Cascada', 6: 'Var. IV · Final' },
    build: buildCanonEnRe,
  }),
  makePreset({
    id: 'bourree-bach',
    title: 'Bourrée en Mi menor (BWV 996)',
    composer: 'J. S. Bach',
    subtitle: 'Completa (A + B) · Suite para laúd a dos voces contrapuntísticas',
    group: 'clasica' as MelodyGroup,
    tempo: 126,
    columns: 16,
    sectionHeadings: { 0: 'Parte A', 2: 'Parte B' },
    build: buildBourreeBach,
  }),
  makePreset({
    id: 'preludio-bach-999',
    title: 'Preludio en Re menor (BWV 999)',
    composer: 'J. S. Bach',
    subtitle: 'Completa · Arpegios barrocos continuos y cadencia de Picardía',
    group: 'clasica' as MelodyGroup,
    tempo: 144,
    columns: 18,
    build: buildPreludioBach999,
  }),
  makePreset({
    id: 'minueto-sol-bach',
    title: 'Minueto en Sol mayor (BWV Anh. 114)',
    composer: 'J. S. Bach / C. Petzold',
    subtitle: 'Completa (A + B) · Danza barroca luminosa en 3/4',
    group: 'clasica' as MelodyGroup,
    tempo: 132,
    columns: 18,
    sectionHeadings: { 0: 'Parte A · Sol mayor', 3: 'Parte B · Clímax y retorno' },
    build: buildMinuetoSol,
  }),
  makePreset({
    id: 'gymnopedie-1',
    title: 'Gymnopédie n.º 1',
    composer: 'Erik Satie',
    subtitle: 'Completa · Intro, tema A, episodio modal y reprise final',
    group: 'clasica' as MelodyGroup,
    tempo: 84,
    columns: 18,
    sectionHeadings: { 0: 'Intro y Tema A', 2: 'Episodio modal', 4: 'Reprise final' },
    build: buildGymnopedie,
  }),
  makePreset({
    id: 'greensleeves',
    title: 'Greensleeves',
    composer: 'Tradicional renacentista',
    subtitle: 'Completa · Verso tradicional A y estribillo completo B en La menor',
    group: 'clasica' as MelodyGroup,
    tempo: 108,
    columns: 18,
    sectionHeadings: { 0: 'A · Verso', 4: 'B · Estribillo' },
    build: buildGreensleeves,
  }),
  makePreset({
    id: 'estudio-sor-bm',
    title: 'Estudio en Si menor (Op. 35 n.º 22)',
    composer: 'Fernando Sor',
    subtitle: 'Completa (A + B) · Joya clásica de arpegio y melodía interior',
    group: 'clasica' as MelodyGroup,
    tempo: 118,
    columns: 18,
    sectionHeadings: { 0: 'A · Si menor', 3: 'B · Re mayor y regreso' },
    build: buildEstudioSorBm,
  }),

  /* ==================== BALADAS, CINE Y LATINOAMÉRICA ==================== */
  makePreset({
    id: 'mariage-d-amour',
    title: "Mariage d'Amour",
    composer: 'Paul de Senneville · Mi menor',
    subtitle: 'Completa · Intro arpegiada, tema A, clímax en octava alta, interludio en Sol y coda',
    group: 'baladas' as MelodyGroup,
    tempo: 132,
    columns: 18,
    sectionHeadings: {
      0: 'I · Introducción arpegiada (Mi menor)',
      1: 'II · Tema A · Melodía romántica',
      5: 'III · Tema B · Clímax apasionado',
      9: 'IV · Interludio luminoso (Sol mayor)',
      11: 'V · Reprise y Coda celeste',
    },
    build: buildMariageDAmour,
  }),
  makePreset({
    id: 'interstellar',
    title: 'Interstellar (First Step)',
    composer: 'Arreglo cinematográfico',
    subtitle: 'Completa · Motivo, expansión, clímax celeste y coda serena',
    group: 'baladas' as MelodyGroup,
    tempo: 122,
    columns: 18,
    sectionHeadings: { 0: 'I · Motivo inicial', 3: 'II · Expansión', 6: 'III · Clímax y Coda' },
    build: buildInterstellar,
  }),
  makePreset({
    id: 'nothing-else-matters',
    title: 'Nothing Else Matters',
    composer: 'Balada acústica · Mi menor',
    subtitle: 'Completa · Intro, verso, pre-coro, estribillo y outro acústico',
    group: 'baladas' as MelodyGroup,
    tempo: 138,
    columns: 18,
    sectionHeadings: { 0: 'Intro', 3: 'Verso', 6: 'Estribillo y Outro' },
    build: buildNothingElseMatters,
  }),
  makePreset({
    id: 'balada-para-adeline',
    title: 'Balada para Adeline',
    composer: 'Arreglo solista · Sol mayor',
    subtitle: 'Completa · Intro, tema A, clímax, puente en agudos y final',
    group: 'baladas' as MelodyGroup,
    tempo: 116,
    columns: 18,
    sectionHeadings: { 0: 'Intro y Tema A', 3: 'Clímax y Puente', 5: 'Reprise final' },
    build: buildBaladaParaAdeline,
  }),
  makePreset({
    id: 'ave-maria-schubert',
    title: 'Ave María',
    composer: 'Franz Schubert',
    subtitle: 'Completa · Arpegio sereno estilo arpa y melodía devota en Sol mayor',
    group: 'baladas' as MelodyGroup,
    tempo: 94,
    columns: 18,
    sectionHeadings: { 0: 'Intro y Frase A', 3: 'Clímax y Final' },
    build: buildAveMaria,
  }),
  makePreset({
    id: 'nocturno-chopin',
    title: 'Nocturno Op. 9 n.º 2',
    composer: 'Frédéric Chopin',
    subtitle: 'Completa · Arreglo lírico para guitarra solista en Sol mayor',
    group: 'baladas' as MelodyGroup,
    tempo: 98,
    columns: 18,
    build: buildNocturnoChopin,
  }),
  makePreset({
    id: 'hallelujah-sol',
    title: 'Aleluya (Hallelujah)',
    composer: 'Leonard Cohen · Arreglo Fingerstyle en Sol mayor',
    subtitle: 'Completa (6/8) · Intro, Verso 1, Subida, Estribillo, Verso 2 elevado, Clímax y Coda celeste',
    group: 'baladas' as MelodyGroup,
    tempo: 132,
    columns: 18,
    version: 2,
    sectionHeadings: {
      0: 'Intro · Arpegio en Sol mayor (6/8)',
      1: 'Verso 1 · Melodía cantada',
      4: 'Subida armónica (IV–V–vi–IV)',
      6: 'Estribillo · «Aleluya»',
      8: 'Verso 2 · Elevación cantabile',
      11: 'Clímax de concierto',
      14: 'Gran Estribillo Final y Coda',
    },
    build: buildHallelujah,
  }),
  makePreset({
    id: 'twinkling-lights-reimagined',
    title: 'Twinkling Lights (Reimagined)',
    composer: 'Auni · Arreglo Solista en Re mayor',
    subtitle: 'Completa (6/8) · Intro campanella, Tema A nostálgico, Interludio centelleante, Clímax y Coda',
    group: 'baladas' as MelodyGroup,
    tempo: 136,
    columns: 18,
    version: 1,
    sectionHeadings: {
      0: 'Intro · Destellos invernales (Re mayor)',
      1: 'Tema A · Melodía nostálgica',
      4: 'Interludio centelleante',
      6: 'Clímax «Reimagined»',
      9: 'Coda · Caja de música',
    },
    build: buildTwinklingLightsReimagined,
  }),
  makePreset({
    id: 'vals-venezolano-2',
    title: 'Vals Venezolano n.º 2',
    composer: 'Antonio Lauro',
    subtitle: 'Completa (A–B–A) · Clásico latinoamericano en La menor y La mayor',
    group: 'baladas' as MelodyGroup,
    tempo: 142,
    columns: 18,
    sectionHeadings: { 0: 'A · La menor', 3: 'B · La mayor', 5: 'A’ · Reprise' },
    build: buildValsVenezolano,
  }),
  makePreset({
    id: 'malaguena-andaluza',
    title: 'Malagueña (Fantasía Andaluza)',
    composer: 'Tradicional flamenca',
    subtitle: 'Completa · Llamada, cadencia andaluza, picado frigio y remate',
    group: 'baladas' as MelodyGroup,
    tempo: 156,
    columns: 18,
    sectionHeadings: { 0: 'Llamada flamenca', 2: 'Cadencia y Picado', 5: 'Remate final' },
    build: buildMalaguena,
  }),
  makePreset({
    id: 'la-llorona',
    title: 'La Llorona',
    composer: 'Tradicional latinoamericana',
    subtitle: 'Completa · Vals dramático en La menor con verso y estribillo',
    group: 'baladas' as MelodyGroup,
    tempo: 106,
    columns: 18,
    sectionHeadings: { 0: 'Intro y Verso', 2: 'Estribillo y Cierre' },
    build: buildLaLlorona,
  }),
  makePreset({
    id: 'el-condor-pasa',
    title: 'El Cóndor Pasa',
    composer: 'Tradicional andina',
    subtitle: 'Completa · Introducción lenta, tema principal y fuga rítmica huayno',
    group: 'baladas' as MelodyGroup,
    tempo: 112,
    columns: 18,
    sectionHeadings: { 0: 'Intro y Tema', 3: 'Fuga andina' },
    build: buildElCondorPasa,
  }),

  /* ==================== ARPEGIOS CLÁSICOS LARGOS Y COMPLETOS ==================== */
  ...CLASSICAL_ARPEGGIOS,

  /* ==================== TRÉMOLOS CLÁSICOS DE CONCIERTO (p - a - m - i) ==================== */
  makePreset({
    id: 'recuerdos-alhambra',
    title: 'Recuerdos de la Alhambra',
    composer: 'Francisco Tárrega · La menor / La mayor',
    subtitle: 'Completa (3/4) · Parte A en La menor, Parte B en La mayor y Coda celeste',
    group: 'tremolo' as MelodyGroup,
    tempo: 330,
    columns: 12,
    version: 2,
    sectionHeadings: { 0: 'A · La menor (3/4 · p-a-m-i)', 18: 'B · La mayor luminoso', 34: 'Coda celeste' },
    build: buildRecuerdosAlhambra,
  }),
  makePreset({
    id: 'ultimo-tremolo',
    title: 'Una Limosna por el Amor de Dios',
    composer: 'Agustín Barrios Mangoré · Mi menor / Mi mayor',
    subtitle: '«El Último Trémolo» · Llamada en bajos, episodio en Sol y final luminoso',
    group: 'tremolo' as MelodyGroup,
    tempo: 315,
    columns: 12,
    version: 2,
    sectionHeadings: { 0: 'I · Mi menor (bajo cromático)', 12: 'II · Luz en Sol y Do mayor', 20: 'III · Transfiguración en Mi mayor' },
    build: buildUltimoTremolo,
  }),
  makePreset({
    id: 'sueno-floresta',
    title: 'Un Sueño en la Floresta',
    composer: 'Agustín Barrios Mangoré · Sol mayor',
    subtitle: 'Completa (3/4) · Tonalidad original en Sol mayor con clímax hasta traste 19',
    group: 'tremolo' as MelodyGroup,
    tempo: 335,
    columns: 12,
    version: 2,
    sectionHeadings: { 0: 'I · Vals en Sol mayor', 10: 'II · Clímax virtuoso (traste 19)', 16: 'III · Sombra en Mi menor y Coda' },
    build: buildSuenoFloresta,
  }),
  makePreset({
    id: 'campanas-del-alba',
    title: 'Campanas del Alba',
    composer: 'Eduardo Sainz de la Maza · Si menor',
    subtitle: 'Completa (3/4) · Tañido de campanas, trémolo impresionista y amanecer en Re',
    group: 'tremolo' as MelodyGroup,
    tempo: 310,
    columns: 12,
    version: 2,
    sectionHeadings: { 0: 'Intro · Campanas matutinas', 2: 'I · Si menor', 10: 'II · Amanecer en Re mayor', 16: 'III · Retorno y campanas' },
    build: buildCampanasDelAlba,
  }),
  makePreset({
    id: 'reverie-regondi',
    title: 'Nocturne Op. 19 («Rêverie»)',
    composer: 'Giulio Regondi · Mi mayor',
    subtitle: 'Completa (4/4) · Primer gran trémolo romántico de concierto estilo Chopin',
    group: 'tremolo' as MelodyGroup,
    tempo: 325,
    columns: 16,
    version: 2,
    sectionHeadings: { 0: 'I · Bel canto en Mi mayor', 7: 'II · Episodio apasionado en Do♯m', 12: 'III · Reprise y Coda' },
    build: buildReverieRegondi,
  }),
  makePreset({
    id: 'vals-tremolo-coste',
    title: 'Vals de Concierto en Trémolo',
    composer: 'Napoléon Coste · Re mayor',
    subtitle: 'Completa (3/4) · Vals romántico francés en Re mayor y trío en Si menor',
    group: 'tremolo' as MelodyGroup,
    tempo: 320,
    columns: 12,
    version: 2,
    sectionHeadings: { 0: 'I · Vals en Re mayor', 8: 'II · Trío lírico en Si menor', 14: 'III · Reprise brillante' },
    build: buildValsTremoloCoste,
  }),
  makePreset({
    id: 'fantasia-andaluza-tremolo',
    title: 'Fantasía Andaluza (Trémolo Frigio)',
    composer: 'Tradicional Española · Mi frigio',
    subtitle: 'Completa (3/4) · Llamada flamenca, cadencia andaluza Am–G–F–E y falseta',
    group: 'tremolo' as MelodyGroup,
    tempo: 340,
    columns: 12,
    version: 2,
    sectionHeadings: { 0: 'Intro · Llamada andaluza', 2: 'I · Cadencia frigia', 10: 'II · Falseta apasionada', 16: 'III · Remate final' },
    build: buildFantasiaAndaluzaTremolo,
  }),
  makePreset({
    id: 'aria-concierto-giuliani',
    title: 'Aria de Concierto en Do mayor',
    composer: 'Mauro Giuliani · Do mayor',
    subtitle: 'Completa (4/4) · Bel canto clásico italiano con bajo Alberti y episodio en Fa',
    group: 'tremolo' as MelodyGroup,
    tempo: 315,
    columns: 16,
    version: 2,
    sectionHeadings: { 0: 'I · Exposición en Do mayor', 6: 'II · Cantabile en Fa mayor', 10: 'III · Reprise de concierto' },
    build: buildAriaConciertoGiuliani,
  }),
];
