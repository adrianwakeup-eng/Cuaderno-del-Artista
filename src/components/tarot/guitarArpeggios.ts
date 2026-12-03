import type {
  MelodyGroup,
  MelodyPreset,
  StoredScore,
} from './guitarMelodies';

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

function makePreset(meta: Omit<MelodyPreset, 'staveCount'>): MelodyPreset {
  const built = meta.build();
  const staveCount = Math.max(1, Math.round(built.lines.length / STRINGS_COUNT));
  return { ...meta, staveCount };
}

/** Standard 6-pulse p-i-m-a-m-i arpeggio bar */
function pushPimami(
  steps: Pluck[][],
  bass: Pluck,
  iNote: Pluck,
  mNote: Pluck,
  aNote: Pluck,
  times = 1
) {
  for (let t = 0; t < times; t++) {
    steps.push([bass], [iNote], [mNote], [aNote], [mNote], [iNote]);
  }
}

/** Classic 8-pulse p-i-m-i-a-m-i-m arpeggio bar */
function pushArp8(
  steps: Pluck[][],
  p: Pluck,
  i: Pluck,
  m: Pluck,
  a: Pluck,
  times = 1
) {
  for (let t = 0; t < times; t++) {
    steps.push([p], [i], [m], [i], [a], [m], [i], [m]);
  }
}

/** Classic 8-pulse Villa-Lobos rolling pattern across 6 strings (p-i-p-m-i-a-m-i) */
function pushVillaLobosBar(
  steps: Pluck[][],
  s6: number,
  s5: number,
  s4: number,
  s3: number,
  s2: number,
  s1: number
) {
  // Ascending wave (8 pulses) + descending return (8 pulses) = 16 pulses per full bar
  steps.push(
    [[5, s6]], [[4, s5]], [[3, s4]], [[4, s5]],
    [[3, s4]], [[2, s3]], [[1, s2]], [[0, s1]],
    [[1, s2]], [[2, s3]], [[1, s2]], [[2, s3]],
    [[3, s4]], [[4, s5]], [[3, s4]], [[4, s5]]
  );
}

/* ============================================================================
 * 1. Estudio n.º 1 (Arpegio de Concierto) — Heitor Villa-Lobos
 * ============================================================================ */
function buildVillaLobosEstudio1(): StoredScore {
  const steps: Pluck[][] = [];
  // Progresión cromática completa del célebre Estudio n.º 1 en Mi menor
  const chords: Array<[number, number, number, number, number, number]> = [
    [0, 7, 5, 4, 0, 0],   // Em7 (pos. 5)
    [0, 7, 5, 4, 0, 0],
    [0, 7, 7, 5, 7, 0],   // Am6/E
    [0, 6, 7, 5, 7, 0],   // D#dim7/E
    [0, 5, 7, 5, 6, 0],   // Dm6/E
    [0, 5, 6, 5, 5, 0],   // E7(b9)
    [0, 4, 5, 4, 5, 0],   // C#dim/E
    [0, 3, 5, 4, 5, 0],   // Cmaj7/E
    [0, 2, 4, 2, 4, 0],   // B7/E
    [0, 2, 4, 2, 3, 0],   // Bm7/E
    [0, 1, 3, 2, 3, 0],   // Bbdim7/E
    [0, 0, 2, 2, 1, 0],   // Am/E
    [0, 2, 1, 2, 0, 0],   // B7
    [0, 2, 2, 0, 0, 0],   // Em
    // Ascenso dramático de concierto hasta traste 12
    [0, 10, 9, 9, 8, 0],  // Em alto
    [0, 12, 10, 9, 10, 0],// Am/E alto
    [0, 11, 10, 11, 10, 0],// B7/E alto
    [0, 10, 9, 9, 8, 0],  // Em resolución
    [0, 7, 5, 4, 0, 0],   // Retorno tema
    [0, 2, 2, 0, 0, 0],   // Em abierto
  ];
  for (const [s6, s5, s4, s3, s2, s1] of chords) {
    pushVillaLobosBar(steps, s6, s5, s4, s3, s2, s1);
  }
  // Coda arpegiada ascendente en Mi menor + armónico/acorde final
  steps.push(
    [[5, 0]], [[4, 2]], [[3, 2]], [[2, 0]],
    [[1, 0]], [[0, 0]], [[0, 7]], [[0, 12]],
    [[5, 0], [4, 2], [3, 2], [2, 0], [1, 0], [0, 12]], [], [], [], [], [], [], []
  );
  return buildFromSteps('Estudio n.º 1 · Arpegio de Concierto (Villa-Lobos)', 16, steps);
}

/* ============================================================================
 * 2. Estudio Sencillo n.º VI (Arpegio Hipnótico) — Leo Brouwer
 * ============================================================================ */
