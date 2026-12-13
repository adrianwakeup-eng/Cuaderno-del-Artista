export type GuitarTonePreset = 'arpa-eco' | 'nylon-clasico' | 'santuario-etereo';

export type GuitarTuningId = 'standard' | 'drop-d' | 'dadgad' | 'open-d';

export type ChordPlayStyle = 'arpa' | 'rasgueo' | 'balada';

export interface GuitarTuning {
  id: GuitarTuningId;
  label: string;
  shortLabel: string;
  midi: readonly [number, number, number, number, number, number];
  stringLabels: readonly [string, string, string, string, string, string];
  description: string;
}

export const GUITAR_TUNINGS: GuitarTuning[] = [
  {
    id: 'standard',
    label: 'Estándar',
    shortLabel: 'EADGBE',
    midi: [40, 45, 50, 55, 59, 64],
    stringLabels: ['Mi grave', 'La', 'Re', 'Sol', 'Si', 'Mi agudo'],
    description: 'Afinación clásica de guitarra española (Mi-La-Re-Sol-Si-Mi)',
  },
  {
    id: 'drop-d',
    label: 'Drop D',
    shortLabel: 'DADGBE',
    midi: [38, 45, 50, 55, 59, 64],
    stringLabels: ['Re grave', 'La', 'Re', 'Sol', 'Si', 'Mi agudo'],
    description: 'Sexta cuerda en Re grave para bajos profundos y cálidos',
  },
  {
    id: 'dadgad',
    label: 'Arpa DADGAD',
    shortLabel: 'DADGAD',
    midi: [38, 45, 50, 55, 57, 62],
    stringLabels: ['Re grave', 'La', 'Re', 'Sol', 'La', 'Re agudo'],
    description: 'Afinación celta modal: cada rasgueo al aire suena a arpa',
  },
  {
    id: 'open-d',
    label: 'Open D',
    shortLabel: 'DADF♯AD',
    midi: [38, 45, 50, 54, 57, 62],
    stringLabels: ['Re grave', 'La', 'Re', 'Fa♯', 'La', 'Re agudo'],
    description: 'Acorde de Re mayor abierto resonante y luminoso al aire',
  },
];

export const GUITAR_TONE_PRESETS: Array<{
  id: GuitarTonePreset;
  label: string;
  defaultEcho: number;
  description: string;
}> = [
  {
    id: 'arpa-eco',
    label: 'Arpa & Eco',
    defaultEcho: 62,
    description: 'Cuerdas cálidas de nailon con brillo armónico de arpa y eco envolvente',
  },
  {
    id: 'nylon-clasico',
    label: 'Nylon Clásico',
    defaultEcho: 30,
    description: 'Guitarra española acústica cálida con reverberación natural de sala',
  },
  {
    id: 'santuario-etereo',
    label: 'Santuario Etéreo',
    defaultEcho: 86,
    description: 'Armónicos celestes de arpa con cola larga y eco de catedral',
  },
];

export interface GuitarPlayOptions {
  preset?: GuitarTonePreset;
  /** 0..100 user echo/reverb mix level */
  echoAmount?: number;
  /** Natural harp-like crystalline harmonic (flajeolet) mode */
  harmonic?: boolean;
  /** Extended harp sustain pedal */
  sustain?: boolean;
}

interface AcousticBus {
  input: GainNode;
  reverbGain: GainNode;
  echoGain: GainNode;
  echoFeedback: GainNode;
  lowpass: BiquadFilterNode;
  activeVoices: Set<GainNode>;
}

const busCache = new WeakMap<BaseAudioContext, AcousticBus>();

function createWarmReverbImpulse(context: BaseAudioContext, durationSec = 2.9): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const channels = Math.min(2, context.destination.channelCount || 1);
  const impulse = context.createBuffer(channels, length, rate);

  for (let ch = 0; ch < channels; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    let lp2 = 0;
    let seed = (ch + 1) * 133791;
    const nextRand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const bloom = Math.min(1, i / (rate * 0.022));
      const env = bloom * Math.pow(1 - t, 2.75);
      const coeff = 0.24 * (1 - t * 0.72) + 0.04;
      const white = nextRand();
      lp += coeff * (white - lp);
      lp2 += coeff * (lp - lp2);
      data[i] = lp2 * env * 1.45;
    }
  }
  return impulse;
}

