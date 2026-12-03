import {
  CUSTOM_COLUMNS,
  CUSTOM_STAVE_COUNT,
  GUITAR_SCALES,
  OPEN_STRING_MIDI,
  SCALE_ROOTS,
  STRINGS_COUNT,
  type StoredScore,
} from './guitarMelodies';

export const BASIC_PITCH_SAMPLE_RATE = 22050;
const FFT_HOP = 256;
const WINDOW_SAMPLES = 43844;
const FRAMES_PER_WINDOW = 172;
const OVERLAP_FRAMES = 30;
const HALF_OVERLAP = OVERLAP_FRAMES / 2; // 15
const VALID_FRAMES_PER_WINDOW = FRAMES_PER_WINDOW - OVERLAP_FRAMES; // 142
const OVERLAP_SAMPLES = OVERLAP_FRAMES * FFT_HOP; // 7680
const HOP_SAMPLES = WINDOW_SAMPLES - OVERLAP_SAMPLES; // 36164
const BASIC_PITCH_FPS = BASIC_PITCH_SAMPLE_RATE / FFT_HOP; // 86.1328125
const PITCH_BINS = 88;
const MIDI_OFFSET = 21; // A0
const MAX_FRET = 19;

const ORT_WASM_CDN_FALLBACK = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';

export type TranscriptionEngine = 'basic-pitch' | 'dsp' | 'midi';
export type FretZone = 'abierta' | 'media' | 'auto';
export type GridResolution = 'normal' | 'rapida';

export interface MidiNoteRecord {
  midi: number;
  startSec: number;
  endSec: number;
  velocity: number;
}

export interface DecodedAudioInfo {
  fileName: string;
  titleSuggestion: string;
  formatLabel: string;
  durationSec: number;
  pcm22k: Float32Array;
  waveformPeaks: number[];
  audioBuffer: AudioBuffer;
  midiData?: {
    notes: MidiNoteRecord[];
    bpm: number;
  };
}

export interface DetectedScaleInfo {
  rootSemitone: number;
  rootLabel: string;
  scaleId: string;
  scaleName: string;
  confidence: number;
}

export interface RawTranscriptionAnalysis {
  engineUsed: TranscriptionEngine;
  fallbackReason?: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  fps: number;
  frames: number;
  noteMatrix: Float32Array;
  onsetMatrix: Float32Array;
  detectedBpm: number;
  detectedScale: DetectedScaleInfo;
}

export interface TabBuildOptions {
  title: string;
  sensitivity: number; // 0.20 .. 0.85
  maxPolyphony: 1 | 2 | 3 | 4;
  fretZone: FretZone;
  capo: number; // 0 .. 7
  transpose: number; // -12 .. 12
  bpm: number; // 30 .. 800
  gridResolution: GridResolution;
  columnsPerStave?: number;
  maxStaves?: number;
}

export interface TranscribedPlacement {
  string: number;
  fret: number;
  midi: number;
  confidence: number;
}

export interface BuiltGuitarTab {
  score: StoredScore;
  staveCount: number;
  columns: number;
  steps: TranscribedPlacement[][];
  audioSteps: number[][];
  noteCount: number;
  chordBeatCount: number;
  minFret: number;
  maxFret: number;
  fretHeatmap: number[][];
  truncated: boolean;
}

interface DetectedNoteEvent {
  midi: number;
  startSec: number;
  endSec: number;
  confidence: number;
}

interface VoicingCandidate {
  placements: TranscribedPlacement[];
  center: number;
  internalCost: number;
}

function cleanTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Audio transcrito';
  return spaced.slice(0, 72);
}

function detectFormatLabel(fileName: string, bytes: Uint8Array): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (bytes.length >= 4) {
    const tag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (tag === 'MThd') return 'MIDI';
    if (tag === 'RIFF') return 'WAV';
    if (tag === 'FORM') return 'AIFF';
    if (tag === 'fLaC') return 'FLAC';
    if (tag === 'OggS') return ext === 'opus' ? 'OPUS' : 'OGG';
    if (tag === 'ID3\x02' || tag === 'ID3\x03' || tag === 'ID3\x04' || tag.startsWith('ID3')) return 'MP3';
    if (bytes.length >= 8 && String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp') {
      return ext === 'mp4' || ext === 'mov' || ext === 'm4v' ? 'MP4/M4A' : 'M4A/AAC';
    }
  }
  const map: Record<string, string> = {
    mp3: 'MP3', mp2: 'MP2', wav: 'WAV', wave: 'WAV', m4a: 'M4A/AAC', aac: 'AAC',
    ogg: 'OGG', oga: 'OGG', opus: 'OPUS', flac: 'FLAC', webm: 'WEBM',
    mp4: 'MP4', mov: 'MOV', m4v: 'M4V', aif: 'AIFF', aiff: 'AIFF', aifc: 'AIFF',
    wma: 'WMA', '3gp': '3GP', amr: 'AMR', caf: 'CAF', mka: 'MKA', mid: 'MIDI', midi: 'MIDI',
  };
  return map[ext] ?? (ext ? ext.toUpperCase() : 'AUDIO');
}

function computeWaveformPeaks(pcm: Float32Array, bars = 180): number[] {
  const waveformPeaks: number[] = new Array(bars).fill(0);
  const step = Math.max(1, Math.floor(pcm.length / bars));
  let maxBar = 1e-4;
  for (let b = 0; b < bars; b++) {
    const start = b * step;
    const end = Math.min(pcm.length, start + step);
    let maxVal = 0;
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(pcm[i]);
      if (v > maxVal) maxVal = v;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    const combined = 0.55 * maxVal + 0.45 * rms;
    waveformPeaks[b] = combined;
    if (combined > maxBar) maxBar = combined;
  }
  for (let b = 0; b < bars; b++) {
    waveformPeaks[b] = Math.min(1, waveformPeaks[b] / maxBar);
  }
  return waveformPeaks;
}

function normalizePcm(rawMono: Float32Array): Float32Array {
  const pcm = new Float32Array(rawMono.length);
  let peak = 0;
  for (let i = 0; i < rawMono.length; i++) {
    const a = Math.abs(rawMono[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 1e-4 && peak < 0.72 ? Math.min(4.0, 0.88 / peak) : peak > 0.98 ? 0.96 / peak : 1;
  for (let i = 0; i < rawMono.length; i++) {
    pcm[i] = Math.max(-1, Math.min(1, rawMono[i] * gain));
  }
  return pcm;
}

function resampleLinearMono(input: Float32Array, srcRate: number, dstRate: number): Float32Array {
  if (srcRate === dstRate) return input;
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[Math.min(input.length - 1, idx)];
    const b = input[Math.min(input.length - 1, idx + 1)];
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** Strips malformed ID3v2 / leading garbage up to the first valid MPEG audio frame sync */
function stripMp3GarbageHeader(bytes: Uint8Array): ArrayBuffer | null {
  let offset = 0;
  // Skip ID3v2 tag if present
  if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const size =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const hasFooter = (bytes[5] & 0x10) !== 0;
    const candidate = 10 + size + (hasFooter ? 10 : 0);
    if (candidate > 10 && candidate < bytes.length - 128) {
      offset = candidate;
    }
  }
  // Scan forward for valid MPEG frame sync (11 set bits: 0xFF followed by 0xE0 mask, valid layer != 0)
  const scanEnd = Math.min(bytes.length - 4, offset + 131072);
  for (let i = offset; i < scanEnd; i++) {
    if (
      bytes[i] === 0xff &&
      (bytes[i + 1] & 0xe0) === 0xe0 &&
      (bytes[i + 1] & 0x06) !== 0x00 &&
      (bytes[i + 2] & 0xf0) !== 0xf0 &&
      (bytes[i + 2] & 0x0c) !== 0x0c
    ) {
      if (i === 0) return null;
      return bytes.slice(i).buffer;
    }
  }
  return null;
}

/** Pure-TS RIFF WAV PCM/Float parser (8/16/24/32-bit, mono/multi-channel) */
function parseWavPcm(buffer: ArrayBuffer): { mono: Float32Array; sampleRate: number } | null {
  if (buffer.byteLength < 44) return null;
  const view = new DataView(buffer);
  const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let pos = 12;
  while (pos + 8 <= buffer.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3)
    );
    const size = view.getUint32(pos + 4, true);
    const body = pos + 8;
    if (id === 'fmt ' && body + 16 <= buffer.byteLength) {
      audioFormat = view.getUint16(body, true);
      numChannels = Math.max(1, view.getUint16(body + 2, true));
      sampleRate = view.getUint32(body + 4, true);
      bitsPerSample = view.getUint16(body + 14, true);
      // WAVE_FORMAT_EXTENSIBLE (0xFFFE): read real SubFormat GUID first 2 bytes
      if (audioFormat === 0xfffe && size >= 40 && body + 26 <= buffer.byteLength) {
        audioFormat = view.getUint16(body + 24, true);
      }
    } else if (id === 'data') {
      dataOffset = body;
      dataSize = Math.min(size, buffer.byteLength - body);
      break;
    }
    pos = body + size + (size % 2);
  }

  if (dataOffset < 0 || dataSize <= 0 || (audioFormat !== 1 && audioFormat !== 3)) return null;
  const bytesPerSample = bitsPerSample / 8;
  if (![1, 2, 3, 4].includes(bytesPerSample)) return null;

  const frameBytes = bytesPerSample * numChannels;
  const numFrames = Math.floor(dataSize / frameBytes);
  if (numFrames <= 0) return null;

  const mono = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    let sum = 0;
    const base = dataOffset + f * frameBytes;
    for (let ch = 0; ch < numChannels; ch++) {
      const p = base + ch * bytesPerSample;
      let sample = 0;
      if (audioFormat === 3 && bytesPerSample === 4) {
        sample = view.getFloat32(p, true);
      } else if (bytesPerSample === 1) {
        sample = (view.getUint8(p) - 128) / 128;
      } else if (bytesPerSample === 2) {
        sample = view.getInt16(p, true) / 32768;
      } else if (bytesPerSample === 3) {
        let v = view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getUint8(p + 2) << 16);
        if (v & 0x800000) v |= 0xff000000;
        sample = v / 8388608;
      } else if (bytesPerSample === 4) {
        sample = view.getInt32(p, true) / 2147483648;
      }
      sum += sample;
    }
    mono[f] = sum / numChannels;
  }
  return { mono, sampleRate };
}