function buildBrouwerEstudio6(): StoredScore {
  const steps: Pluck[][] = [];
  const brouwerBar = (bass: Pluck, s4: Pluck, s3: Pluck, s2: Pluck, s1: Pluck, reps = 2) => {
    for (let r = 0; r < reps; r++) {
      steps.push([bass], [s1], [s2], [s3], [s4], [s3], [s2], [s1]);
    }
  };
  // Parte I · Acordes resonantes con cuerdas al aire
  brouwerBar([5, 0], [3, 4], [2, 2], [1, 0], [0, 0], 2);
  brouwerBar([5, 0], [3, 5], [2, 4], [1, 0], [0, 0], 2);
  brouwerBar([5, 0], [3, 7], [2, 5], [1, 0], [0, 0], 2);
  brouwerBar([5, 0], [3, 5], [2, 4], [1, 0], [0, 0], 2);
  brouwerBar([4, 0], [3, 2], [2, 2], [1, 1], [0, 0], 2);
  brouwerBar([4, 0], [3, 4], [2, 2], [1, 3], [0, 0], 2);
  brouwerBar([4, 0], [3, 5], [2, 4], [1, 5], [0, 0], 2);
  brouwerBar([4, 0], [3, 4], [2, 2], [1, 1], [0, 0], 2);
  // Parte II · Desarrollo armónico contemporáneo
  brouwerBar([5, 3], [3, 5], [2, 4], [1, 3], [0, 0], 2);
  brouwerBar([5, 2], [3, 4], [2, 2], [1, 3], [0, 0], 2);
  brouwerBar([5, 1], [3, 3], [2, 2], [1, 1], [0, 0], 2);
  brouwerBar([5, 0], [3, 2], [2, 1], [1, 0], [0, 0], 2);
  // Parte III · Reprise y cierre resonante
  brouwerBar([5, 0], [3, 4], [2, 2], [1, 0], [0, 0], 2);
  brouwerBar([5, 0], [3, 2], [2, 0], [1, 0], [0, 0], 2);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], [], [], [], [], []);
  return buildFromSteps('Estudio Sencillo n.º VI · Arpegio (Leo Brouwer)', 16, steps);
}

/* ============================================================================
 * 3. Estudio en Do mayor · Op. 60 n.º 3 (Arpegio Romántico) — Matteo Carcassi
 * ============================================================================ */
function buildCarcassiOp60No3(): StoredScore {
  const steps: Pluck[][] = [];
  const bar6 = (bass: Pluck, low: Pluck, mid: Pluck, mel: Pluck) => {
    steps.push([bass], [low], [mid], [mel], [mid], [low]);
  };
  // Parte A · Do mayor luminoso (melodía cantabile en el anular)
  bar6([4, 3], [3, 2], [2, 0], [1, 1]); // C
  bar6([4, 3], [3, 2], [2, 0], [0, 0]); // C (E)
  bar6([5, 3], [3, 0], [2, 0], [0, 1]); // G7 (F)
  bar6([4, 3], [3, 2], [2, 0], [0, 0]); // C (E)
  bar6([5, 1], [3, 3], [2, 2], [0, 1]); // F
  bar6([4, 3], [3, 2], [2, 0], [0, 0]); // C
  bar6([3, 0], [2, 2], [1, 3], [0, 1]); // Dm
  bar6([5, 3], [3, 0], [2, 0], [1, 3]); // G7
  // 2ª frase conclusiva en Sol mayor
  bar6([4, 3], [3, 2], [2, 0], [0, 3]); // C (G)
  bar6([4, 0], [3, 2], [2, 2], [0, 5]); // Am (A)
  bar6([3, 0], [2, 2], [1, 3], [0, 2]); // D7 (F#)
  bar6([5, 3], [3, 0], [2, 0], [0, 3]); // G
  // Parte B · Desarrollo expresivo en La menor y Fa mayor
  bar6([4, 0], [3, 2], [2, 2], [0, 0]); // Am
  bar6([5, 0], [3, 2], [2, 1], [0, 0]); // E7
  bar6([4, 0], [3, 2], [2, 2], [0, 5]); // Am alto
  bar6([3, 0], [2, 2], [1, 3], [0, 5]); // Dm
  bar6([5, 3], [3, 0], [2, 0], [0, 3]); // G
  bar6([4, 3], [3, 2], [2, 0], [0, 0]); // C
  bar6([5, 1], [3, 3], [2, 2], [0, 5]); // F
  bar6([5, 3], [3, 0], [2, 0], [0, 1]); // G7
  // Reprise A' y Coda brillante en Do mayor
  bar6([4, 3], [3, 2], [2, 0], [0, 0]);
  bar6([5, 1], [3, 3], [2, 2], [0, 1]);
  bar6([5, 3], [3, 0], [2, 0], [0, 3]);
  bar6([4, 3], [3, 2], [2, 0], [0, 8]);
  bar6([5, 3], [3, 0], [2, 0], [0, 7]);
  bar6([4, 3], [3, 2], [2, 0], [0, 3]);
  steps.push([[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Estudio Op. 60 n.º 3 · Arpegio en Do (Carcassi)', 18, steps);
}

/* ============================================================================
 * 4. Estudio en La menor · Op. 60 n.º 7 (Arpegio Veloz) — Matteo Carcassi
 * ============================================================================ */
function buildCarcassiOp60No7(): StoredScore {
  const steps: Pluck[][] = [];
  // Patrón p-i-m-i con bajo enérgico en semicorcheas (8 pulsos por acorde)
  const fastArp = (bass: Pluck, low: Pluck, high: Pluck, accent?: Pluck) => {
    steps.push(
      [bass], [low], [high], [low],
      [accent ?? bass], [low], [high], [low]
    );
  };
  // Parte A · La menor impetuoso
  fastArp([4, 0], [2, 2], [1, 1], [3, 2]);
  fastArp([4, 0], [2, 2], [0, 0], [3, 2]);
  fastArp([5, 0], [2, 1], [1, 0], [3, 2]);
  fastArp([5, 0], [2, 1], [0, 0], [3, 2]);
  fastArp([4, 0], [2, 2], [1, 1], [4, 2]);
  fastArp([4, 3], [2, 0], [1, 1], [3, 2]);
  fastArp([3, 0], [2, 2], [1, 3], [3, 3]);
  fastArp([5, 0], [2, 1], [0, 4], [4, 2]);
  // Parte B · Modulación luminosa a Do mayor y descenso dramático
  fastArp([4, 3], [2, 0], [0, 0], [3, 2]);
  fastArp([5, 3], [2, 0], [0, 1], [3, 0]);
  fastArp([4, 3], [2, 0], [0, 3], [3, 2]);
  fastArp([5, 1], [2, 2], [0, 5], [3, 3]);
  fastArp([3, 0], [2, 2], [0, 5], [4, 0]);
  fastArp([5, 0], [2, 1], [0, 4], [3, 2]);
  fastArp([4, 0], [2, 2], [0, 5], [3, 2]);
  fastArp([5, 0], [2, 1], [0, 7], [3, 2]);
  // Reprise A' + cadencia final en La menor
  fastArp([4, 0], [2, 2], [1, 1], [3, 2]);
  fastArp([3, 0], [2, 2], [1, 3], [4, 0]);
  fastArp([5, 0], [2, 1], [0, 4], [4, 2]);
  fastArp([4, 0], [2, 2], [0, 5], [3, 2]);
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 5]], [], [], [], [], [], [], []);
  return buildFromSteps('Estudio Op. 60 n.º 7 · Arpegio Veloz (Carcassi)', 16, steps);
}