function getAcousticBus(context: BaseAudioContext): AcousticBus {
  const existing = busCache.get(context);
  if (existing) return existing;

  const input = context.createGain();
  input.gain.value = 1;

  // Acoustic guitar & harp wooden body EQ (eliminates metallic harshness while preserving 285 Hz deep bass)
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 38;
  highpass.Q.value = 0.7;

  const bodyWarmth = context.createBiquadFilter();
  bodyWarmth.type = 'peaking';
  bodyWarmth.frequency.value = 122;
  bodyWarmth.Q.value = 1.25;
  bodyWarmth.gain.value = 3.4;

  const woodResonance = context.createBiquadFilter();
  woodResonance.type = 'peaking';
  woodResonance.frequency.value = 255;
  woodResonance.Q.value = 1.45;
  woodResonance.gain.value = 2.6;

  const harpPresence = context.createBiquadFilter();
  harpPresence.type = 'peaking';
  harpPresence.frequency.value = 1320;
  harpPresence.Q.value = 1.1;
  harpPresence.gain.value = 1.7;

  const antiMetallic = context.createBiquadFilter();
  antiMetallic.type = 'peaking';
  antiMetallic.frequency.value = 3150;
  antiMetallic.Q.value = 1.5;
  antiMetallic.gain.value = -4.2;

  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 4150;
  lowpass.Q.value = 0.65;

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.22;

  const dryGain = context.createGain();
  dryGain.gain.value = 0.84;

  const convolver = context.createConvolver();
  convolver.buffer = createWarmReverbImpulse(context, 2.9);
  const reverbGain = context.createGain();
  reverbGain.gain.value = 0.4;

  const delay = context.createDelay(1.0);
  delay.delayTime.value = 0.285;
  const echoFilter = context.createBiquadFilter();
  echoFilter.type = 'lowpass';
  echoFilter.frequency.value = 1750;
  echoFilter.Q.value = 0.6;
  const echoFeedback = context.createGain();
  echoFeedback.gain.value = 0.28;
  const echoGain = context.createGain();
  echoGain.gain.value = 0.22;

  input
    .connect(highpass)
    .connect(bodyWarmth)
    .connect(woodResonance)
    .connect(harpPresence)
    .connect(antiMetallic)
    .connect(lowpass);

  lowpass.connect(dryGain).connect(compressor);
  lowpass.connect(convolver).connect(reverbGain).connect(compressor);

  lowpass.connect(delay);
  delay.connect(echoFilter);
  echoFilter.connect(echoFeedback).connect(delay);
  echoFilter.connect(echoGain).connect(compressor);

  compressor.connect(context.destination);

  const bus: AcousticBus = {
    input,
    reverbGain,
    echoGain,
    echoFeedback,
    lowpass,
    activeVoices: new Set(),
  };
  busCache.set(context, bus);
  return bus;
}

/**
 * Updates live reverb/echo wetness smoothly on an active AudioContext (zero clicks).
 */
export function updateAcousticBusSettings(
  context: BaseAudioContext,
  preset: GuitarTonePreset,
  echoAmount?: number,
  atTime = context.currentTime
) {
  const bus = getAcousticBus(context);
  const presetMeta = GUITAR_TONE_PRESETS.find((p) => p.id === preset) ?? GUITAR_TONE_PRESETS[0];
  const wet = Math.max(0, Math.min(1, (echoAmount ?? presetMeta.defaultEcho) / 100));
  const cutoff =
    preset === 'nylon-clasico' ? 3800 : preset === 'santuario-etereo' ? 4650 : 4200;

  const reverb = 0.06 + wet * 0.62;
  const echo = wet * 0.38;
  const feedback = 0.1 + wet * 0.34;

  if (context instanceof AudioContext) {
    bus.reverbGain.gain.setTargetAtTime(reverb, atTime, 0.03);
    bus.echoGain.gain.setTargetAtTime(echo, atTime, 0.03);
    bus.echoFeedback.gain.setTargetAtTime(feedback, atTime, 0.03);
    bus.lowpass.frequency.setTargetAtTime(cutoff, atTime, 0.03);
  } else {
    bus.reverbGain.gain.setValueAtTime(reverb, atTime);
    bus.echoGain.gain.setValueAtTime(echo, atTime);
    bus.echoFeedback.gain.setValueAtTime(feedback, atTime);
    bus.lowpass.frequency.setValueAtTime(cutoff, atTime);
  }
}

/**
 * Gently palm-mutes all currently ringing notes in ~90ms like damping a harp or classical guitar.
 */
