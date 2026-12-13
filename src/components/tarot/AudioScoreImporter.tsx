import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  analyzeAudioSlice,
  buildGuitarTabFromAnalysis,
  decodeAudioFileTo22k,
  type BuiltGuitarTab,
  type DecodedAudioInfo,
  type DetectedScaleInfo,
  type FretZone,
  type GridResolution,
  type MusicalMode,
  type RawTranscriptionAnalysis,
  type TranscriptionEngine,
} from './audioToGuitarScore';
import { OPEN_STRING_MIDI, type StoredScore } from './guitarMelodies';

export const UNIVERSAL_AUDIO_ACCEPT =
  'audio/*,video/mp4,video/webm,video/quicktime,.mp3,.wav,.wave,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm,.mp4,.m4v,.mov,.aif,.aiff,.aifc,.wma,.3gp,.amr,.caf,.mka,.mp2,.mid,.midi';

const STRING_META = [
  { label: 'Mi agudo', name: '1ª Mi', color: '#71bdff' },
  { label: 'Si', name: '2ª Si', color: '#ff7474' },
  { label: 'Sol', name: '3ª Sol', color: '#ffe269' },
  { label: 'Re', name: '4ª Re', color: '#c396ff' },
  { label: 'La', name: '5ª La', color: '#ffad65' },
  { label: 'Mi grave', name: '6ª Mi', color: '#3977d7' },
];

const PITCH_NAMES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface CachedImportSession {
  decoded: DecodedAudioInfo;
  analysis: RawTranscriptionAnalysis | null;
  title: string;
  startSec: number;
  endSec: number;
  engine: TranscriptionEngine;
  sensitivity: number;
  maxPolyphony: 1 | 2 | 3 | 4;
  musicalMode: MusicalMode;
  quantizeToScale: boolean;
  fretZone: FretZone;
  gridResolution: GridResolution;
  bpm: number;
  capo: number;
  transpose: number;
  savedMelodyId: string | null;
}

let lastImportSession: CachedImportSession | null = null;

export interface AudioScorePayload {
  title: string;
  subtitle: string;
  tempo: number;
  score: StoredScore;
  staveCount: number;
  columns: number;
  existingId?: string;
}

export interface AudioScoreImporterProps {
  onPlay: (notes: number[]) => void;
  onSaveAsNewScore: (payload: AudioScorePayload) => string;
  onAppendToCurrent: (built: BuiltGuitarTab, effectiveBpm: number) => void;
  onOpenDetectedScale: (scale: DetectedScaleInfo) => void;
}