/* ============================================================================
 * 5. Preludio n.º 1 en Do mayor (BWV 846) — J. S. Bach (Versión larga completa)
 * ============================================================================ */
function buildBachPreludio846(): StoredScore {
  const steps: Pluck[][] = [];
  const bachChord = (n1: Pluck, n2: Pluck, n3: Pluck, n4: Pluck, n5: Pluck) => {
    // 2 veces el patrón clásico de 8 notas (16 pulsos por compás)
    for (let r = 0; r < 2; r++) {
      steps.push([n1], [n2], [n3], [n4], [n5], [n3], [n4], [n5]);
    }
  };
  bachChord([4, 3], [3, 2], [2, 0], [1, 1], [0, 0]); // 1. C
  bachChord([4, 3], [3, 0], [2, 2], [1, 3], [0, 1]); // 2. Dm7/C
  bachChord([4, 2], [3, 0], [2, 0], [1, 3], [0, 1]); // 3. G7/B
  bachChord([4, 3], [3, 2], [2, 0], [1, 1], [0, 0]); // 4. C
  bachChord([4, 3], [3, 2], [2, 2], [1, 5], [0, 5]); // 5. Am/C
  bachChord([4, 3], [3, 0], [2, 2], [1, 3], [0, 2]); // 6. D7/C
  bachChord([4, 2], [3, 0], [2, 0], [1, 3], [0, 3]); // 7. G/B
  bachChord([4, 2], [3, 2], [2, 0], [1, 1], [0, 0]); // 8. Cmaj7/B
  bachChord([4, 0], [3, 2], [2, 0], [1, 1], [0, 0]); // 9. Am7
  bachChord([3, 0], [2, 2], [1, 1], [0, 2], [0, 5]); // 10. D7
  bachChord([5, 3], [3, 0], [2, 0], [1, 0], [0, 3]); // 11. G
  bachChord([5, 3], [3, 2], [2, 3], [1, 2], [0, 0]); // 12. Gdim7
  bachChord([3, 0], [2, 2], [1, 3], [0, 1], [0, 5]); // 13. Dm
  bachChord([5, 1], [3, 3], [2, 2], [1, 1], [0, 1]); // 14. F
  bachChord([4, 3], [3, 2], [2, 0], [1, 1], [0, 3]); // 15. C
  bachChord([5, 1], [3, 2], [2, 2], [1, 1], [0, 0]); // 16. Fmaj7
  bachChord([3, 0], [2, 2], [1, 1], [0, 1], [0, 3]); // 17. Dm7
  bachChord([5, 3], [3, 0], [2, 0], [1, 0], [0, 1]); // 18. G7
  bachChord([5, 3], [3, 2], [2, 0], [1, 1], [0, 0]); // 19. C/G (pedal Sol)
  bachChord([5, 3], [3, 3], [2, 2], [1, 1], [0, 1]); // 20. F/G (pedal Sol)
  bachChord([5, 3], [3, 0], [2, 0], [1, 3], [0, 1]); // 21. G7 (pedal Sol)
  steps.push([[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []);
  return buildFromSteps('Preludio n.º 1 en Do · BWV 846 (J. S. Bach)', 16, steps);
}

/* ============================================================================
 * 6. 120 Arpegios de Mauro Giuliani — Suite Completa (Op. 1 · 6 Patrones)
 * ============================================================================ */
function buildGiulianiSuite(): StoredScore {
  const steps: Pluck[][] = [];
  // Armonía clásica de 4 acordes por variación: C -> G7 -> Am -> F -> G7 -> C
  const prog: Array<{ p: Pluck; i: Pluck; m: Pluck; a: Pluck }> = [
    { p: [4, 3], i: [2, 0], m: [1, 1], a: [0, 0] }, // C
    { p: [5, 3], i: [2, 0], m: [1, 0], a: [0, 1] }, // G7
    { p: [4, 0], i: [2, 2], m: [1, 1], a: [0, 0] }, // Am
    { p: [5, 1], i: [2, 2], m: [1, 1], a: [0, 1] }, // F
    { p: [5, 3], i: [2, 0], m: [1, 3], a: [0, 1] }, // G7
    { p: [4, 3], i: [2, 0], m: [1, 1], a: [0, 0] }, // C
  ];
  // Patrón 1 · Ascendente clásico (p - i - m - a)
  for (const c of prog) {
    for (let r = 0; r < 2; r++) steps.push([c.p], [c.i], [c.m], [c.a]);
  }
  // Patrón 2 · Descendente (p - a - m - i)
  for (const c of prog) {
    for (let r = 0; r < 2; r++) steps.push([c.p], [c.a], [c.m], [c.i]);
  }
  // Patrón 3 · Ola ida y vuelta (p - i - m - a - m - i - m - a)
  for (const c of prog) {
    steps.push([c.p], [c.i], [c.m], [c.a], [c.m], [c.i], [c.m], [c.a]);
  }
  // Patrón 4 · Cruzado elegante (p - m - i - a - m - i - a - m)
  for (const c of prog) {
    steps.push([c.p], [c.m], [c.i], [c.a], [c.m], [c.i], [c.a], [c.m]);
  }
  // Patrón 5 · Pinza simultánea p+a -> m -> i -> m
  for (const c of prog) {
    for (let r = 0; r < 2; r++) steps.push([c.p, c.a], [c.m], [c.i], [c.m]);
  }
  // Patrón 6 · Arpegio concertante rápido (p - i - m - i - a - m - i - m)
  for (const c of prog) {
    pushArp8(steps, c.p, c.i, c.m, c.a, 1);
  }
  steps.push([[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [], [], [], [], [], [], []);
  return buildFromSteps('Suite de Arpegios · Op. 1 (Mauro Giuliani)', 16, steps);
}

/* ============================================================================
 * 7. Estudio en Mi menor (Arpegio de Vals) · Op. 35 n.º 17 — Fernando Sor
 * ============================================================================ */
function buildSorArpegioVals(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · Mi menor cantabile (p-i-m-a-m-i)
  pushPimami(steps, [5, 0], [2, 0], [1, 0], [0, 0], 2);
  pushPimami(steps, [4, 2], [2, 2], [1, 0], [0, 2], 2);
  pushPimami(steps, [5, 0], [2, 0], [1, 0], [0, 3], 2);
  pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, 5], 2);
  pushPimami(steps, [3, 0], [2, 2], [1, 3], [0, 2], 2);
  pushPimami(steps, [5, 3], [2, 0], [1, 0], [0, 3], 2);
  pushPimami(steps, [4, 3], [2, 0], [1, 1], [0, 0], 2);
  pushPimami(steps, [4, 2], [3, 1], [2, 2], [0, 2], 2);
  // Parte B · Modulación luminosa a Sol mayor
  pushPimami(steps, [5, 3], [2, 0], [1, 0], [0, 7], 2);
  pushPimami(steps, [3, 0], [2, 2], [1, 3], [0, 5], 2);
  pushPimami(steps, [5, 0], [2, 0], [1, 0], [0, 7], 2);
  pushPimami(steps, [4, 3], [2, 0], [1, 1], [0, 8], 2);
  pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, 5], 2);
  pushPimami(steps, [4, 2], [2, 2], [1, 0], [0, 2], 2);
  // Reprise A' y Coda
  pushPimami(steps, [5, 0], [2, 0], [1, 0], [0, 0], 2);
  pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, 0], 1);
  pushPimami(steps, [4, 2], [3, 1], [2, 2], [0, 2], 1);
  steps.push([[5, 0], [3, 2], [2, 0], [1, 0], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Estudio en Mi menor · Arpegio Vals (Fernando Sor)', 18, steps);
}

/* ============================================================================
 * 8. Estudio en Do mayor · Op. 31 n.º 19 (Bajo Melódico) — Fernando Sor
 * ============================================================================ */
function buildSorBajoMelodico(): StoredScore {
  const steps: Pluck[][] = [];
  // El pulgar canta la melodía en cuerdas 5–4 bajo arpegios delicados en 3ª–1ª
  const melodyBar = (b1: Pluck, b2: Pluck, i: Pluck, m: Pluck, a: Pluck) => {
    steps.push([b1], [i], [m], [b2], [a], [m]);
  };
  // Parte A · Melodía grave en Do mayor
  melodyBar([4, 3], [3, 2], [2, 0], [1, 1], [0, 0]);
  melodyBar([3, 0], [3, 2], [2, 0], [1, 1], [0, 0]);
  melodyBar([3, 3], [3, 2], [2, 0], [1, 0], [0, 1]);
  melodyBar([3, 0], [4, 3], [2, 0], [1, 1], [0, 0]);
  melodyBar([4, 0], [3, 2], [2, 2], [1, 1], [0, 0]);
  melodyBar([3, 3], [3, 0], [2, 2], [1, 3], [0, 1]);
  melodyBar([5, 3], [4, 2], [2, 0], [1, 0], [0, 1]);
  melodyBar([4, 3], [3, 2], [2, 0], [1, 1], [0, 0]);
  // Parte B · Desarrollo cromático de bajos hacia Sol mayor
  melodyBar([5, 3], [4, 2], [2, 0], [1, 0], [0, 3]);
  melodyBar([4, 0], [3, 4], [2, 2], [1, 3], [0, 2]);
  melodyBar([3, 5], [3, 4], [2, 0], [1, 0], [0, 3]);
  melodyBar([3, 2], [3, 0], [2, 2], [1, 1], [0, 0]);
  melodyBar([4, 3], [4, 2], [2, 0], [1, 1], [0, 0]);
  melodyBar([4, 0], [5, 3], [2, 2], [1, 1], [0, 0]);
  melodyBar([5, 1], [5, 3], [2, 2], [1, 1], [0, 1]);
  // Reprise A' y Coda
  melodyBar([4, 3], [3, 2], [2, 0], [1, 1], [0, 0]);
  melodyBar([3, 3], [3, 0], [2, 2], [1, 3], [0, 1]);
  melodyBar([5, 3], [4, 2], [2, 0], [1, 0], [0, 1]);
  melodyBar([4, 3], [3, 2], [2, 0], [1, 1], [0, 3]);
  steps.push([[4, 3], [3, 2], [2, 0], [1, 1], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Estudio Op. 31 n.º 19 · Bajo Melódico (F. Sor)', 18, steps);
}

/* ============================================================================
 * 9. Preludio en Sol mayor (Suite para Cello n.º 1 · BWV 1007) — J. S. Bach
 * ============================================================================ */
function buildBachCelloSuite1(): StoredScore {
  const steps: Pluck[][] = [];
  const celloWave = (b: Pluck, low: Pluck, high: Pluck, mid: Pluck, reps = 2) => {
    for (let r = 0; r < reps; r++) {
      steps.push([b], [low], [high], [mid], [high], [low], [mid], [low]);
    }
  };
  // Exposición clásica en Sol mayor
  celloWave([5, 3], [3, 0], [1, 0], [2, 0], 2);  // G
  celloWave([5, 3], [3, 2], [1, 1], [2, 0], 2);  // C/G
  celloWave([5, 3], [3, 4], [1, 3], [2, 2], 2);  // D7/G
  celloWave([5, 3], [3, 0], [1, 0], [2, 0], 2);  // G
  celloWave([5, 3], [3, 2], [0, 0], [1, 0], 2);  // Em/G
  celloWave([5, 3], [3, 4], [0, 2], [1, 3], 2);  // D/G
  celloWave([5, 3], [3, 5], [0, 3], [1, 3], 2);  // G alto
  // Desarrollo barroco (Re mayor -> Mi menor -> La7 -> Re)
  celloWave([3, 0], [2, 2], [0, 2], [1, 3], 2);  // D
  celloWave([5, 0], [3, 2], [0, 3], [1, 0], 2);  // Em
  celloWave([4, 0], [3, 2], [0, 0], [1, 2], 2);  // A7
  celloWave([3, 0], [2, 2], [0, 5], [1, 3], 2);  // D
  celloWave([4, 3], [3, 2], [0, 3], [1, 1], 2);  // C
  celloWave([4, 0], [3, 2], [0, 5], [1, 1], 2);  // Am
  // Clímax sobre pedal de Re y resolución grandiosa en Sol mayor
  celloWave([3, 0], [2, 2], [0, 7], [1, 3], 2);
  celloWave([3, 0], [2, 2], [0, 5], [1, 3], 2);
  celloWave([3, 0], [2, 2], [0, 2], [1, 3], 2);
  celloWave([5, 3], [3, 0], [0, 3], [1, 0], 2);
  steps.push([[5, 3], [3, 0], [2, 0], [1, 0], [0, 3]], [], [], [], [], [], [], []);
  return buildFromSteps('Preludio Suite n.º 1 · BWV 1007 (J. S. Bach)', 16, steps);
}

/* ============================================================================
 * 10. Gran Arpegio Español en Cadencia Andaluza — Estilo Flamenco Clásico
 * ============================================================================ */
function buildArpegioAndaluz(): StoredScore {
  const steps: Pluck[][] = [];
  // I. Arpegio doble flamenco (Am -> G -> F -> E7) con bordones expresivos
  const cycle = (high: boolean) => {
    pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, high ? 5 : 0], 2); // Am
    pushPimami(steps, [5, 3], [2, 0], [1, 0], [0, high ? 7 : 3], 2); // G
    pushPimami(steps, [5, 1], [2, 2], [1, 1], [0, high ? 5 : 1], 2); // F
    pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, high ? 4 : 0], 2); // E7
  };
  cycle(false);
  cycle(true);
  // II. Falseta flamenca en modo frigio (Dm -> C -> Bb/F -> E7)
  pushPimami(steps, [3, 0], [2, 2], [1, 3], [0, 5], 2);
  pushPimami(steps, [4, 3], [2, 0], [1, 1], [0, 3], 2);
  pushPimami(steps, [5, 1], [2, 2], [1, 1], [0, 1], 2);
  pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, 4], 1);
  pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, 0], 1);
  // III. Arpegio de 6 cuerdas ida y vuelta + remate andaluz
  const sweep = (b: Pluck, s4: Pluck, s3: Pluck, s2: Pluck, s1: Pluck) => {
    steps.push([b], [s4], [s3], [s2], [s1], [s2]);
    steps.push([s3], [s4], [s3], [s2], [s1], [s2]);
  };
  sweep([4, 0], [3, 2], [2, 2], [1, 1], [0, 0]);
  sweep([5, 3], [3, 0], [2, 0], [1, 0], [0, 3]);
  sweep([5, 1], [3, 3], [2, 2], [1, 1], [0, 1]);
  sweep([5, 0], [3, 2], [2, 1], [1, 0], [0, 0]);
  // Picado frigio de cierre y acorde Mi mayor
  steps.push([[5, 0], [0, 0]], [[0, 1]], [[0, 4]], [[0, 5]], [[0, 4]], [[0, 1]]);
  steps.push([[5, 0], [4, 2], [3, 2], [2, 1], [1, 0], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Gran Arpegio Español · Cadencia Andaluza', 18, steps);
}

/* ============================================================================
 * 11. Arpegio de Arpa (Campanella en Re mayor) — Estilo Celta / Barroco
 * ============================================================================ */
function buildArpegioArpaCampanella(): StoredScore {
  const steps: Pluck[][] = [];
  // Técnica campanella: alterna notas pisadas con cuerdas al aire adyacentes para efecto arpa
  const harpCycle = (bass: Pluck, seq: Pluck[]) => {
    steps.push([bass], [seq[0]], [seq[1]], [seq[2]], [seq[3]], [seq[4]]);
    steps.push([bass], [seq[2]], [seq[3]], [seq[4]], [seq[3]], [seq[1]]);
  };
  // Parte A · Re mayor etéreo (D - A/C# - Bm - F#m - G - D - Em7 - A7)
  harpCycle([3, 0], [[2, 2], [1, 3], [0, 2], [0, 5], [1, 3]]);
  harpCycle([4, 4], [[2, 2], [1, 2], [0, 0], [0, 5], [1, 2]]);
  harpCycle([4, 2], [[2, 4], [1, 3], [0, 2], [0, 7], [1, 3]]);
  harpCycle([5, 2], [[2, 2], [1, 2], [0, 2], [0, 5], [1, 2]]);
  harpCycle([5, 3], [[2, 0], [1, 3], [0, 3], [0, 7], [1, 0]]);
  harpCycle([3, 0], [[2, 2], [1, 3], [0, 2], [0, 10], [1, 3]]);
  harpCycle([5, 0], [[2, 0], [1, 3], [0, 0], [0, 7], [1, 0]]);
  harpCycle([4, 0], [[2, 2], [1, 2], [0, 0], [0, 5], [1, 2]]);
  // Parte B · Cascada celta en el registro agudo (trastes 5–12)
  harpCycle([3, 0], [[2, 7], [1, 7], [0, 10], [0, 14], [1, 10]]);
  harpCycle([5, 3], [[2, 7], [1, 8], [0, 10], [0, 12], [1, 8]]);
  harpCycle([4, 0], [[2, 6], [1, 5], [0, 9], [0, 12], [1, 5]]);
  harpCycle([3, 0], [[2, 2], [1, 3], [0, 2], [0, 5], [0, 10]]);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 2]], [], [[2, 2]], [[1, 3]], [[0, 10]], []);
  return buildFromSteps('Arpegio de Arpa · Campanella en Re mayor', 18, steps);
}