/** Pure-TS Apple AIFF / AIFC big-endian PCM parser */
function parseAiffPcm(buffer: ArrayBuffer): { mono: Float32Array; sampleRate: number } | null {
  if (buffer.byteLength < 54) return null;
  const view = new DataView(buffer);
  const form = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const aiff = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (form !== 'FORM' || (aiff !== 'AIFF' && aiff !== 'AIFC')) return null;

  let numChannels = 1;
  let numFrames = 0;
  let sampleSize = 16;
  let sampleRate = 44100;
  let ssndOffset = -1;
  let ssndSize = 0;

  let pos = 12;
  while (pos + 8 <= buffer.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(pos), view.getUint8(pos + 1), view.getUint8(pos + 2), view.getUint8(pos + 3)
    );
    const size = view.getUint32(pos + 4, false);
    const body = pos + 8;
    if (id === 'COMM' && body + 18 <= buffer.byteLength) {
      numChannels = Math.max(1, view.getUint16(body, false));
      numFrames = view.getUint32(body + 2, false);
      sampleSize = view.getUint16(body + 6, false);
      // Decode 80-bit IEEE extended sample rate
      const exp = ((view.getUint8(body + 8) & 0x7f) << 8) | view.getUint8(body + 9);
      const hiMant = view.getUint32(body + 10, false);
      if (exp > 0) {
        sampleRate = Math.round(hiMant * Math.pow(2, exp - 16383 - 31));
      }
    } else if (id === 'SSND' && body + 8 <= buffer.byteLength) {
      const blockOffset = view.getUint32(body, false);
      ssndOffset = body + 8 + blockOffset;
      ssndSize = Math.min(size - 8 - blockOffset, buffer.byteLength - ssndOffset);
      break;
    }
    pos = body + size + (size % 2);
  }

  const bytesPerSample = Math.ceil(sampleSize / 8);
  if (ssndOffset < 0 || ssndSize <= 0 || ![1, 2, 3, 4].includes(bytesPerSample)) return null;
  const frameBytes = bytesPerSample * numChannels;
  const safeFrames = Math.min(numFrames || Infinity, Math.floor(ssndSize / frameBytes));
  if (!Number.isFinite(safeFrames) || safeFrames <= 0) return null;

  const mono = new Float32Array(safeFrames);
  for (let f = 0; f < safeFrames; f++) {
    let sum = 0;
    const base = ssndOffset + f * frameBytes;
    for (let ch = 0; ch < numChannels; ch++) {
      const p = base + ch * bytesPerSample;
      let sample = 0;
      if (bytesPerSample === 1) sample = view.getInt8(p) / 128;
      else if (bytesPerSample === 2) sample = view.getInt16(p, false) / 32768;
      else if (bytesPerSample === 3) {
        let v = (view.getUint8(p) << 16) | (view.getUint8(p + 1) << 8) | view.getUint8(p + 2);
        if (v & 0x800000) v |= 0xff000000;
        sample = v / 8388608;
      } else if (bytesPerSample === 4) sample = view.getInt32(p, false) / 2147483648;
      sum += sample;
    }
    mono[f] = sum / numChannels;
  }
  return { mono, sampleRate: Math.max(8000, Math.min(192000, sampleRate || 44100)) };
}

/** Pure-TS Standard MIDI File (.mid / .midi) parser -> exact note events + synthesized preview */
function parseStandardMidi(buffer: ArrayBuffer): { notes: MidiNoteRecord[]; bpm: number; durationSec: number } | null {
  if (buffer.byteLength < 14) return null;
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 0x4d || bytes[1] !== 0x54 || bytes[2] !== 0x68 || bytes[3] !== 0x64) return null;
  const view = new DataView(buffer);
  const numTracks = view.getUint16(10, false);
  const division = view.getUint16(12, false);
  const ticksPerBeat = division & 0x8000 ? 480 : Math.max(1, division);

  const tempoEvents: Array<{ tick: number; usPerBeat: number }> = [{ tick: 0, usPerBeat: 500000 }];
  const rawNotes: Array<{ midi: number; startTick: number; endTick: number; velocity: number }> = [];

  let pos = 8 + view.getUint32(4, false);
  for (let tr = 0; tr < numTracks && pos + 8 <= bytes.length; tr++) {
    const tag = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    const len = view.getUint32(pos + 4, false);
    pos += 8;
    const end = Math.min(bytes.length, pos + len);
    if (tag !== 'MTrk') {
      pos = end;
      continue;
    }

    let tick = 0;
    let runningStatus = 0;
    const active = new Map<string, { startTick: number; velocity: number }>();

    const readVlq = () => {
      let val = 0;
      while (pos < end) {
        const b = bytes[pos++];
        val = (val << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) break;
      }
      return val;
    };

    while (pos < end) {
      tick += readVlq();
      if (pos >= end) break;
      let status = bytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        if (pos >= end) break;
        const metaType = bytes[pos++];
        const metaLen = readVlq();
        if (metaType === 0x51 && metaLen === 3 && pos + 3 <= end) {
          const us = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
          if (us > 0) tempoEvents.push({ tick, usPerBeat: us });
        }
        pos = Math.min(end, pos + metaLen);
      } else if (status === 0xf0 || status === 0xf7) {
        const sysLen = readVlq();
        pos = Math.min(end, pos + sysLen);
      } else {
        const type = status & 0xf0;
        const ch = status & 0x0f;
        if (type === 0xc0 || type === 0xd0) {
          pos = Math.min(end, pos + 1);
        } else {
          const d1 = pos < end ? bytes[pos++] : 0;
          const d2 = pos < end ? bytes[pos++] : 0;
          if (ch !== 9) {
            // Skip GM percussion channel 10 (index 9)
            const key = `${ch}:${d1}`;
            if (type === 0x90 && d2 > 0) {
              active.set(key, { startTick: tick, velocity: d2 / 127 });
            } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
              const started = active.get(key);
              if (started) {
                rawNotes.push({
                  midi: d1,
                  startTick: started.startTick,
                  endTick: Math.max(started.startTick + 1, tick),
                  velocity: started.velocity,
                });
                active.delete(key);
              }
            }
          }
        }
      }
    }
    pos = end;
  }

  if (rawNotes.length === 0) return null;
  tempoEvents.sort((a, b) => a.tick - b.tick);

  const tickToSec = (targetTick: number): number => {
    let sec = 0;
    let prevTick = 0;
    let curUs = tempoEvents[0].usPerBeat;
    for (let i = 1; i < tempoEvents.length; i++) {
      const ev = tempoEvents[i];
      if (ev.tick >= targetTick) break;
      sec += ((ev.tick - prevTick) / ticksPerBeat) * (curUs / 1e6);
      prevTick = ev.tick;
      curUs = ev.usPerBeat;
    }
    sec += ((targetTick - prevTick) / ticksPerBeat) * (curUs / 1e6);
    return sec;
  };

  let maxSec = 0.5;
  const notes: MidiNoteRecord[] = rawNotes.map((n) => {
    const startSec = tickToSec(n.startTick);
    const endSec = Math.max(startSec + 0.08, tickToSec(n.endTick));
    if (endSec > maxSec) maxSec = endSec;
    return { midi: n.midi, startSec, endSec, velocity: n.velocity };
  });
  notes.sort((a, b) => a.startSec - b.startSec);

  const bpm = Math.max(40, Math.min(240, Math.round(60e6 / tempoEvents[0].usPerBeat)));
  return { notes, bpm, durationSec: maxSec + 0.4 };
}

