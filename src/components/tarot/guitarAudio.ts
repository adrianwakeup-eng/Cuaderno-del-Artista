export type GuitarTonePreset = 'arpa-eco' | 'nylon-clasico' | 'santuario-etereo';

export const GUITAR_TONE_PRESETS: Array<{
  id: GuitarTonePreset;
  label: string;
  description: string;
}> = [
  {
    id: 'arpa-eco',
    label: 'Arpa & Eco',
    description: 'Cuerdas cálidas de nailon con brillo armónico de arpa y eco envolvente',
  },
  {
    id: 'nylon-clasico',
    label: 'Nylon Clásico',
    description: 'Guitarra española acústica cálida con reverberación natural de sala',
  },
  {
    id: 'santuario-etereo',
    label: 'Santuario Etéreo',
    description: 'Armónicos celestes de arpa con cola larga y eco de catedral',
  },
];

interface AcousticBus {
  input: GainNode;
  reverbGain: GainNode;
  echoGain: GainNode;
  echoFeedback: GainNode;
  lowpass: BiquadFilterNode;
}

const busCache = new WeakMap<BaseAudioContext, AcousticBus>();

function createWarmReverbImpulse(context: BaseAudioContext, durationSec = 2.7): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const channels = Math.min(2, context.destination.channelCount || 1);
  const impulse = context.createBuffer(channels, length, rate);

  for (let ch = 0; ch < channels; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    let lp2 = 0;
    // Deterministic warm seeded PRNG so stereo L/R decorrelate naturally without harsh bursts
    let seed = (ch + 1) * 133791;
    const nextRand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Soft pre-bloom (~22ms) + smooth exponential warm decay
      const bloom = Math.min(1, i / (rate * 0.022));
      const env = bloom * Math.pow(1 - t, 2.85);
      // Progressive high-frequency darkening over time like a real wooden hall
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

  // Acoustic guitar & harp wooden body EQ (eliminates metallic harshness)
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 64;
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
  lowpass.frequency.value = 4100;
  lowpass.Q.value = 0.65;

  // Soft output compressor so 6-string strums and arpeggios stay silky and clip-free
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.22;

  const dryGain = context.createGain();
  dryGain.gain.value = 0.84;

  // Warm Hall Convolution Reverb
  const convolver = context.createConvolver();
  convolver.buffer = createWarmReverbImpulse(context, 2.75);
  const reverbGain = context.createGain();
  reverbGain.gain.value = 0.38;

  // Warm Tape/Sanctuary Musical Echo (285ms low-passed delay tap)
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

  // Wire body EQ chain
  input
    .connect(highpass)
    .connect(bodyWarmth)
    .connect(woodResonance)
    .connect(harpPresence)
    .connect(antiMetallic)
    .connect(lowpass);

  // Dry signal
  lowpass.connect(dryGain).connect(compressor);

  // Reverb send
  lowpass.connect(convolver).connect(reverbGain).connect(compressor);

  // Echo send + damped feedback loop
  lowpass.connect(delay);
  delay.connect(echoFilter);
  echoFilter.connect(echoFeedback).connect(delay);
  echoFilter.connect(echoGain).connect(compressor);

  compressor.connect(context.destination);

  const bus: AcousticBus = { input, reverbGain, echoGain, echoFeedback, lowpass };
  busCache.set(context, bus);
  return bus;
}

function applyPresetToBus(bus: AcousticBus, preset: GuitarTonePreset, atTime: number) {
  const settings =
    preset === 'nylon-clasico'
      ? { reverb: 0.24, echo: 0.08, feedback: 0.16, cutoff: 3800 }
      : preset === 'santuario-etereo'
        ? { reverb: 0.56, echo: 0.34, feedback: 0.38, cutoff: 4600 }
        : { reverb: 0.40, echo: 0.22, feedback: 0.28, cutoff: 4200 };

  bus.reverbGain.gain.setValueAtTime(settings.reverb, atTime);
  bus.echoGain.gain.setValueAtTime(settings.echo, atTime);
  bus.echoFeedback.gain.setValueAtTime(settings.feedback, atTime);
  bus.lowpass.frequency.setValueAtTime(settings.cutoff, atTime);
}

/**
 * Synthesizes a warm, realistic nylon-harp acoustic string note with exact concert pitch,
 * wooden body formants, gentle harmonic overtone bloom, and lush hall reverb + echo.
 * Works identically in real-time AudioContext and OfflineAudioContext (MP3 export).
 */