/* ============================================================================
 * 12. Estudio en La menor · Op. 241 (Arpegio Lírico) — Ferdinando Carulli
 * ============================================================================ */
function buildCarulliOp241(): StoredScore {
  const steps: Pluck[][] = [];
  // Parte A · La menor en 6/8 clásico (p-i-m-a-m-i)
  const partA = () => {
    pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, 0], 2); // Am
    pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, 0], 2); // E7
    pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, 5], 2); // Am alto
    pushPimami(steps, [3, 0], [2, 2], [1, 3], [0, 1], 2); // Dm
    pushPimami(steps, [4, 3], [2, 0], [1, 1], [0, 3], 2); // C
    pushPimami(steps, [5, 3], [2, 0], [1, 0], [0, 1], 2); // G7
    pushPimami(steps, [4, 3], [2, 0], [1, 1], [0, 0], 1); // C
    pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, 4], 1); // E7
    pushPimami(steps, [4, 0], [2, 2], [1, 1], [0, 0], 2); // Am
  };
  // Parte B · Serenata en La mayor luminoso
  const partB = () => {
    pushPimami(steps, [4, 0], [2, 2], [1, 2], [0, 0], 2); // A
    pushPimami(steps, [3, 0], [2, 2], [1, 3], [0, 2], 2); // D
    pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, 4], 2); // E7
    pushPimami(steps, [4, 0], [2, 2], [1, 2], [0, 5], 2); // A alto
    pushPimami(steps, [3, 0], [2, 2], [1, 3], [0, 5], 2); // D alto
    pushPimami(steps, [5, 0], [2, 1], [1, 0], [0, 0], 2); // E7
  };
  partA();
  partB();
  partA();
  steps.push([[4, 0], [3, 2], [2, 2], [1, 1], [0, 0]], [], [], [], [], []);
  return buildFromSteps('Estudio Op. 241 · Arpegio en La menor (Carulli)', 18, steps);
}