function buildAudioBufferFromPcm22k(
  AudioCtx: typeof AudioContext,
  pcm22k: Float32Array
): AudioBuffer {
  const ctx = new AudioCtx();
  try {
    const buf = ctx.createBuffer(1, Math.max(1, pcm22k.length), BASIC_PITCH_SAMPLE_RATE);
    buf.getChannelData(0).set(pcm22k);
    return buf;
  } finally {
    void ctx.close().catch(() => undefined);
  }
}

interface ElectronAudioBridge {
  decodeAudioToWav?: (bytes: Uint8Array, fileName: string) => Promise<Uint8Array>;
}

/**
 * Universal 100% offline audio & MIDI decoder:
 * Supports MP3, WAV, M4A, AAC, MP4, MOV, OGG, OPUS, FLAC, WEBM, AIFF, WMA, 3GP, AMR, CAF, and MIDI.
 */
export async function decodeAudioFileTo22k(file: File): Promise<DecodedAudioInfo> {
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const formatLabel = detectFormatLabel(file.name, bytes);
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Tu navegador no soporta decodificación de audio Web Audio API.');
  }

  // Layer 0: Standard MIDI (.mid / .midi) — exact direct parsing + preview synth
  const parsedMidi = parseStandardMidi(arrayBuffer);
  if (parsedMidi) {
    const sampleCount = Math.min(BASIC_PITCH_SAMPLE_RATE * 180, Math.ceil(parsedMidi.durationSec * BASIC_PITCH_SAMPLE_RATE));
    const pcm = new Float32Array(sampleCount);
    for (const n of parsedMidi.notes) {
      const f0 = 440 * Math.pow(2, (n.midi - 69) / 12);
      const s0 = Math.floor(n.startSec * BASIC_PITCH_SAMPLE_RATE);
      const len = Math.min(sampleCount - s0, Math.floor(Math.min(1.2, n.endSec - n.startSec + 0.15) * BASIC_PITCH_SAMPLE_RATE));
      const amp = 0.22 * Math.max(0.3, n.velocity);
      for (let i = 0; i < len && s0 + i < sampleCount; i++) {
        const t = i / BASIC_PITCH_SAMPLE_RATE;
        const env = Math.min(1, t / 0.008) * Math.exp(-t * 4.5);
        pcm[s0 + i] += amp * env * (Math.sin(2 * Math.PI * f0 * t) + 0.35 * Math.sin(4 * Math.PI * f0 * t));
      }
    }
    const pcm22k = normalizePcm(pcm);
    return {
      fileName: file.name,
      titleSuggestion: cleanTitleFromFilename(file.name),
      formatLabel: 'MIDI',
      durationSec: parsedMidi.durationSec,
      pcm22k,
      waveformPeaks: computeWaveformPeaks(pcm22k),
      audioBuffer: buildAudioBufferFromPcm22k(AudioCtx, pcm22k),
      midiData: { notes: parsedMidi.notes, bpm: parsedMidi.bpm },
    };
  }

  // Layer 1: Standard Web Audio API decodeAudioData
  let decoded: AudioBuffer | null = null;
  const decodeCtx = new AudioCtx();
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    // Layer 2: MP3 header/ID3 repair retry
    const repairedMp3 = stripMp3GarbageHeader(bytes);
    if (repairedMp3) {
      try {
        decoded = await decodeCtx.decodeAudioData(repairedMp3);
      } catch {
        decoded = null;
      }
    }
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }

  if (decoded && Number.isFinite(decoded.duration) && decoded.duration >= 0.2) {
    const targetLength = Math.max(1, Math.ceil(decoded.duration * BASIC_PITCH_SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, targetLength, BASIC_PITCH_SAMPLE_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const pcm22k = normalizePcm(rendered.getChannelData(0));
    return {
      fileName: file.name,
      titleSuggestion: cleanTitleFromFilename(file.name),
      formatLabel,
      durationSec: decoded.duration,
      pcm22k,
      waveformPeaks: computeWaveformPeaks(pcm22k),
      audioBuffer: decoded,
    };
  }

  // Layer 3: Pure-TypeScript RIFF WAV & Apple AIFF/AIFC PCM decoder
  const directPcm = parseWavPcm(arrayBuffer) ?? parseAiffPcm(arrayBuffer);
  if (directPcm) {
    const resampled = resampleLinearMono(directPcm.mono, directPcm.sampleRate, BASIC_PITCH_SAMPLE_RATE);
    const pcm22k = normalizePcm(resampled);
    const durationSec = pcm22k.length / BASIC_PITCH_SAMPLE_RATE;
    if (durationSec >= 0.2) {
      return {
        fileName: file.name,
        titleSuggestion: cleanTitleFromFilename(file.name),
        formatLabel,
        durationSec,
        pcm22k,
        waveformPeaks: computeWaveformPeaks(pcm22k),
        audioBuffer: buildAudioBufferFromPcm22k(AudioCtx, pcm22k),
      };
    }
  }

  // Layer 4: Electron OS-native offline transcoder (macOS afconvert / Windows Media Foundation / ffmpeg)
  const bridge = (window as unknown as { electronAPI?: ElectronAudioBridge }).electronAPI;
  if (bridge?.decodeAudioToWav) {
    try {
      const wavBytes = await bridge.decodeAudioToWav(bytes, file.name);
      const wavBuf = wavBytes.buffer.slice(wavBytes.byteOffset, wavBytes.byteOffset + wavBytes.byteLength) as ArrayBuffer;
      const wavParsed = parseWavPcm(wavBuf);
      if (wavParsed) {
        const resampled = resampleLinearMono(wavParsed.mono, wavParsed.sampleRate, BASIC_PITCH_SAMPLE_RATE);
        const pcm22k = normalizePcm(resampled);
        const durationSec = pcm22k.length / BASIC_PITCH_SAMPLE_RATE;
        if (durationSec >= 0.2) {
          return {
            fileName: file.name,
            titleSuggestion: cleanTitleFromFilename(file.name),
            formatLabel,
            durationSec,
            pcm22k,
            waveformPeaks: computeWaveformPeaks(pcm22k),
            audioBuffer: buildAudioBufferFromPcm22k(AudioCtx, pcm22k),
          };
        }
      }
    } catch {
      // Fall through to informative error message
    }
  }

  throw new Error(
    `No se pudo decodificar este archivo (${formatLabel}). Verifica que no esté corrupto o prueba con MP3, WAV, M4A, OGG, FLAC, AIFF o MIDI.`
  );
}

// Singleton ONNX Runtime session cache for Basic Pitch
interface OrtTensorLike {
  dims: readonly number[];
  data: Float32Array | ArrayLike<number>;
}

interface OrtSessionLike {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(feeds: Record<string, OrtTensorLike>): Promise<Record<string, OrtTensorLike>>;
}

interface OrtModuleLike {
  env: {
    wasm: {
      numThreads?: number;
      proxy?: boolean;
      wasmPaths?: string | Record<string, string>;
    };
  };
  Tensor: new (type: 'float32', data: Float32Array, dims: readonly number[]) => OrtTensorLike;
  InferenceSession: {
    create(
      buffer: Uint8Array,
      options?: { executionProviders?: string[]; graphOptimizationLevel?: string }
    ): Promise<OrtSessionLike>;
  };
}

let cachedOrtMod: OrtModuleLike | null = null;
let cachedBasicPitchSession: OrtSessionLike | null = null;
let cachedSessionPromise: Promise<{ ort: OrtModuleLike; session: OrtSessionLike }> | null = null;

function resolveAssetUrl(relativePath: string): string {
  try {
    return new URL(relativePath, window.location.href).href;
  } catch {
    return `/${relativePath.replace(/^\/+/, '')}`;
  }
}

async function getBasicPitchSession(): Promise<{ ort: OrtModuleLike; session: OrtSessionLike }> {
  if (cachedOrtMod && cachedBasicPitchSession) {
    return { ort: cachedOrtMod, session: cachedBasicPitchSession };
  }
  if (cachedSessionPromise) return cachedSessionPromise;

  cachedSessionPromise = (async () => {
    // Use pure WASM entry ('onnxruntime-web/wasm') so it loads our bundled local /ort/ort-wasm-simd-threaded.* 100% offline!
    // @ts-expect-error onnxruntime-web@1.21.0 exports omits subpath types under bundler moduleResolution
    const ort = (await import('onnxruntime-web/wasm')) as unknown as OrtModuleLike;
    // Force single-threaded WASM so no SharedArrayBuffer / COOP-COEP header is needed
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;

    const modelUrl = resolveAssetUrl('models/basic-pitch-nmp.onnx');
    const modelResponse = await fetch(modelUrl);
    if (!modelResponse.ok) {
      throw new Error(`No se encontró el modelo local Basic Pitch (${modelResponse.status})`);
    }
    const modelBytes = new Uint8Array(await modelResponse.arrayBuffer());

    // Try explicit local offline WASM paths in /ort/ first (zero internet required!)
    const localWasmMap = {
      mjs: resolveAssetUrl('ort/ort-wasm-simd-threaded.mjs'),
      wasm: resolveAssetUrl('ort/ort-wasm-simd-threaded.wasm'),
    };
    const localWasmBase = resolveAssetUrl('ort/');
    const wasmCandidates: Array<string | Record<string, string>> = [
      localWasmMap,
      localWasmBase,
      ORT_WASM_CDN_FALLBACK,
    ];

    let lastError: unknown = null;
    for (const wasmBase of wasmCandidates) {
      try {
        ort.env.wasm.wasmPaths = wasmBase;
        const session = await ort.InferenceSession.create(modelBytes, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        });
        cachedOrtMod = ort;
        cachedBasicPitchSession = session;
        return { ort, session };
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError ?? new Error('No se pudo inicializar el motor ONNX WASM.');
  })();

  try {
    return await cachedSessionPromise;
  } catch (err) {
    cachedSessionPromise = null;
    throw err;
  }
}

/**
 * Runs Spotify Basic Pitch ONNX locally across the selected audio slice.
 */
async function runBasicPitchOnnx(
  pcmSlice: Float32Array,
  startSec: number,
  endSec: number,
  onProgress?: (pct: number, stage: string) => void,
  signal?: AbortSignal
): Promise<RawTranscriptionAnalysis> {
  onProgress?.(4, 'Cargando red neuronal musical local (Basic Pitch)…');
  const { ort, session } = await getBasicPitchSession();
  if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');

  const inputName = session.inputNames[0];
  const totalFrames = Math.max(1, Math.ceil(pcmSlice.length / FFT_HOP));
  const noteMatrix = new Float32Array(totalFrames * PITCH_BINS);
  const onsetMatrix = new Float32Array(totalFrames * PITCH_BINS);

  // Pad front by half-overlap so frame 0 aligns seamlessly with t = startSec
  const frontPad = HALF_OVERLAP * FFT_HOP; // 3840 samples
  const paddedLength = frontPad + pcmSlice.length;
  const numWindows = Math.max(1, Math.ceil((paddedLength - OVERLAP_SAMPLES) / HOP_SAMPLES));
  const windowBuf = new Float32Array(WINDOW_SAMPLES);

  // Identify note & onset output names cleanly (verified: :1 = note, :2 = onset, :0 = contour)
  let noteOutName: string | null = session.outputNames.includes('StatefulPartitionedCall:1')
    ? 'StatefulPartitionedCall:1'
    : null;
  let onsetOutName: string | null = session.outputNames.includes('StatefulPartitionedCall:2')
    ? 'StatefulPartitionedCall:2'
    : null;

  for (let w = 0; w < numWindows; w++) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');

    windowBuf.fill(0);
    const paddedStart = w * HOP_SAMPLES;
    for (let i = 0; i < WINDOW_SAMPLES; i++) {
      const srcIdx = paddedStart + i - frontPad;
      if (srcIdx >= 0 && srcIdx < pcmSlice.length) {
        windowBuf[i] = pcmSlice[srcIdx];
      }
    }

    const inputTensor = new ort.Tensor('float32', windowBuf, [1, WINDOW_SAMPLES, 1]);
    const outputs = await session.run({ [inputName]: inputTensor });

    // Auto-detect output names if an alternate ONNX export is ever used
    if (!noteOutName || !onsetOutName) {
      const candidates88 = session.outputNames
        .map((name) => ({ name, tensor: outputs[name] }))
        .filter(({ tensor }) => tensor && tensor.dims[2] === PITCH_BINS);
      if (candidates88.length >= 2) {
        const means = candidates88.map(({ name, tensor }) => {
          const data = tensor.data as Float32Array;
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          return { name, mean: sum / Math.max(1, data.length) };
        });
        means.sort((a, b) => b.mean - a.mean);
        noteOutName = means[0].name;
        onsetOutName = means[1].name;
      } else if (candidates88.length === 1) {
        noteOutName = candidates88[0].name;
        onsetOutName = candidates88[0].name;
      }
    }

    const noteData = noteOutName ? (outputs[noteOutName]?.data as Float32Array | undefined) : undefined;
    const onsetData = onsetOutName ? (outputs[onsetOutName]?.data as Float32Array | undefined) : undefined;

    if (noteData && onsetData) {
      const destBaseFrame = w * VALID_FRAMES_PER_WINDOW;
      for (let f = 0; f < VALID_FRAMES_PER_WINDOW; f++) {
        const destFrame = destBaseFrame + f;
        if (destFrame >= totalFrames) break;
        const srcFrame = f + HALF_OVERLAP;
        const srcOffset = srcFrame * PITCH_BINS;
        const destOffset = destFrame * PITCH_BINS;
        for (let p = 0; p < PITCH_BINS; p++) {
          noteMatrix[destOffset + p] = noteData[srcOffset + p];
          onsetMatrix[destOffset + p] = onsetData[srcOffset + p];
        }
      }
    }

    const pct = Math.min(94, Math.round(10 + ((w + 1) / numWindows) * 82));
    onProgress?.(pct, `Analizando notas y acordes (${w + 1}/${numWindows})…`);
    // Yield to UI event loop so progress bar and cancel button stay responsive
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }

  onProgress?.(96, 'Detectando tempo (BPM) y tonalidad…');
  const detectedBpm = detectBpmFromOnsets(onsetMatrix, totalFrames, BASIC_PITCH_FPS);
  const detectedScale = detectScaleFromNotes(noteMatrix, onsetMatrix, totalFrames);
  onProgress?.(100, '¡Análisis completado!');

  return {
    engineUsed: 'basic-pitch',
    startSec,
    endSec,
    durationSec: endSec - startSec,
    fps: BASIC_PITCH_FPS,
    frames: totalFrames,
    noteMatrix,
    onsetMatrix,
    detectedBpm,
    detectedScale,
  };
}

/**
 * Pure-TypeScript YIN + spectral flux DSP engine for clean solo melodies
 * and instant zero-dependency fallback.
 */
async function runFastDspAnalysis(
  pcmSlice: Float32Array,
  startSec: number,
  endSec: number,
  onProgress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
  fallbackReason?: string
): Promise<RawTranscriptionAnalysis> {
  const frameSize = 1024;
  const halfFrame = frameSize >> 1; // 512
  const totalFrames = Math.max(1, Math.ceil(pcmSlice.length / FFT_HOP));
  const noteMatrix = new Float32Array(totalFrames * PITCH_BINS);
  const onsetMatrix = new Float32Array(totalFrames * PITCH_BINS);

  // Guitar playable frequency range with margin: 73 Hz (D2) .. 1250 Hz (D#6)
  const minLag = Math.max(12, Math.floor(BASIC_PITCH_SAMPLE_RATE / 1250));
  const maxLag = Math.min(halfFrame - 2, Math.ceil(BASIC_PITCH_SAMPLE_RATE / 73));

  const diff = new Float32Array(maxLag + 2);
  const cmnd = new Float32Array(maxLag + 2);
  const rmsArr = new Float32Array(totalFrames);
  const detectedBinArr = new Int16Array(totalFrames).fill(-1);
  const confArr = new Float32Array(totalFrames);

  let maxRms = 1e-4;
  const chunkFrames = 64;

  for (let f = 0; f < totalFrames; f++) {
    if (f % chunkFrames === 0) {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      const pct = Math.min(90, Math.round(5 + (f / totalFrames) * 85));
      onProgress?.(pct, 'Analizando melodía (motor DSP rápido)…');
      if (f > 0) await new Promise((resolve) => window.setTimeout(resolve, 0));
    }

    const start = f * FFT_HOP;
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = start + i < pcmSlice.length ? pcmSlice[start + i] : 0;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameSize);
    rmsArr[f] = rms;
    if (rms > maxRms) maxRms = rms;
    if (rms < 0.012) continue;

    // YIN difference function
    diff[0] = 0;
    for (let tau = 1; tau <= maxLag; tau++) {
      let acc = 0;
      for (let i = 0; i < halfFrame; i++) {
        const a = start + i < pcmSlice.length ? pcmSlice[start + i] : 0;
        const b = start + i + tau < pcmSlice.length ? pcmSlice[start + i + tau] : 0;
        const d = a - b;
        acc += d * d;
      }
      diff[tau] = acc;
    }

    // Cumulative mean normalized difference
    cmnd[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= maxLag; tau++) {
      runningSum += diff[tau];
      cmnd[tau] = runningSum > 1e-9 ? (diff[tau] * tau) / runningSum : 1;
    }

    // Find first local minimum below threshold 0.24, or global min if < 0.36
    let bestTau = -1;
    let bestVal = 1;
    for (let tau = minLag; tau < maxLag; tau++) {
      if (cmnd[tau] < 0.24 && cmnd[tau] <= cmnd[tau - 1] && cmnd[tau] <= cmnd[tau + 1]) {
        bestTau = tau;
        bestVal = cmnd[tau];
        break;
      }
      if (cmnd[tau] < bestVal) {
        bestVal = cmnd[tau];
        bestTau = tau;
      }
    }

    if (bestTau > minLag && bestTau < maxLag && bestVal < 0.36) {
      // Parabolic interpolation around bestTau
      const y0 = cmnd[bestTau - 1];
      const y1 = cmnd[bestTau];
      const y2 = cmnd[bestTau + 1];
      const denom = y0 - 2 * y1 + y2;
      const shift = Math.abs(denom) > 1e-6 ? 0.5 * (y0 - y2) / denom : 0;
      const refinedTau = bestTau + Math.max(-0.5, Math.min(0.5, shift));
      const freq = BASIC_PITCH_SAMPLE_RATE / refinedTau;
      const midiFloat = 69 + 12 * Math.log2(freq / 440);
      const midi = Math.round(midiFloat);
      const bin = midi - MIDI_OFFSET;
      if (bin >= 0 && bin < PITCH_BINS) {
        detectedBinArr[f] = bin;
        const conf = Math.max(0.15, Math.min(0.98, 1 - bestVal * 1.45));
        confArr[f] = conf;
      }
    }
  }

  // Median-3 pitch smoothing to kill single-frame octave glitches & compute onsets
  for (let f = 0; f < totalFrames; f++) {
    const prevBin = f > 0 ? detectedBinArr[f - 1] : -1;
    const curBin = detectedBinArr[f];
    const nextBin = f + 1 < totalFrames ? detectedBinArr[f + 1] : -1;
    const smoothBin =
      curBin !== -1 && (curBin === prevBin || curBin === nextBin)
        ? curBin
        : prevBin !== -1 && prevBin === nextBin
          ? prevBin
          : curBin;

    if (smoothBin < 0 || smoothBin >= PITCH_BINS) continue;
    const ampWeight = Math.min(1, (rmsArr[f] / maxRms) * 2.2);
    const noteAct = Math.min(0.98, confArr[f] * (0.45 + 0.55 * ampWeight));
    noteMatrix[f * PITCH_BINS + smoothBin] = noteAct;

    const prevRms = f > 0 ? rmsArr[f - 1] : 0;
    const prev2Rms = f > 1 ? rmsArr[f - 2] : 0;
    const flux = Math.max(0, rmsArr[f] - Math.min(prevRms, prev2Rms));
    const isPitchChange = prevBin !== smoothBin;
    const isAttack = flux > maxRms * 0.065;

    if ((isPitchChange || isAttack) && ampWeight > 0.14) {
      const onsetAct = Math.min(
        0.98,
        (isPitchChange ? 0.52 : 0.25) + Math.min(0.45, (flux / maxRms) * 2.2)
      );
      onsetMatrix[f * PITCH_BINS + smoothBin] = onsetAct;
    }
  }

  onProgress?.(96, 'Detectando tempo (BPM) y tonalidad…');
  const detectedBpm = detectBpmFromOnsets(onsetMatrix, totalFrames, BASIC_PITCH_FPS);
  const detectedScale = detectScaleFromNotes(noteMatrix, onsetMatrix, totalFrames);
  onProgress?.(100, '¡Análisis completado!');

  return {
    engineUsed: 'dsp',
    fallbackReason,
    startSec,
    endSec,
    durationSec: endSec - startSec,
    fps: BASIC_PITCH_FPS,
    frames: totalFrames,
    noteMatrix,
    onsetMatrix,
    detectedBpm,
    detectedScale,
  };
}

