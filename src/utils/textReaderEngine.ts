/**
 * Studio Neural Spanish Text-to-Speech Reader Engine ("Voz del Tarot").
 * - Uses local neural VITS voices via `@mintplex-labs/piper-tts-web` (ONNX Runtime Web)
 *   defaulting to `es_MX-ald-medium` — a warm, calm, natural Latin American Spanish male
 *   voice matching the serene tone of the Tarot narrator, cached offline in OPFS after first use.
 * - Pre-synthesizes the next sentence chunk while the current chunk plays for seamless flow,
 *   supporting real-time speed adjustment, instant Pause/Resume, Restart, and Time-Bar Scrubbing.
 * - Gracefully falls back to `window.speechSynthesis` (preferring natural voices over robotic
 *   legacy Eloquence voices) if offline before first model cache or if WebAssembly is unavailable.
 */

export type ReaderStatus = 'idle' | 'playing' | 'paused' | 'ended';

export interface VoiceOption {
  voiceURI: string;
  label: string;
  lang: string;
  isMale: boolean;
  isNeural?: boolean;
}

export interface TextReaderState {
  active: boolean;
  status: ReaderStatus;
  elementId: string | null;
  text: string;
  excerpt: string;
  currentTime: number;
  duration: number;
  progress: number;
  charIndex: number;
  voiceName: string;
  voiceURI: string;
  availableVoices: VoiceOption[];
  rate: number;
  supported: boolean;
  loadingMessage?: string | null;
}

type Listener = (state: TextReaderState) => void;

type PiperVoiceId =
  | 'es_MX-claude-high'
  | 'es_AR-daniela-high'
  | 'es_ES-sharvard-medium'
  | 'es_ES-davefx-medium'
  | 'es_MX-ald-medium';

interface NeuralVoicePreset {
  voiceURI: string;
  piperId: PiperVoiceId;
  label: string;
  lang: string;
  isMale: boolean;
  /** Optional official rhasspy/piper-voices relative path for voices not in piper-tts-web's static PATH_MAP */
  rhasspyRelativePath?: string;
}

const RHASSPY_PIPER_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0';

const NEURAL_VOICE_PRESETS: NeuralVoicePreset[] = [
  {
    voiceURI: 'piper:es_MX-claude-high',
    piperId: 'es_MX-claude-high',
    label: 'Voz Latina Neutra (Alta)',
    lang: 'es-419',
    isMale: true,
  },
  {
    voiceURI: 'piper:es_AR-daniela-high',
    piperId: 'es_AR-daniela-high',
    label: 'Voz Sudamérica · Daniela (Alta)',
    lang: 'es-AR',
    isMale: false,
    rhasspyRelativePath: 'es/es_AR/daniela/high/es_AR-daniela-high.onnx',
  },
  {
    voiceURI: 'piper:es_ES-sharvard-medium',
    piperId: 'es_ES-sharvard-medium',
    label: 'Voz Estudio · Clara',
    lang: 'es-ES',
    isMale: true,
  },
  {
    voiceURI: 'piper:es_ES-davefx-medium',
    piperId: 'es_ES-davefx-medium',
    label: 'Voz Estudio · Dave',
    lang: 'es-ES',
    isMale: true,
  },
  {
    voiceURI: 'piper:es_MX-ald-medium',
    piperId: 'es_MX-ald-medium',
    label: 'Voz México · Aldo',
    lang: 'es-MX',
    isMale: true,
  },
];

const DEFAULT_NEURAL_URI = NEURAL_VOICE_PRESETS[0].voiceURI;
const ORT_WASM_CDN_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';
const VOICE_PREF_STORAGE_KEY = 'cuaderno_reader_voice_uri_v3';

/** Tier 1: Natural / Studio / Neural adult male Spanish OS voices */
const NATURAL_MALE_VOICE_NAMES = [
  'alonso',
  'jorge',
  'juan',
  'carlos',
  'diego',
  'pablo',
  'raul',
  'raúl',
  'emilio',
  'tomas',
  'tomás',
  'andres',
  'andrés',
  'alvaro',
  'álvaro',
  'enrique',
  'dario',
  'darío',
  'rodrigo',
  'mateo',
  'santiago',
  'sebastian',
  'sebastián',
  'martin',
  'martín',
  'gerardo',
  'ramon',
  'ramón',
  'gonzalo',
  'nicolas',
  'nicolás',
  'sergio',
  'miguel',
  'antonio',
  'fernando',
  'hector',
  'héctor',
  'javier',
  'luis',
  'pedro',
  'alejandro',
  'eduardo',
  'ricardo',
  'gabriel',
  'lorenzo',
  'male',
  'hombre',
  'masculin',
];