export function dampGuitarStrings(context: BaseAudioContext | null) {
  if (!context) return;
  const bus = busCache.get(context);
  if (!bus) return;
  const now = context.currentTime;
  for (const voiceGain of bus.activeVoices) {
    try {
      voiceGain.gain.cancelScheduledValues(now);
      voiceGain.gain.setTargetAtTime(0.0001, now, 0.032);
    } catch {
      // Voice already completed
    }
  }
  bus.activeVoices.clear();
}

/**
 * Synthesizes a warm, realistic nylon-harp acoustic string note with exact concert pitch,
 * wooden body formants, gentle harmonic overtone bloom, optional natural harmonics (flajeolet),
 * and lush hall reverb + echo. Works in both real-time AudioContext and OfflineAudioContext.
 */
export function playAcousticGuitarNote(
  context: BaseAudioContext,
  frequency: number,
  attack: number,
  start = context.currentTime,
  options: GuitarTonePreset | GuitarPlayOptions = 'arpa-eco'
) {
  const opts: GuitarPlayOptions =
    typeof options === 'string' ? { preset: options } : options;
  const preset = opts.preset ?? 'arpa-eco';
  const harmonic = Boolean(opts.harmonic);
  const sustain = opts.sustain ?? true;

  // Natural 12th-fret harmonic rings one octave higher with pure bell-like singing tone
  const effectiveFreq = harmonic ? frequency * 2 : frequency;
  const safeFreq = Math.max(32, Math.min(4800, effectiveFreq));
  const rate = context.sampleRate;

  const baseDuration =
    preset === 'santuario-etereo' ? 4.0 : preset === 'nylon-clasico' ? 3.0 : 3.5;
  const duration = sustain ? baseDuration : baseDuration * 0.62;
  const totalSamples = Math.floor(rate * duration);

  const dampBlend = harmonic ? 0.36 : preset === 'nylon-clasico' ? 0.50 : 0.46;
  const exactPeriod = rate / safeFreq - dampBlend;
  const delay = Math.max(2, Math.floor(exactPeriod));
  const fraction = exactPeriod - delay;

  const buffer = context.createBuffer(1, totalSamples, rate);
  const samples = buffer.getChannelData(0);

  // 1. Warm finger-plucked excitation (smoothed pink-ish noise + soundhole comb + warm sine fundamental)
  const initLen = delay + 3;
  const exc = new Float32Array(initLen);
  for (let i = 0; i < initLen; i++) {
    exc[i] = Math.random() * 2 - 1;
  }
  const smoothPasses = harmonic ? 5 : 3;
  for (let pass = 0; pass < smoothPasses; pass++) {
    let prev = exc[initLen - 1];
    for (let i = 0; i < initLen; i++) {
      const next = exc[(i + 1) % initLen];
      const cur = exc[i];
      exc[i] = 0.25 * prev + 0.5 * cur + 0.25 * next;
      prev = cur;
    }
  }
  const pluckOffset = Math.max(2, Math.round(delay * (harmonic ? 0.5 : 0.24)));
  const combed = new Float32Array(initLen);
  for (let i = 0; i < initLen; i++) {
    const ref = i >= pluckOffset ? exc[i - pluckOffset] : 0;
    combed[i] = harmonic ? exc[i] + 0.45 * ref : exc[i] - 0.52 * ref;
  }
  const harmonicWeight = harmonic ? 0.84 : preset === 'nylon-clasico' ? 0.42 : 0.56;
  let mean = 0;
  for (let i = 0; i < initLen; i++) {
    const phase = (2 * Math.PI * i) / (rate / safeFreq);
    const tone = harmonic
      ? Math.sin(phase) * 0.9 + Math.sin(phase * 2) * 0.1
      : Math.sin(phase) * 0.78 + Math.sin(phase * 2) * 0.19 + Math.sin(phase * 3) * 0.04;
    combed[i] = combed[i] * (1 - harmonicWeight) * 1.65 + tone * harmonicWeight;
    mean += combed[i];
  }
  mean /= initLen;
  let peak = 0.0001;
  for (let i = 0; i < initLen; i++) {
    combed[i] -= mean;
    const a = Math.abs(combed[i]);
    if (a > peak) peak = a;
  }
  const ampScale = (0.48 + Math.min(1, attack) * 0.34) / peak;
  for (let i = 0; i < initLen; i++) {
    samples[i] = combed[i] * ampScale;
  }

  // 2. Frequency-calibrated Karplus-Strong loop with warm 2-point lowpass damping
  const baseDecay =
    preset === 'santuario-etereo' ? 0.998 : preset === 'nylon-clasico' ? 0.9958 : 0.9972;
  const sustainBoost = sustain ? 0.0004 : -0.0022;
  const freqFactor = Math.min(1, Math.max(0, (safeFreq - 82) / 650));
  const decay = Math.min(0.9988, baseDecay + sustainBoost - freqFactor * 0.0014);

  for (let i = initLen; i < totalSamples; i++) {
    const s0 = samples[i - delay];
    const s1 = samples[i - delay - 1];
    const s2 = samples[i - delay - 2];
    const interpA = s0 * (1 - fraction) + s1 * fraction;
    const interpB = s1 * (1 - fraction) + s2 * fraction;
    samples[i] = (interpA * (1 - dampBlend) + interpB * dampBlend) * decay;
  }

  // 3. Route through shared warm acoustic body + hall reverb + echo bus
  const bus = getAcousticBus(context);
  updateAcousticBusSettings(context, preset, opts.echoAmount, start);

  const voice = context.createBufferSource();
  voice.buffer = buffer;

  const voiceGain = context.createGain();
  const level = (harmonic ? 0.24 : 0.28) + Math.min(1, attack) * 0.24;
  const onsetSec = harmonic ? 0.016 : 0.009;
  voiceGain.gain.setValueAtTime(0.0001, start);
  voiceGain.gain.linearRampToValueAtTime(level, start + onsetSec);
  voiceGain.gain.exponentialRampToValueAtTime(level * 0.44, start + duration * 0.45);
  voiceGain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  voice.connect(voiceGain).connect(bus.input);
  if (context instanceof AudioContext) {
    bus.activeVoices.add(voiceGain);
    voice.onended = () => bus.activeVoices.delete(voiceGain);
  }
  voice.start(start);
  voice.stop(start + duration + 0.04);

  // 4. Sympathetic crystalline harp octave shimmer (soft bloom 1 octave above)
  const shimmerLevel = harmonic
    ? 0.11
    : preset === 'santuario-etereo'
      ? 0.095
      : preset === 'arpa-eco'
        ? 0.062
        : 0.025;
  if (safeFreq * 2 < rate * 0.42) {
    const shimmerOsc = context.createOscillator();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.setValueAtTime(safeFreq * 2, start);

    const shimmerGain = context.createGain();
    const shimmerDur = duration * 0.64;
    shimmerGain.gain.setValueAtTime(0.0001, start);
    shimmerGain.gain.linearRampToValueAtTime(level * shimmerLevel, start + 0.042);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + shimmerDur);

    shimmerOsc.connect(shimmerGain).connect(bus.input);
    if (context instanceof AudioContext) {
      bus.activeVoices.add(shimmerGain);
      shimmerOsc.onended = () => bus.activeVoices.delete(shimmerGain);
    }
    shimmerOsc.start(start);
    shimmerOsc.stop(start + shimmerDur + 0.03);
  }
}