/**
 * Main entry point: runs either Spotify Basic Pitch ONNX (with automatic DSP fallback)
 * or Fast DSP directly, caching raw posteriorgrams for instant slider tweaks.
 */
export async function analyzeAudioSlice(
  decoded: DecodedAudioInfo,
  startSec: number,
  endSec: number,
  engine: TranscriptionEngine,
  onProgress?: (pct: number, stage: string) => void,
  signal?: AbortSignal
): Promise<RawTranscriptionAnalysis> {
  const safeStart = Math.max(0, Math.min(decoded.durationSec - 0.2, startSec));
  const safeEnd = Math.max(safeStart + 0.2, Math.min(decoded.durationSec, endSec));

  // Direct exact path for Standard MIDI files (.mid / .midi)
  if (decoded.midiData) {
    onProgress?.(45, 'Leyendo notas exactas del archivo MIDI…');
    const sliceDur = Math.max(0.2, safeEnd - safeStart);
    const totalFrames = Math.max(2, Math.ceil(sliceDur * BASIC_PITCH_FPS));
    const noteMatrix = new Float32Array(totalFrames * PITCH_BINS);
    const onsetMatrix = new Float32Array(totalFrames * PITCH_BINS);

    for (const n of decoded.midiData.notes) {
      if (n.endSec < safeStart || n.startSec > safeEnd) continue;
      const bin = n.midi - MIDI_OFFSET;
      if (bin < 0 || bin >= PITCH_BINS) continue;
      const fStart = Math.max(1, Math.min(totalFrames - 2, Math.round((n.startSec - safeStart) * BASIC_PITCH_FPS)));
      const fEnd = Math.max(fStart + 4, Math.min(totalFrames - 1, Math.round((n.endSec - safeStart) * BASIC_PITCH_FPS)));
      const conf = Math.max(0.75, Math.min(1, 0.72 + n.velocity * 0.28));
      onsetMatrix[fStart * PITCH_BINS + bin] = conf;
      for (let f = fStart; f <= fEnd; f++) {
        noteMatrix[f * PITCH_BINS + bin] = Math.max(noteMatrix[f * PITCH_BINS + bin], conf);
      }
    }

    const detectedScale = detectScaleFromNotes(noteMatrix, onsetMatrix, totalFrames);
    onProgress?.(100, '¡MIDI convertido a partitura!');
    return {
      engineUsed: 'midi',
      startSec: safeStart,
      endSec: safeEnd,
      durationSec: sliceDur,
      fps: BASIC_PITCH_FPS,
      frames: totalFrames,
      noteMatrix,
      onsetMatrix,
      detectedBpm: decoded.midiData.bpm,
      detectedScale,
    };
  }

  const startIdx = Math.floor(safeStart * BASIC_PITCH_SAMPLE_RATE);
  const endIdx = Math.min(decoded.pcm22k.length, Math.ceil(safeEnd * BASIC_PITCH_SAMPLE_RATE));
  const pcmSlice = decoded.pcm22k.subarray(startIdx, endIdx);

  if (engine === 'dsp') {
    return runFastDspAnalysis(pcmSlice, safeStart, safeEnd, onProgress, signal);
  }

  try {
    return await runBasicPitchOnnx(pcmSlice, safeStart, safeEnd, onProgress, signal);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    const msg = err instanceof Error ? err.message : 'Error de ONNX';
    onProgress?.(12, 'Usando motor DSP local como respaldo…');
    return runFastDspAnalysis(
      pcmSlice,
      safeStart,
      safeEnd,
      onProgress,
      signal,
      `Se usó el motor DSP rápido automáticamente (${msg}).`
    );
  }
}

