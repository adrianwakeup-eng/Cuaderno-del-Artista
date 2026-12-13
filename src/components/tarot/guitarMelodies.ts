export { CLASSIC_MELODIES } from './guitarRepertoire';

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
  presetVersion?: number;
};

export type MelodyGroup = 'clasica' | 'baladas' | 'arpegios' | 'tremolo';

export interface MelodyPreset {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
  group: MelodyGroup;
  tempo: number;
  columns: number;
  staveCount: number;
  version?: number;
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
  columns?: number;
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
  fallbackTitle = 'Mi partitura',
  customColumns?: number
): StoredScore {
  const defaultStaveCount = preset ? preset.staveCount : CUSTOM_STAVE_COUNT;
  const columns = preset ? preset.columns : (customColumns ?? CUSTOM_COLUMNS);
  const defaultLineCount = defaultStaveCount * STRINGS_COUNT;

  try {
    const value = JSON.parse(localStorage.getItem(storageKeyForMelody(melodyId)) ?? 'null');
    const requiredPresetVersion = preset?.version ?? 1;
    const storedPresetVersion = typeof value?.presetVersion === 'number' ? value.presetVersion : 1;
    if (preset && storedPresetVersion !== requiredPresetVersion) {
      const fresh = preset.build();
      return { ...fresh, presetVersion: requiredPresetVersion };
    }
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
        ...(preset ? { presetVersion: requiredPresetVersion } : {}),
      };
    }
  } catch {
    // Fallback to preset/empty
  }

  if (preset) {
    const built = preset.build();
    return preset.version ? { ...built, presetVersion: preset.version } : built;
  }
  return createEmptyCustomScore(fallbackTitle);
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
