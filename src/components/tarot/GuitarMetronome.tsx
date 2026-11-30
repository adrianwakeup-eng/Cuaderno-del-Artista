import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

type Meter = {
  label: string;
  beats: number;
  groupStarts: number[];
};

const meters: Meter[] = [
  { label: '2/4', beats: 2, groupStarts: [0] },
  { label: '3/4', beats: 3, groupStarts: [0] },
  { label: '4/4', beats: 4, groupStarts: [0] },
  { label: '5/4 · 3+2', beats: 5, groupStarts: [0, 3] },
  { label: '6/8', beats: 6, groupStarts: [0, 3] },
  { label: '7/8 · 2+2+3', beats: 7, groupStarts: [0, 2, 4] },
  { label: '9/8', beats: 9, groupStarts: [0, 3, 6] },
  { label: '12/8', beats: 12, groupStarts: [0, 3, 6, 9] },
];

const subdivisions = [
  { value: 1, label: 'Negras · 1 2 3' },
  { value: 2, label: 'Corcheas · 1 y 2 y' },
  { value: 3, label: 'Tresillos · 1 la li' },
  { value: 4, label: 'Semicorcheas · 1 e y a' },
];

const spokenNumbers = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];

const shell: CSSProperties = {
  marginTop: 10,
  padding: '10px 12px',
  border: '1px solid rgba(190, 153, 82, .65)',
  borderRadius: 12,
  background: 'linear-gradient(135deg, rgba(27, 49, 36, .94), rgba(55, 35, 23, .92))',
  color: '#f4e5bd',
  boxShadow: '0 4px 14px rgba(0,0,0,.22)',
};
const labelStyle: CSSProperties = { display: 'grid', gap: 4, fontSize: 12, color: '#e8d5a5' };
const controlStyle: CSSProperties = {
  minHeight: 34,
  padding: '5px 8px',
  borderRadius: 8,
  border: '1px solid rgba(204, 169, 99, .65)',
  background: '#f4e8c9',
  color: '#392918',
  font: 'inherit',
};
const buttonStyle: CSSProperties = {
  ...controlStyle,
  cursor: 'pointer',
  background: 'linear-gradient(#f4dfaa, #d4b46d)',
  fontWeight: 700,
};

function getSpeechPhrase(meter: Meter, subdivision: number) {
  const parts: string[] = [];
  for (let beat = 0; beat < meter.beats; beat += 1) {
    const number = spokenNumbers[beat] ?? String(beat + 1);
    if (subdivision === 1) parts.push(number);
    if (subdivision === 2) parts.push(number, 'y');
    if (subdivision === 3) parts.push(number, 'la', 'li');
    if (subdivision === 4) parts.push(number, 'e', 'y', 'a');
  }
  return parts.join(', ');
}