/** Natural recorded Spanish OS voices (much smoother than 1990s Eloquence voices!) */
const NATURAL_FEMALE_OS_NAMES = [
  'salome',
  'salomé',
  'soledad',
  'isabela',
  'francisca',
  'catalina',
  'elena',
  'camila',
  'andrea',
  'valentina',
  'paloma',
  'dalia',
  'sofia',
  'sofía',
  'lucia',
  'lucía',
  'paulina',
  'mónica',
  'monica',
  'google español',
];

/** Pan-Latin American (non-Mexican) locales prioritized for neutral Latin cadence */
const PAN_LATIN_LOCALES = new Set([
  'es-419',
  'es-co',
  'es-us',
  'es-ar',
  'es-cl',
  'es-pe',
  'es-ve',
  'es-cr',
  'es-uy',
  'es-ec',
  'es-do',
  'es-pa',
  'es-pr',
  'es-gt',
  'es-bo',
  'es-py',
]);

/** Legacy macOS Eloquence voices — keep as last-resort fallback */
const LEGACY_ELOQUENCE_NAMES = ['reed', 'rocko', 'eddy', 'flo', 'sandy', 'shelley', 'grandma', 'grandpa'];

const NOVELTY_VOICE_NAMES = [
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'good news',
  'jester',
  'organ',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
  'junior',
  'grandpa',
  'grandma',
];

type VoiceTier = 'natural-male' | 'natural-os' | 'eloquence' | 'other';

function classifySpanishVoice(voice: SpeechSynthesisVoice): {
  score: number;
  isSpanish: boolean;
  isMale: boolean;
  tier: VoiceTier;
} {
  const name = voice.name.toLowerCase();
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  const isSpanish = lang === 'es' || lang.startsWith('es-');

  if (!isSpanish) {
    return { score: -1000, isSpanish: false, isMale: false, tier: 'other' };
  }

  if (NOVELTY_VOICE_NAMES.some((n) => name.includes(n))) {
    return { score: -500, isSpanish: true, isMale: false, tier: 'other' };
  }

  let score = PAN_LATIN_LOCALES.has(lang)
    ? 170
    : lang === 'es-es'
      ? 108
      : lang === 'es-mx'
        ? 96
        : 115;
  const isNaturalMale = NATURAL_MALE_VOICE_NAMES.some((m) => name.includes(m));
  const isNaturalFemale = NATURAL_FEMALE_OS_NAMES.some((f) => name.includes(f));
  const isEloquence = LEGACY_ELOQUENCE_NAMES.some((e) => name.includes(e));

  if (isNaturalMale) {
    score += 340;
    if (/natural|neural|premium|enhanced|online|siri/i.test(name)) score += 70;
    return { score, isSpanish: true, isMale: true, tier: 'natural-male' };
  }

  if (isNaturalFemale) {
    score += 240;
    if (/natural|neural|premium|enhanced|online|siri/i.test(name)) score += 60;
    return { score, isSpanish: true, isMale: false, tier: 'natural-os' };
  }

  if (isEloquence) {
    const isMaleEloq = name.includes('reed') || name.includes('rocko') || name.includes('eddy');
    return { score: score + (isMaleEloq ? 40 : 10), isSpanish: true, isMale: isMaleEloq, tier: 'eloquence' };
  }

  return { score: score + 80, isSpanish: true, isMale: false, tier: 'other' };
}

function formatVoiceLabel(voice: SpeechSynthesisVoice): string {
  const clean = voice.name
    .replace(/Microsoft\s+/i, '')
    .replace(/\s+Online\s*\(Natural\)/i, '')
    .replace(/\s*\(Enhanced\)|\s*\(Premium\)/i, '')
    .replace(/Spanish \(United States\)/i, 'Latino Neutro')
    .replace(/Spanish \(Colombia\)/i, 'Colombia')
    .replace(/Spanish \(Argentina\)/i, 'Argentina')
    .replace(/Spanish \(Chile\)/i, 'Chile')
    .replace(/Spanish \(Venezuela\)/i, 'Venezuela')
    .replace(/Spanish \(Peru\)/i, 'Perú')
    .replace(/Spanish \(Costa Rica\)/i, 'Costa Rica')
    .replace(/Spanish \(Mexico\)/i, 'México')
    .replace(/Spanish \(Spain\)/i, 'España')
    .trim();
  return clean || 'Voz del sistema';
}