export function playAcousticGuitarNote(
  context: BaseAudioContext,
  frequency: number,
  attack: number,
  start = context.currentTime,
  preset: GuitarTonePreset = 'arpa-eco'
) {
  const safeFreq = Math.max(55, Math.min(2200, frequency));
  const rate = context.sampleRate;
  const duration = preset === 'santuario-etereo' ? 3.8 : preset === 'nylon-clasico' ? 3.0 : 3.4;
  const totalSamples = Math.floor(rate * duration);

  // Compensate for the ~0.48-sample group delay of the 2-point warm lowpass damper
  const dampBlend = preset === 'nylon-clasico' ? 0.50 : 0.46;
  const exactPeriod = rate / safeFreq - dampBlend;
  const delay = Math.max(2, Math.floor(exactPeriod));
  const fraction = exactPeriod - delay;

  const buffer = context.createBuffer(1, totalSamples, rate);
  const samples = buffer.getChannelData(0);

  // 1. Build warm finger-plucked excitation (smoothed pink-ish noise + soundhole comb + warm sine fundamental)
  const initLen = delay + 3;
  const exc = new Float32Array(initLen);
  for (let i = 0; i < initLen; i++) {
    exc[i] = Math.random() * 2 - 1;
  }
  // 3-pass smoothing removes metallic high-frequency fizz from the initial pluck
  for (let pass = 0; pass < 3; pass++) {
    let prev = exc[initLen - 1];
    for (let i = 0; i < initLen; i++) {
      const next = exc[(i + 1) % initLen];
      const cur = exc[i];
      exc[i] = 0.25 * prev + 0.5 * cur + 0.25 * next;
      prev = cur;
    }
  }
  // Pluck-position comb filter (~1/4 string length, warm classical soundhole character)
  const pluckOffset = Math.max(2, Math.round(delay * 0.24));
  const combed = new Float32Array(initLen);
  for (let i = 0; i < initLen; i++) {
    const ref = i >= pluckOffset ? exc[i - pluckOffset] : 0;
    combed[i] = exc[i] - 0.52 * ref;
  }
  // Blend warm harp/nylon fundamental & sweet 2nd harmonic into the pluck
  const harmonicWeight = preset === 'nylon-clasico' ? 0.42 : 0.56;
  let mean = 0;
  for (let i = 0; i < initLen; i++) {
    const phase = (2 * Math.PI * i) / (rate / safeFreq);
    const tone = Math.sin(phase) * 0.78 + Math.sin(phase * 2) * 0.19 + Math.sin(phase * 3) * 0.04;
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
  //    Higher notes naturally have slightly lower per-cycle loss so they sustain like a harp.
  const baseDecay =
    preset === 'santuario-etereo' ? 0.9978 : preset === 'nylon-clasico' ? 0.9958 : 0.9971;
  const freqFactor = Math.min(1, Math.max(0, (safeFreq - 82) / 600));
  const decay = baseDecay - freqFactor * 0.0016;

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
  applyPresetToBus(bus, preset, start);

  const voice = context.createBufferSource();
  voice.buffer = buffer;

  const voiceGain = context.createGain();
  const level = 0.28 + Math.min(1, attack) * 0.24;
  // Soft 9ms finger-pad bloom eliminates harsh digital click at note onset
  voiceGain.gain.setValueAtTime(0.0001, start);
  voiceGain.gain.linearRampToValueAtTime(level, start + 0.009);
  voiceGain.gain.exponentialRampToValueAtTime(level * 0.42, start + duration * 0.45);
  voiceGain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  voice.connect(voiceGain).connect(bus.input);
  voice.start(start);
  voice.stop(start + duration + 0.04);

  // 4. Sympathetic crystalline harp octave shimmer (soft bloom 1 octave above)
  const shimmerLevel =
    preset === 'santuario-etereo' ? 0.095 : preset === 'arpa-eco' ? 0.062 : 0.025;
  if (safeFreq * 2 < rate * 0.42) {
    const shimmerOsc = context.createOscillator();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.setValueAtTime(safeFreq * 2, start);

    const shimmerGain = context.createGain();
    const shimmerDur = duration * 0.62;
    shimmerGain.gain.setValueAtTime(0.0001, start);
    shimmerGain.gain.linearRampToValueAtTime(level * shimmerLevel, start + 0.042);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + shimmerDur);

    shimmerOsc.connect(shimmerGain).connect(bus.input);
    shimmerOsc.start(start);
    shimmerOsc.stop(start + shimmerDur + 0.03);
  }
}