/**
 * Expands a triad/chord into a rich harp-guitar arpeggio or strum schedule
 * returning an array of `{ note, delaySec, attack }` entries.
 */
export function buildChordPattern(
  pitches: number[],
  style: ChordPlayStyle
): Array<{ note: number; delaySec: number; attack: number }> {
  if (pitches.length <= 1) {
    return pitches.map((note) => ({ note, delaySec: 0, attack: 0.28 }));
  }
  const sorted = [...pitches].sort((a, b) => a - b);
  if (style === 'rasgueo') {
    const voicing = [...sorted, sorted[0] + 12];
    return voicing.map((note, idx) => ({
      note,
      delaySec: idx * 0.034,
      attack: 0.24 + idx * 0.02,
    }));
  }
  if (style === 'balada') {
    // Classic romantic Spanish ballad pattern (p - i - m - a - m - i)
    const [b, m1, m2] = [sorted[0], sorted[1] ?? sorted[0] + 4, sorted[2] ?? sorted[0] + 7];
    const seq = [b, m1, m2, b + 12, m2, m1];
    return seq.map((note, idx) => ({
      note,
      delaySec: idx * 0.145,
      attack: idx === 0 || idx === 3 ? 0.28 : 0.19,
    }));
  }
  // 'arpa': Celestial ascending harp glissando across 2 octaves
  const [r, third, fifth] = [sorted[0], sorted[1] ?? sorted[0] + 4, sorted[2] ?? sorted[0] + 7];
  const harpSeq = [r, fifth, r + 12, third + 12, fifth + 12, r + 24];
  return harpSeq.map((note, idx) => ({
    note,
    delaySec: idx * 0.088,
    attack: 0.21 + (idx === 0 || idx === 5 ? 0.08 : 0),
  }));
}