function getPreferredPitchForTier(tier: VoiceTier): number {
  switch (tier) {
    case 'natural-male':
      return 0.96;
    case 'natural-os':
      return 0.98;
    case 'eloquence':
      return 0.88;
    default:
      return 0.95;
  }
}

export function pickNeutralMaleSpanishVoice(preferredURI?: string): {
  voice: SpeechSynthesisVoice | null;
  tier: VoiceTier;
  options: VoiceOption[];
} {
  const neuralOptions: VoiceOption[] = NEURAL_VOICE_PRESETS.map((p) => ({
    voiceURI: p.voiceURI,
    label: p.label,
    lang: p.lang,
    isMale: p.isMale,
    isNeural: true,
  }));

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, tier: 'other', options: neuralOptions };
  }

  const voices = window.speechSynthesis.getVoices();
  const ranked = voices
    .map((v) => ({ voice: v, ...classifySpanishVoice(v) }))
    .filter((item) => item.isSpanish && item.score > -400)
    .sort((a, b) => b.score - a.score);

  // Deduplicate repeated macOS voice labels while keeping the highest-scored variant
  const seenLabels = new Set<string>();
  const osOptions: VoiceOption[] = [];
  for (const item of ranked) {
    const label = formatVoiceLabel(item.voice);
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    osOptions.push({
      voiceURI: item.voice.voiceURI,
      label: `${label} (Sistema)`,
      lang: item.voice.lang,
      isMale: item.isMale,
      isNeural: false,
    });
  }

  const options = [...neuralOptions, ...osOptions];

  if (preferredURI && !preferredURI.startsWith('piper:')) {
    const manual = ranked.find((item) => item.voice.voiceURI === preferredURI);
    if (manual) {
      return { voice: manual.voice, tier: manual.tier, options };
    }
  }

  const best = ranked[0] || null;
  return {
    voice: best ? best.voice : null,
    tier: best ? best.tier : 'other',
    options,
  };
}

interface TextChunk {
  start: number;
  end: number;
  text: string;
}

/**
 * Splits text into natural, conversational chunks (<= 220 chars) on sentence/clause/word
 * boundaries while preserving exact global character offsets.
 */
function buildReadingChunks(fullText: string, startChar: number): TextChunk[] {
  const chunks: TextChunk[] = [];
  const len = fullText.length;
  let pos = Math.max(0, Math.min(len, startChar));

  while (pos < len && /\s/.test(fullText[pos])) pos++;

  const MAX_CHUNK = 220;
  while (pos < len) {
    const remaining = len - pos;
    if (remaining <= MAX_CHUNK) {
      const slice = fullText.slice(pos).trimEnd();
      if (slice.trim().length > 0) {
        chunks.push({ start: pos, end: len, text: slice });
      }
      break;
    }

    const windowEnd = pos + MAX_CHUNK;
    const windowStr = fullText.slice(pos, windowEnd);

    let cut = -1;
    const sentenceMatches = [...windowStr.matchAll(/[.!?\n]+(?:\s+|$)/g)];
    if (sentenceMatches.length > 0) {
      const last = sentenceMatches[sentenceMatches.length - 1];
      if ((last.index ?? 0) >= 35) {
        cut = (last.index ?? 0) + last[0].length;
      }
    }
    if (cut === -1) {
      const clauseMatches = [...windowStr.matchAll(/[,;:]\s+/g)];
      if (clauseMatches.length > 0) {
        const last = clauseMatches[clauseMatches.length - 1];
        if ((last.index ?? 0) >= 45) {
          cut = (last.index ?? 0) + last[0].length;
        }
      }
    }
    if (cut === -1) {
      const lastSpace = windowStr.lastIndexOf(' ');
      cut = lastSpace > 20 ? lastSpace + 1 : MAX_CHUNK;
    }

    const rawSlice = fullText.slice(pos, pos + cut);
    if (rawSlice.trim().length > 0) {
      chunks.push({ start: pos, end: pos + cut, text: rawSlice.trimEnd() });
    }
    pos += cut;
    while (pos < len && /\s/.test(fullText[pos])) pos++;
  }

  return chunks;
}

function snapToWordStart(text: string, approxIndex: number): number {
  const clamped = Math.max(0, Math.min(text.length, Math.round(approxIndex)));
  if (clamped === 0 || clamped >= text.length) return clamped;
  if (/\s/.test(text[clamped - 1])) return clamped;
  let i = clamped;
  while (i > 0 && !/\s/.test(text[i - 1])) {
    i--;
  }
  return i;
}