/**
 * Estimates song tempo (BPM) via autocorrelation of the neural/DSP onset envelope.
 */
function detectBpmFromOnsets(onsetMatrix: Float32Array, frames: number, fps: number): number {
  if (frames < 30) return 100;
  const env = new Float32Array(frames);
  let envMean = 0;

  for (let f = 0; f < frames; f++) {
    const base = f * PITCH_BINS;
    let max1 = 0;
    let max2 = 0;
    let max3 = 0;
    for (let p = 0; p < PITCH_BINS; p++) {
      const v = onsetMatrix[base + p];
      if (v > max1) {
        max3 = max2;
        max2 = max1;
        max1 = v;
      } else if (v > max2) {
        max3 = max2;
        max2 = v;
      } else if (v > max3) {
        max3 = v;
      }
    }
    const val = max1 + 0.4 * max2 + 0.2 * max3;
    env[f] = val;
    envMean += val;
  }
  envMean /= frames;
  if (envMean < 0.015) return 100;

  for (let f = 0; f < frames; f++) {
    env[f] = Math.max(0, env[f] - envMean * 0.65);
  }

  const minLag = Math.max(12, Math.round((60 / 180) * fps));
  const maxLag = Math.min(frames - 1, Math.round((60 / 58) * fps));

  let bestBpm = 100;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const limit = frames - lag;
    for (let f = 0; f < limit; f++) {
      corr += env[f] * env[f + lag];
    }
    corr /= Math.max(1, limit);

    // Also reward harmonic support at 2x lag (measure alignment)
    let corr2 = 0;
    if (lag * 2 < frames) {
      const limit2 = frames - lag * 2;
      for (let f = 0; f < limit2; f++) {
        corr2 += env[f] * env[f + lag * 2];
      }
      corr2 /= Math.max(1, limit2);
    }

    const bpm = (60 * fps) / lag;
    // Gentle Gaussian prior favoring natural guitar tempos around 96–118 BPM
    const prior = Math.exp(-0.5 * Math.pow((bpm - 106) / 38, 2));
    const score = (corr + 0.45 * corr2) * (0.68 + 0.32 * prior);

    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  return Math.max(55, Math.min(185, Math.round(bestBpm)));
}