/* ============================================================================
 * 13. La Catedral — I. Preludio Saudade (Arpegio) — Agustín Barrios Mangoré
 * ============================================================================ */
function buildLaCatedralPreludio(): StoredScore {
  const steps: Pluck[][] = [];
  // Arpegio solemne en Si menor con melodía expresiva en la voz superior
  const saudadeBar = (bass: Pluck, low: Pluck, mid: Pluck, mel1: Pluck, mel2?: Pluck) => {
    steps.push([bass, mel1], [low], [mid], mel2 ? [mel2] : [mel1], [mid], [low]);
  };
  // Exposición solemne (Si menor)
  saudadeBar([4, 2], [3, 4], [2, 4], [1, 3], [0, 2]);
  saudadeBar([4, 2], [3, 4], [2, 4], [0, 2], [0, 5]);
  saudadeBar([5, 0], [3, 2], [2, 0], [0, 3], [0, 2]);
  saudadeBar([5, 2], [3, 4], [2, 3], [0, 2], [1, 2]);
  saudadeBar([4, 2], [3, 4], [2, 4], [0, 7], [0, 5]);
  saudadeBar([5, 3], [3, 0], [2, 0], [0, 7], [0, 3]);
  saudadeBar([3, 0], [2, 2], [1, 3], [0, 5], [0, 2]);
  saudadeBar([5, 2], [3, 4], [2, 3], [0, 2], [0, 6]);
  // Sección central luminosa en Re mayor / Sol mayor
  saudadeBar([3, 0], [2, 2], [1, 3], [0, 10], [0, 9]);
  saudadeBar([4, 0], [2, 2], [1, 2], [0, 9], [0, 7]);
  saudadeBar([4, 2], [2, 4], [1, 3], [0, 7], [0, 5]);
  saudadeBar([5, 3], [2, 0], [1, 0], [0, 7], [0, 10]);
  saudadeBar([5, 0], [2, 0], [1, 0], [0, 12], [0, 10]);
  saudadeBar([5, 2], [2, 3], [1, 2], [0, 9], [0, 6]);
  // Retorno contemplativo y cierre de catedral
  saudadeBar([4, 2], [3, 4], [2, 4], [0, 7], [0, 5]);
  saudadeBar([5, 0], [3, 2], [2, 0], [0, 3], [0, 2]);
  saudadeBar([5, 2], [3, 4], [2, 3], [0, 2], [1, 2]);
  saudadeBar([4, 2], [3, 4], [2, 4], [1, 3], [0, 2]);
  steps.push([[4, 2], [3, 4], [2, 4], [1, 3], [0, 2]], [], [], [], [], []);
  return buildFromSteps('La Catedral · Preludio Saudade (Agustín Barrios)', 18, steps);
}