function estimateDurationSec(text: string, rate: number): number {
  const clean = text.trim();
  if (!clean) return 0;
  const charsPerSec = 13.8 * Math.max(0.5, rate);
  return Math.max(1.5, clean.length / charsPerSec);
}

function makeExcerpt(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 44) return clean;
  return `${clean.slice(0, 42)}…`;
}

// Lazy Piper neural TTS session + WAV cache
type PiperModule = typeof import('@mintplex-labs/piper-tts-web');
let piperModulePromise: Promise<PiperModule> | null = null;
let activePiperVoiceId: PiperVoiceId | null = null;
let activePiperSession: InstanceType<PiperModule['TtsSession']> | null = null;
let activePiperInitPromise: Promise<InstanceType<PiperModule['TtsSession']>> | null = null;
const neuralAudioBlobCache = new Map<string, Blob>();
const MAX_NEURAL_CACHE = 40;

async function ensureRhasspyVoiceCachedInOpfs(
  relativePath: string,
  onProgress?: (pct: number | null) => void
): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return;
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle('piper', { create: true });

  const ensureFile = async (rel: string, trackProgress: boolean) => {
    const filename = rel.split('/').at(-1);
    if (!filename) return;
    try {
      const existing = await dir.getFileHandle(filename);
      const file = await existing.getFile();
      if (file.size > 0) return;
    } catch {
      // not cached yet
    }
    const url = `${RHASSPY_PIPER_BASE}/${rel}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${filename}`);
    const total = Number(res.headers.get('Content-Length') ?? 0);
    const reader = res.body?.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(new Uint8Array(value));
          loaded += value.length;
          if (trackProgress && total > 0) {
            onProgress?.(Math.max(0, Math.min(100, Math.round((loaded * 100) / total))));
          }
        }
      }
    }
    const blob = new Blob(chunks, { type: res.headers.get('Content-Type') ?? undefined });
    const handle = await dir.getFileHandle(filename, { create: true });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  };

  await ensureFile(`${relativePath}.json`, false);
  await ensureFile(relativePath, true);
}

async function getPiperSession(
  piperId: PiperVoiceId,
  onProgress?: (pct: number | null) => void
): Promise<InstanceType<PiperModule['TtsSession']>> {
  if (activePiperSession && activePiperVoiceId === piperId) {
    return activePiperSession;
  }
  if (activePiperInitPromise && activePiperVoiceId === piperId) {
    return activePiperInitPromise;
  }

  activePiperVoiceId = piperId;
  activePiperSession = null;

  activePiperInitPromise = (async () => {
    if (!piperModulePromise) {
      piperModulePromise = import('@mintplex-labs/piper-tts-web');
    }
    const mod = await piperModulePromise;
    // Align onnxruntime-web WASM files with our installed onnxruntime-web@1.21.0
    mod.TtsSession.WASM_LOCATIONS.onnxWasm = ORT_WASM_CDN_BASE;
    // Register & pre-cache official rhasspy/piper-voices models (e.g. es_AR-daniela-high)
    const presetMeta = NEURAL_VOICE_PRESETS.find((p) => p.piperId === piperId);
    if (presetMeta?.rhasspyRelativePath) {
      (mod.PATH_MAP as Record<string, string>)[piperId] = presetMeta.rhasspyRelativePath;
      await ensureRhasspyVoiceCachedInOpfs(presetMeta.rhasspyRelativePath, onProgress);
    }
    // Clear singleton before creating a session for a different voiceId
    mod.TtsSession._instance = null;

    const session = await mod.TtsSession.create({
      voiceId: piperId as Parameters<typeof mod.TtsSession.create>[0]['voiceId'],
      wasmPaths: {
        onnxWasm: ORT_WASM_CDN_BASE,
        piperData: mod.TtsSession.WASM_LOCATIONS.piperData,
        piperWasm: mod.TtsSession.WASM_LOCATIONS.piperWasm,
      },
      progress: (p) => {
        if (p && p.total > 0 && p.url !== mod.INFERENCE_PROGRESS_URL) {
          const pct = Math.max(0, Math.min(100, Math.round((p.loaded * 100) / p.total)));
          onProgress?.(pct);
        }
      },
    });
    activePiperSession = session;
    onProgress?.(null);
    return session;
  })();

  try {
    return await activePiperInitPromise;
  } catch (err) {
    activePiperVoiceId = null;
    activePiperSession = null;
    activePiperInitPromise = null;
    throw err;
  }
}

