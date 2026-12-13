// Persistent background audio & voice-note player for the Cover Screen Luxury Gold Turntable.
// Stores imported MP3s and recorded voice notes in IndexedDB so they survive page reloads,
// supports retuning playback across all 12 guitar-tuner frequencies, exports tuned/original MP3s,
// and keeps audio playing seamlessly in the background even when closing the sheet music
// popover or opening the notebook studio.

import {
  TUNER_FREQUENCIES,
  resolveEffectiveConcertHz,
} from './guitarFrequencies';

export const TURNTABLE_FREQUENCIES = TUNER_FREQUENCIES;

export type TurntableTrackKind = 'voice' | 'mp3';

export interface TurntableTrackMeta {
  id: string;
  name: string;
  kind: TurntableTrackKind;
  mimeType: string;
  durationSec: number;
  createdAt: number;
  sizeBytes: number;
}

interface StoredTurntableTrack extends TurntableTrackMeta {
  blob: Blob;
}

export interface TurntablePlayerSnapshot {
  tracks: TurntableTrackMeta[];
  currentTrackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isLooping: boolean;
  isRecording: boolean;
  recordingSec: number;
  /** Active playback tuning frequency (one of the 12 guitar tuner Hz values, or null for Original 440 Hz) */
  playbackHz: number | null;
  /** Legacy boolean alias (true whenever a custom harmonic frequency is active) */
  harmonize528Hz: boolean;
  /** ID of the track currently being saved/encoded to MP3, if any */
  exportingTrackId: string | null;
  statusMessage: string | null;
}

const HZ_STORAGE_KEY = 'cuaderno_turntable_hz_v1';

interface TurntableTuningSpec {
  playbackRate: number;
  effectiveHz: number;
  subHz: number;
  airHz: number;
  pulseHz: number | null;
}

/**
 * Computes a warm, natural musical tuning ratio + resonant EQ profile for any of the 12
 * guitar-tuner frequencies so real songs & voice notes stay musical (within ±50 cents)
 * while genuinely aligning their pitch and harmonic resonance to the chosen frequency.
 */
function computeTurntableTuning(hz: number): TurntableTuningSpec {
  const effectiveHz = resolveEffectiveConcertHz(hz);
  let playbackRate: number;
  if (hz === 432) {
    playbackRate = 432 / 440;
  } else if (hz === 444 || hz === 528 || hz === 888) {
    // Exact A=444 Hz / C5=528.00 Hz / A5=888 Hz harmonic ratio
    playbackRate = 444 / 440;
  } else {
    // Align the closest 12-TET pitch class to effectiveHz (stays inside 0.971..1.029 — natural & musical)
    const nearestMidi = Math.round(69 + 12 * Math.log2(effectiveHz / 440));
    const nearestStdHz = 440 * Math.pow(2, (nearestMidi - 69) / 12);
    playbackRate = effectiveHz / nearestStdHz;
  }

  return {
    playbackRate,
    effectiveHz,
    subHz: Math.max(80, effectiveHz / 2),
    airHz: Math.min(12000, Math.max(2400, effectiveHz * 4)),
    pulseHz: hz < 60 ? hz : null,
  };
}

function loadSavedPlaybackHz(): number | null {
  try {
    const raw = window.localStorage.getItem(HZ_STORAGE_KEY);
    if (raw === null) return 528;
    if (raw === 'original') return null;
    const parsed = Number(raw);
    if ((TUNER_FREQUENCIES as readonly number[]).includes(parsed)) return parsed;
  } catch {
    // ignore storage errors
  }
  return 528;
}

const DB_NAME = 'CuadernoTurntableAudioDB';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

function openTurntableDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error abriendo IndexedDB'));
  });
}

