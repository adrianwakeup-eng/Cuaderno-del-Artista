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
  type RawTranscriptionAnalysis,
  type TranscriptionEngine,
} from './audioToGuitarScore';
import { OPEN_STRING_MIDI, type StoredScore } from './guitarMelodies';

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

export interface AudioScoreImporterProps {
  onPlay: (notes: number[]) => void;
  onSaveAsNewScore: (payload: {
    title: string;
    subtitle: string;
    tempo: number;
    score: StoredScore;
    staveCount: number;
  }) => void;
  onAppendToCurrent: (built: BuiltGuitarTab, effectiveBpm: number) => void;
  onOpenDetectedScale: (scale: DetectedScaleInfo) => void;
}

export function AudioScoreImporter({
  onPlay,
  onSaveAsNewScore,
  onAppendToCurrent,
  onOpenDetectedScale,
}: AudioScoreImporterProps) {
  const [decoded, setDecoded] = useState<DecodedAudioInfo | null>(null);
  const [decoding, setDecoding] = useState(false);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Trim & analysis settings
  const [title, setTitle] = useState('');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(30);
  const [engine, setEngine] = useState<TranscriptionEngine>('basic-pitch');

  // Analysis progress & cached raw matrices
  const [analyzing, setAnalyzing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [analysis, setAnalysis] = useState<RawTranscriptionAnalysis | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Live refinement controls (recompute tab instantaneously without re-running AI!)
  const [sensitivity, setSensitivity] = useState(0.5);
  const [maxPolyphony, setMaxPolyphony] = useState<1 | 2 | 3 | 4>(3);
  const [fretZone, setFretZone] = useState<FretZone>('abierta');
  const [gridResolution, setGridResolution] = useState<GridResolution>('normal');
  const [bpm, setBpm] = useState(104);
  const [capo, setCapo] = useState(0);
  const [transpose, setTranspose] = useState(0);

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

  // Instant recomputation whenever any musical/fretboard parameter changes
  const builtTab = useMemo<BuiltGuitarTab | null>(() => {
    if (!analysis) return null;
    return buildGuitarTabFromAnalysis(analysis, {
      title: title || decoded?.titleSuggestion || 'Audio transcrito',
      sensitivity,
      maxPolyphony,
      fretZone,
      capo,
      transpose,
      bpm,
      gridResolution,
    });
  }, [analysis, title, decoded?.titleSuggestion, sensitivity, maxPolyphony, fretZone, capo, transpose, bpm, gridResolution]);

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

    // Background parchment tint
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, width, height);

    // Selected region highlight
    const selX = startFrac * width;
    const selW = Math.max(2, (endFrac - startFrac) * width);
    ctx.fillStyle = 'rgba(29, 76, 53, 0.14)';
    ctx.fillRect(selX, 0, selW, height);

    // Center axis
    ctx.strokeStyle = 'rgba(130, 102, 65, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Waveform bars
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

    // Start & end boundary lines
    ctx.strokeStyle = '#9b6a1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(selX, 0);
    ctx.lineTo(selX, height);
    ctx.moveTo(selX + selW, 0);
    ctx.lineTo(selX + selW, height);
    ctx.stroke();

    // Active playhead cursor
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

  async function handleSelectFile(file: File | null | undefined) {
    if (!file) return;
    stopOriginalAudio();
    stopGuitarPreview();
    abortRef.current?.abort();
    setError('');
    setAnalysis(null);
    setDecoding(true);
    try {
      const info = await decodeAudioFileTo22k(file);
      setDecoded(info);
      setTitle(info.titleSuggestion);
      setStartSec(0);
      // Default to first 35s for very long songs so transcription is snappy; user can click "Canción completa"
      setEndSec(info.durationSec > 45 ? 35 : Number(info.durationSec.toFixed(1)));
    } catch (err) {
      setDecoded(null);
      setError(err instanceof Error ? err.message : 'No se pudo leer este archivo de audio.');
    } finally {
      setDecoding(false);
    }
  }

  async function runTranscription() {
    if (!decoded || analyzing) return;
    stopOriginalAudio();
    stopGuitarPreview();
    setError('');
    setAnalyzing(true);
    setProgressPct(2);
    setProgressStage('Preparando audio…');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await analyzeAudioSlice(
        decoded,
        startSec,
        endSec,
        engine,
        (pct, stage) => {
          setProgressPct(pct);
          setProgressStage(stage);
        },
        controller.signal
      );
      setAnalysis(res);
      setBpm(res.detectedBpm);
      // For monophonic DSP mode, default to 1-voice melody for cleanest results
      if (res.engineUsed === 'dsp') {
        setMaxPolyphony(1);
      } else {
        setMaxPolyphony(3);
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Error durante la transcripción musical.');
      }
    } finally {
      setAnalyzing(false);
      abortRef.current = null;
    }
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
    const stepMs = Math.round(((60 / Math.max(30, Math.min(800, bpm))) / (gridResolution === 'rapida' ? 2 : 1)) * 1000);

    // Preview up to first 160 steps smoothly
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

  function handleSaveNew() {
    if (!builtTab || !analysis || builtTab.noteCount === 0) return;
    stopOriginalAudio();
    stopGuitarPreview();
    const effectiveTempo =
      gridResolution === 'rapida' ? Math.min(800, Math.round(bpm * 2)) : Math.max(30, Math.min(800, Math.round(bpm)));
    const scaleLabel = `${analysis.detectedScale.rootLabel} ${analysis.detectedScale.scaleName}`;
    const capoSuffix = capo > 0 ? ` · Cejilla traste ${capo}` : '';
    const subtitle = `Audio importado · ${Math.round(bpm)} BPM · ${scaleLabel}${capoSuffix}`;
    onSaveAsNewScore({
      title: builtTab.score.title,
      subtitle,
      tempo: effectiveTempo,
      score: builtTab.score,
      staveCount: builtTab.staveCount,
    });
  }

  function handleAppend() {
    if (!builtTab || builtTab.noteCount === 0) return;
    stopOriginalAudio();
    stopGuitarPreview();
    const effectiveTempo =
      gridResolution === 'rapida' ? Math.min(800, Math.round(bpm * 2)) : Math.max(30, Math.min(800, Math.round(bpm)));
    onAppendToCurrent(builtTab, effectiveTempo);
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

  return (
    <section className="tarot-melodies-library tarot-melodies-panel tarot-audio-importer" aria-label="Importar audio MP3 a partitura de guitarra">
      <div className="tarot-melodies-header">
        <div>
          <h3>🎵 Importar Audio MP3 → Partitura y Mástil</h3>
          <p>
            Convierte cualquier canción o grabación (MP3, WAV, M4A, OGG) en pentagrama + tablatura legible con ubicación automática en las 6 cuerdas (100% sin conexión).
          </p>
        </div>
        <div className="tarot-scale-actions">
          <button
            type="button"
            disabled={decoding || analyzing}
            onClick={() => fileInputRef.current?.click()}
          >
            {decoded ? 'Cambiar archivo de audio' : 'Elegir archivo MP3 / WAV'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.webm"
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
          <strong>{decoding ? 'Decodificando archivo de audio…' : 'Arrastra un MP3 aquí o haz clic para seleccionarlo'}</strong>
          <span>Compatible con MP3, WAV, M4A, OGG y FLAC · Reconoce acordes, arpegios y melodías de guitarra o voz</span>
        </div>
      )}

      {error && (
        <p className="tarot-audio-error" role="alert">
          {error}
        </p>
      )}

      {/* Step 1: Waveform & trim selector once audio is decoded */}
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
              <span><strong>Duración total:</strong> {formatTime(decoded.durationSec)}</span>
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

          {/* Engine selector + transcribe button */}
          <div className="tarot-audio-engine-row">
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

          {analyzing && (
            <div className="tarot-audio-progress" role="status" aria-live="polite">
              <div className="tarot-audio-progress-bar">
                <span style={{ width: `${progressPct}%` }} />
              </div>
              <small>{progressStage} ({progressPct}%)</small>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Live musical & fretboard refinement */}
      {analysis && builtTab && (
        <div className="tarot-audio-results">
          {analysis.fallbackReason && (
            <p className="tarot-audio-notice">{analysis.fallbackReason}</p>
          )}

          {/* Detected musical badges */}
          <div className="tarot-audio-badges">
            <span className="tarot-audio-badge">
              <strong>Motor:</strong> {analysis.engineUsed === 'basic-pitch' ? 'IA Polifónica' : 'DSP Rápido'}
            </span>
            <span className="tarot-audio-badge">
              <strong>Tempo detectado:</strong> {analysis.detectedBpm} BPM
            </span>
            <button
              type="button"
              className="tarot-audio-badge tarot-audio-scale-badge"
              title="Abrir esta tonalidad en el diapasón interactivo de Escalas"
              onClick={() => onOpenDetectedScale(analysis.detectedScale)}
            >
              <strong>Tonalidad:</strong> {analysis.detectedScale.rootLabel} {analysis.detectedScale.scaleName} ↗
            </button>
            <span className="tarot-audio-badge">
              <strong>Notas:</strong> {builtTab.noteCount} ({builtTab.chordBeatCount} pulsos · {builtTab.staveCount} sistemas)
            </span>
            <span className="tarot-audio-badge">
              <strong>Mástil:</strong> Trastes {builtTab.minFret}–{builtTab.maxFret}
              {capo > 0 ? ` (Cejilla ${capo})` : ''}
            </span>
          </div>

          {/* Instant live adjustment controls (zero AI re-run!) */}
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
              <small>Baja = solo notas claras · Alta = captura matices suaves</small>
            </div>

            <div className="tarot-audio-control">
              <span>Polifonía máxima</span>
              <div className="tarot-audio-seg">
                {([
                  [1, '1 · Melodía'],
                  [2, '2 · Dúo'],
                  [3, '3 · Arpegio'],
                  [4, '4 · Acordes'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={maxPolyphony === val}
                    onClick={() => setMaxPolyphony(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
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
              <span>Resolución rítmica</span>
              <div className="tarot-audio-seg">
                <button
                  type="button"
                  aria-pressed={gridResolution === 'normal'}
                  onClick={() => setGridResolution('normal')}
                >
                  Normal (1 pulso)
                </button>
                <button
                  type="button"
                  aria-pressed={gridResolution === 'rapida'}
                  onClick={() => setGridResolution('rapida')}
                >
                  Rápida (corcheas)
                </button>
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

          {/* Interactive mini fretboard heatmap showing exact positions on the 6 strings */}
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

          {/* A/B preview & commit actions */}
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
                + Añadir al final de esta hoja
              </button>
              <button
                type="button"
                className="tarot-audio-primary-btn"
                disabled={builtTab.noteCount === 0}
                onClick={handleSaveNew}
              >
                ✓ Guardar en Mis Melodías y abrir partitura
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