export function AudioScoreImporter({
  onPlay,
  onSaveAsNewScore,
  onAppendToCurrent,
  onOpenDetectedScale,
}: AudioScoreImporterProps) {
  const [decoded, setDecoded] = useState<DecodedAudioInfo | null>(() => lastImportSession?.decoded ?? null);
  const [decoding, setDecoding] = useState(false);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [autoOpenSheet, setAutoOpenSheet] = useState(true);

  // Trim & analysis settings
  const [title, setTitle] = useState(() => lastImportSession?.title ?? '');
  const [startSec, setStartSec] = useState(() => lastImportSession?.startSec ?? 0);
  const [endSec, setEndSec] = useState(() => lastImportSession?.endSec ?? 35);
  const [engine, setEngine] = useState<TranscriptionEngine>(() => lastImportSession?.engine ?? 'basic-pitch');

  // Analysis progress & cached raw matrices
  const [analyzing, setAnalyzing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [analysis, setAnalysis] = useState<RawTranscriptionAnalysis | null>(() => lastImportSession?.analysis ?? null);
  const [savedMelodyId, setSavedMelodyId] = useState<string | null>(() => lastImportSession?.savedMelodyId ?? null);
  const abortRef = useRef<AbortController | null>(null);

  // Live refinement controls (recompute tab instantaneously without re-running AI!)
  const [sensitivity, setSensitivity] = useState(() => lastImportSession?.sensitivity ?? 0.5);
  const [maxPolyphony, setMaxPolyphony] = useState<1 | 2 | 3 | 4>(() => lastImportSession?.maxPolyphony ?? 2);
  const [musicalMode, setMusicalMode] = useState<MusicalMode>(() => lastImportSession?.musicalMode ?? 'melodia-bajo');
  const [quantizeToScale, setQuantizeToScale] = useState<boolean>(() => lastImportSession?.quantizeToScale ?? true);
  const [fretZone, setFretZone] = useState<FretZone>(() => lastImportSession?.fretZone ?? 'abierta');
  const [gridResolution, setGridResolution] = useState<GridResolution>(() => lastImportSession?.gridResolution ?? 'auto');
  const [bpm, setBpm] = useState(() => lastImportSession?.bpm ?? 104);
  const [capo, setCapo] = useState(() => lastImportSession?.capo ?? 0);
  const [transpose, setTranspose] = useState(() => lastImportSession?.transpose ?? 0);

  // A/B preview playback state
  const [playingOriginal, setPlayingOriginal] = useState(false);
  const [originalPlayhead, setOriginalPlayhead] = useState<number | null>(null);
  const origAudioCtxRef = useRef<AudioContext | null>(null);
  const origSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const origRafRef = useRef<number | null>(null);

  const [playingGuitar, setPlayingGuitar] = useState(false);
  const [guitarStepIdx, setGuitarStepIdx] = useState<number>(-1);
  const guitarTimersRef = useRef<number[]>([]);

  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync persistent cache so reopening the panel keeps waveform + neural matrices
  useEffect(() => {
    if (!decoded) return;
    lastImportSession = {
      decoded,
      analysis,
      title,
      startSec,
      endSec,
      engine,
      sensitivity,
      maxPolyphony,
      musicalMode,
      quantizeToScale,
      fretZone,
      gridResolution,
      bpm,
      capo,
      transpose,
      savedMelodyId,
    };
  }, [
    decoded,
    analysis,
    title,
    startSec,
    endSec,
    engine,
    sensitivity,
    maxPolyphony,
    musicalMode,
    quantizeToScale,
    fretZone,
    gridResolution,
    bpm,
    capo,
    transpose,
    savedMelodyId,
  ]);

  // Instant recomputation whenever any musical/fretboard parameter changes
  const builtTab = useMemo<BuiltGuitarTab | null>(() => {
    if (!analysis) return null;
    return buildGuitarTabFromAnalysis(analysis, {
      title: title || decoded?.titleSuggestion || 'Audio transcrito',
      sensitivity,
      maxPolyphony,
      musicalMode,
      quantizeToScale,
      fretZone,
      capo,
      transpose,
      bpm,
      gridResolution,
    });
  }, [
    analysis,
    title,
    decoded?.titleSuggestion,
    sensitivity,
    maxPolyphony,
    musicalMode,
    quantizeToScale,
    fretZone,
    capo,
    transpose,
    bpm,
    gridResolution,
  ]);

  function stopOriginalAudio() {
    if (origRafRef.current !== null) {
      window.cancelAnimationFrame(origRafRef.current);
      origRafRef.current = null;
    }
    try {
      origSourceRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    origSourceRef.current = null;
    origAudioCtxRef.current?.close().catch(() => undefined);
    origAudioCtxRef.current = null;
    setPlayingOriginal(false);
    setOriginalPlayhead(null);
  }

  function stopGuitarPreview() {
    guitarTimersRef.current.forEach((id) => window.clearTimeout(id));
    guitarTimersRef.current = [];
    setPlayingGuitar(false);
    setGuitarStepIdx(-1);
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopOriginalAudio();
      stopGuitarPreview();
    };
  }, []);

  // Draw waveform canvas whenever decoded audio, trim handles, or playhead changes
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !decoded) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 78;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const startFrac = Math.max(0, Math.min(1, startSec / decoded.durationSec));
    const endFrac = Math.max(startFrac, Math.min(1, endSec / decoded.durationSec));

    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, width, height);

    const selX = startFrac * width;
    const selW = Math.max(2, (endFrac - startFrac) * width);
    ctx.fillStyle = 'rgba(29, 76, 53, 0.14)';
    ctx.fillRect(selX, 0, selW, height);

    ctx.strokeStyle = 'rgba(130, 102, 65, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    const peaks = decoded.waveformPeaks;
    const barW = width / peaks.length;
    for (let i = 0; i < peaks.length; i++) {
      const frac = (i + 0.5) / peaks.length;
      const inRange = frac >= startFrac && frac <= endFrac;
      const amp = Math.max(0.05, peaks[i]);
      const barH = amp * (height - 14);
      const x = i * barW;
      const y = (height - barH) / 2;
      ctx.fillStyle = inRange ? '#1e4d37' : '#cbb694';
      ctx.fillRect(x + 0.5, y, Math.max(1.4, barW - 1), barH);
    }

    ctx.strokeStyle = '#9b6a1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(selX, 0);
    ctx.lineTo(selX, height);
    ctx.moveTo(selX + selW, 0);
    ctx.lineTo(selX + selW, height);
    ctx.stroke();

    if (originalPlayhead !== null) {
      const px = Math.max(0, Math.min(width, (originalPlayhead / decoded.durationSec) * width));
      ctx.strokeStyle = '#c83e2b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
    }
  }, [decoded, startSec, endSec, originalPlayhead]);

  function commitBuiltScore(
    tab: BuiltGuitarTab,
    res: RawTranscriptionAnalysis,
    opts: {
      scoreTitle: string;
      usedBpm: number;
      usedCapo: number;
      formatLabel: string;
      existingId?: string;
    }
  ): string {
    stopOriginalAudio();
    stopGuitarPreview();
    const effectiveTempo = tab.effectivePlaybackBpm;
    const scaleLabel = `${res.detectedScale.rootLabel} ${res.detectedScale.scaleName}`;
    const capoSuffix = opts.usedCapo > 0 ? ` · Cejilla traste ${opts.usedCapo}` : '';
    const subtitle = `${opts.formatLabel} · ${tab.meter} · ${Math.round(opts.usedBpm)} BPM · ${scaleLabel}${capoSuffix}`;
    const id = onSaveAsNewScore({
      title: opts.scoreTitle || tab.score.title,
      subtitle,
      tempo: effectiveTempo,
      score: { ...tab.score, title: opts.scoreTitle || tab.score.title },
      staveCount: tab.staveCount,
      columns: tab.columns,
      existingId: opts.existingId,
    });
    setSavedMelodyId(id);
    return id;
  }

  async function runTranscriptionOn(
    info: DecodedAudioInfo,
    sliceStart: number,
    sliceEnd: number,
    selectedEngine: TranscriptionEngine,
    scoreTitle: string,
    shouldAutoCommit: boolean
  ) {
    stopOriginalAudio();
    stopGuitarPreview();
    setError('');
    setAnalyzing(true);
    setProgressPct(6);
    setProgressStage(
      info.midiData
        ? 'Leyendo partitura MIDI sin conexión…'
        : 'Reconociendo melodía, patrón rítmico y tonalidad sin conexión (IA Basic Pitch)…'
    );

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await analyzeAudioSlice(
        info,
        sliceStart,
        sliceEnd,
        selectedEngine,
        (pct, stage) => {
          setProgressPct(pct);
          setProgressStage(stage);
        },
        controller.signal
      );

      const nextMode: MusicalMode = res.engineUsed === 'dsp' ? 'melodia' : musicalMode;
      const nextPoly: 1 | 2 | 3 | 4 =
        nextMode === 'melodia' ? 1 : nextMode === 'melodia-bajo' ? 2 : nextMode === 'arpegio' ? 3 : 4;
      let nextSensitivity = sensitivity;
      let autoTab = buildGuitarTabFromAnalysis(res, {
        title: scoreTitle || info.titleSuggestion,
        sensitivity: nextSensitivity,
        maxPolyphony: nextPoly,
        musicalMode: nextMode,
        quantizeToScale,
        fretZone,
        capo,
        transpose,
        bpm: res.detectedBpm,
        gridResolution,
      });

      // If audio is very soft and default sensitivity caught 0 notes, boost sensitivity automatically
      if (autoTab.noteCount === 0) {
        nextSensitivity = 0.75;
        autoTab = buildGuitarTabFromAnalysis(res, {
          title: scoreTitle || info.titleSuggestion,
          sensitivity: nextSensitivity,
          maxPolyphony: nextPoly,
          musicalMode: nextMode,
          quantizeToScale,
          fretZone,
          capo,
          transpose,
          bpm: res.detectedBpm,
          gridResolution,
        });
      }

      setAnalysis(res);
      setBpm(res.detectedBpm);
      setMusicalMode(nextMode);
      setMaxPolyphony(nextPoly);
      setSensitivity(nextSensitivity);

      // Update module cache immediately before auto-opening sheet (which unmounts drawer)
      let committedId: string | null = null;
      if (shouldAutoCommit && autoTab.noteCount > 0) {
        committedId = commitBuiltScore(autoTab, res, {
          scoreTitle: scoreTitle || info.titleSuggestion,
          usedBpm: res.detectedBpm,
          usedCapo: capo,
          formatLabel: info.formatLabel,
        });
      }

      lastImportSession = {
        decoded: info,
        analysis: res,
        title: scoreTitle || info.titleSuggestion,
        startSec: sliceStart,
        endSec: sliceEnd,
        engine: selectedEngine,
        sensitivity: nextSensitivity,
        maxPolyphony: nextPoly,
        musicalMode: nextMode,
        quantizeToScale,
        fretZone,
        gridResolution,
        bpm: res.detectedBpm,
        capo,
        transpose,
        savedMelodyId: committedId,
      };
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Error durante la transcripción musical.');
      }
    } finally {
      setAnalyzing(false);
      abortRef.current = null;
    }
  }

  async function handleSelectFile(file: File | null | undefined) {
    if (!file) return;
    stopOriginalAudio();
    stopGuitarPreview();
    abortRef.current?.abort();
    setError('');
    setAnalysis(null);
    setSavedMelodyId(null);
    setDecoding(true);
    setProgressPct(2);
    setProgressStage(`Decodificando ${file.name} sin conexión…`);

    try {
      const info = await decodeAudioFileTo22k(file);
      const defaultStart = 0;
      // Full song if <= 60s; otherwise first 45s automatically (user can switch to full song anytime)
      const defaultEnd = info.durationSec > 65 ? 45 : Number(info.durationSec.toFixed(1));
      const chosenEngine: TranscriptionEngine = info.midiData ? 'midi' : engine === 'midi' ? 'basic-pitch' : engine;

      setDecoded(info);
      setTitle(info.titleSuggestion);
      setStartSec(defaultStart);
      setEndSec(defaultEnd);
      setEngine(chosenEngine);
      setDecoding(false);

      // Automatically transcribe offline and carry straight into the guitar score!
      await runTranscriptionOn(
        info,
        defaultStart,
        defaultEnd,
        chosenEngine,
        info.titleSuggestion,
        autoOpenSheet
      );
    } catch (err) {
      setDecoded(null);
      setDecoding(false);
      setError(err instanceof Error ? err.message : 'No se pudo leer este archivo de audio.');
    }
  }

  async function runTranscription() {
    if (!decoded || analyzing) return;
    await runTranscriptionOn(decoded, startSec, endSec, engine, title, false);
  }

  function togglePlayOriginal() {
    if (!decoded) return;
    if (playingOriginal) {
      stopOriginalAudio();
      return;
    }
    stopGuitarPreview();

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const src = ctx.createBufferSource();
    src.buffer = decoded.audioBuffer;
    src.connect(ctx.destination);

    const safeStart = Math.max(0, Math.min(decoded.durationSec - 0.1, startSec));
    const dur = Math.max(0.1, Math.min(decoded.durationSec - safeStart, endSec - safeStart));
    const startedAt = ctx.currentTime;

    origAudioCtxRef.current = ctx;
    origSourceRef.current = src;
    setPlayingOriginal(true);
    setOriginalPlayhead(safeStart);

    src.onended = () => {
      stopOriginalAudio();
    };
    src.start(0, safeStart, dur);

    const tick = () => {
      if (!origAudioCtxRef.current) return;
      const elapsed = origAudioCtxRef.current.currentTime - startedAt;
      if (elapsed >= dur) {
        setOriginalPlayhead(null);
        return;
      }
      setOriginalPlayhead(safeStart + elapsed);
      origRafRef.current = window.requestAnimationFrame(tick);
    };
    origRafRef.current = window.requestAnimationFrame(tick);
  }

  function togglePlayGuitarPreview() {
    if (!builtTab || builtTab.audioSteps.length === 0) return;
    if (playingGuitar) {
      stopGuitarPreview();
      return;
    }
    stopOriginalAudio();
    setPlayingGuitar(true);
    const stepMs = Math.round((60 / Math.max(30, Math.min(800, builtTab.effectivePlaybackBpm))) * 1000);

    const maxPreview = Math.min(builtTab.audioSteps.length, 160);
    const timers: number[] = [];
    for (let i = 0; i < maxPreview; i++) {
      const notes = builtTab.audioSteps[i];
      const id = window.setTimeout(() => {
        setGuitarStepIdx(i);
        if (notes.length > 0) onPlay(notes);
      }, i * stepMs);
      timers.push(id);
    }
    const endTimer = window.setTimeout(() => {
      stopGuitarPreview();
    }, maxPreview * stepMs + 350);
    timers.push(endTimer);
    guitarTimersRef.current = timers;
  }

  function handleSaveNew(updateExisting = false) {
    if (!builtTab || !analysis || !decoded || builtTab.noteCount === 0) return;
    commitBuiltScore(builtTab, analysis, {
      scoreTitle: title || builtTab.score.title,
      usedBpm: bpm,
      usedCapo: capo,
      formatLabel: decoded.formatLabel,
      existingId: updateExisting && savedMelodyId ? savedMelodyId : undefined,
    });
  }

  function handleAppend() {
    if (!builtTab || builtTab.noteCount === 0) return;
    stopOriginalAudio();
    stopGuitarPreview();
    onAppendToCurrent(builtTab, builtTab.effectivePlaybackBpm);
  }

  const maxHeatmapCount = useMemo(() => {
    if (!builtTab) return 1;
    let m = 1;
    for (const row of builtTab.fretHeatmap) {
      for (const c of row) {
        if (c > m) m = c;
      }
    }
    return m;
  }, [builtTab]);

  const visibleFrets = useMemo(() => {
    const highest = Math.max(12, Math.min(19, (builtTab?.maxFret ?? 12) + 1));
    return Array.from({ length: highest + 1 }, (_, i) => i);
  }, [builtTab?.maxFret]);

  const engineLabel =
    analysis?.engineUsed === 'midi'
      ? 'MIDI directo exacto'
      : analysis?.engineUsed === 'basic-pitch'
        ? 'IA Polifónica (Offline)'
        : 'DSP Rápido (Offline)';

  return (
    <section className="tarot-melodies-library tarot-melodies-panel tarot-audio-importer" aria-label="Importar audio a partitura de guitarra">
      <div className="tarot-melodies-header">
        <div>
          <h3>🎵 Importar Audio → Partitura y Mástil (Automático y 100% Sin Conexión)</h3>
          <p>
            Compatible con todos los formatos: <strong>MP3, M4A, AAC, WAV, OGG, OPUS, FLAC, AIFF, WEBM, MP4, MOV, WMA, 3GP, AMR y MIDI</strong>. Al elegir tu archivo, reconoce tonos, acordes, tempo y tonalidad y lo lleva automáticamente a la partitura.
          </p>
        </div>
        <div className="tarot-scale-actions">
          <label className="tarot-audio-auto-toggle" title="Llevar el resultado automáticamente a la partitura al terminar">
            <input
              type="checkbox"
              checked={autoOpenSheet}
              onChange={(e) => setAutoOpenSheet(e.target.checked)}
            />
            <span>Abrir partitura al terminar</span>
          </label>
          <button
            type="button"
            className="tarot-audio-primary-btn"
            disabled={decoding || analyzing}
            onClick={() => fileInputRef.current?.click()}
          >
            {decoded ? 'Importar otro audio' : 'Elegir archivo de audio'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={UNIVERSAL_AUDIO_ACCEPT}
            style={{ display: 'none' }}
            onChange={(event) => {
              handleSelectFile(event.target.files?.[0]);
              event.currentTarget.value = '';
            }}
          />
        </div>
      </div>

      {/* Dropzone when no file loaded yet */}
      {!decoded && (
        <div
          className="tarot-audio-dropzone"
          data-drag={dragActive}
          role="button"
          tabIndex={0}
          onClick={() => !decoding && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !decoding) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleSelectFile(e.dataTransfer.files?.[0]);
          }}
        >
          <strong>
            {decoding
              ? progressStage || 'Decodificando archivo de audio sin conexión…'
              : 'Arrastra cualquier audio aquí o haz clic para convertirlo automáticamente a partitura'}
          </strong>
          <span>
            MP3 · M4A · WAV · OGG · OPUS · FLAC · AAC · AIFF · MP4 · MOV · WMA · MIDI · 100% offline
          </span>
        </div>
      )}

      {error && (
        <p className="tarot-audio-error" role="alert">
          {error}
        </p>
      )}

      {/* Waveform & trim selector once audio is decoded */}
      {decoded && (
        <div className="tarot-audio-stage">
          <div className="tarot-audio-file-row">
            <label className="tarot-audio-title-field">
              <span>Nombre de la partitura</span>
              <input
                type="text"
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título de la canción…"
              />
            </label>
            <div className="tarot-audio-file-meta">
              <span><strong>Archivo:</strong> {decoded.fileName}</span>
              <span><strong>Formato:</strong> {decoded.formatLabel}</span>
              <span><strong>Duración:</strong> {formatTime(decoded.durationSec)}</span>
              <span><strong>Fragmento:</strong> {formatTime(startSec)} – {formatTime(endSec)} ({Math.max(0.2, endSec - startSec).toFixed(1)}s)</span>
            </div>
          </div>

          <div className="tarot-audio-waveform-box">
            <canvas ref={waveformCanvasRef} className="tarot-audio-waveform-canvas" />
            <div className="tarot-audio-trim-controls">
              <label>
                Inicio ({formatTime(startSec)})
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, Number((decoded.durationSec - 0.5).toFixed(1)))}
                  step={0.5}
                  disabled={analyzing}
                  value={startSec}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setStartSec(next);
                    if (endSec <= next + 0.5) {
                      setEndSec(Math.min(decoded.durationSec, next + 5));
                    }
                  }}
                />
              </label>
              <label>
                Fin ({formatTime(endSec)})
                <input
                  type="range"
                  min={Math.min(decoded.durationSec, Number((startSec + 0.5).toFixed(1)))}
                  max={Number(decoded.durationSec.toFixed(1))}
                  step={0.5}
                  disabled={analyzing}
                  value={endSec}
                  onChange={(e) => setEndSec(Number(e.target.value))}
                />
              </label>
              <div className="tarot-audio-trim-quick">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => {
                    setStartSec(0);
                    setEndSec(Number(decoded.durationSec.toFixed(1)));
                  }}
                >
                  Canción completa
                </button>
                <button type="button" onClick={togglePlayOriginal}>
                  {playingOriginal ? '⏹ Detener audio' : '▶ Escuchar original'}
                </button>
              </div>
            </div>
          </div>

          {/* Engine selector + re-analyze button */}
          <div className="tarot-audio-engine-row">
            {!decoded.midiData ? (
              <div className="tarot-audio-engine-pills" role="group" aria-label="Motor de reconocimiento">
                <button
                  type="button"
                  aria-pressed={engine === 'basic-pitch'}
                  disabled={analyzing}
                  onClick={() => setEngine('basic-pitch')}
                  title="Red neuronal polifónica local (Spotify Basic Pitch ONNX): reconoce acordes, bajo + melodía y arpegios"
                >
                  ✨ IA Polifónica (Acordes y arpegios)
                </button>
                <button
                  type="button"
                  aria-pressed={engine === 'dsp'}
                  disabled={analyzing}
                  onClick={() => setEngine('dsp')}
                  title="Motor matemático ultra rápido: ideal para melodías limpias de una sola voz o punteo"
                >
                  ⚡ DSP Rápido (Melodía limpia)
                </button>
              </div>
            ) : (
              <span className="tarot-audio-badge"><strong>Modo:</strong> Conversión MIDI directa exacta</span>
            )}

            <div className="tarot-audio-analyze-cta">
              {analyzing ? (
                <button
                  type="button"
                  className="tarot-audio-cancel-btn"
                  onClick={() => abortRef.current?.abort()}
                >
                  Cancelar análisis
                </button>
              ) : (
                <button
                  type="button"
                  className="tarot-audio-primary-btn"
                  onClick={runTranscription}
                >
                  {analysis ? '↻ Re-analizar fragmento' : '🎼 Transcribir a partitura y mástil'}
                </button>
              )}
            </div>
          </div>

          {(decoding || analyzing) && (
            <div className="tarot-audio-progress" role="status" aria-live="polite">
              <div className="tarot-audio-progress-bar">
                <span style={{ width: `${progressPct}%` }} />
              </div>
              <small>{progressStage} ({progressPct}%)</small>
            </div>
          )}
        </div>
      )}

      {/* Live musical & fretboard refinement */}
      {analysis && builtTab && (
        <div className="tarot-audio-results">
          {analysis.fallbackReason && (
            <p className="tarot-audio-notice">{analysis.fallbackReason}</p>
          )}

          <div className="tarot-audio-badges">
            <span className="tarot-audio-badge">
              <strong>Motor:</strong> {engineLabel}
            </span>
            <span className="tarot-audio-badge">
              <strong>Patrón detectado:</strong> {analysis.detectedPattern?.label ?? builtTab.patternSummary}
            </span>
            <span className="tarot-audio-badge">
              <strong>Tempo:</strong> {analysis.detectedBpm} BPM (reproducción {builtTab.effectivePlaybackBpm})
            </span>
            <button
              type="button"
              className="tarot-audio-badge tarot-audio-scale-badge"
              title="Abrir esta tonalidad en el diapasón interactivo de Escalas"
              onClick={() => onOpenDetectedScale(analysis.detectedScale)}
            >
              <strong>Tonalidad:</strong> {analysis.detectedScale.rootLabel} {analysis.detectedScale.scaleName} ({builtTab.melodyCoveragePct}%) ↗
            </button>
            <span className="tarot-audio-badge">
              <strong>Notas:</strong> {builtTab.noteCount} ({builtTab.chordBeatCount} pulsos · {builtTab.staveCount} sistemas)
            </span>
            <span className="tarot-audio-badge">
              <strong>Mástil:</strong> Trastes {builtTab.minFret}–{builtTab.maxFret}
              {capo > 0 ? ` (Cejilla ${capo})` : ''}
            </span>
            {builtTab.detectedChords.length > 0 && (
              <span className="tarot-audio-badge">
                <strong>Progresión armónica:</strong> {builtTab.detectedChords.slice(0, 8).join(' → ')}
              </span>
            )}
          </div>

          <div className="tarot-audio-controls-grid">
            <div className="tarot-audio-control">
              <label>
                Sensibilidad ({Math.round(sensitivity * 100)}%)
                <input
                  type="range"
                  min={0.2}
                  max={0.85}
                  step={0.05}
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                />
              </label>
              <small>Baja = solo melodía principal clara · Alta = captura matices suaves</small>
            </div>

            <div className="tarot-audio-control">
              <span>Lectura musical de melodía</span>
              <div className="tarot-audio-seg">
                {([
                  ['melodia', 1, 'Solo Melodía'],
                  ['melodia-bajo', 2, 'Melodía + Bajo'],
                  ['arpegio', 3, 'Arpegio'],
                  ['completo', 4, 'Acordes'],
                ] as const).map(([modeVal, polyVal, label]) => (
                  <button
                    key={modeVal}
                    type="button"
                    aria-pressed={musicalMode === modeVal}
                    onClick={() => {
                      setMusicalMode(modeVal);
                      setMaxPolyphony(polyVal);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="tarot-audio-auto-toggle" style={{ marginTop: '0.35rem' }}>
                <input
                  type="checkbox"
                  checked={quantizeToScale}
                  onChange={(e) => setQuantizeToScale(e.target.checked)}
                />
                <span>Afinar a tonalidad detectada (limpia ruidos fuera de escala)</span>
              </label>
            </div>

            <div className="tarot-audio-control">
              <span>Zona del mástil</span>
              <div className="tarot-audio-seg">
                {([
                  ['abierta', 'Abierta (0–7)'],
                  ['media', 'Media (5–12)'],
                  ['auto', 'Automática'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={fretZone === val}
                    onClick={() => setFretZone(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tarot-audio-control">
              <span>Patrón rítmico y subdivisión</span>
              <div className="tarot-audio-seg">
                {([
                  ['auto', 'Auto (Patrón)'],
                  ['normal', '1 pulso'],
                  ['rapida', 'Corcheas (4/4)'],
                  ['tresillo', 'Tresillos (6/8)'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={gridResolution === val}
                    onClick={() => setGridResolution(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tarot-audio-control tarot-audio-inline-inputs">
              <label>
                Tempo BPM
                <input
                  type="number"
                  min={30}
                  max={800}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  onBlur={() => setBpm(Math.max(30, Math.min(800, Number.isFinite(bpm) && bpm > 0 ? Math.round(bpm) : 100)))}
                />
              </label>
              <label>
                Cejilla (Capo)
                <select value={capo} onChange={(e) => setCapo(Number(e.target.value))}>
                  <option value={0}>Sin cejilla</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((c) => (
                    <option key={c} value={c}>Traste {c}</option>
                  ))}
                </select>
              </label>
              <label>
                Transponer
                <select value={transpose} onChange={(e) => setTranspose(Number(e.target.value))}>
                  {Array.from({ length: 25 }, (_, i) => i - 12).map((st) => (
                    <option key={st} value={st}>
                      {st === 0 ? 'Original (0)' : st > 0 ? `+${st} st` : `${st} st`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="tarot-audio-fretmap">
            <div className="tarot-audio-fretmap-head">
              <h4>Mapa de posiciones en el mástil (haz clic en cualquier traste para escucharlo)</h4>
              {capo > 0 && <span className="tarot-audio-capo-pill">Cejilla en traste {capo} · trastes relativos</span>}
            </div>
            <div
              className="tarot-audio-fretmap-grid"
              style={{ '--fret-cols': visibleFrets.length } as CSSProperties}
            >
              <div className="tarot-audio-fretmap-row tarot-audio-fretmap-numbers">
                <span className="tarot-audio-fretmap-str">Cuerda</span>
                {visibleFrets.map((f) => (
                  <span key={f} className="tarot-audio-fretmap-num">{f}</span>
                ))}
              </div>
              {STRING_META.map((sMeta, strIdx) => (
                <div key={sMeta.label} className="tarot-audio-fretmap-row">
                  <span className="tarot-audio-fretmap-str" style={{ borderLeftColor: sMeta.color }}>
                    {sMeta.name}
                  </span>
                  {visibleFrets.map((f) => {
                    const count = builtTab.fretHeatmap[strIdx][f] ?? 0;
                    const midi = OPEN_STRING_MIDI[strIdx] + capo + f;
                    const ratio = count > 0 ? 0.35 + 0.65 * (count / maxHeatmapCount) : 0;
                    return (
                      <button
                        key={f}
                        type="button"
                        className="tarot-audio-fret-cell"
                        data-used={count > 0}
                        style={
                          count > 0
                            ? { backgroundColor: `rgba(27, 74, 52, ${ratio.toFixed(2)})` }
                            : undefined
                        }
                        title={`${sMeta.label}, traste ${f} (${PITCH_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}) · usado ${count} ${count === 1 ? 'vez' : 'veces'}`}
                        onClick={() => onPlay([midi])}
                      >
                        {count > 0 ? (
                          <>
                            <strong>{f}</strong>
                            <span>{PITCH_NAMES[midi % 12]}</span>
                          </>
                        ) : (
                          '·'
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {builtTab.noteCount === 0 && (
            <p className="tarot-audio-notice">
              No se detectaron notas con la sensibilidad actual. Prueba subir el deslizador de Sensibilidad o cambiar el fragmento seleccionado.
            </p>
          )}
          {builtTab.truncated && (
            <p className="tarot-audio-notice">
              El fragmento supera el límite de 28 sistemas por hoja. Puedes recortar por secciones (intro, verso, estribillo) para transcribir partes largas con máxima claridad.
            </p>
          )}

          <div className="tarot-audio-commit-bar">
            <div className="tarot-audio-ab-group">
              <button type="button" onClick={togglePlayOriginal}>
                {playingOriginal ? '⏹ Detener original' : '▶ Escuchar original'}
              </button>
              <button
                type="button"
                disabled={builtTab.noteCount === 0}
                onClick={togglePlayGuitarPreview}
              >
                {playingGuitar
                  ? `⏹ Detener guitarra (pulso ${guitarStepIdx + 1})`
                  : '🎸 Escuchar transcripción'}
              </button>
            </div>
            <div className="tarot-audio-save-group">
              <button
                type="button"
                disabled={builtTab.noteCount === 0}
                onClick={handleAppend}
              >
                + Añadir a la hoja actual
              </button>
              {savedMelodyId && (
                <button
                  type="button"
                  className="tarot-audio-primary-btn"
                  disabled={builtTab.noteCount === 0}
                  onClick={() => handleSaveNew(true)}
                >
                  ✓ Aplicar ajustes a la partitura
                </button>
              )}
              <button
                type="button"
                className={savedMelodyId ? undefined : 'tarot-audio-primary-btn'}
                disabled={builtTab.noteCount === 0}
                onClick={() => handleSaveNew(false)}
              >
                {savedMelodyId ? '+ Guardar copia nueva' : '✓ Abrir en partitura y guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