/**
 * Estimates musical key & scale matched directly to GUITAR_SCALES & SCALE_ROOTS.
 */
function detectScaleFromNotes(
  noteMatrix: Float32Array,
  onsetMatrix: Float32Array,
  frames: number
): DetectedScaleInfo {
  const chroma = new Float64Array(12);
  const bassChroma = new Float64Array(12);
  let totalEnergy = 0;

  for (let f = 0; f < frames; f++) {
    const base = f * PITCH_BINS;
    let lowestBin = -1;
    for (let p = 0; p < PITCH_BINS; p++) {
      const n = noteMatrix[base + p];
      if (n < 0.24) continue;
      const o = onsetMatrix[base + p];
      const w = n + 0.8 * o;
      const pc = (p + MIDI_OFFSET) % 12;
      chroma[pc] += w;
      totalEnergy += w;
      if (lowestBin === -1) lowestBin = p;
    }
    if (lowestBin !== -1) {
      const bassPc = (lowestBin + MIDI_OFFSET) % 12;
      bassChroma[bassPc] += 0.6;
    }
  }

  if (totalEnergy < 1e-3) {
    return {
      rootSemitone: 4,
      rootLabel: 'Mi',
      scaleId: GUITAR_SCALES[1].id,
      scaleName: GUITAR_SCALES[1].name,
      confidence: 0,
    };
  }

  let bestScore = -Infinity;
  let bestRoot = 4;
  let bestScale = GUITAR_SCALES[1];

  for (const root of SCALE_ROOTS) {
    for (const scale of GUITAR_SCALES) {
      const set = new Set(scale.intervals.map((iv) => (root.semitone + iv) % 12));
      let inWeight = 0;
      let outWeight = 0;
      for (let pc = 0; pc < 12; pc++) {
        if (set.has(pc)) inWeight += chroma[pc];
        else outWeight += chroma[pc];
      }
      const coverage = inWeight / totalEnergy;
      const outPenalty = (outWeight / totalEnergy) * 0.45;
      const tonicBonus =
        (chroma[root.semitone] / totalEnergy) * 0.35 +
        (bassChroma[root.semitone] / Math.max(1, frames * 0.15)) * 0.12;
      const dominantPc = (root.semitone + 7) % 12;
      const domBonus = set.has(dominantPc) ? (chroma[dominantPc] / totalEnergy) * 0.12 : 0;
      // Slightly prefer standard diatonic 7-note scales over 5/6-note subsets when coverage is similar
      const sizeBonus = scale.intervals.length === 7 ? 0.04 : 0;
      const commonBonus =
        scale.id === 'mayor' || scale.id === 'menor-natural' ? 0.035 : 0;

      const score = coverage - outPenalty + tonicBonus + domBonus + sizeBonus + commonBonus;
      if (score > bestScore) {
        bestScore = score;
        bestRoot = root.semitone;
        bestScale = scale;
      }
    }
  }

  const rootMeta = SCALE_ROOTS.find((r) => r.semitone === bestRoot) ?? SCALE_ROOTS[0];
  return {
    rootSemitone: rootMeta.semitone,
    rootLabel: rootMeta.label,
    scaleId: bestScale.id,
    scaleName: bestScale.name,
    confidence: Math.max(0, Math.min(1, bestScore)),
  };
}

/**
 * Extracts discrete note events from cached note & onset matrices (runs in <5ms).
 */
function extractNoteEvents(
  analysis: RawTranscriptionAnalysis,
  sensitivity: number
): DetectedNoteEvent[] {
  const { noteMatrix, onsetMatrix, frames, fps } = analysis;
  const clampedSens = Math.max(0.15, Math.min(0.9, sensitivity));
  const onsetThresh = 0.62 - clampedSens * 0.45; // 0.55 .. 0.21
  const frameThresh = 0.56 - clampedSens * 0.42; // 0.49 .. 0.18
  const sustainThresh = frameThresh * 0.52;
  const minFrames = 4; // ~46 ms
  const minOnsetGapFrames = 8; // ~93 ms

  const events: DetectedNoteEvent[] = [];

  for (let p = 0; p < PITCH_BINS; p++) {
    const midi = p + MIDI_OFFSET;
    // Skip extreme sub-bass / ultrasonic artifacts outside musical instrument span
    if (midi < 28 || midi > 96) continue;

    let lastOnsetFrame = -minOnsetGapFrames;
    let activeEndFrame = -1;

    for (let f = 1; f < frames - 1; f++) {
      const oCur = onsetMatrix[f * PITCH_BINS + p];
      const oPrev = onsetMatrix[(f - 1) * PITCH_BINS + p];
      const oNext = onsetMatrix[(f + 1) * PITCH_BINS + p];
      const nCur = noteMatrix[f * PITCH_BINS + p];

      const isOnsetPeak =
        oCur >= onsetThresh &&
        oCur >= oPrev &&
        oCur > oNext &&
        nCur >= frameThresh * 0.68 &&
        f - lastOnsetFrame >= minOnsetGapFrames;

      // Also catch genuine smooth legato notes without a strong percussive onset
      const isLegatoStart =
        !isOnsetPeak &&
        f > activeEndFrame + 6 &&
        nCur >= frameThresh + 0.24 &&
        noteMatrix[(f - 1) * PITCH_BINS + p] < frameThresh + 0.08;

      if (!isOnsetPeak && !isLegatoStart) continue;

      // Trace sustain until note drops below sustainThresh or next onset occurs
      let endF = f + 1;
      let peakNote = nCur;
      let sumNote = nCur;
      while (endF < frames) {
        const nf = noteMatrix[endF * PITCH_BINS + p];
        if (nf < sustainThresh) break;
        if (
          endF - f >= minOnsetGapFrames &&
          onsetMatrix[endF * PITCH_BINS + p] >= onsetThresh &&
          endF + 1 < frames &&
          onsetMatrix[endF * PITCH_BINS + p] >= onsetMatrix[(endF - 1) * PITCH_BINS + p] &&
          onsetMatrix[endF * PITCH_BINS + p] > onsetMatrix[(endF + 1) * PITCH_BINS + p]
        ) {
          break;
        }
        if (nf > peakNote) peakNote = nf;
        sumNote += nf;
        endF++;
      }

      const lenFrames = endF - f;
      const requiredFrames = isLegatoStart ? 10 : minFrames;
      if (lenFrames >= requiredFrames || (isOnsetPeak && oCur >= onsetThresh + 0.22 && lenFrames >= 2)) {
        const meanNote = sumNote / Math.max(1, lenFrames);
        const confidence = Math.min(1, 0.5 * peakNote + 0.3 * meanNote + 0.2 * oCur);
        events.push({
          midi,
          startSec: f / fps,
          endSec: endF / fps,
          confidence,
        });
        lastOnsetFrame = f;
        activeEndFrame = endF;
      }
    }
  }

  events.sort((a, b) => a.startSec - b.startSec || b.confidence - a.confidence);
  return events;
}

