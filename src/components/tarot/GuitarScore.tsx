import type { ImageFret } from './scoreImage';
import { AudioScoreImporter, type AudioScorePayload } from './AudioScoreImporter';
import type { BuiltGuitarTab, DetectedScaleInfo } from './audioToGuitarScore';
import { GuitarStaff } from './GuitarStaff';
import { TUNER_FREQUENCIES } from './GuitarTuner';
import { requestConfirm } from '../../utils/confirmDialog';
import {
  CLASSIC_MELODIES,
  CUSTOM_COLUMNS,
  CUSTOM_STAVE_COUNT,
  GUITAR_SCALES,
  SCALE_ROOTS,
  buildScaleMidiNotes,
  buildScaleScore,
  createEmptyCustomScore,
  deleteCustomMelodyScore,
  getScaleFretsByString,
  loadCustomMelodies,
  loadMelodyScore,
  resetPresetScore,
  saveCustomMelodies,
  saveMelodyScore,
  type CustomMelodyEntry,
  type GuitarScaleDef,
  type MelodyPreset,
  type ScoreMark,
  type ScorePoint,
  type StoredScore,
} from './guitarMelodies';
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
const openPitches = [64, 59, 55, 50, 45, 40];
const pitchNames = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

function noteName(pitch: number) {
  return `${pitchNames[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}

function notesAt(frets: StoredScore['frets'], position: number, columns: number, capo = 0) {
  const stave = Math.floor(position / columns);
  const column = position % columns;
  return openPitches.flatMap((pitch, string) => {
    const fret = frets[(stave * strings.length + string) * columns + column];
    return fret === undefined ? [] : [pitch + capo + Number(fret)];
  });
}

const modes = { lines: 'Trastes', text: 'Texto', ink: 'Lápiz', move: 'Mover' };

type BoundaryKind = 'tabStart' | 'tabEnd';
type ActiveDrawer = 'none' | 'melodies' | 'scales' | 'audio' | 'image' | 'export';
type MelodyFilter = 'all' | 'clasica' | 'baladas' | 'arpegios' | 'tremolo' | 'custom';
type Gesture = { pointer: number; id: string; start: ScorePoint; origin: ScorePoint; mode: 'ink' | 'move' };

function pagePoint(event: PointerEvent<SVGSVGElement>): ScorePoint {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(420, (event.clientX - bounds.left) * 420 / bounds.width)),
    y: Math.max(0, Math.min(594, (event.clientY - bounds.top) * 594 / bounds.height)),
  };
}

type GuitarScoreProps = {
  onClose: () => void;
  onPlay: (notes: number[]) => void;
  onExport: (notes: number[][], secondsPerBeat: number, exportHz: number) => Promise<Blob>;
  hz: number;
  onHzChange: (value: number) => void;
  tempo: number;
  onTempoChange: (value: number) => void;
};

export function GuitarScore(props: GuitarScoreProps) {
  const [customMelodies, setCustomMelodies] = useState<CustomMelodyEntry[]>(() => loadCustomMelodies());
  const [activeId, setActiveId] = useState<string>(CLASSIC_MELODIES[0].id);
  const [scoreVersion, setScoreVersion] = useState(0);
  const [drawer, setDrawer] = useState<ActiveDrawer>('melodies');
  const [newTitle, setNewTitle] = useState('');
  const [transientScale, setTransientScale] = useState<{
    key: string;
    score: StoredScore;
    subtitle: string;
  } | null>(null);

  const activePreset = transientScale ? undefined : CLASSIC_MELODIES.find((item) => item.id === activeId);
  const activeCustom = transientScale ? undefined : customMelodies.find((item) => item.id === activeId);

  function selectMelody(id: string) {
    setTransientScale(null);
    const preset = CLASSIC_MELODIES.find((item) => item.id === id);
    const custom = customMelodies.find((item) => item.id === id);
    setActiveId(id);
    if (preset) props.onTempoChange(preset.tempo);
    else if (custom) props.onTempoChange(custom.tempo);
    setDrawer('none');
  }

  function handleLoadScaleInSheet(scale: GuitarScaleDef, rootSemitone: number, rootLabel: string) {
    const built = buildScaleScore(scale, rootSemitone, rootLabel);
    setTransientScale({
      key: `scale-${scale.id}-${rootSemitone}-${Date.now()}`,
      score: built,
      subtitle: `${scale.formula} · ${scale.character}`,
    });
    props.onTempoChange(116);
    setDrawer('none');
  }

  function handleCreateCustom(requestedTitle?: string) {
    setTransientScale(null);
    const cleanTitle = (requestedTitle ?? newTitle).trim() || `Partitura ${customMelodies.length + 1}`;
    const entry: CustomMelodyEntry = {
      id: `custom-${Date.now()}`,
      title: cleanTitle,
      createdAt: new Date().toISOString(),
      tempo: props.tempo,
    };
    const nextList = [entry, ...customMelodies];
    setCustomMelodies(nextList);
    saveCustomMelodies(nextList);
    saveMelodyScore(entry.id, createEmptyCustomScore(cleanTitle));
    setNewTitle('');
    setActiveId(entry.id);
    setDrawer('none');
  }

  function handleCreateImportedAudioScore(payload: AudioScorePayload): string {
    setTransientScale(null);
    const cleanTitle = payload.title.trim() || `Audio transcrito ${customMelodies.length + 1}`;
    const existing = payload.existingId ? customMelodies.find((m) => m.id === payload.existingId) : undefined;
    const id = existing ? existing.id : `audio-${Date.now()}`;
    const entry: CustomMelodyEntry = {
      id,
      title: cleanTitle,
      subtitle: payload.subtitle,
      staveCount: payload.staveCount,
      columns: payload.columns,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      tempo: payload.tempo,
    };
    const nextList = existing
      ? customMelodies.map((item) => (item.id === id ? entry : item))
      : [entry, ...customMelodies];
    setCustomMelodies(nextList);
    saveCustomMelodies(nextList);
    saveMelodyScore(id, { ...payload.score, title: cleanTitle });
    setActiveId(id);
    setScoreVersion((v) => v + 1);
    props.onTempoChange(payload.tempo);
    setDrawer('none');
    return id;
  }

  function handleRenameCustom(id: string, title: string) {
    setCustomMelodies((current) => {
      const next = current.map((item) =>
        item.id === id ? { ...item, title: title.trim() || 'Sin título' } : item
      );
      saveCustomMelodies(next);
      return next;
    });
  }

  async function handleDeleteCustom(id: string) {
    if (customMelodies.length <= 1) return;
    const target = customMelodies.find((item) => item.id === id);
    const ok = await requestConfirm({
      title: '¿Eliminar esta partitura propia?',
      itemName: target?.title || 'Partitura personalizada',
      message: 'Se eliminará permanentemente esta partitura junto con todas sus notas, textos y trazos.',
      confirmLabel: 'Sí, eliminar partitura',
    });
    if (!ok) return;
    deleteCustomMelodyScore(id);
    const nextList = customMelodies.filter((item) => item.id !== id);
    setCustomMelodies(nextList);
    saveCustomMelodies(nextList);
    if (activeId === id) {
      setActiveId(nextList[0]?.id ?? CLASSIC_MELODIES[0].id);
    }
  }

  return (
    <ScoreSheet
      key={transientScale ? transientScale.key : `${activeId}:${scoreVersion}`}
      {...props}
      melodyId={transientScale ? transientScale.key : activeId}
      preset={activePreset}
      customMeta={activeCustom}
      transientScale={transientScale}
      customMelodies={customMelodies}
      drawer={drawer}
      onChangeDrawer={setDrawer}
      onSelectMelody={selectMelody}
      onLoadScaleInSheet={handleLoadScaleInSheet}
      newTitle={newTitle}
      onChangeNewTitle={setNewTitle}
      onCreateCustom={handleCreateCustom}
      onCreateImportedAudio={handleCreateImportedAudioScore}
      onRenameCustom={handleRenameCustom}
      onDeleteCustom={handleDeleteCustom}
    />
  );
}

function ScoreSheet({
  onClose,
  onPlay,
  onExport,
  hz,
  onHzChange,
  tempo,
  onTempoChange,
  melodyId,
  preset,
  customMeta,
  transientScale,
  customMelodies,
  drawer,
  onChangeDrawer,
  onSelectMelody,
  onLoadScaleInSheet,
  newTitle,
  onChangeNewTitle,
  onCreateCustom,
  onCreateImportedAudio,
  onRenameCustom,
  onDeleteCustom,
}: GuitarScoreProps & {
  melodyId: string;
  preset?: MelodyPreset;
  customMeta?: CustomMelodyEntry;
  transientScale: { key: string; score: StoredScore; subtitle: string } | null;
  customMelodies: CustomMelodyEntry[];
  drawer: ActiveDrawer;
  onChangeDrawer: (drawer: ActiveDrawer) => void;
  onSelectMelody: (id: string) => void;
  onLoadScaleInSheet: (scale: GuitarScaleDef, rootSemitone: number, rootLabel: string) => void;
  newTitle: string;
  onChangeNewTitle: (value: string) => void;
  onCreateCustom: (title?: string) => void;
  onCreateImportedAudio: (payload: AudioScorePayload) => string;
  onRenameCustom: (id: string, title: string) => void;
  onDeleteCustom: (id: string) => void;
}) {
  const columns = transientScale
    ? CUSTOM_COLUMNS
    : preset
      ? preset.columns
      : (customMeta?.columns ?? CUSTOM_COLUMNS);

  const dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [score, setScore] = useState<StoredScore>(() =>
    transientScale
      ? transientScale.score
      : loadMelodyScore(melodyId, preset, customMeta?.title ?? 'Mi partitura', customMeta?.columns)
  );
  const staveCount = transientScale
    ? Math.max(1, Math.round(transientScale.score.lines.length / strings.length))
    : preset
      ? preset.staveCount
      : Math.max(CUSTOM_STAVE_COUNT, Math.round(score.lines.length / strings.length));
  const scoreCapo = score.capo ?? 0;
  const [placement, setPlacement] = useState<BoundaryKind | null>(null);
  const [mode, setMode] = useState<keyof typeof modes>('lines');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportHz, setExportHz] = useState<number>(hz);
  const [transcription, setTranscription] = useState<ImageFret[][] | null>(null);

  useEffect(() => {
    setExportHz(hz);
  }, [hz]);

  // Ensure top drawers are always visible immediately even when scrolled down a long score
  useEffect(() => {
    if (drawer !== 'none' && drawer !== 'export') {
      dialog.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [drawer]);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<number | null>(null);
  const selectionDrag = useRef<{ pointer: number; x: number; y: number } | null>(null);

  // Library search & category filter
  const [melodyFilter, setMelodyFilter] = useState<MelodyFilter>('all');
  const [melodySearch, setMelodySearch] = useState('');

  // Interactive Scales state
  const [scaleRoot, setScaleRoot] = useState<number>(4); // Mi (E)
  const [selectedScaleId, setSelectedScaleId] = useState<string>(GUITAR_SCALES[1].id); // Menor Natural
  const scalePreviewTimer = useRef<number[]>([]);

  const selectedScale = GUITAR_SCALES.find((s) => s.id === selectedScaleId) ?? GUITAR_SCALES[0];
  const selectedRootMeta = SCALE_ROOTS.find((r) => r.semitone === scaleRoot) ?? SCALE_ROOTS[0];

  function stopScalePreview() {
    scalePreviewTimer.current.forEach((id) => window.clearTimeout(id));
    scalePreviewTimer.current = [];
  }

  function previewSelectedScale(scale: GuitarScaleDef, rootSemitone: number) {
    stopScalePreview();
    const notes = buildScaleMidiNotes(scale, rootSemitone);
    notes.forEach((midi, idx) => {
      const id = window.setTimeout(() => {
        onPlayRef.current([midi]);
      }, idx * 210);
      scalePreviewTimer.current.push(id);
    });
  }

  useEffect(() => () => stopScalePreview(), []);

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
    const notes = notesAt(score.frets, reader.position, columns, scoreCapo);
    if (notes.length) onPlayRef.current(notes);
    const system = Math.floor(reader.position / columns);
    dialog.current?.querySelectorAll('.tarot-score-system')[system]?.scrollIntoView({ block: 'nearest' });
    const timer = window.setTimeout(() => {
      setReader(reader.position + 1 < reader.end ? { ...reader, position: reader.position + 1 } : null);
    }, 60000 / Math.max(30, Math.min(800, tempo)));
    return () => window.clearTimeout(timer);
  }, [reader, tempo, score.frets, columns, scoreCapo]);

  function scoreRange() {
    const positions = Object.keys(score.frets).map((key) => {
      const cell = Number(key);
      return Math.floor(cell / (strings.length * columns)) * columns + cell % columns;
    });
    const start = score.tabStart ? score.tabStart.stave * columns + score.tabStart.column : 0;
    const end = score.tabEnd ? score.tabEnd.stave * columns + score.tabEnd.column : Math.max(-1, ...positions) + 1;
    return {
      start,
      end,
      notes: Array.from({ length: Math.max(0, end - start) }, (_, index) =>
        notesAt(score.frets, start + index, columns, scoreCapo)
      ),
    };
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

  function appendAudioTranscription(built: BuiltGuitarTab, effectiveBpm: number) {
    const hasExistingNotes = Object.keys(score.frets).length > 0;
    const startStave = hasExistingNotes ? importStart() : 0;
    const neededStaves = Math.max(staveCount, startStave + Math.ceil(built.steps.length / columns));
    const nextLines =
      neededStaves * strings.length > score.lines.length
        ? [...score.lines, ...Array<string>(neededStaves * strings.length - score.lines.length).fill('')]
        : score.lines;

    const nextFrets = { ...score.frets };
    built.steps.forEach((placements, pos) => {
      const stave = startStave + Math.floor(pos / columns);
      const col = pos % columns;
      placements.forEach(({ string: strIdx, fret }) => {
        nextFrets[(stave * strings.length + strIdx) * columns + col] = String(fret);
      });
    });

    const lastPos = Math.max(0, built.steps.length - 1);
    const nextEndStave = startStave + Math.floor(lastPos / columns);
    const nextEndCol = (lastPos % columns) + 1;

    setScore((current) => ({
      ...current,
      lines: nextLines,
      frets: nextFrets,
      capo: !hasExistingNotes ? built.score.capo : current.capo,
      tabStart: current.tabStart ?? { stave: 0, column: 0 },
      tabEnd: { stave: nextEndStave, column: nextEndCol },
    }));
    if (!hasExistingNotes) {
      onTempoChange(effectiveBpm);
    }
    setReader(null);
    onChangeDrawer('none');
    setStatus(`Audio transcrito añadido: ${built.noteCount} notas ubicadas en el mástil.`);
  }

  function handleOpenDetectedScale(detected: DetectedScaleInfo) {
    setScaleRoot(detected.rootSemitone);
    setSelectedScaleId(detected.scaleId);
    onChangeDrawer('scales');
  }

  async function downloadMp3(selectedHz = exportHz) {
    if (exporting) return;
    const { notes } = scoreRange();
    if (!notes.some((chord) => chord.length)) {
      setStatus('Añade al menos una nota en el tramo que quieres exportar.');
      onChangeDrawer('none');
      return;
    }
    setExporting(true);
    setStatus(`Generando MP3 en ${selectedHz} Hz…`);
    try {
      const blob = await onExport(notes, 60 / Math.max(30, Math.min(800, tempo)), selectedHz);
      const safeTitle = score.title.trim().replace(/[<>:"/\\|?*]/g, '-') || 'Partitura de guitarra';
      const fileName = `${safeTitle} (${selectedHz} Hz).mp3`;

      const electronSave = (window as unknown as {
        electronAPI?: {
          saveBinaryFile?: (
            bytes: Uint8Array,
            defaultName: string,
            options?: { title?: string; filterName?: string }
          ) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string; error?: string }>;
        };
      }).electronAPI?.saveBinaryFile;

      if (electronSave) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const res = await electronSave(bytes, fileName, {
          title: `Guardar partitura en MP3 (${selectedHz} Hz)`,
          filterName: 'Audio MP3',
        });
        if (res.canceled) {
          setStatus('Exportación cancelada.');
          return;
        }
        if (!res.saved) {
          throw new Error(res.error || 'No se pudo escribir el archivo MP3.');
        }
        setStatus(`✓ MP3 guardado en ${selectedHz} Hz (${fileName}).`);
        onChangeDrawer('none');
        return;
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus(`✓ MP3 descargado en ${selectedHz} Hz (${fileName}).`);
      onChangeDrawer('none');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setStatus(msg ? `Error al exportar MP3: ${msg}` : 'No se pudo generar el MP3.');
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
    if (transientScale) return true;
    return saveMelodyScore(melodyId, score);
  }

  useEffect(() => {
    if (transientScale) return;
    setStatus(save() ? '' : 'El navegador no pudo guardar la partitura.');
  }, [score]);

  function editMark(id: string, update: (mark: ScoreMark) => ScoreMark) {
    setScore((current) => ({ ...current, marks: current.marks.map((mark) => mark.id === id ? update(mark) : mark) }));
  }

  function addMark(mark: ScoreMark) {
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

  const query = melodySearch.trim().toLowerCase();
  const matchesQuery = (title: string, composer = '', subtitle = '') =>
    !query || `${title} ${composer} ${subtitle}`.toLowerCase().includes(query);

  const classicWorks = CLASSIC_MELODIES.filter(
    (m) => m.group === 'clasica' && matchesQuery(m.title, m.composer, m.subtitle)
  );
  const balladWorks = CLASSIC_MELODIES.filter(
    (m) => m.group === 'baladas' && matchesQuery(m.title, m.composer, m.subtitle)
  );
  const arpeggioWorks = CLASSIC_MELODIES.filter(
    (m) => m.group === 'arpegios' && matchesQuery(m.title, m.composer, m.subtitle)
  );
  const tremoloWorks = CLASSIC_MELODIES.filter(
    (m) => m.group === 'tremolo' && matchesQuery(m.title, m.composer, m.subtitle)
  );
  const filteredCustom = customMelodies.filter((m) => matchesQuery(m.title, '', m.subtitle ?? ''));
  const totalMelodies = CLASSIC_MELODIES.length + customMelodies.length;
  const fretsByString = getScaleFretsByString(selectedScale, scaleRoot);

  return (
    <dialog ref={dialog} className="tarot-guitar-score-dialog" aria-labelledby="tarot-score-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <header className="tarot-guitar-score-toolbar">
        {/* Fila 1: Marca, navegación principal y acciones de archivo */}
        <div className="tarot-score-topbar">
          <div className="tarot-score-brand">
            <span className="tarot-score-clef-badge" aria-hidden="true">𝄞</span>
            <h2 id="tarot-score-title">Notas de guitarra</h2>
          </div>

          <nav className="tarot-score-nav" aria-label="Secciones de partituras">
            <button
              type="button"
              className="tarot-score-nav-btn"
              aria-pressed={drawer === 'melodies'}
              onClick={() => onChangeDrawer(drawer === 'melodies' ? 'none' : 'melodies')}
            >
              <span>♪ Mis Melodías</span>
              <em className="tarot-score-count-pill">{totalMelodies}</em>
            </button>
            <button
              type="button"
              className="tarot-score-nav-btn"
              aria-pressed={drawer === 'scales'}
              title="Escalas musicales de la guitarra (diapasón interactivo, audio y partitura)"
              onClick={() => onChangeDrawer(drawer === 'scales' ? 'none' : 'scales')}
            >
              ♫ Escalas
            </button>
            <button
              type="button"
              className="tarot-score-nav-btn tarot-audio-import-btn"
              aria-pressed={drawer === 'audio'}
              title="Importar archivo MP3 / WAV y convertirlo automáticamente a partitura y mástil"
              onClick={() => onChangeDrawer(drawer === 'audio' ? 'none' : 'audio')}
            >
              🎵 Importar MP3
            </button>
            <button
              type="button"
              className="tarot-score-nav-btn"
              aria-pressed={drawer === 'image'}
              title="Importar una tablatura desde una imagen"
              onClick={() => onChangeDrawer(drawer === 'image' ? 'none' : 'image')}
            >
              🖼 Imagen
            </button>
            <button
              type="button"
              className="tarot-score-nav-btn tarot-score-new-btn"
              onClick={() => {
                save();
                onCreateCustom();
              }}
            >
              + Nueva
            </button>
          </nav>

          <div className="tarot-score-file-actions" role="group" aria-label="Archivo y exportación">
            {preset && (
              <button
                type="button"
                className="tarot-score-ghost-btn"
                title="Restaurar arreglo original de esta obra"
                onClick={async () => {
                  const ok = await requestConfirm({
                    title: '¿Restaurar la partitura original?',
                    itemName: preset.title,
                    message: 'Se descartarán los cambios, notas o trazos que hayas editado en esta obra.',
                    confirmLabel: 'Sí, restaurar',
                    tone: 'warning',
                  });
                  if (!ok) return;
                  resetPresetScore(preset.id);
                  setScore(preset.build());
                  setReader(null);
                  setStatus(`Partitura «${preset.title}» restaurada.`);
                }}
              >
                ↺ Restaurar
              </button>
            )}
            <button
              type="button"
              className="tarot-score-secondary-btn"
              onClick={() => setStatus(save() ? 'Partitura guardada.' : 'El navegador no pudo guardar la partitura.')}
            >
              Guardar
            </button>
            <button
              type="button"
              className="tarot-score-export-btn"
              aria-pressed={drawer === 'export'}
              onClick={() => {
                setExportHz(hz);
                onChangeDrawer(drawer === 'export' ? 'none' : 'export');
              }}
              disabled={exporting}
            >
              {exporting ? `Generando (${exportHz} Hz)…` : '↓ Exportar MP3'}
            </button>
            <button type="button" className="tarot-score-close-btn" onClick={onClose} autoFocus>
              ✕ Cerrar
            </button>
          </div>
        </div>

        {/* Fila 2: Consola de estudio (Reproductor · Modo de edición · Marcadores · Nota rápida) */}
        <div className="tarot-score-studio-bar">
          <div className="tarot-score-group tarot-score-transport" role="group" aria-label="Reproductor de tablatura">
            <button type="button" className="tarot-score-play-btn" onClick={startReader}>
              {reader?.playing ? '⏸ Pausar' : reader ? '▶ Continuar' : '▶ Reproducir'}
            </button>
            <button
              type="button"
              className="tarot-score-stop-btn"
              disabled={!reader}
              title="Detener reproducción"
              onClick={() => setReader(null)}
            >
              ⏹ Detener
            </button>
            <label className="tarot-score-tempo-pill">
              <span>Tempo</span>
              <input
                type="number"
                min="30"
                max="800"
                value={tempo}
                onChange={(event) => onTempoChange(Number(event.target.value))}
                onBlur={() => onTempoChange(Math.max(30, Math.min(800, Number.isFinite(tempo) ? tempo : 100)))}
              />
              <em>BPM</em>
            </label>
          </div>

          <div className="tarot-score-divider" aria-hidden="true" />

          <div className="tarot-score-segmented" role="group" aria-label="Modo de edición">
            {Object.entries(modes).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => { setMode(value as keyof typeof modes); setDraftId(null); setPlacement(null); }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="tarot-score-divider" aria-hidden="true" />

          <div className="tarot-score-markers" role="group" aria-label="Marcadores de tablatura">
            {(['tabStart', 'tabEnd'] as const).map((kind) => {
              const label = kind === 'tabStart' ? 'Inicio TAB' : 'Final';
              return (
                <div key={kind} className="tarot-tab-split-pill" data-active={placement === kind}>
                  <button
                    type="button"
                    aria-pressed={placement === kind}
                    onClick={() => {
                      setMode('lines');
                      setDraftId(null);
                      setPlacement(placement === kind ? null : kind);
                    }}
                  >
                    {score[kind] ? label : `+ ${label}`}
                  </button>
                  {score[kind] && (
                    <button
                      type="button"
                      className="tarot-tab-split-remove"
                      aria-label={`Quitar ${label}`}
                      title={`Quitar marca de ${label}`}
                      onClick={async () => {
                        const ok = await requestConfirm({
                          title: `¿Quitar marca de ${label}?`,
                          message: `Se quitará la marca de ${label} de la tablatura actual.`,
                          confirmLabel: 'Sí, quitar',
                        });
                        if (!ok) return;
                        setScore((current) => ({ ...current, [kind]: undefined }));
                        setPlacement(null);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="tarot-score-divider" aria-hidden="true" />

          <div className="tarot-score-note-insert" role="group" aria-label="Insertar nota rápida">
            <label className="tarot-score-select-pill">
              <span>Nota</span>
              <select value={insertFret} onChange={(event) => setInsertFret(Number(event.target.value))}>
                {Array.from({ length: 20 }, (_, fret) => (
                  <option key={fret} value={fret}>{noteName(openPitches[selectedString] + scoreCapo + fret)} · {fret}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="tarot-score-insert-btn"
              disabled={selectedCell === null || Boolean(reader?.playing)}
              onClick={() => {
                if (selectedCell === null) return;
                setFret(selectedCell, String(insertFret));
                onPlay([openPitches[selectedString] + scoreCapo + insertFret]);
              }}
            >
              + Insertar
            </button>
            <span className="tarot-score-hint">
              {selectedCell === null ? 'Toca una casilla' : `Cuerda ${strings[selectedString].label}`}
            </span>
          </div>

          <label
            className="tarot-score-freq-pill"
            title="Frecuencia de afinación (sincronizada con el afinador de la guitarra)"
          >
            <span className="tarot-score-freq-icon" aria-hidden="true">✧</span>
            <span>Frecuencia</span>
            <select
              aria-label="Frecuencia de afinación en Hz"
              value={hz}
              onChange={(event) => onHzChange(Number(event.target.value))}
            >
              {TUNER_FREQUENCIES.map((value) => (
                <option key={value} value={value}>{value} Hz</option>
              ))}
            </select>
          </label>
        </div>

        {(placement || status) && (
          <p className="tarot-score-status-banner" role="status">
            {placement
              ? placement === 'tabStart'
                ? 'Haz clic en la casilla donde comienza la tablatura.'
                : 'Haz clic en la última casilla. La doble barra final quedará después de ella.'
              : status}
          </p>
        )}
      </header>

      {/* ↓ Exportar MP3: modal centrado siempre visible sin importar el scroll */}
      {drawer === 'export' && (
        <div
          className="tarot-export-modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !exporting) onChangeDrawer('none');
          }}
        >
          <section
            className="tarot-export-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Exportar partitura a MP3"
          >
            <div className="tarot-export-modal-head">
              <div>
                <h3>↓ Exportar partitura a MP3</h3>
                <p>
                  Elige la frecuencia de afinación para guardar{' '}
                  <strong>{score.title.trim() || 'Partitura de guitarra'}</strong> a{' '}
                  <strong>{tempo} BPM</strong>.
                </p>
              </div>
              <button
                type="button"
                className="tarot-export-close-x"
                aria-label="Cerrar ventana de exportación"
                disabled={exporting}
                onClick={() => onChangeDrawer('none')}
              >
                ×
              </button>
            </div>

            <div className="tarot-export-freq-row">
              <span className="tarot-export-freq-label">Frecuencia del audio:</span>
              <div className="tarot-export-freq-pills" role="group" aria-label="Frecuencia para exportar MP3">
                {TUNER_FREQUENCIES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={exportHz === value}
                    disabled={exporting}
                    onClick={() => setExportHz(value)}
                  >
                    <strong>{value} Hz</strong>
                    {value === hz && <span>actual</span>}
                  </button>
                ))}
              </div>
            </div>

            <div className="tarot-export-modal-foot">
              <small className="tarot-export-filename-preview">
                Archivo: <strong>{(score.title.trim() || 'Partitura de guitarra')} ({exportHz} Hz).mp3</strong>
              </small>
              <div className="tarot-scale-actions">
                <button
                  type="button"
                  className="tarot-export-cancel-btn"
                  disabled={exporting}
                  onClick={() => onChangeDrawer('none')}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="tarot-audio-primary-btn"
                  disabled={exporting}
                  onClick={() => downloadMp3(exportHz)}
                >
                  {exporting ? `Generando MP3 en ${exportHz} Hz…` : `↓ Guardar MP3 (${exportHz} Hz)`}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 🖼 Importar partitura desde imagen (panel limpio y desplegable) */}
      {drawer === 'image' && (
        <section className="tarot-melodies-library tarot-melodies-panel tarot-image-import-panel" aria-label="Importar partitura desde imagen">
          <div className="tarot-melodies-header">
            <div>
              <h3>🖼 Importar tablatura desde imagen</h3>
              <p>Usa una captura nítida de tablatura numérica de seis cuerdas. Podrás corregir los trastes después de importarla.</p>
            </div>
            <div className="tarot-scale-actions">
              <label className="tarot-image-file-pill">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={importing}
                  onChange={(event) => { setTranscription(null); setFile(event.target.files?.[0] ?? null); }}
                />
                <span>{file ? file.name : 'Elegir imagen (PNG / JPG / WEBP)'}</span>
              </label>
              <button type="button" disabled={importing || !file} onClick={analyzeFile}>
                {importing ? 'Leyendo imagen…' : 'Leer tablatura sin conexión'}
              </button>
              {transcription && (
                <button type="button" className="tarot-audio-primary-btn" onClick={appendTranscription}>
                  ✓ Añadir {transcription.length} pulsos
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Mis Melodías (biblioteca ampliada con 32 obras completas + filtro y buscador) */}
      {drawer === 'melodies' && (
        <section className="tarot-melodies-library tarot-melodies-panel" aria-label="Mis Melodías">
          <div className="tarot-melodies-header">
            <div>
              <h3>♪ Mis Melodías · Repertorio Completo ({totalMelodies} partituras)</h3>
              <p>Explora {CLASSIC_MELODIES.length} obras completas con pentagrama y tablatura, o crea tus propias partituras editables.</p>
            </div>
            <form
              className="tarot-melodies-create"
              onSubmit={(event) => {
                event.preventDefault();
                save();
                onCreateCustom(newTitle);
              }}
            >
              <input
                type="text"
                value={newTitle}
                onChange={(event) => onChangeNewTitle(event.target.value)}
                placeholder="Nombre de nueva partitura..."
                maxLength={80}
              />
              <button type="submit">+ Añadir partitura</button>
            </form>
          </div>

          <div className="tarot-melodies-filterbar">
            <input
              type="search"
              className="tarot-melodies-search"
              value={melodySearch}
              onChange={(event) => setMelodySearch(event.target.value)}
              placeholder="Buscar obra, compositor o estilo (ej. Bach, Tárrega, Trémolo, Vals)..."
              aria-label="Buscar partitura"
            />
            <div className="tarot-melodies-tabs" role="tablist" aria-label="Categorías de repertorio">
              {([
                ['all', `Todas (${totalMelodies})`],
                ['arpegios', `Arpegios Clásicos (${CLASSIC_MELODIES.filter((m) => m.group === 'arpegios').length})`],
                ['clasica', `Clásicas y Barrocas (${CLASSIC_MELODIES.filter((m) => m.group === 'clasica').length})`],
                ['baladas', `Baladas, Cine y Latinas (${CLASSIC_MELODIES.filter((m) => m.group === 'baladas').length})`],
                ['tremolo', `Trémolos (${CLASSIC_MELODIES.filter((m) => m.group === 'tremolo').length})`],
                ['custom', `Propias (${customMelodies.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={melodyFilter === key}
                  onClick={() => setMelodyFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {(melodyFilter === 'all' || melodyFilter === 'arpegios') && arpeggioWorks.length > 0 && (
            <div className="tarot-melodies-section">
              <h4>Arpegios Clásicos de Concierto · Estudios y Preludios Largos ({arpeggioWorks.length})</h4>
              <div className="tarot-melodies-grid">
                {arpeggioWorks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="tarot-melody-card"
                    data-active={!transientScale && item.id === melodyId}
                    onClick={() => {
                      save();
                      onSelectMelody(item.id);
                    }}
                  >
                    <span className="tarot-melody-title">{item.title}</span>
                    <span className="tarot-melody-meta">{item.composer} · {item.tempo} BPM · {item.staveCount} sistemas</span>
                    <span className="tarot-melody-sub">{item.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(melodyFilter === 'all' || melodyFilter === 'clasica') && classicWorks.length > 0 && (
            <div className="tarot-melodies-section">
              <h4>Obras Clásicas, Españolas y Barrocas ({classicWorks.length})</h4>
              <div className="tarot-melodies-grid">
                {classicWorks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="tarot-melody-card"
                    data-active={!transientScale && item.id === melodyId}
                    onClick={() => {
                      save();
                      onSelectMelody(item.id);
                    }}
                  >
                    <span className="tarot-melody-title">{item.title}</span>
                    <span className="tarot-melody-meta">{item.composer} · {item.tempo} BPM · {item.staveCount} sistemas</span>
                    <span className="tarot-melody-sub">{item.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(melodyFilter === 'all' || melodyFilter === 'baladas') && balladWorks.length > 0 && (
            <div className="tarot-melodies-section">
              <h4>Baladas, Cine y Repertorio Latinoamericano ({balladWorks.length})</h4>
              <div className="tarot-melodies-grid">
                {balladWorks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="tarot-melody-card"
                    data-active={!transientScale && item.id === melodyId}
                    onClick={() => {
                      save();
                      onSelectMelody(item.id);
                    }}
                  >
                    <span className="tarot-melody-title">{item.title}</span>
                    <span className="tarot-melody-meta">{item.composer} · {item.tempo} BPM · {item.staveCount} sistemas</span>
                    <span className="tarot-melody-sub">{item.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(melodyFilter === 'all' || melodyFilter === 'tremolo') && tremoloWorks.length > 0 && (
            <div className="tarot-melodies-section">
              <h4>Trémolos Clásicos de Concierto · p-a-m-i ({tremoloWorks.length})</h4>
              <div className="tarot-melodies-grid">
                {tremoloWorks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="tarot-melody-card"
                    data-active={!transientScale && item.id === melodyId}
                    onClick={() => {
                      save();
                      onSelectMelody(item.id);
                    }}
                  >
                    <span className="tarot-melody-title">{item.title}</span>
                    <span className="tarot-melody-meta">{item.composer} · {item.tempo} BPM · {item.staveCount} sistemas</span>
                    <span className="tarot-melody-sub">{item.subtitle}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(melodyFilter === 'all' || melodyFilter === 'custom') && filteredCustom.length > 0 && (
            <div className="tarot-melodies-section">
              <h4>Mis Partituras Propias ({filteredCustom.length})</h4>
              <div className="tarot-melodies-grid">
                {filteredCustom.map((item) => {
                  const isActive = !transientScale && item.id === melodyId;
                  return (
                    <div key={item.id} className="tarot-melody-card-wrap" data-active={isActive}>
                      <button
                        type="button"
                        className="tarot-melody-card"
                        data-active={isActive}
                        onClick={() => {
                          save();
                          onSelectMelody(item.id);
                        }}
                      >
                        <span className="tarot-melody-title">{item.title}</span>
                        <span className="tarot-melody-meta">
                          {item.subtitle ? item.subtitle : `Hoja personal editable · ${item.staveCount ?? CUSTOM_STAVE_COUNT} sistemas`}
                        </span>
                      </button>
                      {customMelodies.length > 1 && (
                        <button
                          type="button"
                          className="tarot-melody-delete"
                          aria-label={`Eliminar ${item.title}`}
                          title="Eliminar partitura"
                          onClick={() => onDeleteCustom(item.id)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {classicWorks.length === 0 && balladWorks.length === 0 && arpeggioWorks.length === 0 && tremoloWorks.length === 0 && filteredCustom.length === 0 && (
            <p className="tarot-audio-notice">
              No se encontraron partituras con «{melodySearch}». Prueba con otro título o compositor.
            </p>
          )}
        </section>
      )}

      {/* ♫ Escala · Escalas interactivas de la guitarra */}
      {drawer === 'scales' && (
        <section className="tarot-melodies-library tarot-melodies-panel tarot-scales-panel" aria-label="Escalas de la guitarra">
          <div className="tarot-melodies-header">
            <div>
              <h3>♫ Escala · Escalas de la Guitarra</h3>
              <p>Selecciona tónica y escala, toca cualquier nota del mástil o cárgala directamente en la partitura.</p>
            </div>
            <div className="tarot-scale-actions">
              <button
                type="button"
                onClick={() => previewSelectedScale(selectedScale, scaleRoot)}
              >
                ▶ Escuchar escala
              </button>
              <button
                type="button"
                onClick={() => onLoadScaleInSheet(selectedScale, scaleRoot, selectedRootMeta.label)}
              >
                Cargar en partitura
              </button>
            </div>
          </div>

          <div className="tarot-melodies-section">
            <h4>Tónica</h4>
            <div className="tarot-scale-roots">
              {SCALE_ROOTS.map((r) => (
                <button
                  key={r.semitone}
                  type="button"
                  aria-pressed={scaleRoot === r.semitone}
                  onClick={() => {
                    setScaleRoot(r.semitone);
                    onPlay([40 + ((r.semitone - 4 + 12) % 12)]);
                  }}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="tarot-melodies-section">
            <h4>Escalas ({GUITAR_SCALES.length})</h4>
            <div className="tarot-melodies-grid">
              {GUITAR_SCALES.map((scale) => (
                <button
                  key={scale.id}
                  type="button"
                  className="tarot-melody-card"
                  data-active={selectedScale.id === scale.id}
                  onClick={() => {
                    setSelectedScaleId(scale.id);
                    previewSelectedScale(scale, scaleRoot);
                  }}
                >
                  <span className="tarot-melody-title">{scale.name}</span>
                  <span className="tarot-melody-meta">{scale.formula}</span>
                  <span className="tarot-melody-sub">{scale.character}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="tarot-melodies-section">
            <h4>
              Diapasón interactivo · {selectedScale.name} en {selectedRootMeta.label} (toca cada traste para escucharlo)
            </h4>
            <div className="tarot-scale-neck">
              {fretsByString.map(({ stringIndex, frets }) => (
                <div key={stringIndex} className="tarot-scale-string-row">
                  <span className="tarot-scale-string-name">{strings[stringIndex].label}</span>
                  <div className="tarot-scale-fret-pills">
                    {frets.map(({ fret, midi, isRoot }) => (
                      <button
                        key={fret}
                        type="button"
                        data-root={isRoot}
                        title={`${strings[stringIndex].label}, traste ${fret} (${noteName(midi)})`}
                        onClick={() => onPlay([midi])}
                      >
                        <strong>{fret}</strong>
                        <span>{pitchNames[midi % 12]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 🎵 Importar Audio → Partitura y Mástil */}
      {drawer === 'audio' && (
        <AudioScoreImporter
          onPlay={onPlay}
          onSaveAsNewScore={(payload) => {
            save();
            return onCreateImportedAudio(payload);
          }}
          onAppendToCurrent={appendAudioTranscription}
          onOpenDetectedScale={handleOpenDetectedScale}
        />
      )}

      <div className="tarot-guitar-score-sheet" data-score-page={preset || transientScale || staveCount > CUSTOM_STAVE_COUNT ? 'example' : 'personal'}
        onPointerDown={startSelection} onPointerMove={extendSelection}
        onPointerUp={(event) => {
          if (selectionDrag.current?.pointer !== event.pointerId) return;
          extendSelection(event);
          selectionDrag.current = null;
        }}
        onLostPointerCapture={(event) => { if (selectionDrag.current?.pointer === event.pointerId) selectionDrag.current = null; }}
        aria-label={preset ? `Partitura de ${preset.title}` : 'Hoja A4 con diagramas de mástil'}>
        <div className="tarot-score-paper-title">
          <input type="text" aria-label="Título de la tablatura" title="Haz clic para editar el título"
            placeholder="Partitura para guitarra" value={score.title} maxLength={100}
            onChange={(event) => {
              const title = event.target.value;
              setScore((current) => ({ ...current, title }));
              if (!preset && !transientScale) onRenameCustom(melodyId, title);
            }} />
          {preset && <small>{preset.composer} · {preset.subtitle}</small>}
          {transientScale && <small>{transientScale.subtitle}</small>}
          {!preset && !transientScale && customMeta?.subtitle && <small>{customMeta.subtitle}</small>}
          {scoreCapo > 0 && <small>Cejilla (Capo) en traste {scoreCapo} · Los números indican trastes relativos a la cejilla</small>}
          <small>Pentagrama y tablatura · Cada columna equivale a un pulso · 0 = cuerda al aire</small>
        </div>
        {Array.from({ length: staveCount }, (_, stave) => (
          <Fragment key={stave}>
          {preset?.sectionHeadings?.[stave] && (
            <h3>{preset.sectionHeadings[stave]}</h3>
          )}
          <div className="tarot-score-system" style={{ '--score-columns': columns } as CSSProperties}>
          {score.tabStart?.stave === stave && (
            <span className="tarot-score-start-bar" aria-hidden="true"
              style={{ '--boundary': score.tabStart.column / columns } as CSSProperties} />
          )}
          <GuitarStaff chords={Array.from({ length: columns }, (_, column) => notesAt(score.frets, stave * columns + column, columns, scoreCapo))}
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
