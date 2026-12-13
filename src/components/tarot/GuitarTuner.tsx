import { useEffect, useRef, useState } from 'react';

const names = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
const defaultStrings = [40, 45, 50, 55, 59, 64] as const;
export const TUNER_FREQUENCIES = [7, 38, 123, 285, 432, 444, 528, 639, 741, 852, 888, 963] as const;

/** Resolves ultra-low harmonic reference frequencies (7 Hz, 38 Hz, 123 Hz) to their exact
 *  audible concert-register octave (7×2⁶ = 448 Hz, 38×2³ = 304 Hz, 123×2² = 492 Hz) so every
 *  string and fret plays clearly in pure octave resonance instead of clamping sub-audibly. */
export function resolveEffectiveConcertHz(hz: number): number {
  let ref = Math.max(1, hz);
  while (ref < 240) ref *= 2;
  return ref;
}
const hzFormatter = new Intl.NumberFormat('es', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatGuitarFrequency(frequency: number) {
  return `${hzFormatter.format(frequency)} Hz`;
}

function detectPitch(samples: Float32Array, rate: number, differences: Float32Array) {
  const stride = 4;
  const sampleRate = rate / stride;
  const maxLag = Math.ceil(sampleRate / 65);
  const minLag = Math.floor(sampleRate / 1800);
  const length = Math.floor(samples.length / stride) - maxLag;
  if (length < 1) return null;
  let energy = 0;
  for (let i = 0; i < length; i++) energy += samples[i * stride] ** 2;
  if (energy / length < .00002) return null;

  let total = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += (samples[i * stride] - samples[(i + lag) * stride]) ** 2;
    total += sum;
    differences[lag] = total ? sum * lag / total : 1;
    if (lag > minLag + 1 && differences[lag - 1] < .16 && differences[lag] >= differences[lag - 1]) {
      const left = differences[lag - 2];
      const middle = differences[lag - 1];
      const right = differences[lag];
      const curvature = left - 2 * middle + right;
      return sampleRate / (lag - 1 + (curvature ? .5 * (left - right) / curvature : 0));
    }
  }
  return null;
}

export function GuitarTuner({ hz, onChange, lastPluck, onString, openStrings = defaultStrings }: {
  hz: number;
  onChange: (hz: number) => void;
  lastPluck: { note: number; frequency: number; attack: number } | null;
  onString: (index: number) => void;
  openStrings?: readonly number[];
}) {
  const [listening, setListening] = useState(false);
  const [frequency, setFrequency] = useState<number | null>(null);
  const [error, setError] = useState('');
  const needle = useRef<SVGPathElement>(null);

  useEffect(() => {
    if (listening || !lastPluck || !needle.current) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const swing = reducedMotion ? 9 : 23 + 18 * Math.max(0, Math.min(1, lastPluck.attack));
    const animation = needle.current.animate([
      { transform: 'rotate(0deg)' },
      { transform: `rotate(${swing}deg)`, offset: .24 },
      { transform: `rotate(${reducedMotion ? 0 : -swing * .22}deg)`, offset: .58 },
      { transform: 'rotate(0deg)' },
    ], { duration: reducedMotion ? 240 : 620, easing: 'ease-out' });
    return () => animation.cancel();
  }, [lastPluck, listening]);
  useEffect(() => {
    if (!listening) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let timer: number | undefined;
    async function listen() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Micrófono no disponible');
        stream = await navigator.mediaDevices.getUserMedia({ audio: {
          echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        } });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        context = new AudioContext();
        await context.resume();
        if (stopped) return;
        const analyser = context.createAnalyser();
        analyser.fftSize = 4096;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        const rate = context.sampleRate;
        const differences = new Float32Array(Math.ceil(rate / 4 / 65) + 1);
        timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(samples);
          setFrequency(detectPitch(samples, rate, differences));
        }, 85);
      } catch {
        if (!stopped) {
          setError('Micrófono no disponible');
          setListening(false);
        }
      }
    }
    void listen();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close().catch(() => {});
    };
  }, [listening]);

  const displayedFrequency = listening ? frequency : lastPluck?.frequency ?? null;
  const effectiveHz = resolveEffectiveConcertHz(hz);
  const exact = listening && frequency ? 69 + 12 * Math.log2(frequency / effectiveHz) : null;
  const note = listening ? exact === null ? null : Math.round(exact) : lastPluck?.note ?? null;
  const cents = exact === null || note === null ? 0 : Math.round((exact - note) * 100);
  const label = note === null ? '—' : names[((note % 12) + 12) % 12];
  return (
    <div className="tarot-guitar-tuner tarot-needle-tuner" role="group" aria-label="Afinador de guitarra">
      <div className="tarot-tuner-dial">
        <svg viewBox="0 0 180 78" aria-hidden="true">
          {Array.from({ length: 41 }, (_, index) => {
            const angle = -66 + index * 3.3;
            const major = index % 10 === 0;
            return <g key={index} transform={`rotate(${angle} 90 88)`}>
              <path d={major ? 'M90 25V33' : 'M90 25V29'} stroke="#443626" strokeWidth={major ? 1.5 : .75} />
              {major && <text x="90" y="20" textAnchor="middle" fill="#3b2b1b" fontSize="8">{(index - 20) * 2.5}</text>}
            </g>;
          })}
          <path ref={needle} className="tarot-tuner-needle" d="M88.5 78L90 34L91.5 78Z" fill="#602f2a"
            style={{ transform: `rotate(${Math.max(-50, Math.min(50, cents)) * 1.32}deg)` }} />
        </svg>
        <output aria-label={listening ? 'Nota y frecuencia detectadas' : 'Nota y frecuencia de la guitarra'} aria-live="off">
          {label}{note !== null && <sub>{Math.floor(note / 12) - 1}</sub>}
          {displayedFrequency !== null && (
            <span className="tarot-tuner-frequency">{formatGuitarFrequency(displayedFrequency)}</span>
          )}
        </output>
      </div>
      <div className="tarot-tuner-options" role="group" aria-label="Frecuencia de referencia">
        {TUNER_FREQUENCIES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={hz === value}
            title={
              value < 240
                ? `${value} Hz (resonancia armónica de octava: La₄ = ${resolveEffectiveConcertHz(value)} Hz)`
                : `Afinar a ${value} Hz`
            }
            onClick={() => onChange(value)}
          >
            {value} Hz
          </button>
        ))}
      </div>
      <div className="tarot-tuner-strings" role="group" aria-label="Cuerdas al aire del afinador">
        {openStrings.map((pitch, index) => (
          <button key={`${index}-${pitch}`} type="button" aria-label={`Tocar referencia ${names[pitch % 12]} ${Math.floor(pitch / 12) - 1}`}
            data-current={note === pitch} onClick={() => onString(index)}>
            {names[pitch % 12]}<sub>{Math.floor(pitch / 12) - 1}</sub>
          </button>
        ))}
      </div>
      <button className="tarot-tuner-mic" type="button" aria-pressed={listening}
        onClick={() => { setError(''); setFrequency(null); setListening(!listening); }}>
        {listening ? 'Detener micrófono' : 'Usar micrófono'}
      </button>
      {error && <small role="status">{error}</small>}
    </div>
  );
}