/**
 * Folds any MIDI pitch into playable standard-tuning guitar range [40 + capo, 83].
 */
function foldMidiToGuitarRange(midi: number, capo: number): number {
  const minMidi = OPEN_STRING_MIDI[5] + capo; // 40 + capo
  const maxMidi = OPEN_STRING_MIDI[0] + MAX_FRET; // 83
  let m = midi;
  while (m < minMidi) m += 12;
  while (m > maxMidi) m -= 12;
  return Math.max(minMidi, Math.min(maxMidi, m));
}

/**
 * Removes weak +12 (octave) and +19 (12th) harmonic overtone ghosts triggered
 * simultaneously with a much stronger fundamental.
 */
function suppressHarmonicGhosts(events: DetectedNoteEvent[]): DetectedNoteEvent[] {
  const kept: DetectedNoteEvent[] = [];
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    let isGhost = false;
    for (let j = 0; j < events.length; j++) {
      if (i === j) continue;
      const other = events[j];
      const diff = ev.midi - other.midi;
      if (diff !== 12 && diff !== 19) continue;
      const nearOnset = Math.abs(other.startSec - ev.startSec) <= 0.095;
      const duringSustain = ev.startSec >= other.startSec - 0.06 && ev.startSec <= other.endSec + 0.04;
      if ((nearOnset && ev.confidence < other.confidence * 0.86) || (duringSustain && ev.confidence < other.confidence * 0.72)) {
        isGhost = true;
        break;
      }
    }
    if (!isGhost) kept.push(ev);
  }
  return kept;
}

/**
 * Enumerates physically playable non-overlapping string/fret assignments for a chord.
 */
function enumerateVoicings(
  chordNotes: Array<{ midi: number; confidence: number }>,
  fretZone: FretZone,
  capo: number
): VoicingCandidate[] {
  const maxRelFret = MAX_FRET - capo;
  const optionsPerNote = chordNotes.map(({ midi, confidence }) => {
    const opts: TranscribedPlacement[] = [];
    for (let s = 0; s < STRINGS_COUNT; s++) {
      const relFret = midi - (OPEN_STRING_MIDI[s] + capo);
      if (relFret >= 0 && relFret <= maxRelFret) {
        opts.push({ string: s, fret: relFret, midi, confidence });
      }
    }
    return opts;
  });

  // If any note has zero valid placements (shouldn't happen after folding), drop it
  const validNotes = optionsPerNote.filter((o) => o.length > 0);
  if (validNotes.length === 0) return [];

  const targetCenter =
    fretZone === 'abierta' ? 2.4 : fretZone === 'media' ? 7.6 : 4.2;

  const candidates: VoicingCandidate[] = [];
  const usedStrings = new Array<boolean>(STRINGS_COUNT).fill(false);
  const current: TranscribedPlacement[] = [];

  function evaluateAndPush(placements: TranscribedPlacement[]) {
    let minNonOpen = Infinity;
    let maxNonOpen = -Infinity;
    let sumNonOpen = 0;
    let countNonOpen = 0;
    let cost = 0;

    for (const p of placements) {
      if (p.fret === 0) {
        cost += fretZone === 'media' ? 1.8 : -1.1;
      } else {
        if (p.fret < minNonOpen) minNonOpen = p.fret;
        if (p.fret > maxNonOpen) maxNonOpen = p.fret;
        sumNonOpen += p.fret;
        countNonOpen++;

        if (fretZone === 'abierta') {
          if (p.fret > 7) cost += (p.fret - 7) * 3.6;
          else cost += Math.abs(p.fret - targetCenter) * 0.25;
        } else if (fretZone === 'media') {
          if (p.fret < 5) cost += (5 - p.fret) * 2.2;
          else if (p.fret > 12) cost += (p.fret - 12) * 2.0;
          else cost += Math.abs(p.fret - targetCenter) * 0.2;
        } else {
          // 'auto': light preference for frets 0..12
          if (p.fret > 12) cost += (p.fret - 12) * 1.4;
          else cost += Math.abs(p.fret - targetCenter) * 0.14;
        }
      }
    }

    // Chord finger span ergonomic check
    const span = countNonOpen > 1 ? maxNonOpen - minNonOpen : 0;
    if (span > 6) cost += 60 + (span - 6) * 20;
    else if (span > 4) cost += (span - 4) * 14;
    else if (span === 4) cost += 2.0;
    else cost += span * 0.35;

    // Prefer natural pitch-to-string order (higher pitch on thinner string = lower string index)
    for (let i = 0; i < placements.length; i++) {
      for (let j = i + 1; j < placements.length; j++) {
        const a = placements[i];
        const b = placements[j];
        if ((a.midi > b.midi && a.string > b.string) || (b.midi > a.midi && b.string > a.string)) {
          cost += 3.2;
        }
      }
    }

    const center = countNonOpen > 0 ? sumNonOpen / countNonOpen : targetCenter;
    candidates.push({
      placements: [...placements].sort((a, b) => a.string - b.string),
      center,
      internalCost: cost,
    });
  }

  function backtrack(idx: number) {
    if (idx === validNotes.length) {
      evaluateAndPush(current);
      return;
    }
    for (const opt of validNotes[idx]) {
      if (usedStrings[opt.string]) continue;
      usedStrings[opt.string] = true;
      current.push(opt);
      backtrack(idx + 1);
      current.pop();
      usedStrings[opt.string] = false;
    }
  }

  backtrack(0);

  // If simultaneous chord could not avoid string collision, drop weakest voice and retry once
  if (candidates.length === 0 && chordNotes.length > 1) {
    const trimmed = [...chordNotes].sort((a, b) => b.confidence - a.confidence).slice(0, chordNotes.length - 1);
    return enumerateVoicings(trimmed, fretZone, capo);
  }

  candidates.sort((a, b) => a.internalCost - b.internalCost);
  return candidates.slice(0, 24);
}

/**
 * Globally optimizes guitar neck hand positions across all beats using Viterbi DP.
 */