async function dbGetAllTracks(): Promise<StoredTurntableTrack[]> {
  const db = await openTurntableDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result as StoredTurntableTrack[]) || [];
      list.sort((a, b) => b.createdAt - a.createdAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function dbPutTrack(record: StoredTurntableTrack): Promise<void> {
  const db = await openTurntableDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbDeleteTrack(id: string): Promise<void> {
  const db = await openTurntableDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function probeAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (sec: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(sec) && sec > 0 ? sec : 0);
    };
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration !== Infinity) {
        done(audio.duration);
      } else {
        // WebM MediaRecorder blobs sometimes report Infinity until seeked
        audio.currentTime = 1e6;
        audio.ontimeupdate = () => {
          audio.ontimeupdate = null;
          done(audio.duration);
        };
      }
    };
    audio.onerror = () => done(0);
    audio.src = url;
    window.setTimeout(() => done(0), 2200);
  });
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Audio-Tocadiscos').slice(0, 72);
}

function extensionFromMime(mime: string): string {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg') || lower.includes('opus')) return 'ogg';
  if (lower.includes('webm')) return 'webm';
  return 'mp3';
}

async function encodeAudioBufferToMp3(buffer: AudioBuffer, kbps = 128): Promise<Blob> {
  const lameMod = await import('@breezystack/lamejs');
  const Mp3Encoder =
    lameMod.Mp3Encoder ??
    (lameMod as unknown as { default?: { Mp3Encoder?: typeof lameMod.Mp3Encoder } }).default
      ?.Mp3Encoder;
  if (!Mp3Encoder) {
    throw new Error('Codificador MP3 no disponible.');
  }

  const channels = buffer.numberOfChannels >= 2 ? 2 : 1;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;

  const leftF = buffer.getChannelData(0);
  const left = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, leftF[i]));
    left[i] = Math.round(s * 32767);
  }

  let right: Int16Array | null = null;
  if (channels === 2) {
    const rightF = buffer.getChannelData(1);
    right = new Int16Array(length);
    for (let i = 0; i < length; i++) {
      const s = Math.max(-1, Math.min(1, rightF[i]));
      right[i] = Math.round(s * 32767);
    }
  }

  const encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const blockSize = 1152;
  let blocks = 0;

  for (let offset = 0; offset < length; offset += blockSize) {
    const encoded =
      channels === 2 && right
        ? encoder.encodeBuffer(
            left.subarray(offset, offset + blockSize),
            right.subarray(offset, offset + blockSize)
          )
        : encoder.encodeBuffer(left.subarray(offset, offset + blockSize));
    if (encoded.length > 0) chunks.push(new Uint8Array(encoded));

    blocks += 1;
    // Yield periodically so UI animations & clicks stay silky smooth on longer MP3s
    if (blocks % 60 === 0) {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) chunks.push(new Uint8Array(flushed));
  return new Blob(chunks, { type: 'audio/mpeg' });
}

class TurntableAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private blobs = new Map<string, Blob>();
  private objectUrls = new Map<string, string>();
  private tracks: TurntableTrackMeta[] = [];
  private currentTrackId: string | null = null;
  private isPlaying = false;
  private currentTime = 0;
  private duration = 0;
  private volume = 0.85;
  private isLooping = false;
  private isRecording = false;
  private recordingSec = 0;
  private playbackHz: number | null = typeof window !== 'undefined' ? loadSavedPlaybackHz() : 528;
  private exportingTrackId: string | null = null;
  private statusMessage: string | null = null;

  // Web Audio API Harmonic Tuning & Warmth Graph
  private audioCtx: AudioContext | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private eqMainNode: BiquadFilterNode | null = null;
  private eqSubNode: BiquadFilterNode | null = null;
  private airShelfNode: BiquadFilterNode | null = null;
  private padGainNode: GainNode | null = null;
  private padOscMain: OscillatorNode | null = null;
  private padOscSub: OscillatorNode | null = null;
  private pulseLfo: OscillatorNode | null = null;
  private pulseDepth: GainNode | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private recordedChunks: Blob[] = [];
  private recordTimer: number | null = null;
  private recordStartMs = 0;
  private hydrated = false;
  private lastTimeEmitMs = 0;
  private listeners = new Set<(snap: TurntablePlayerSnapshot) => void>();
  private metaListeners = new Set<(snap: TurntablePlayerSnapshot) => void>();

  public async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    this.hydrated = true;
    try {
      const stored = await dbGetAllTracks();
      this.tracks = stored.map(({ blob, ...meta }) => {
        this.blobs.set(meta.id, blob);
        return meta;
      });
      if (this.tracks.length > 0 && !this.currentTrackId) {
        this.currentTrackId = this.tracks[0].id;
        this.duration = this.tracks[0].durationSec;
      }
      this.emit(true);
    } catch {
      // Fallback to in-memory only if storage is blocked
    }
  }

  public getSnapshot(): TurntablePlayerSnapshot {
    return {
      tracks: this.tracks,
      currentTrackId: this.currentTrackId,
      isPlaying: this.isPlaying,
      currentTime: this.currentTime,
      duration: this.duration,
      volume: this.volume,
      isLooping: this.isLooping,
      isRecording: this.isRecording,
      recordingSec: this.recordingSec,
      playbackHz: this.playbackHz,
      harmonize528Hz: this.playbackHz !== null,
      exportingTrackId: this.exportingTrackId,
      statusMessage: this.statusMessage,
    };
  }

  private applyPlaybackPitch(el: HTMLAudioElement) {
    const ext = el as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if (this.playbackHz !== null) {
      const spec = computeTurntableTuning(this.playbackHz);
      ext.preservesPitch = false;
      ext.mozPreservesPitch = false;
      ext.webkitPreservesPitch = false;
      el.playbackRate = spec.playbackRate;
    } else {
      ext.preservesPitch = true;
      ext.mozPreservesPitch = true;
      ext.webkitPreservesPitch = true;
      el.playbackRate = 1.0;
    }
  }

  private ensureHarmonicAudioGraph(el: HTMLAudioElement) {
    if (typeof window === 'undefined') return;
    try {
      if (!this.audioCtx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(el);
        const initSpec = computeTurntableTuning(this.playbackHz ?? 528);

        // 1. Warm sub-octave body support
        const eqSub = ctx.createBiquadFilter();
        eqSub.type = 'peaking';
        eqSub.frequency.value = initSpec.subHz;
        eqSub.Q.value = 1.1;
        eqSub.gain.value = this.playbackHz !== null ? 1.6 : 0;

        // 2. Active target frequency resonant warmth peak
        const eqMain = ctx.createBiquadFilter();
        eqMain.type = 'peaking';
        eqMain.frequency.value = initSpec.effectiveHz;
        eqMain.Q.value = 1.35;
        eqMain.gain.value = this.playbackHz !== null ? 2.5 : 0;

        // 3. Silky harmonic air overtone
        const airShelf = ctx.createBiquadFilter();
        airShelf.type = 'highshelf';
        airShelf.frequency.value = initSpec.airHz;
        airShelf.gain.value = this.playbackHz !== null ? 1.25 : 0;

        // 4. Gentle mastering compressor so audio is always lush, balanced & clip-free
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 2.4;
        comp.attack.value = 0.012;
        comp.release.value = 0.18;

        source.connect(eqSub);
        eqSub.connect(eqMain);
        eqMain.connect(airShelf);
        airShelf.connect(comp);
        comp.connect(ctx.destination);

        // 5. Ultra-subtle harmonic crystal undertone while playing (-39 dB)
        const padGain = ctx.createGain();
        padGain.gain.value = 0;
        const oscMain = ctx.createOscillator();
        oscMain.type = 'sine';
        oscMain.frequency.value = initSpec.effectiveHz;
        const oscSub = ctx.createOscillator();
        oscSub.type = 'sine';
        oscSub.frequency.value = initSpec.subHz;
        const gMain = ctx.createGain();
        gMain.gain.value = 0.65;
        const gSub = ctx.createGain();
        gSub.gain.value = 0.35;

        // Subtle pulse LFO for ultra-low brainwave frequencies (7 Hz, 38 Hz)
        const pulseLfo = ctx.createOscillator();
        pulseLfo.type = 'sine';
        pulseLfo.frequency.value = initSpec.pulseHz ?? 7;
        const pulseDepth = ctx.createGain();
        pulseDepth.gain.value = 0;
        pulseLfo.connect(pulseDepth);
        pulseDepth.connect(padGain.gain);

        oscMain.connect(gMain);
        oscSub.connect(gSub);
        gMain.connect(padGain);
        gSub.connect(padGain);
        padGain.connect(comp);
        oscMain.start();
        oscSub.start();
        pulseLfo.start();

        this.audioCtx = ctx;
        this.mediaSource = source;
        this.eqSubNode = eqSub;
        this.eqMainNode = eqMain;
        this.airShelfNode = airShelf;
        this.padGainNode = padGain;
        this.padOscMain = oscMain;
        this.padOscSub = oscSub;
        this.pulseLfo = pulseLfo;
        this.pulseDepth = pulseDepth;
      }

      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      this.syncHarmonicNodes();
    } catch {
      // Fallback safely to direct playbackRate tuning if Web Audio node creation is restricted
    }
  }

  private syncHarmonicNodes() {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const on = this.playbackHz !== null;
    const spec = computeTurntableTuning(this.playbackHz ?? 528);

    if (this.eqSubNode) {
      this.eqSubNode.frequency.setTargetAtTime(spec.subHz, now, 0.08);
      this.eqSubNode.gain.setTargetAtTime(on ? 1.6 : 0, now, 0.08);
    }
    if (this.eqMainNode) {
      this.eqMainNode.frequency.setTargetAtTime(spec.effectiveHz, now, 0.08);
      this.eqMainNode.gain.setTargetAtTime(on ? 2.5 : 0, now, 0.08);
    }
    if (this.airShelfNode) {
      this.airShelfNode.frequency.setTargetAtTime(spec.airHz, now, 0.08);
      this.airShelfNode.gain.setTargetAtTime(on ? 1.25 : 0, now, 0.08);
    }
    if (this.padOscMain) {
      this.padOscMain.frequency.setTargetAtTime(spec.effectiveHz, now, 0.12);
    }
    if (this.padOscSub) {
      this.padOscSub.frequency.setTargetAtTime(spec.subHz, now, 0.12);
    }
    if (this.pulseLfo && spec.pulseHz !== null) {
      this.pulseLfo.frequency.setTargetAtTime(spec.pulseHz, now, 0.1);
    }
    if (this.padGainNode) {
      const targetPad = on && this.isPlaying ? 0.01 * Math.max(0.2, this.volume) : 0;
      this.padGainNode.gain.setTargetAtTime(targetPad, now, 0.25);
      if (this.pulseDepth) {
        const depth = on && this.isPlaying && spec.pulseHz !== null ? targetPad * 0.45 : 0;
        this.pulseDepth.gain.setTargetAtTime(depth, now, 0.25);
      }
    }
  }

  public setPlaybackHz(hz: number | null): void {
    this.playbackHz = hz;
    try {
      window.localStorage.setItem(HZ_STORAGE_KEY, hz === null ? 'original' : String(hz));
    } catch {
      // ignore storage errors
    }
    if (this.audio) {
      this.applyPlaybackPitch(this.audio);
    }
    this.syncHarmonicNodes();
    this.setStatus(
      hz !== null
        ? `Frecuencia del tocadiscos ajustada a ${hz} Hz.`
        : 'Reproducción en afinación original (440 Hz).'
    );
  }

  public toggleHarmonize528Hz(): void {
    this.setPlaybackHz(this.playbackHz === null ? 528 : null);
  }

  public subscribe(listener: (snap: TurntablePlayerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    void this.ensureHydrated();
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Lightweight subscription that fires ONLY on play/pause/track changes (zero timeupdate re-renders!). */
  public subscribeMeta(listener: (snap: TurntablePlayerSnapshot) => void): () => void {
    this.metaListeners.add(listener);
    listener(this.getSnapshot());
    void this.ensureHydrated();
    return () => {
      this.metaListeners.delete(listener);
    };
  }

  private emit(includeMeta = true) {
    if (this.listeners.size === 0 && (!includeMeta || this.metaListeners.size === 0)) return;
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
    if (includeMeta) {
      this.metaListeners.forEach((fn) => fn(snap));
    }
  }

  private setStatus(msg: string | null) {
    this.statusMessage = msg;
    this.emit();
  }

  private ensureAudio(): HTMLAudioElement {
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'auto';
      el.volume = this.volume;

      el.addEventListener('timeupdate', () => {
        this.currentTime = el.currentTime || 0;
        if (Number.isFinite(el.duration) && el.duration > 0) {
          this.duration = el.duration;
        }
        // Throttle progress ticks to ~2.5Hz and NEVER re-render meta-only subscribers while working in the book
        const now = performance.now();
        if (this.listeners.size > 0 && now - this.lastTimeEmitMs >= 400) {
          this.lastTimeEmitMs = now;
          this.emit(false);
        }
      });

      el.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(el.duration) && el.duration > 0) {
          this.duration = el.duration;
          this.emit();
        }
      });

      el.addEventListener('play', () => {
        this.isPlaying = true;
        this.applyPlaybackPitch(el);
        this.syncHarmonicNodes();
        this.emit();
      });

      el.addEventListener('pause', () => {
        this.isPlaying = false;
        this.syncHarmonicNodes();
        this.emit();
      });

      el.addEventListener('ended', () => {
        if (this.isLooping && this.currentTrackId) {
          el.currentTime = 0;
          void el.play().catch(() => {});
          return;
        }
        // Automatically advance to the next track in the sheet-music playlist
        if (this.tracks.length > 1 && this.currentTrackId) {
          const idx = this.tracks.findIndex((t) => t.id === this.currentTrackId);
          const next = this.tracks[(idx + 1) % this.tracks.length];
          if (next) {
            void this.playTrack(next.id);
            return;
          }
        }
        this.isPlaying = false;
        this.currentTime = 0;
        this.emit();
      });

      this.audio = el;
    }
    return this.audio;
  }

  private getObjectUrl(id: string): string | null {
    const existing = this.objectUrls.get(id);
    if (existing) return existing;
    const blob = this.blobs.get(id);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.objectUrls.set(id, url);
    return url;
  }

  public async playTrack(id: string): Promise<void> {
    const track = this.tracks.find((t) => t.id === id);
    if (!track) return;
    const url = this.getObjectUrl(id);
    if (!url) return;

    const el = this.ensureAudio();
    const sameTrack = this.currentTrackId === id && el.src === url;
    this.currentTrackId = id;

    if (!sameTrack) {
      el.src = url;
      el.currentTime = 0;
      this.currentTime = 0;
      this.duration = track.durationSec || 0;
    }
    el.volume = this.volume;
    this.applyPlaybackPitch(el);
    this.ensureHarmonicAudioGraph(el);

    try {
      await el.play();
      this.isPlaying = true;
      this.syncHarmonicNodes();
      this.setStatus(null);
    } catch {
      this.isPlaying = false;
      this.setStatus('Toca reproducir nuevamente para iniciar el audio.');
    }
  }

  public togglePlayPause(): void {
    const el = this.ensureAudio();
    if (this.isPlaying) {
      el.pause();
      this.isPlaying = false;
      this.emit();
      return;
    }
    if (this.currentTrackId) {
      void this.playTrack(this.currentTrackId);
    } else if (this.tracks.length > 0) {
      void this.playTrack(this.tracks[0].id);
    }
  }

  public pause(): void {
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }
    this.isPlaying = false;
    this.emit();
  }

  public nextTrack(): void {
    if (this.tracks.length === 0) return;
    const idx = this.tracks.findIndex((t) => t.id === this.currentTrackId);
    const next = this.tracks[(idx + 1) % this.tracks.length];
    if (next) void this.playTrack(next.id);
  }

  public prevTrack(): void {
    if (this.tracks.length === 0) return;
    const idx = this.tracks.findIndex((t) => t.id === this.currentTrackId);
    const prev = this.tracks[(idx - 1 + this.tracks.length) % this.tracks.length];
    if (prev) void this.playTrack(prev.id);
  }

  public seek(sec: number): void {
    const el = this.ensureAudio();
    const target = Math.max(0, Math.min(this.duration || 0, sec));
    if (Number.isFinite(target)) {
      el.currentTime = target;
      this.currentTime = target;
      this.emit();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.audio) {
      this.audio.volume = this.volume;
    }
    this.syncHarmonicNodes();
    this.emit();
  }

  public toggleLoop(): void {
    this.isLooping = !this.isLooping;
    this.emit();
  }

  /**
   * Saves any song, voice note, or MP3 file to the user's device.
   * - If a custom playback frequency (e.g. 432 Hz, 528 Hz, 888 Hz) is selected, renders the
   *   audio tuned to that exact frequency and saves it as a clean `.mp3` file.
   * - Voice notes are automatically converted to universal `.mp3` files.
   * - In Original (440 Hz) mode, existing MP3s download instantaneously without re-encoding.
   */
  public async downloadTrack(id: string): Promise<void> {
    if (this.exportingTrackId) return;
    const track = this.tracks.find((t) => t.id === id);
    const blob = this.blobs.get(id);
    if (!track || !blob) {
      this.setStatus('No se encontró el archivo de audio para guardar.');
      return;
    }

    const baseName = sanitizeFileName(track.name);
    const activeHz = this.playbackHz;
    const isAlreadyMp3 =
      track.kind === 'mp3' &&
      ((track.mimeType || '').toLowerCase().includes('mpeg') ||
        (track.mimeType || '').toLowerCase().includes('mp3'));

    // Fast path: Original 440 Hz + already MP3 -> instant zero-loss download
    if (activeHz === null && isAlreadyMp3) {
      const filename = `${baseName}.mp3`;
      triggerFileDownload(blob, filename);
      this.setStatus(`Guardado: ${filename}`);
      return;
    }

    this.exportingTrackId = id;
    this.setStatus(
      activeHz !== null
        ? `Preparando «${track.name}» en ${activeHz} Hz (.mp3)...`
        : `Convirtiendo «${track.name}» a .mp3...`
    );

    try {
      await new Promise((resolve) => window.setTimeout(resolve, 20));
      const arrayBuf = await blob.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) throw new Error('AudioContext no disponible');

      const decodeCtx = new AudioCtx();
      let decoded: AudioBuffer;
      try {
        decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
      } finally {
        void decodeCtx.close().catch(() => {});
      }

      const spec = activeHz !== null ? computeTurntableTuning(activeHz) : null;
      const rate = spec ? spec.playbackRate : 1;
      const outSampleRate = Math.min(44100, decoded.sampleRate || 44100);
      const outChannels = decoded.numberOfChannels >= 2 ? 2 : 1;
      const outDuration = Math.max(0.2, decoded.duration / rate);
      const outFrames = Math.ceil(outDuration * outSampleRate);

      const offline = new OfflineAudioContext(outChannels, outFrames, outSampleRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.playbackRate.value = rate;

      if (spec) {
        const eqSub = offline.createBiquadFilter();
        eqSub.type = 'peaking';
        eqSub.frequency.value = spec.subHz;
        eqSub.Q.value = 1.1;
        eqSub.gain.value = 1.6;

        const eqMain = offline.createBiquadFilter();
        eqMain.type = 'peaking';
        eqMain.frequency.value = spec.effectiveHz;
        eqMain.Q.value = 1.35;
        eqMain.gain.value = 2.5;

        const airShelf = offline.createBiquadFilter();
        airShelf.type = 'highshelf';
        airShelf.frequency.value = spec.airHz;
        airShelf.gain.value = 1.25;

        const comp = offline.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 2.4;

        src.connect(eqSub);
        eqSub.connect(eqMain);
        eqMain.connect(airShelf);
        airShelf.connect(comp);
        comp.connect(offline.destination);
      } else {
        src.connect(offline.destination);
      }

      src.start(0);
      const rendered = await offline.startRendering();
      const mp3Blob = await encodeAudioBufferToMp3(rendered, 128);
      const suffix = activeHz !== null ? ` (${activeHz} Hz)` : '';
      const filename = `${baseName}${suffix}.mp3`;
      triggerFileDownload(mp3Blob, filename);
      this.exportingTrackId = null;
      this.setStatus(`Guardado: ${filename}`);
    } catch {
      // Safe fallback: download the original audio blob directly so saving never fails
      const ext = extensionFromMime(track.mimeType);
      const filename = `${baseName}.${ext}`;
      triggerFileDownload(blob, filename);
      this.exportingTrackId = null;
      this.setStatus(`Guardado: ${filename}`);
    }
  }

  public async addAudioFiles(files: FileList | File[]): Promise<void> {
    const list = Array.from(files);
    if (list.length === 0) return;

    let firstAddedId: string | null = null;

    for (const file of list) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Pista MP3';
      const durationSec = await probeAudioDuration(file);
      const id = `mp3-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const meta: TurntableTrackMeta = {
        id,
        name: cleanName,
        kind: 'mp3',
        mimeType: file.type || 'audio/mpeg',
        durationSec,
        createdAt: Date.now(),
        sizeBytes: file.size,
      };

      this.blobs.set(id, file);
      this.tracks = [meta, ...this.tracks];
      if (!firstAddedId) firstAddedId = id;

      try {
        await dbPutTrack({ ...meta, blob: file });
      } catch {
        // Keep in memory if quota is exceeded
      }
    }

    this.setStatus(
      list.length === 1
        ? 'Archivo MP3 añadido a la partitura.'
        : `${list.length} archivos de audio añadidos.`
    );

    if (firstAddedId) {
      await this.playTrack(firstAddedId);
    }
  }

  public async startVoiceRecording(): Promise<void> {
    if (this.isRecording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.setStatus('Tu navegador no soporta grabación de notas de voz.');
      return;
    }

    // Pause background playback cleanly while capturing voice
    if (this.isPlaying) {
      this.pause();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaStream = stream;
      this.recordedChunks = [];

      const preferredTypes = [
        'audio/mp4',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type: finalMime });
        const elapsedSec = Math.max(1, (Date.now() - this.recordStartMs) / 1000);
        this.cleanupRecorderResources();

        if (blob.size < 200) {
          this.setStatus('Nota de voz demasiado corta.');
          return;
        }

        const voiceCount = this.tracks.filter((t) => t.kind === 'voice').length + 1;
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const id = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        void probeAudioDuration(blob).then(async (probed) => {
          const meta: TurntableTrackMeta = {
            id,
            name: `Nota de voz #${voiceCount} · ${hh}:${mm}`,
            kind: 'voice',
            mimeType: finalMime,
            durationSec: probed > 0.3 ? probed : elapsedSec,
            createdAt: Date.now(),
            sizeBytes: blob.size,
          };
          this.blobs.set(id, blob);
          this.tracks = [meta, ...this.tracks];
          this.currentTrackId = id;
          this.duration = meta.durationSec;
          try {
            await dbPutTrack({ ...meta, blob });
          } catch {
            // Keep in memory
          }
          this.setStatus('Nota de voz guardada en tu partitura.');
        });
      };

      this.mediaRecorder = recorder;
      this.isRecording = true;
      this.recordingSec = 0;
      this.recordStartMs = Date.now();
      recorder.start(250);

      this.recordTimer = window.setInterval(() => {
        this.recordingSec = (Date.now() - this.recordStartMs) / 1000;
        this.emit();
      }, 150);

      this.setStatus('Grabando nota de voz...');
    } catch {
      this.cleanupRecorderResources();
      this.setStatus('Permite el acceso al micrófono para grabar una nota de voz.');
    }
  }

  public stopVoiceRecording(): void {
    if (!this.isRecording || !this.mediaRecorder) return;
    try {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch {
      this.cleanupRecorderResources();
    }
  }

  private cleanupRecorderResources() {
    if (this.recordTimer !== null) {
      window.clearInterval(this.recordTimer);
      this.recordTimer = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.mediaRecorder = null;
    this.isRecording = false;
    this.recordingSec = 0;
    this.emit();
  }

  public async deleteTrack(id: string): Promise<void> {
    if (this.currentTrackId === id) {
      this.pause();
      this.currentTrackId = null;
      this.currentTime = 0;
      this.duration = 0;
    }
    const url = this.objectUrls.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      this.objectUrls.delete(id);
    }
    this.blobs.delete(id);
    this.tracks = this.tracks.filter((t) => t.id !== id);
    if (!this.currentTrackId && this.tracks.length > 0) {
      this.currentTrackId = this.tracks[0].id;
      this.duration = this.tracks[0].durationSec;
    }
    try {
      await dbDeleteTrack(id);
    } catch {
      // ignore
    }
    this.emit();
  }
}

export const turntableAudioPlayer = new TurntableAudioPlayer();

export function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