/* ============================================================================
 * 14. Arpegio Nocturno en Re menor (6 Cuerdas Continuas · Concierto)
 * ============================================================================ */
function buildArpegioNocturnoDm(): StoredScore {
  const steps: Pluck[][] = [];
  // Patrón envolvente de 8 pulsos: bajo -> 4ª -> 3ª -> 2ª -> 1ª -> 2ª -> 3ª -> 4ª
  const wave6 = (b: Pluck, s4: Pluck, s3: Pluck, s2: Pluck, s1: Pluck, reps = 2) => {
    for (let r = 0; r < reps; r++) {
      steps.push([b], [s4], [s3], [s2], [s1], [s2], [s3], [s4]);
    }
  };
  // Parte A · Re menor profundo
  wave6([3, 0], [2, 2], [1, 3], [0, 1], [0, 5], 2); // Dm
  wave6([4, 1], [3, 3], [2, 3], [1, 3], [0, 1], 2); // Bb
  wave6([5, 3], [3, 0], [2, 3], [1, 3], [0, 3], 2); // Gm
  wave6([4, 0], [3, 2], [2, 0], [1, 2], [0, 0], 2); // A7
  wave6([5, 1], [3, 3], [2, 2], [1, 1], [0, 5], 2); // F
  wave6([4, 3], [3, 2], [2, 0], [1, 1], [0, 3], 2); // C
  wave6([5, 3], [3, 0], [2, 3], [1, 3], [0, 6], 2); // Gm alto
  wave6([4, 0], [3, 2], [2, 2], [1, 2], [0, 5], 2); // A7 alto
  // Parte B · Contraste luminoso en Re mayor
  wave6([3, 0], [2, 2], [1, 3], [0, 2], [0, 5], 2); // D
  wave6([4, 2], [3, 4], [2, 4], [1, 3], [0, 7], 2); // Bm
  wave6([5, 3], [3, 0], [2, 0], [1, 3], [0, 7], 2); // G
  wave6([4, 0], [3, 2], [2, 2], [1, 2], [0, 5], 2); // A
  // Reprise A' y Coda en Re menor
  wave6([3, 0], [2, 2], [1, 3], [0, 1], [0, 5], 2);
  wave6([5, 3], [3, 0], [2, 3], [1, 3], [0, 3], 1);
  wave6([4, 0], [3, 2], [2, 0], [1, 2], [0, 0], 1);
  steps.push([[3, 0], [2, 2], [1, 3], [0, 1]], [], [], [], [], [], [], []);
  return buildFromSteps('Arpegio Nocturno en Re menor (6 Cuerdas)', 16, steps);
}

