import type { KaldiRecognizer, Model } from 'vosk-browser';

// Verified 100% present in vosk-model-small-es-0.42/graph/Gr.fst symbol table.
// Constraining Kaldi decoding to Spanish chess vocabulary boosts accuracy dramatically
// on phrases like "peón d3 mover d4", "caballo f3", "peón 4 e", "enroque corto", etc.
const SPANISH_CHESS_KALDI_GRAMMAR = JSON.stringify([
  'peón',
  'peon',
  'peones',
  'caballo',
  'caballos',
  'alfil',
  'torre',
  'torres',
  'dama',
  'reina',
  'rey',
  'a',
  'b',
  'c',
  'd',
  'e',
  'f',
  'g',
  'h',
  'alfa',
  'be',
  've',
  'ce',
  'se',
  'de',
  'eh',
  'he',
  'efe',
  'fe',
  'ge',
  'je',
  'hache',
  'uno',
  'una',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'mover',
  'mueve',
  'ir',
  'va',
  'hacia',
  'hasta',
  'para',
  'en',
  'por',
  'al',
  'del',
  'el',
  'la',
  'desde',
  'come',
  'comer',
  'captura',
  'capturar',
  'mata',
  'avanza',
  'sube',
  'pon',
  'lleva',
  'saca',
  'enroque',
  'corto',
  'largo',
  'deshacer',
  'atrás',
  'volver',
  'pista',
  'ayuda',
  'nueva',
  'partida',
  'reiniciar',
  'girar',
  'voltear',
  'tablero',
  'cancelar',
  'coronar',
  '[unk]',
]);

const MODEL_REL_PATH = '/models/vosk-model-small-es-0.42.tar.gz';

let cachedModel: Model | null = null;
let loadingModelPromise: Promise<Model> | null = null;

function cleanVoskText(raw: string): string {
  return raw
    .replace(/\[unk\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function getOfflineSpanishModel(): Promise<Model> {
  if (cachedModel && cachedModel.ready) {
    return cachedModel;
  }
  if (loadingModelPromise) {
    return loadingModelPromise;
  }

  loadingModelPromise = (async () => {
    const Vosk = await import('vosk-browser');
    const absoluteModelUrl = new URL(MODEL_REL_PATH, window.location.href).href;
    const model = await Vosk.createModel(absoluteModelUrl, -2);
    cachedModel = model;
    return model;
  })();

  try {
    return await loadingModelPromise;
  } catch (err) {
    loadingModelPromise = null;
    cachedModel = null;
    throw err;
  }
}

export interface OfflineChessVoiceCallbacks {
  onLoading?: (message: string) => void;
  onListening?: () => void;
  onPartial?: (text: string) => void;
  onResult?: (text: string) => void;
  onLevel?: (level: number) => void;
  onError?: (reason: string) => void;
}

export interface OfflineChessVoiceSession {
  stop: () => void;
  isActive: () => boolean;
}

/**
 * Starts a continuous, 100% offline Spanish chess voice recognition session
 * powered by Vosk WebAssembly + custom Spanish chess Kaldi grammar.
 * Stays open continuously until stop() is called — never closes after a pause!
 */
export async function startOfflineChessVoiceSession(
  callbacks: OfflineChessVoiceCallbacks
): Promise<OfflineChessVoiceSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('NO_MIC_API');
  }

  let active = true;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let analyserNode: AnalyserNode | null = null;
  let processorNode: ScriptProcessorNode | null = null;
  let silentGain: GainNode | null = null;
  let recognizer: KaldiRecognizer | null = null;
  let rafId = 0;

  const cleanup = () => {
    active = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try {
      if (processorNode) {
        processorNode.onaudioprocess = null;
        processorNode.disconnect();
      }
      sourceNode?.disconnect();
      analyserNode?.disconnect();
      silentGain?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    processorNode = null;
    sourceNode = null;
    analyserNode = null;
    silentGain = null;

    if (recognizer) {
      try {
        recognizer.remove();
      } catch {
        // ignore
      }
      recognizer = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    callbacks.onLevel?.(0);
  };

  try {
    // 1. Acquire microphone FIRST so permission prompt happens immediately on user click
    callbacks.onLoading?.('Activando micrófono y oído offline en español…');
    stream = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    if (!active) {
      cleanup();
      return { stop: cleanup, isActive: () => false };
    }

    // 2. Load (or reuse cached) offline Vosk Spanish model in background Web Worker
    const model = await getOfflineSpanishModel();
    if (!active) {
      cleanup();
      return { stop: cleanup, isActive: () => false };
    }

    // 3. Create AudioContext & KaldiRecognizer constrained to Spanish chess vocabulary
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtxCtor();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const sampleRate = audioCtx.sampleRate || 16000;
    recognizer = new model.KaldiRecognizer(sampleRate, SPANISH_CHESS_KALDI_GRAMMAR);

    recognizer.on('partialresult', (message) => {
      if (!active) return;
      if (message.event === 'partialresult') {
        const cleaned = cleanVoskText(message.result?.partial ?? '');
        if (cleaned) callbacks.onPartial?.(cleaned);
      }
    });

    recognizer.on('result', (message) => {
      if (!active) return;
      if (message.event === 'result') {
        const cleaned = cleanVoskText(message.result?.text ?? '');
        if (cleaned) callbacks.onResult?.(cleaned);
      }
    });

    // 4. Wire single clean audio pipeline: mic -> analyser -> scriptProcessor -> silentGain -> destination
    sourceNode = audioCtx.createMediaStreamSource(stream);
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 256;

    processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
    silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;

    processorNode.onaudioprocess = (ev) => {
      if (!active || !recognizer) return;
      try {
        const input = ev.inputBuffer.getChannelData(0);
        // Copy chunk so Worker transfer never mutates live audio buffer
        const chunk = new Float32Array(input.length);
        chunk.set(input);
        recognizer.acceptWaveformFloat(chunk, sampleRate);
      } catch {
        // ignore transient frame error
      }
    };

    sourceNode.connect(analyserNode);
    analyserNode.connect(processorNode);
    processorNode.connect(silentGain);
    silentGain.connect(audioCtx.destination);

    // 5. Smooth live microphone level animation loop
    const timeData = new Uint8Array(analyserNode.frequencyBinCount);
    const updateMeter = () => {
      if (!active || !analyserNode) return;
      analyserNode.getByteTimeDomainData(timeData);
      let sum = 0;
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / timeData.length);
      callbacks.onLevel?.(Math.min(1, rms * 7.5));
      rafId = window.requestAnimationFrame(updateMeter);
    };
    rafId = window.requestAnimationFrame(updateMeter);

    callbacks.onListening?.();
    return {
      stop: cleanup,
      isActive: () => active,
    };
  } catch (err) {
    cleanup();
    const errName = (err as { name?: string })?.name || String(err);
    callbacks.onError?.(errName);
    throw err;
  }
}