async function synthesizePiperChunk(
  piperId: PiperVoiceId,
  text: string,
  onProgress?: (pct: number | null) => void
): Promise<Blob> {
  const key = `${piperId}|${text}`;
  const cached = neuralAudioBlobCache.get(key);
  if (cached) return cached;

  const session = await getPiperSession(piperId, onProgress);
  const blob = await session.predict(text);
  if (neuralAudioBlobCache.size >= MAX_NEURAL_CACHE) {
    const firstKey = neuralAudioBlobCache.keys().next().value;
    if (firstKey) neuralAudioBlobCache.delete(firstKey);
  }
  neuralAudioBlobCache.set(key, blob);
  return blob;
}

class TextReaderEngine {
  private listeners = new Set<Listener>();
  private state: TextReaderState;
  private playbackToken = 0;
  private timerId: number | null = null;
  private lastTickAt = 0;
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private selectedVoiceTier: VoiceTier = 'other';
  private preferredVoiceURI: string = DEFAULT_NEURAL_URI;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;

  constructor() {
    const hasSpeech =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined';
    const hasAudio = typeof window !== 'undefined' && typeof Audio !== 'undefined';
    const supported = hasSpeech || hasAudio;

    try {
      const savedUri = typeof window !== 'undefined' ? window.localStorage.getItem(VOICE_PREF_STORAGE_KEY) : null;
      if (savedUri) {
        this.preferredVoiceURI = savedUri;
      }
    } catch {
      // ignore storage errors
    }

    const defaultPreset = this.getActiveNeuralPreset() ?? NEURAL_VOICE_PRESETS[0];

    this.state = {
      active: false,
      status: 'idle',
      elementId: null,
      text: '',
      excerpt: '',
      currentTime: 0,
      duration: 0,
      progress: 0,
      charIndex: 0,
      voiceName: defaultPreset.label,
      voiceURI: this.preferredVoiceURI,
      availableVoices: NEURAL_VOICE_PRESETS.map((p) => ({
        voiceURI: p.voiceURI,
        label: p.label,
        lang: p.lang,
        isMale: p.isMale,
        isNeural: true,
      })),
      rate: 1.0,
      supported,
      loadingMessage: null,
    };

    if (hasSpeech) {
      this.refreshVoice();
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          this.refreshVoice();
        });
      } catch {
        // ignore
      }
    }
  }

  private getActiveNeuralPreset(): NeuralVoicePreset | null {
    return NEURAL_VOICE_PRESETS.find((p) => p.voiceURI === this.preferredVoiceURI) ?? null;
  }

  private refreshVoice(): void {
    const picked = pickNeutralMaleSpanishVoice(this.preferredVoiceURI);
    this.selectedVoice = picked.voice;
    this.selectedVoiceTier = picked.tier;

    const neuralPreset = this.getActiveNeuralPreset();
    const nextName = neuralPreset
      ? neuralPreset.label
      : picked.voice
        ? formatVoiceLabel(picked.voice)
        : NEURAL_VOICE_PRESETS[0].label;
    const nextURI = neuralPreset
      ? neuralPreset.voiceURI
      : picked.voice?.voiceURI || DEFAULT_NEURAL_URI;

    if (
      this.state.voiceName !== nextName ||
      this.state.voiceURI !== nextURI ||
      this.state.availableVoices.length !== picked.options.length
    ) {
      this.state = {
        ...this.state,
        voiceName: nextName,
        voiceURI: nextURI,
        availableVoices: picked.options,
      };
      this.emit();
    }
  }

  private ensureVoicesLoaded(timeoutMs = 350): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve();
    if (window.speechSynthesis.getVoices().length > 0) {
      this.refreshVoice();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.refreshVoice();
        resolve();
      };
      const timer = window.setTimeout(finish, timeoutMs);
      const onChanged = () => {
        if (window.speechSynthesis.getVoices().length > 0) {
          window.clearTimeout(timer);
          window.speechSynthesis.removeEventListener?.('voiceschanged', onChanged);
          finish();
        }
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', onChanged);
    });
  }

  public getState(): TextReaderState {
    return this.state;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.state;
    this.listeners.forEach((fn) => fn(snapshot));
  }

  private clearTimer(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private startTimer(): void {
    this.clearTimer();
    if (typeof window === 'undefined') return;
    this.lastTickAt = performance.now();
    this.timerId = window.setInterval(() => {
      if (this.state.status !== 'playing' || this.state.loadingMessage) return;
      const now = performance.now();
      const dt = (now - this.lastTickAt) / 1000;
      this.lastTickAt = now;

      const dur = Math.max(0.5, this.state.duration);
      const nextTime = Math.min(dur * 0.992, this.state.currentTime + dt);
      const nextProgress = Math.max(0, Math.min(0.995, nextTime / dur));
      const approxChar = Math.round(nextProgress * this.state.text.length);

      this.state = {
        ...this.state,
        currentTime: nextTime,
        progress: nextProgress,
        charIndex: Math.max(this.state.charIndex, approxChar),
      };
      this.emit();
    }, 80);
  }

  private stopActiveAudio(): void {
    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch {
        // ignore
      }
      this.activeObjectUrl = null;
    }
  }

  private cancelSpeechOnly(): void {
    this.playbackToken++;
    this.clearTimer();
    this.stopActiveAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public selectVoiceByURI(uri: string): void {
    this.preferredVoiceURI = uri;
    try {
      window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, uri);
    } catch {
      // ignore
    }
    this.refreshVoice();
    if (this.state.active && this.state.status === 'playing') {
      this.speakFromChar(snapToWordStart(this.state.text, this.state.charIndex));
    }
  }

  public playElement(elementId: string, rawText: string): boolean {
    const cleanText = rawText.trim();
    if (!cleanText || !this.state.supported) return false;

    if (this.state.active && this.state.elementId === elementId && this.state.text === cleanText) {
      if (this.state.status === 'playing') {
        this.pause();
        return true;
      }
      if (this.state.status === 'paused') {
        this.resume();
        return true;
      }
    }

    const duration = estimateDurationSec(cleanText, this.state.rate);
    this.state = {
      ...this.state,
      active: true,
      status: 'playing',
      elementId,
      text: cleanText,
      excerpt: makeExcerpt(cleanText),
      currentTime: 0,
      duration,
      progress: 0,
      charIndex: 0,
      loadingMessage: null,
    };
    this.emit();
    this.speakFromChar(0);
    return true;
  }

  public pause(): void {
    if (!this.state.active || this.state.status !== 'playing') return;
    if (this.activeAudio && !this.activeAudio.paused) {
      this.activeAudio.pause();
      this.clearTimer();
      this.state = {
        ...this.state,
        status: 'paused',
        loadingMessage: null,
      };
      this.emit();
      return;
    }
    this.cancelSpeechOnly();
    this.state = {
      ...this.state,
      status: 'paused',
      loadingMessage: null,
    };
    this.emit();
  }

  public resume(): void {
    if (!this.state.active || !this.state.text) return;
    if (this.activeAudio && this.activeAudio.paused && !this.activeAudio.ended) {
      this.state = { ...this.state, status: 'playing', loadingMessage: null };
      this.emit();
      this.startTimer();
      void this.activeAudio.play().catch(() => {
        this.speakFromChar(snapToWordStart(this.state.text, this.state.charIndex));
      });
      return;
    }
    const startChar =
      this.state.status === 'ended' || this.state.progress >= 0.985
        ? 0
        : snapToWordStart(this.state.text, this.state.charIndex);
    const nextProgress = this.state.text.length > 0 ? startChar / this.state.text.length : 0;
    this.state = {
      ...this.state,
      status: 'playing',
      charIndex: startChar,
      progress: nextProgress,
      currentTime: nextProgress * this.state.duration,
      loadingMessage: null,
    };
    this.emit();
    this.speakFromChar(startChar);
  }

  public togglePlayPause(): void {
    if (!this.state.active) return;
    if (this.state.status === 'playing') {
      this.pause();
    } else {
      this.resume();
    }
  }

  public restart(): void {
    if (!this.state.active || !this.state.text) return;
    this.state = {
      ...this.state,
      status: 'playing',
      currentTime: 0,
      progress: 0,
      charIndex: 0,
      loadingMessage: null,
    };
    this.emit();
    this.speakFromChar(0);
  }

  public seekToProgress(rawProgress: number): void {
    if (!this.state.active || !this.state.text) return;
    const clamped = Math.max(0, Math.min(1, rawProgress));
    const targetChar = snapToWordStart(this.state.text, clamped * this.state.text.length);
    const syncedProgress = this.state.text.length > 0 ? targetChar / this.state.text.length : 0;
    const wasPlaying = this.state.status === 'playing';

    this.state = {
      ...this.state,
      charIndex: targetChar,
      progress: syncedProgress,
      currentTime: syncedProgress * this.state.duration,
      status: wasPlaying ? 'playing' : 'paused',
    };
    this.emit();

    if (wasPlaying) {
      this.speakFromChar(targetChar);
    } else {
      this.cancelSpeechOnly();
    }
  }

  public setRate(rate: number): void {
    const nextRate = Math.max(0.75, Math.min(1.5, Number(rate.toFixed(2))));
    const wasPlaying = this.state.status === 'playing';
    const curProgress = this.state.progress;
    const nextDuration = estimateDurationSec(this.state.text, nextRate);
    this.state = {
      ...this.state,
      rate: nextRate,
      duration: nextDuration,
      currentTime: curProgress * nextDuration,
    };
    this.emit();
    if (this.activeAudio) {
      this.activeAudio.playbackRate = nextRate;
      return;
    }
    if (this.state.active && wasPlaying) {
      this.speakFromChar(snapToWordStart(this.state.text, this.state.charIndex));
    }
  }

  public stop(): void {
    this.cancelSpeechOnly();
    this.state = {
      ...this.state,
      active: false,
      status: 'idle',
      elementId: null,
      text: '',
      excerpt: '',
      currentTime: 0,
      duration: 0,
      progress: 0,
      charIndex: 0,
      loadingMessage: null,
    };
    this.emit();
  }

  private speakFromChar(startChar: number): void {
    if (!this.state.supported) return;
    this.cancelSpeechOnly();

    const token = ++this.playbackToken;
    const fullText = this.state.text;
    const chunks = buildReadingChunks(fullText, startChar);

    if (chunks.length === 0) {
      this.state = {
        ...this.state,
        status: 'ended',
        currentTime: this.state.duration,
        progress: 1,
        charIndex: fullText.length,
        loadingMessage: null,
      };
      this.emit();
      return;
    }

    const neuralPreset = this.getActiveNeuralPreset();
    if (neuralPreset && typeof Audio !== 'undefined') {
      void this.speakNeuralChunks(token, fullText, chunks, neuralPreset);
      return;
    }

    this.speakWithBrowserSynthesis(token, fullText, chunks);
  }

  private async speakNeuralChunks(
    token: number,
    fullText: string,
    chunks: TextChunk[],
    preset: NeuralVoicePreset
  ): Promise<void> {
    const setLoading = (msg: string | null) => {
      if (token !== this.playbackToken) return;
      if (this.state.loadingMessage !== msg) {
        this.state = { ...this.state, loadingMessage: msg };
        this.emit();
      }
    };

    try {
      if (activePiperVoiceId !== preset.piperId || !activePiperSession) {
        setLoading(`Preparando ${preset.label}…`);
      }

      // Pre-fetch map so chunk N+1 renders in background while chunk N plays
      const inflight = new Map<number, Promise<Blob>>();
      const getChunkBlob = (idx: number): Promise<Blob> => {
        const existing = inflight.get(idx);
        if (existing) return existing;
        const p = synthesizePiperChunk(preset.piperId, chunks[idx].text, (pct) => {
          if (pct !== null && pct < 100) {
            setLoading(`Descargando voz latina (${pct}%)…`);
          }
        });
        inflight.set(idx, p);
        return p;
      };

      this.startTimer();

      for (let i = 0; i < chunks.length; i++) {
        if (token !== this.playbackToken) return;

        const blob = await getChunkBlob(i);
        if (token !== this.playbackToken) return;
        setLoading(null);

        // Kick off synthesis of the next chunk while this one plays
        if (i + 1 < chunks.length) {
          void getChunkBlob(i + 1).catch(() => {
            // handled when loop reaches i + 1
          });
        }

        const chunk = chunks[i];
        await this.playBlobChunk(token, blob, fullText, chunk);
        if (token !== this.playbackToken) return;

        const ratio = fullText.length > 0 ? chunk.end / fullText.length : 1;
        this.state = {
          ...this.state,
          charIndex: chunk.end,
          progress: Math.min(1, ratio),
          currentTime: Math.min(this.state.duration, ratio * this.state.duration),
        };
        this.emit();
      }

      if (token !== this.playbackToken) return;
      this.clearTimer();
      this.stopActiveAudio();
      this.state = {
        ...this.state,
        status: 'ended',
        currentTime: this.state.duration,
        progress: 1,
        charIndex: fullText.length,
        loadingMessage: null,
      };
      this.emit();
    } catch {
      // Seamless automatic fallback to OS voice if offline before OPFS cache or WASM blocked
      if (token !== this.playbackToken) return;
      setLoading(null);
      this.speakWithBrowserSynthesis(token, fullText, chunks);
    }
  }

  private playBlobChunk(
    token: number,
    blob: Blob,
    fullText: string,
    chunk: TextChunk
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (token !== this.playbackToken) {
        resolve();
        return;
      }
      this.stopActiveAudio();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      // Warm serene pacing slightly matching the Tarot narrator
      audio.playbackRate = Number((this.state.rate * 0.96).toFixed(2));
      this.activeObjectUrl = url;
      this.activeAudio = audio;

      const chunkStartRatio = fullText.length > 0 ? chunk.start / fullText.length : 0;
      const chunkSpanRatio = fullText.length > 0 ? (chunk.end - chunk.start) / fullText.length : 1;

      audio.ontimeupdate = () => {
        if (token !== this.playbackToken || !audio.duration || !Number.isFinite(audio.duration)) return;
        const localPct = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
        const globalRatio = Math.min(0.995, chunkStartRatio + chunkSpanRatio * localPct);
        const globalChar = Math.round(globalRatio * fullText.length);
        this.lastTickAt = performance.now();
        this.state = {
          ...this.state,
          charIndex: Math.max(this.state.charIndex, globalChar),
          progress: globalRatio,
          currentTime: globalRatio * this.state.duration,
        };
        this.emit();
      };

      audio.onended = () => {
        this.stopActiveAudio();
        resolve();
      };
      audio.onerror = () => {
        this.stopActiveAudio();
        reject(new Error('Audio playback failed'));
      };

      void audio.play().catch((err) => {
        this.stopActiveAudio();
        reject(err);
      });
    });
  }

  private speakWithBrowserSynthesis(token: number, fullText: string, chunks: TextChunk[]): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.state = { ...this.state, status: 'paused', loadingMessage: null };
      this.emit();
      return;
    }

    void this.ensureVoicesLoaded().then(() => {
      if (token !== this.playbackToken) return;

      this.startTimer();

      const speakChunkIndex = (idx: number) => {
        if (token !== this.playbackToken) return;
        if (idx >= chunks.length) {
          this.clearTimer();
          this.state = {
            ...this.state,
            status: 'ended',
            currentTime: this.state.duration,
            progress: 1,
            charIndex: fullText.length,
            loadingMessage: null,
          };
          this.emit();
          return;
        }

        const chunk = chunks[idx];
        const utt = new SpeechSynthesisUtterance(chunk.text);
        if (this.selectedVoice) {
          utt.voice = this.selectedVoice;
          utt.lang = this.selectedVoice.lang || 'es-MX';
        } else {
          utt.lang = 'es-MX';
        }

        const baseRate = this.selectedVoiceTier === 'natural-male' ? 0.96 : 0.94;
        utt.rate = Number((baseRate * this.state.rate).toFixed(2));
        utt.pitch = getPreferredPitchForTier(this.selectedVoiceTier);
        utt.volume = 1;

        utt.onboundary = (ev) => {
          if (token !== this.playbackToken) return;
          const globalChar = Math.min(fullText.length, chunk.start + (ev.charIndex || 0));
          const ratio = fullText.length > 0 ? globalChar / fullText.length : 0;
          const syncedTime = ratio * this.state.duration;
          this.lastTickAt = performance.now();
          this.state = {
            ...this.state,
            charIndex: globalChar,
            progress: ratio,
            currentTime: syncedTime,
          };
          this.emit();
        };

        utt.onend = () => {
          if (token !== this.playbackToken) return;
          const ratio = fullText.length > 0 ? chunk.end / fullText.length : 1;
          this.state = {
            ...this.state,
            charIndex: chunk.end,
            progress: Math.min(1, ratio),
            currentTime: Math.min(this.state.duration, ratio * this.state.duration),
          };
          this.emit();
          speakChunkIndex(idx + 1);
        };

        utt.onerror = (ev) => {
          if (token !== this.playbackToken) return;
          if (ev.error === 'interrupted' || ev.error === 'canceled') return;
          speakChunkIndex(idx + 1);
        };

        try {
          window.speechSynthesis.speak(utt);
        } catch {
          this.clearTimer();
          this.state = { ...this.state, status: 'paused', loadingMessage: null };
          this.emit();
        }
      };

      speakChunkIndex(0);
    });
  }
}

export const textReaderEngine = new TextReaderEngine();

export function formatReaderTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