export const CLASSICAL_ARPEGGIOS: MelodyPreset[] = [
  makePreset({
    id: 'arpegio-villa-lobos-1',
    title: 'Estudio n.º 1 (Arpegio de Concierto)',
    composer: 'Heitor Villa-Lobos',
    subtitle: 'Arpegio completo de 6 cuerdas con descenso cromático y ascenso al traste 12',
    group: 'arpegios' as MelodyGroup,
    tempo: 196,
    columns: 16,
    sectionHeadings: { 0: 'I · Descenso cromático en Mi menor', 14: 'II · Clímax agudo y Coda' },
    build: buildVillaLobosEstudio1,
  }),
  makePreset({
    id: 'arpegio-brouwer-6',
    title: 'Estudio Sencillo n.º VI (Arpegio)',
    composer: 'Leo Brouwer',
    subtitle: 'Arpegio contemporáneo hipnótico con cuerdas al aire y desarrollo completo',
    group: 'arpegios' as MelodyGroup,
    tempo: 168,
    columns: 16,
    sectionHeadings: { 0: 'I · Acordes resonantes', 8: 'II · Desarrollo armónico', 12: 'III · Reprise' },
    build: buildBrouwerEstudio6,
  }),
  makePreset({
    id: 'arpegio-carcassi-60-3',
    title: 'Estudio Op. 60 n.º 3 (Arpegio en Do)',
    composer: 'Matteo Carcassi',
    subtitle: 'Arpegio romántico completo (A–B–A’) con melodía cantabile en el anular',
    group: 'arpegios' as MelodyGroup,
    tempo: 132,
    columns: 18,
    sectionHeadings: { 0: 'A · Do mayor', 4: 'B · La menor y Fa mayor', 7: 'A’ · Reprise y Coda' },
    build: buildCarcassiOp60No3,
  }),
  makePreset({
    id: 'arpegio-carcassi-60-7',
    title: 'Estudio Op. 60 n.º 7 (Arpegio Veloz)',
    composer: 'Matteo Carcassi',
    subtitle: 'Arpegio enérgico p-i-m-i en La menor con modulación a Do mayor y final',
    group: 'arpegios' as MelodyGroup,
    tempo: 204,
    columns: 16,
    sectionHeadings: { 0: 'A · La menor', 4: 'B · Do mayor y desarrollo', 8: 'A’ · Cierre' },
    build: buildCarcassiOp60No7,
  }),
  makePreset({
    id: 'arpegio-bach-846',
    title: 'Preludio n.º 1 en Do mayor (BWV 846)',
    composer: 'J. S. Bach',
    subtitle: 'El arpegio más célebre del repertorio clásico · 21 compases completos',
    group: 'arpegios' as MelodyGroup,
    tempo: 148,
    columns: 16,
    sectionHeadings: { 0: 'Exposición en Do mayor', 10: 'Modulación a Sol y Re menor', 18: 'Pedal de Sol y Final' },
    build: buildBachPreludio846,
  }),
  makePreset({
    id: 'arpegio-giuliani-suite',
    title: 'Suite de Arpegios (Op. 1 · 6 Patrones)',
    composer: 'Mauro Giuliani',
    subtitle: '6 patrones clásicos completos (p-i-m-a, p-a-m-i, ola, cruzado, pinza y concierto)',
    group: 'arpegios' as MelodyGroup,
    tempo: 156,
    columns: 16,
    sectionHeadings: {
      0: 'I · Ascendente (p-i-m-a) y Descendente',
      6: 'II · Ola y Cruzado',
      12: 'III · Pinza simultánea y Concierto',
    },
    build: buildGiulianiSuite,
  }),
  makePreset({
    id: 'arpegio-sor-vals-em',
    title: 'Estudio en Mi menor (Arpegio de Vals)',
    composer: 'Fernando Sor',
    subtitle: 'Arpegio fluido p-i-m-a-m-i en 3/4 · Completo con modulación a Sol mayor',
    group: 'arpegios' as MelodyGroup,
    tempo: 126,
    columns: 18,
    sectionHeadings: { 0: 'A · Mi menor', 5: 'B · Sol mayor', 9: 'A’ · Reprise' },
    build: buildSorArpegioVals,
  }),
  makePreset({
    id: 'arpegio-sor-bajo-melodico',
    title: 'Estudio Op. 31 n.º 19 (Bajo Melódico)',
    composer: 'Fernando Sor',
    subtitle: 'Melodía cantada por el pulgar en cuerdas graves bajo arpegios cristalinos',
    group: 'arpegios' as MelodyGroup,
    tempo: 118,
    columns: 18,
    sectionHeadings: { 0: 'A · Do mayor', 3: 'B · Desarrollo cromático', 5: 'A’ · Cierre' },
    build: buildSorBajoMelodico,
  }),
  makePreset({
    id: 'arpegio-bach-cello-1',
    title: 'Preludio Suite n.º 1 en Sol (BWV 1007)',
    composer: 'J. S. Bach',
    subtitle: 'Arpegio barroco ondulante completo adaptado íntegramente a guitarra solista',
    group: 'arpegios' as MelodyGroup,
    tempo: 164,
    columns: 16,
    sectionHeadings: { 0: 'I · Exposición en Sol', 7: 'II · Desarrollo barroco', 13: 'III · Pedal de Re y Final' },
    build: buildBachCelloSuite1,
  }),
  makePreset({
    id: 'arpegio-andaluz-flamenco',
    title: 'Gran Arpegio Español (Cadencia Andaluza)',
    composer: 'Tradicional Flamenco Clásico',
    subtitle: 'Arpegio doble p-i-m-a-m-i, falseta frigia, barrido de 6 cuerdas y remate',
    group: 'arpegios' as MelodyGroup,
    tempo: 152,
    columns: 18,
    sectionHeadings: { 0: 'I · Cadencia Andaluza', 5: 'II · Falseta Frigia', 8: 'III · 6 Cuerdas y Remate' },
    build: buildArpegioAndaluz,
  }),
  makePreset({
    id: 'arpegio-arpa-campanella',
    title: 'Arpegio de Arpa (Campanella en Re)',
    composer: 'Estilo Celta / Barroco',
    subtitle: 'Técnica campanella de cuerdas resonantes como arpa con cascada aguda',
    group: 'arpegios' as MelodyGroup,
    tempo: 136,
    columns: 18,
    sectionHeadings: { 0: 'A · Campanella en posición abierta', 5: 'B · Cascada aguda' },
    build: buildArpegioArpaCampanella,
  }),
  makePreset({
    id: 'arpegio-carulli-241',
    title: 'Estudio Op. 241 (Arpegio Lírico 6/8)',
    composer: 'Ferdinando Carulli',
    subtitle: 'Clásico de conservatorio completo (A La menor · B La mayor · Da Capo)',
    group: 'arpegios' as MelodyGroup,
    tempo: 134,
    columns: 18,
    sectionHeadings: { 0: 'A · La menor', 5: 'B · La mayor', 9: 'A’ · Da Capo' },
    build: buildCarulliOp241,
  }),
  makePreset({
    id: 'arpegio-la-catedral-preludio',
    title: 'La Catedral · I. Preludio Saudade',
    composer: 'Agustín Barrios Mangoré',
    subtitle: 'Arpegio solemne de concierto en Si menor con melodía expresiva completa',
    group: 'arpegios' as MelodyGroup,
    tempo: 96,
    columns: 18,
    sectionHeadings: { 0: 'I · Si menor solemne', 3: 'II · Re mayor luminoso', 5: 'III · Retorno contemplativo' },
    build: buildLaCatedralPreludio,
  }),
  makePreset({
    id: 'arpegio-nocturno-dm',
    title: 'Arpegio Nocturno en Re menor (6 Cuerdas)',
    composer: 'Estudio Romántico de Concierto',
    subtitle: 'Oleaje continuo de 6 cuerdas ida y vuelta · Re menor, Re mayor y coda',
    group: 'arpegios' as MelodyGroup,
    tempo: 158,
    columns: 16,
    sectionHeadings: { 0: 'A · Re menor profundo', 8: 'B · Contraste en Re mayor', 12: 'A’ · Reprise y Coda' },
    build: buildArpegioNocturnoDm,
  }),
];
