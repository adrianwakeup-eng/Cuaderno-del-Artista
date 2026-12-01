import type { ImageFret } from './scoreImage';
import { GuitarStaff } from './GuitarStaff';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';

const strings = [
  { label: 'Mi agudo', name: 'Mi', color: '#71bdff' },
  { label: 'Si', name: 'Si', color: '#ff7474' },
  { label: 'Sol', name: 'Sol', color: '#ffe269' },
  { label: 'Re', name: 'Re', color: '#c396ff' },
  { label: 'La', name: 'La', color: '#ffad65' },
  { label: 'Mi grave', name: 'Mi', color: '#3977d7' },
];
const storageKey = 'cuaderno-artista-partitura-guitarra';
const staveCount = 9;
const columns = 19;
const openPitches = [64, 59, 55, 50, 45, 40];
const pitchNames = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

function noteName(pitch: number) {
  return `${pitchNames[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}

function notesAt(frets: Score['frets'], position: number, columns: number) {
  const stave = Math.floor(position / columns);
  const column = position % columns;
  return openPitches.flatMap((pitch, string) => {
    const fret = frets[(stave * strings.length + string) * columns + column];
    return fret === undefined ? [] : [pitch + Number(fret)];
  });
}

const modes = { lines: 'Trastes', text: 'Texto libre', ink: 'Lápiz', move: 'Mover' };

type Point = { x: number; y: number };
type Mark = Point & { id: string } & ({ kind: 'text'; text: string } | { kind: 'ink'; points: Point[] });
type Boundary = { stave: number; column: number };
type BoundaryKind = 'tabStart' | 'tabEnd';
type Score = { title: string; tabStart?: Boundary; tabEnd?: Boundary; lines: string[]; frets: Record<number, string>; marks: Mark[] };
type Gesture = { pointer: number; id: string; start: Point; origin: Point; mode: 'ink' | 'move' };

function readBoundary(value: unknown, staveCount: number, columns: number): Boundary | undefined {
  if (!value || typeof value !== 'object' || !('stave' in value) || !('column' in value)) return;
  const { stave, column } = value;
  if (typeof stave === 'number' && Number.isInteger(stave) && stave >= 0 && stave < staveCount &&
      typeof column === 'number' && Number.isInteger(column) && column >= 0 && column <= columns) {
    return { stave, column };
  }
}

// Traditional melody with an arpeggiated accompaniment for solo guitar.
type Pluck = [string: number, fret: number];
const minor = [
  [7, 7, 7], [7, 5, 3], [3, 2, 0], [0, 3, 7],
  [12, 12, 12], [12, 10, 8], [8, 7, 5], [5, 7, 8],
  [7, 8, 7], [11, 8, 7], [7, 5, 3], [3, 2, 0],
  [2, 2, 2], [2, 3, 2], [0, 0, 0], [0],
];
const major = [
  [4, 4, 4], [4, 2, 0], [5, 4, 4], [4, 3, 4],
  [9, 9, 9], [9, 11, 9], [9, 7, 7], [7, 9, 11],
  [12, 12, 12], [12, 11, 10], [9, 9, 9], [9, 7, 5],
  [4, 4, 4], [5, 4, 2], [0, 0, 0], [0],
];
const romanceSystems = (minor.length + major.length) / 2;
const romanceColumns = 18;

function scoreLayout(page: ScorePage) {
  return page === 'example'
    ? { staveCount: romanceSystems, columns: romanceColumns }
    : { staveCount, columns };
}

function romanceExample(): Score {
  const frets: Score['frets'] = {};
  function addBar(bar: number, melody: number[], melodyString: number, inner: [Pluck, Pluck], bass: Pluck) {
    const system = Math.floor(bar / 2);
    const firstColumn = (bar % 2) * 9;
    function write(column: number, [string, fret]: Pluck) {
      frets[(system * strings.length + string) * romanceColumns + firstColumn + column] = String(fret);
    }
    write(0, bass);
    melody.forEach((fret, beat) => {
      write(beat * 3, [melodyString, fret]);
      inner.forEach((pluck, index) => write(melody.length === 1 ? 0 : beat * 3 + index + 1, pluck));
    });
  }

  minor.forEach((melody, bar) => {
    if (bar === 6 || bar === 7) addBar(bar, melody, 0, [[1, 5], [2, 5]], [5, 5]);
    else if (bar === 8 || bar === 9) addBar(bar, melody, 0, [[1, 7], [2, 8]], [5, 7]);
    else if (bar === 12 || bar === 13) addBar(bar, melody, 0, [[1, 0], [2, 2]], [4, 2]);
    else addBar(bar, melody, 0, [[1, 0], [2, 0]], bar === 14 ? [3, 2] : [5, 0]);
  });

  major.forEach((melody, bar) => {
    const index = minor.length + bar;
    if (bar === 2 || bar === 3) addBar(index, melody, 1, [[2, 2], [3, 4]], [4, 0]);
    else if (bar === 4 || bar === 5) addBar(index, melody, 0, [[1, 7], [2, 8]], [5, 7]);
    else if (bar >= 6 && bar <= 9) addBar(index, melody, 0, [[1, 9], [2, 9]], [5, 0]);
    else if (bar === 10 || bar === 11) addBar(index, melody, 0, [[1, 5], [2, 6]], [4, 0]);
    else if (bar === 12 || bar === 13) addBar(index, melody, 0, [[1, 4], [2, 2]], [4, 2]);
    else addBar(index, melody, 0, [[1, 0], [2, 1]], [5, 0]);
  });

  return {
    title: 'Romance anónimo', lines: Array<string>(romanceSystems * strings.length).fill(''), frets, marks: [],
    tabStart: { stave: 0, column: 0 }, tabEnd: { stave: romanceSystems - 1, column: romanceColumns },
  };
}

type ScorePage = 'example' | 'personal';

function loadScore(page: ScorePage): Score {
  const { staveCount, columns } = scoreLayout(page);
  const lineCount = staveCount * strings.length;
  const empty: Score = { title: '', lines: Array<string>(lineCount).fill(''), frets: {}, marks: [] };
  try {
    const value = JSON.parse(localStorage.getItem(scoreStorageKey(page)) ?? 'null');
    const lines = Array.isArray(value) ? value : value?.lines;
    if (Array.isArray(lines) && lines.length === lineCount && lines.every((line) => typeof line === 'string')) {
      const frets: Score['frets'] = {};
      if (value?.frets && typeof value.frets === 'object') {
        for (const [key, fret] of Object.entries(value.frets)) {
          const index = Number(key);
          if (Number.isInteger(index) && index >= 0 && index < lineCount * columns && typeof fret === 'string' && /^(?:[0-9]|1[0-9])$/.test(fret)) {
            frets[index] = fret;
          }
        }
      }
      const remaining = lines.map((line, index) => {
        const numbers = line.trim().split(/[\s,–—-]+/);
        if (value?.frets || numbers.length > columns || !numbers.every((fret) => /^(?:[0-9]|1[0-9])$/.test(fret))) return line;
        numbers.forEach((fret, column) => { frets[index * columns + column] = fret; });
        return '';
      });
      const tabEnd = value?.tabEnd;
      return { title: typeof value?.title === 'string' ? value.title : '', tabStart: value?.tabStart === true ? { stave: 0, column: 0 } : readBoundary(value?.tabStart, staveCount, columns),
        tabEnd: readBoundary(typeof tabEnd === 'number' ? { stave: tabEnd, column: columns } : tabEnd, staveCount, columns), lines: remaining, frets, marks: Array.isArray(value?.marks) ? value.marks : [] };
    }
  } catch {
    // The sheet can still be edited when storage is unavailable.
  }
  return page === 'example' ? romanceExample() : empty;
}

function pagePoint(event: PointerEvent<SVGSVGElement>): Point {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(420, (event.clientX - bounds.left) * 420 / bounds.width)),
    y: Math.max(0, Math.min(594, (event.clientY - bounds.top) * 594 / bounds.height)),
  };
}

type GuitarScoreProps = {
  onClose: () => void;
  onPlay: (notes: number[]) => void;
  onExport: (notes: number[][], secondsPerBeat: number) => Promise<Blob>;
  tempo: number;
  onTempoChange: (value: number) => void;
};

function scoreStorageKey(page: ScorePage) {
  return page === 'example' ? `${storageKey}-romance-completo` : storageKey;
}

export function GuitarScore(props: GuitarScoreProps) {
  const [page, setPage] = useState<ScorePage>('example');
  return <ScoreSheet key={page} {...props} page={page} onChangePage={setPage} />;
}

function ScoreSheet({ onClose, onPlay, onExport, tempo, onTempoChange, page, onChangePage }: GuitarScoreProps & {
  page: ScorePage;
  onChangePage: (page: ScorePage) => void;
}) {
  const { staveCount, columns } = scoreLayout(page);
  const dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [score, setScore] = useState(() => loadScore(page));
  const [placement, setPlacement] = useState<BoundaryKind | null>(null);
  const [mode, setMode] = useState<keyof typeof modes>('lines');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [transcription, setTranscription] = useState<ImageFret[][] | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<number | null>(null);
  const selectionDrag = useRef<{ pointer: number; x: number; y: number } | null>(null);

  function isSelected(cell: number) {
    if (selectedCell === null) return false;
    if (selectionEnd === null) return selectedCell === cell;
    const firstRow = Math.floor(selectedCell / columns);
    const lastRow = Math.floor(selectionEnd / columns);
    const firstColumn = selectedCell % columns;
    const lastColumn = selectionEnd % columns;
    const row = Math.floor(cell / columns);
    const column = cell % columns;
    return row >= Math.min(firstRow, lastRow) && row <= Math.max(firstRow, lastRow)
      && column >= Math.min(firstColumn, lastColumn) && column <= Math.max(firstColumn, lastColumn);
  }

  function startSelection(event: PointerEvent<HTMLDivElement>) {
    if (mode !== 'lines' || placement || event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.tabCell === undefined) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.select();
    setSelectedCell(Number(target.dataset.tabCell));
    setSelectionEnd(null);
    selectionDrag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function extendSelection(event: PointerEvent<HTMLDivElement>) {
    const drag = selectionDrag.current;
    if (!drag || drag.pointer !== event.pointerId || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    if (hit instanceof HTMLInputElement && hit.dataset.tabCell !== undefined && event.currentTarget.contains(hit)) {
      setSelectionEnd(Number(hit.dataset.tabCell));
    }
  }
  const [insertFret, setInsertFret] = useState(0);
  const [reader, setReader] = useState<{ position: number; end: number; playing: boolean } | null>(null);
  const selectedString = selectedCell === null ? 0 : Math.floor(selectedCell / columns) % strings.length;
  const draft = score.marks.find((mark) => mark.id === draftId && mark.kind === 'text');

  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);

  useEffect(() => {
    if (!reader?.playing) return;
    const notes = notesAt(score.frets, reader.position, columns);
    if (notes.length) onPlayRef.current(notes);
    const system = Math.floor(reader.position / columns);
    dialog.current?.querySelectorAll('.tarot-score-system')[system]?.scrollIntoView({ block: 'nearest' });
    const timer = window.setTimeout(() => {
      setReader(reader.position + 1 < reader.end ? { ...reader, position: reader.position + 1 } : null);
    }, 60000 / Math.max(30, Math.min(240, tempo)));
    return () => window.clearTimeout(timer);
  }, [reader, tempo, score.frets, columns]);

  function scoreRange() {
    const positions = Object.keys(score.frets).map((key) => {
      const cell = Number(key);
      return Math.floor(cell / (strings.length * columns)) * columns + cell % columns;
    });
    const start = score.tabStart ? score.tabStart.stave * columns + score.tabStart.column : 0;
    const end = score.tabEnd ? score.tabEnd.stave * columns + score.tabEnd.column : Math.max(-1, ...positions) + 1;
    return { start, end, notes: Array.from({ length: Math.max(0, end - start) }, (_, index) => notesAt(score.frets, start + index, columns)) };
  }

  function importStart() {
    const lastFret = Math.max(-1, ...Object.keys(score.frets).map(Number));
    const lastLine = score.lines.reduce((last, line, index) => line.trim() ? index : last, -1);
    return 1 + Math.floor(Math.max(lastLine, Math.floor(lastFret / columns)) / strings.length);
  }

  async function analyzeFile() {
    if (!file || importing) return;
    const remaining = (staveCount - importStart()) * columns;
    if (remaining <= 0) {
      setStatus('La hoja no tiene sistemas vacíos para añadir otra partitura.');
      return;
    }
    setImporting(true);
    setTranscription(null);
    try {
      const { readScoreImage } = await import('./scoreImage');
      setTranscription(await readScoreImage(file, remaining));
      setStatus('Transcripción lista para añadir. Podrás corregirla en la tablatura.');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setStatus(message.startsWith('La ') || message.startsWith('No ') || message.startsWith('Selecciona ') || message.startsWith('Recorta ')
        ? message : 'No se pudo analizar la imagen en este navegador.');
    } finally {
      setImporting(false);
    }
  }

  function appendTranscription() {
    if (!transcription) return;
    const first = importStart();
    if (transcription.length > (staveCount - first) * columns) {
      setStatus('La transcripción ya no cabe en los sistemas disponibles.');
      return;
    }
    const frets = { ...score.frets };
    transcription.forEach((chord, position) => {
      const stave = first + Math.floor(position / columns);
      chord.forEach(({ string, fret }) => {
        frets[(stave * strings.length + string - 1) * columns + position % columns] = String(fret);
      });
    });
    setScore({ ...score, frets });
    setTranscription(null);
    setFile(null);
    setReader(null);
    setStatus('Partitura añadida.');
  }

  async function downloadMp3() {
    if (exporting) return;
    const { notes } = scoreRange();
    if (!notes.some((chord) => chord.length)) {
      setStatus('Añade al menos una nota en el tramo que quieres exportar.');
      return;
    }
    setExporting(true);
    try {
      const blob = await onExport(notes, 60 / Math.max(30, Math.min(240, tempo)));
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = (score.title.trim().replace(/[<>:"/\\|?*]/g, '-') || 'Partitura de guitarra') + '.mp3';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus('MP3 preparado.');
    } catch {
      setStatus('El navegador no pudo generar el MP3.');
    } finally {
      setExporting(false);
    }
  }

  function startReader() {
    if (reader) {
      if (!reader.playing) onPlay([]);
      setReader({ ...reader, playing: !reader.playing });
      return;
    }
    const { start, end, notes } = scoreRange();
    if (!notes.some((chord) => chord.length)) {
      setStatus('Añade números de traste entre las marcas de inicio y final para reproducir.');
      return;
    }
    onPlay([]);
    setStatus('');
    setReader({ position: start, end, playing: true });
  }

  function setFret(cell: number, fret: string) {
    setScore((current) => {
      const frets = { ...current.frets };
      if (fret) frets[cell] = fret;
      else delete frets[cell];
      return { ...current, frets };
    });
  }

  function save() {
    try {
      localStorage.setItem(scoreStorageKey(page), JSON.stringify(score));
      return true;
    } catch {
      return false;
    }
  }

  useEffect(() => {
    setStatus(save() ? '' : 'El navegador no pudo guardar la partitura.');
  }, [score]);

  function editMark(id: string, update: (mark: Mark) => Mark) {
    setScore((current) => ({ ...current, marks: current.marks.map((mark) => mark.id === id ? update(mark) : mark) }));
  }

  function addMark(mark: Mark) {
    setScore((current) => ({ ...current, marks: [...current.marks, mark] }));
  }

  function placeBoundary(kind: BoundaryKind, stave: number, column: number) {
    setScore((current) => ({ ...current, [kind]: { stave, column: column + (kind === 'tabEnd' ? 1 : 0) } }));
    setPlacement(null);
  }

  function pointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || gesture.current) return;
    const point = pagePoint(event);
    const id = event.target instanceof Element ? event.target.closest('[data-mark]')?.getAttribute('data-mark') : null;
    const mark = score.marks.find((item) => item.id === id);
    if (mode === 'text') {
      event.preventDefault();
      if (mark?.kind === 'text') {
        setDraftId(mark.id);
      } else {
        const newId = crypto.randomUUID();
        addMark({ ...point, id: newId, kind: 'text', text: '' });
        setDraftId(newId);
      }
    } else if (mode === 'ink' || (mode === 'move' && mark)) {
      event.currentTarget.setPointerCapture(event.pointerId);
      const active = mark && mode === 'move' ? mark : { ...point, id: crypto.randomUUID() };
      gesture.current = { pointer: event.pointerId, id: active.id, start: point, origin: active, mode };
      if (mode === 'ink') addMark({ ...active, kind: 'ink', points: [{ x: 0, y: 0 }] });
    }
  }

  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    const active = gesture.current;
    if (!active || active.pointer !== event.pointerId) return;
    const point = pagePoint(event);
    const dx = point.x - active.start.x;
    const dy = point.y - active.start.y;
    editMark(active.id, (mark) => active.mode === 'ink' && mark.kind === 'ink'
      ? { ...mark, points: [...mark.points, { x: dx, y: dy }] }
      : { ...mark, x: active.origin.x + dx, y: active.origin.y + dy });
  }

  return (
    <dialog ref={dialog} className="tarot-guitar-score-dialog" aria-labelledby="tarot-score-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <header className="tarot-guitar-score-toolbar">
        <h2 id="tarot-score-title">Notas de guitarra</h2>
        <div className="tarot-score-tools" role="group" aria-label="Herramientas de la partitura">
          <button type="button" aria-pressed={page === 'example'} onClick={() => {
            if (page !== 'example' && save()) onChangePage('example');
          }}>1 · Romance anónimo</button>
          <button type="button" aria-pressed={page === 'personal'} onClick={() => {
            if (page !== 'personal' && save()) onChangePage('personal');
          }}>2 · Mi partitura</button>
          {Object.entries(modes).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value}
              onClick={() => { setMode(value as keyof typeof modes); setDraftId(null); setPlacement(null); }}>{label}</button>
          ))}
          {(['tabStart', 'tabEnd'] as const).map((kind) => {
            const label = kind === 'tabStart' ? 'inicio TAB' : 'final';
            return (
              <div key={kind} className="tarot-tab-placement-tools">
                <button type="button" aria-pressed={placement === kind} onClick={() => {
                  setMode('lines');
                  setDraftId(null);
                  setPlacement(placement === kind ? null : kind);
                }}>{score[kind] ? `Mover ${label}` : `Insertar ${label}`}</button>
                {score[kind] && (
                  <button type="button" aria-label={`Quitar ${label}`} onClick={() => {
                    setScore((current) => ({ ...current, [kind]: undefined }));
                    setPlacement(null);
                  }}>×</button>
                )}
              </div>
            );
          })}
          <button type="button" onClick={() => setStatus(save() ? 'Partitura guardada.' : 'El navegador no pudo guardar la partitura.')}>Guardar</button>
          <button type="button" onClick={downloadMp3} disabled={exporting}>{exporting ? 'Generando MP3…' : 'Exportar MP3'}</button>
          <button type="button" onClick={onClose} autoFocus>Cerrar</button>
        </div>
        {placement ? (
          <p role="status">{placement === 'tabStart'
            ? 'Elige la casilla donde comienza la tablatura.'
            : 'Elige la última casilla. La doble barra quedará después de ella.'}</p>
        ) : status && <p role="status">{status}</p>}
        <div className="tarot-score-reader" role="group" aria-label="Lector de tablatura">
          <button type="button" onClick={startReader}>{reader?.playing ? 'Pausar' : reader ? 'Continuar' : 'Reproducir'}</button>
          <button type="button" disabled={!reader} onClick={() => setReader(null)}>Detener</button>
          <label>Tempo <input type="number" min="30" max="240" value={tempo}
            onChange={(event) => onTempoChange(Number(event.target.value))} onBlur={() => onTempoChange(Math.max(30, Math.min(240, tempo)))} /> BPM</label>
          <label>Nota
            <select value={insertFret} onChange={(event) => setInsertFret(Number(event.target.value))}>
              {Array.from({ length: 20 }, (_, fret) => (
                <option key={fret} value={fret}>{noteName(openPitches[selectedString] + fret)} · {fret}</option>
              ))}
            </select>
          </label>
          <button type="button" disabled={selectedCell === null || Boolean(reader?.playing)} onClick={() => {
            if (selectedCell === null) return;
            setFret(selectedCell, String(insertFret));
            onPlay([openPitches[selectedString] + insertFret]);
          }}>Insertar nota</button>
          <span>{selectedCell === null ? 'Selecciona una casilla para insertar una nota.' : `Cuerda ${strings[selectedString].label}`}</span>
        </div>
        <details className="tarot-score-import">
          <summary>Importar partitura desde imagen</summary>
          <div>
            <label>Imagen <input type="file" accept="image/png,image/jpeg,image/webp" disabled={importing}
              onChange={(event) => { setTranscription(null); setFile(event.target.files?.[0] ?? null); }} /></label>
            <button type="button" disabled={importing || !file} onClick={analyzeFile}>
              {importing ? 'Leyendo imagen…' : 'Leer tablatura sin conexión'}
            </button>
            {transcription && <button type="button" onClick={appendTranscription}>Añadir {transcription.length} pulsos</button>}
          </div>
          <p>Usa una imagen nítida de tablatura numérica de seis cuerdas. Revisa los trastes reconocidos después de importarla.</p>
        </details>
      </header>
      <div className="tarot-guitar-score-sheet" data-score-page={page}
        onPointerDown={startSelection} onPointerMove={extendSelection}
        onPointerUp={(event) => {
          if (selectionDrag.current?.pointer !== event.pointerId) return;
          extendSelection(event);
          selectionDrag.current = null;
        }}
        onLostPointerCapture={(event) => { if (selectionDrag.current?.pointer === event.pointerId) selectionDrag.current = null; }}
        aria-label={page === 'example' ? 'Partitura completa de Romance anónimo' : 'Hoja A4 con nueve diagramas de mástil'}>
        <div className="tarot-score-paper-title">
          <input type="text" aria-label="Título de la tablatura" title="Haz clic para editar el título"
            placeholder="Partitura para guitarra" value={score.title} maxLength={100}
            onChange={(event) => {
              const title = event.target.value;
              setScore((current) => ({ ...current, title }));
            }} />
          {page === 'example' && <small>Versión para guitarra sola · 32 compases</small>}
          <small>Pentagrama y tablatura · Cada columna equivale a un pulso · 0 = cuerda al aire</small>
        </div>
        {Array.from({ length: staveCount }, (_, stave) => (
          <Fragment key={stave}>
          {page === 'example' && (stave === 0 || stave === minor.length / 2) && (
            <h3>{stave === 0 ? 'A · Mi menor' : 'B · Mi mayor'}</h3>
          )}
          <div className="tarot-score-system" style={{ '--score-columns': columns } as CSSProperties}>
          {score.tabStart?.stave === stave && (
            <span className="tarot-score-start-bar" aria-hidden="true"
              style={{ '--boundary': score.tabStart.column / columns } as CSSProperties} />
          )}
          <GuitarStaff chords={Array.from({ length: columns }, (_, column) => notesAt(score.frets, stave * columns + column, columns))}
            activeColumn={reader && Math.floor(reader.position / columns) === stave ? reader.position % columns : null}
            startColumn={score.tabStart?.stave === stave ? score.tabStart.column : undefined}
            endColumn={score.tabEnd?.stave === stave ? score.tabEnd.column : undefined} />
          <div className="tarot-guitar-score-neck" data-placing={Boolean(placement)}
            role="group" aria-label={`Mástil ${stave + 1}`}
            onClick={(event) => {
              if (!placement || !(event.target instanceof HTMLInputElement)) return;
              const cell = event.target.dataset.tabCell;
              const bounds = event.target.getBoundingClientRect();
              const column = cell === undefined
                ? Math.min(columns - 1, Math.max(0, Math.floor((event.clientX - bounds.left) * columns / bounds.width)))
                : Number(cell) % columns;
              placeBoundary(placement, stave, column);
            }}>
            {score.tabStart?.stave === stave && (
              <span className="tarot-tab-clef" data-inline={score.tabStart.column > 0}
                style={{ '--boundary': score.tabStart.column / columns } as CSSProperties}
                aria-label="Inicio de tablatura"><span>T</span><span>A</span><span>B</span></span>
            )}
            {score.tabEnd?.stave === stave && (
              <span className="tarot-tab-final" style={{ '--boundary': score.tabEnd.column / columns } as CSSProperties}
                aria-label="Barra final" />
            )}
            {strings.map(({ label, name, color }, string) => {
              const index = stave * strings.length + string;
              return (
                <div key={label} className="tarot-guitar-score-string" style={{ '--string-ink': color } as CSSProperties}>
                  <span aria-hidden="true">{name}</span>
                  {score.lines[index] ? (
                  <input type="text" aria-label={`Mástil ${stave + 1}, cuerda ${label}`} tabIndex={mode === 'lines' ? 0 : -1}
                    spellCheck={false} value={score.lines[index]}
                    onChange={(event) => {
                      const value = event.target.value;
                      setScore((current) => ({ ...current, lines: current.lines.map((line, position) => position === index ? value : line) }));
                    }} />
                  ) : (
                    <div className="tarot-tab-cells">
                      {Array.from({ length: columns }, (_, column) => {
                        const cell = index * columns + column;
                        return (
                          <input key={column} type="text" inputMode="numeric" maxLength={2}
                            data-tab-cell={cell} data-filled={Boolean(score.frets[cell])}
                            data-playing={reader?.position === stave * columns + column}
                            data-selected={isSelected(cell)}
                            aria-label={`Mástil ${stave + 1}, cuerda ${label}, posición ${column + 1}`}
                            tabIndex={mode === 'lines' && column === 0 ? 0 : -1} value={score.frets[cell] ?? ''}
                            onFocus={(event) => { event.currentTarget.select(); setSelectedCell(cell); setSelectionEnd(null); }}
                            onChange={(event) => {
                              const fret = event.target.value;
                              if (!/^(?:[0-9]|1[0-9])?$/.test(fret)) return;
                              setFret(cell, fret);
                            }}
                            onKeyDown={(event) => {
                              if (placement && event.key === 'Enter') {
                                event.preventDefault();
                                placeBoundary(placement, stave, column);
                                return;
                              }
                              const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns, Enter: 1 };
                              const offset = offsets[event.key];
                              if (!offset) return;
                              if ((offset === -1 && column === 0) || (offset === 1 && column === columns - 1)) return;
                              const next = dialog.current?.querySelector<HTMLInputElement>(`[data-tab-cell="${cell + offset}"]`);
                              if (next) {
                                event.preventDefault();
                                next.focus();
                              }
                            }} />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </div>
          </Fragment>
        ))}
        <svg className="tarot-score-marks" data-mode={mode} viewBox="0 0 420 594" preserveAspectRatio="none" aria-label="Anotaciones libres"
          onPointerDown={pointerDown} onPointerMove={pointerMove}
          onLostPointerCapture={(event) => { if (gesture.current?.pointer === event.pointerId) gesture.current = null; }}>
          <rect width="420" height="594" fill="transparent" />
          {score.marks.map((mark) => (
            <g key={mark.id} data-mark={mark.id} transform={`translate(${mark.x} ${mark.y})`}>
              {mark.kind === 'text' ? (
                <text visibility={draftId === mark.id ? 'hidden' : undefined} dominantBaseline="hanging">{mark.text}</text>
              ) : (
                <polyline points={[...mark.points, ...(mark.points.length === 1 ? [{ x: .1, y: 0 }] : [])].map(({ x, y }) => `${x},${y}`).join(' ')} />
              )}
            </g>
          ))}
        </svg>
        {draft?.kind === 'text' && (
          <input key={draft.id} className="tarot-score-draft" style={{ left: `${draft.x / 4.2}%`, top: `${draft.y / 5.94}%` }}
            aria-label="Texto libre en la partitura" autoFocus value={draft.text}
            onChange={(event) => {
              const text = event.target.value;
              editMark(draft.id, (mark) => mark.kind === 'text' ? { ...mark, text } : mark);
            }}
            onBlur={() => {
              if (!draft.text.trim()) setScore((current) => ({ ...current, marks: current.marks.filter((mark) => mark.id !== draft.id) }));
              setDraftId((id) => id === draft.id ? null : id);
            }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        )}
      </div>
    </dialog>
  );
}