export function GuitarMetronome({ tempo, onTempoChange }: { tempo: number; onTempoChange: (value: number) => void }) {
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [meterIndex, setMeterIndex] = useState(2);
  const [subdivision, setSubdivision] = useState(1);
  const [speak, setSpeak] = useState(true);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const context = useRef<AudioContext | null>(null);
  const timer = useRef<number | null>(null);
  const nextTime = useRef(0);
  const step = useRef(0);
  const meter = meters[meterIndex];

  useEffect(() => {
    const chooseVoice = () => {
      const voices = window.speechSynthesis?.getVoices() ?? [];
      setVoice(voices.find((item) => item.lang.toLowerCase().startsWith('es')) ?? null);
    };
    chooseVoice();
    window.speechSynthesis?.addEventListener('voiceschanged', chooseVoice);
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', chooseVoice);
  }, []);

  useEffect(() => {
    if (!running) return;
    let audio = context.current;
    if (!audio) {
      audio = new AudioContext();
      context.current = audio;
    }
    const activeMeter = meters[meterIndex];
    const subdivisionCount = subdivision;
    const beatDuration = 60 / Math.max(30, Math.min(240, tempo));
    const tickDuration = beatDuration / subdivisionCount;
    step.current = 0;
    nextTime.current = audio.currentTime + 0.06;

    const scheduleClick = (time: number, accent: boolean, isSubdivision: boolean) => {
      const oscillator = audio!.createOscillator();
      const gain = audio!.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(accent ? 1320 : isSubdivision ? 700 : 920, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.23 : isSubdivision ? 0.055 : 0.13, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + (isSubdivision ? 0.035 : 0.065));
      oscillator.connect(gain);
      gain.connect(audio!.destination);
      oscillator.start(time);
      oscillator.stop(time + 0.075);
    };

    timer.current = window.setInterval(() => {
      while (nextTime.current < audio!.currentTime + 0.12) {
        const currentStep = step.current;
        const beat = Math.floor(currentStep / subdivisionCount);
        const part = currentStep % subdivisionCount;
        const accent = part === 0 && activeMeter.groupStarts.includes(beat);
        scheduleClick(nextTime.current, accent, part !== 0);
        if (part === 0) {
          setActiveBeat(beat);
          if (beat === 0 && speak && window.speechSynthesis) {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(getSpeechPhrase(activeMeter, subdivisionCount));
            utterance.lang = voice?.lang ?? 'es-ES';
            if (voice) utterance.voice = voice;
            utterance.rate = Math.min(2.6, Math.max(0.9, tempo / 88));
            utterance.volume = 0.85;
            window.speechSynthesis.speak(utterance);
          }
        }
        step.current = (currentStep + 1) % (activeMeter.beats * subdivisionCount);
        nextTime.current += tickDuration;
      }
    }, 25);

    return () => {
      if (timer.current !== null) window.clearInterval(timer.current);
      timer.current = null;
      window.speechSynthesis?.cancel();
      setActiveBeat(-1);
    };
  }, [running, tempo, meterIndex, subdivision, speak, voice]);

  useEffect(() => () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    window.speechSynthesis?.cancel();
    void context.current?.close();
  }, []);

  async function toggle() {
    if (running) {
      setRunning(false);
      return;
    }
    try {
      if (!context.current) context.current = new AudioContext();
      await context.current.resume();
      setRunning(true);
    } catch {
      setRunning(false);
    }
  }

  return (
    <details className="tarot-guitar-metronome" style={shell} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary style={{ cursor: 'pointer', fontWeight: 700, letterSpacing: '.02em', minHeight: 24 }}>
        Metrónomo {running ? '· En marcha' : '· Pulso y conteo'}
      </summary>
      <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
          <label style={labelStyle}>Compás
            <select style={controlStyle} value={meterIndex} onChange={(event) => setMeterIndex(Number(event.target.value))}>
              {meters.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}
            </select>
          </label>
          <label style={labelStyle}>Subdivisión
            <select style={controlStyle} value={subdivision} onChange={(event) => setSubdivision(Number(event.target.value))}>
              {subdivisions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label style={labelStyle}>Velocidad · BPM
            <input style={{ ...controlStyle, width: 76 }} type="number" min="30" max="240" value={tempo}
              onChange={(event) => onTempoChange(Number(event.target.value))}
              onBlur={() => onTempoChange(Math.max(30, Math.min(240, Number.isFinite(tempo) ? tempo : 100)))} />
          </label>
          <button type="button" style={buttonStyle} onClick={() => void toggle()}>{running ? 'Detener' : 'Iniciar'}</button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 34, fontSize: 13 }}>
            <input type="checkbox" checked={speak} onChange={(event) => setSpeak(event.target.checked)} />
            Conteo hablado
          </label>
        </div>
        <label style={{ ...labelStyle, gridTemplateColumns: 'auto 1fr auto', alignItems: 'center', maxWidth: 440 }}>
          <span>30</span>
          <input type="range" min="30" max="240" value={tempo} onChange={(event) => onTempoChange(Number(event.target.value))}
            aria-label="Velocidad del metrónomo en pulsos por minuto" />
          <span>240 BPM</span>
        </label>
        <div aria-live="polite" aria-label="Conteo del compás" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {Array.from({ length: meter.beats }, (_, beat) => (
            <span key={beat} style={{
              minWidth: 28, padding: '4px 7px', textAlign: 'center', borderRadius: 999,
              color: activeBeat === beat ? '#24180d' : '#eddbb1',
              background: activeBeat === beat ? '#f2d58e' : 'rgba(255,255,255,.08)',
              border: '1px solid rgba(216,183,111,.45)',
              boxShadow: activeBeat === beat ? '0 0 12px rgba(247,207,112,.75)' : 'none',
            }}>{beat + 1}</span>
          ))}
        </div>
        <small style={{ color: '#ddc99c', lineHeight: 1.4 }}>
          {meter.label === '7/8 · 2+2+3' ? 'Acentos agrupados 2 + 2 + 3.' :
            meter.label.endsWith('/8') ? 'Los acentos principales siguen los grupos del compás.' :
              'El primer pulso de cada compás se marca con un acento.'}
          {speak && !voice ? ' La voz usa el sintetizador del sistema en español si está instalado.' : ''}
        </small>
      </div>
    </details>
  );
}