function optimizeFretboardViterbi(
  beatChords: Array<Array<{ midi: number; confidence: number }>>,
  fretZone: FretZone,
  capo: number
): TranscribedPlacement[][] {
  const result: TranscribedPlacement[][] = beatChords.map(() => []);
  const activeBeats: Array<{ col: number; candidates: VoicingCandidate[] }> = [];

  for (let col = 0; col < beatChords.length; col++) {
    if (beatChords[col].length === 0) continue;
    const candidates = enumerateVoicings(beatChords[col], fretZone, capo);
    if (candidates.length > 0) {
      activeBeats.push({ col, candidates });
    }
  }

  if (activeBeats.length === 0) return result;

  const dpCost: number[][] = activeBeats.map((b) => new Array(b.candidates.length).fill(Infinity));
  const dpPrev: number[][] = activeBeats.map((b) => new Array(b.candidates.length).fill(-1));

  // Initialize first active beat
  for (let c = 0; c < activeBeats[0].candidates.length; c++) {
    dpCost[0][c] = activeBeats[0].candidates[c].internalCost;
  }

  // Forward pass
  for (let t = 1; t < activeBeats.length; t++) {
    const prevBeat = activeBeats[t - 1];
    const curBeat = activeBeats[t];
    const gap = Math.max(1, curBeat.col - prevBeat.col);
    // Larger silence gap relaxes hand-jump cost slightly (player has time to shift)
    const shiftWeight = gap >= 4 ? 0.55 : gap >= 2 ? 0.95 : 1.38;

    for (let c = 0; c < curBeat.candidates.length; c++) {
      const curCand = curBeat.candidates[c];
      let bestPrevCost = Infinity;
      let bestPrevIdx = 0;

      for (let p = 0; p < prevBeat.candidates.length; p++) {
        const prevCand = prevBeat.candidates[p];
        const handJump = Math.abs(curCand.center - prevCand.center);
        let transCost = handJump * shiftWeight;
        if (handJump > 5 && gap === 1) {
          transCost += (handJump - 5) * 1.6;
        }
        // Subtle string-continuity bonus for single-note melodic lines
        if (curCand.placements.length === 1 && prevCand.placements.length === 1) {
          const strDist = Math.abs(curCand.placements[0].string - prevCand.placements[0].string);
          transCost += strDist * 0.28;
        }

        const total = dpCost[t - 1][p] + transCost + curCand.internalCost;
        if (total < bestPrevCost) {
          bestPrevCost = total;
          bestPrevIdx = p;
        }
      }

      dpCost[t][c] = bestPrevCost;
      dpPrev[t][c] = bestPrevIdx;
    }
  }

  // Backtrack optimal sequence
  const lastT = activeBeats.length - 1;
  let bestIdx = 0;
  let bestFinal = Infinity;
  for (let c = 0; c < activeBeats[lastT].candidates.length; c++) {
    if (dpCost[lastT][c] < bestFinal) {
      bestFinal = dpCost[lastT][c];
      bestIdx = c;
    }
  }

  for (let t = lastT; t >= 0; t--) {
    result[activeBeats[t].col] = activeBeats[t].candidates[bestIdx].placements;
    bestIdx = dpPrev[t][bestIdx];
  }

  return result;
}

/**
 * Builds an immediately playable, editable guitar tab + standard staff StoredScore
 * from cached RawTranscriptionAnalysis in <15ms (no AI re-run when tweaking sliders).
 */
export function buildGuitarTabFromAnalysis(
  analysis: RawTranscriptionAnalysis,
  options: TabBuildOptions
): BuiltGuitarTab {
  const columns = options.columnsPerStave ?? CUSTOM_COLUMNS;
  const maxStaves = options.maxStaves ?? 28;
  const maxColumns = maxStaves * columns;
  const capo = Math.max(0, Math.min(7, Math.round(options.capo)));
  const bpm = Math.max(30, Math.min(800, Math.round(options.bpm || analysis.detectedBpm)));

  const rawEvents = extractNoteEvents(analysis, options.sensitivity);
  const cleanedEvents = suppressHarmonicGhosts(rawEvents);

  if (cleanedEvents.length === 0) {
    const emptyScore: StoredScore = {
      title: options.title.trim() || 'Audio transcrito',
      lines: Array<string>(CUSTOM_STAVE_COUNT * STRINGS_COUNT).fill(''),
      frets: {},
      marks: [],
      capo: capo > 0 ? capo : undefined,
    };
    return {
      score: emptyScore,
      staveCount: CUSTOM_STAVE_COUNT,
      columns,
      steps: [],
      audioSteps: [],
      noteCount: 0,
      chordBeatCount: 0,
      minFret: 0,
      maxFret: 0,
      fretHeatmap: Array.from({ length: STRINGS_COUNT }, () => new Array(MAX_FRET + 1).fill(0)),
      truncated: false,
    };
  }

  const stepSec = (60 / bpm) / (options.gridResolution === 'rapida' ? 2 : 1);
  const anchorSec = cleanedEvents[0].startSec;

  // Group events into quantized beat columns
  const columnMap = new Map<number, Map<number, number>>();
  let maxColSeen = 0;
  let truncated = false;

  for (const ev of cleanedEvents) {
    const col = Math.max(0, Math.round((ev.startSec - anchorSec) / stepSec));
    if (col >= maxColumns) {
      truncated = true;
      continue;
    }
    if (col > maxColSeen) maxColSeen = col;
    const transposed = foldMidiToGuitarRange(ev.midi + options.transpose, capo);
    let pitchConf = columnMap.get(col);
    if (!pitchConf) {
      pitchConf = new Map();
      columnMap.set(col, pitchConf);
    }
    const prev = pitchConf.get(transposed) ?? 0;
    if (ev.confidence > prev) pitchConf.set(transposed, ev.confidence);
  }

  const totalCols = Math.min(maxColumns, maxColSeen + 1);
  const beatChords: Array<Array<{ midi: number; confidence: number }>> = Array.from(
    { length: totalCols },
    (_, col) => {
      const pitchMap = columnMap.get(col);
      if (!pitchMap || pitchMap.size === 0) return [];
      const entries = Array.from(pitchMap.entries()).map(([midi, confidence]) => ({ midi, confidence }));
      if (entries.length <= options.maxPolyphony) {
        return entries.sort((a, b) => a.midi - b.midi);
      }
      // Smart polyphony reduction: keep highest melody + lowest bass (if poly >= 2) + strongest middle notes
      const byPitch = [...entries].sort((a, b) => a.midi - b.midi);
      const picked = new Map<number, { midi: number; confidence: number }>();
      const highest = byPitch[byPitch.length - 1];
      const lowest = byPitch[0];
      if (options.maxPolyphony === 1) {
        // For melody mode, favor upper/strongest voice
        const best = [...entries].sort(
          (a, b) => (b.confidence + (b.midi >= 55 ? 0.14 : 0)) - (a.confidence + (a.midi >= 55 ? 0.14 : 0))
        )[0];
        return [best];
      }
      picked.set(highest.midi, highest);
      picked.set(lowest.midi, lowest);
      const remaining = entries
        .filter((e) => !picked.has(e.midi))
        .sort((a, b) => b.confidence - a.confidence);
      for (const rem of remaining) {
        if (picked.size >= options.maxPolyphony) break;
        picked.set(rem.midi, rem);
      }
      return Array.from(picked.values()).sort((a, b) => a.midi - b.midi);
    }
  );

  // Optimize fretboard placement globally with Viterbi DP
  const steps = optimizeFretboardViterbi(beatChords, options.fretZone, capo);

  const staveCount = Math.max(CUSTOM_STAVE_COUNT, Math.ceil(totalCols / columns));
  const frets: Record<number, string> = {};
  const fretHeatmap: number[][] = Array.from({ length: STRINGS_COUNT }, () =>
    new Array(MAX_FRET + 1).fill(0)
  );
  let noteCount = 0;
  let chordBeatCount = 0;
  let minFret = Infinity;
  let maxFret = 0;

  const audioSteps: number[][] = steps.map((placements, col) => {
    const stave = Math.floor(col / columns);
    const colInStave = col % columns;
    if (placements.length > 0) chordBeatCount++;
    return placements.map((p) => {
      const cellIndex = (stave * STRINGS_COUNT + p.string) * columns + colInStave;
      frets[cellIndex] = String(p.fret);
      if (p.fret >= 0 && p.fret <= MAX_FRET) {
        fretHeatmap[p.string][p.fret]++;
      }
      noteCount++;
      if (p.fret < minFret) minFret = p.fret;
      if (p.fret > maxFret) maxFret = p.fret;
      return OPEN_STRING_MIDI[p.string] + capo + p.fret;
    });
  });

  const lastCol = Math.max(0, totalCols - 1);
  const score: StoredScore = {
    title: options.title.trim() || 'Audio transcrito',
    lines: Array<string>(staveCount * STRINGS_COUNT).fill(''),
    frets,
    marks: [],
    capo: capo > 0 ? capo : undefined,
    tabStart: { stave: 0, column: 0 },
    tabEnd: {
      stave: Math.floor(lastCol / columns),
      column: (lastCol % columns) + 1,
    },
  };

  return {
    score,
    staveCount,
    columns,
    steps,
    audioSteps,
    noteCount,
    chordBeatCount,
    minFret: Number.isFinite(minFret) ? minFret : 0,
    maxFret,
    fretHeatmap,
    truncated,
  };
}
