import { scoreMp3 } from './scoreFiles';
import { GuitarScore } from './GuitarScore';
import { formatGuitarFrequency, GuitarTuner } from './GuitarTuner';
import { GuitarMetronome } from './GuitarMetronome';
import { CircleOfFifths } from './CircleOfFifths';
import {
  buildChordPattern,
  dampGuitarStrings,
  GUITAR_TONE_PRESETS,
  GUITAR_TUNINGS,
  playAcousticGuitarNote,
  updateAcousticBusSettings,
  type ChordPlayStyle,
  type GuitarPlayOptions,
  type GuitarTonePreset,
  type GuitarTuningId,
} from './guitarAudio';
import { Lock, Unlock } from 'lucide-react';
import headstock from './clavijero-atrapasuenos.webp';
import { useEffect, useId, useRef, useState } from 'react';
import guitarReference from './guitarra-verde-referencia.webp';

const notes = ['Mi grave', 'La', 'Re', 'Sol', 'Si', 'Mi agudo'];
const midi = [40, 45, 50, 55, 59, 64];
const pitchNames = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
const pitchColors = [
  '#ff8acb', '#ff8acb', '#c396ff', '#c396ff', '#71bdff', '#80dd92',
  '#80dd92', '#ffe269', '#ffe269', '#ffad65', '#ffad65', '#ff7474',
];

function noteColor(note: number) {
  return note === midi[0] ? '#3977d7' : pitchColors[note % 12];
}
type Contact = { x: number; y: number; time: number; string: number; fret: number };
type Finger = { contact: Contact; fretting: boolean };

const bridgeX = 139;
const neckJoinX = 390;
const nutX = 890;
const bridgeY = (index: number) => 137 + index * 14.65;
const nutY = (index: number) => 161 + index * 7;

function stringPath(index: number, displacement = 0, fret = 0) {
  const endX = fret ? frets[fret - 1].x : nutX;
  const start = bridgeY(index);
  const end = stringPosition(index, endX);
  return `M${bridgeX} ${start} Q${(bridgeX + endX) / 2} ${(start + end) / 2 + displacement} ${endX} ${end}`;
}

function stringPosition(index: number, x: number) {
  const progress = Math.max(0, Math.min(1, (x - neckJoinX) / (nutX - neckJoinX)));
  return bridgeY(index) + (nutY(index) - bridgeY(index)) * progress;
}

const frets = Array.from({ length: 19 }, (_, index) => {
  const number = index + 1;
  const x = bridgeX + (nutX - bridgeX) * 2 ** (-number / 12);
  return { number, distance: (nutX - x) / (nutX - neckJoinX), x };
});

export function playGuitarNote(
  context: BaseAudioContext,
  frequency: number,
  attack: number,
  start = context.currentTime,
  options: GuitarTonePreset | GuitarPlayOptions = 'arpa-eco'
) {
  playAcousticGuitarNote(context, frequency, attack, start, options);
}

export function TarotGuitar({ onClose }: { onClose: () => void }) {
  const [scoreOpen, setScoreOpen] = useState(false);
  const [tonePreset, setTonePreset] = useState<GuitarTonePreset>('arpa-eco');
  const [tuningId, setTuningId] = useState<GuitarTuningId>('standard');
  const [echoAmount, setEchoAmount] = useState<number>(62);
  const [harmonicMode, setHarmonicMode] = useState(false);
  const [sustainPedal, setSustainPedal] = useState(true);
  const [chordStyle, setChordStyle] = useState<ChordPlayStyle>('arpa');
  const activeTuning = GUITAR_TUNINGS.find((t) => t.id === tuningId) ?? GUITAR_TUNINGS[0];
  const activeMidi = activeTuning.midi;
  const activeStringLabels = activeTuning.stringLabels;
  const [lastTouch, setLastTouch] = useState<{ string: number; fret: number } | null>(null);
  const [lastPluck, setLastPluck] = useState<{ note: number; frequency: number; attack: number } | null>(null);
  const [hz, setHz] = useState(432);
  const [tempo, setTempo] = useState(100);
  const matte = useId();
  const face = useId();
  const [touchRange, setTouchRange] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [guitarLocked, setGuitarLocked] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number; startX: number; startY: number } | null>(null);
  const grain = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const [flashes, setFlashes] = useState<{ note: number; frequency: number; x: number; y: number; id: number }[]>([]);
  const nextFlash = useRef(0);
  const audioRef = useRef<AudioContext | null>(null);
  const pointers = useRef(new Map<number, Finger>());
  const vibrations = useRef<(SVGPathElement | null)[]>([]);
  const board = useRef<SVGSVGElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const photoClip = useId();
  const neckFinish = useId();

  useEffect(() => {
    close.current?.focus();
    return () => {
      void audioRef.current?.close().catch(() => {});
      audioRef.current = null;
    };
  }, []);

  function adjustZoom(factor: number, from?: { x: number; y: number }, to = from) {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    const anchor = from ?? center;
    const target = to ?? center;
    const nextZoom = Math.max(1, Math.min(5, zoom * factor));
    const ratio = nextZoom / zoom;
    moveInstrument(
      target.x - center.x + (position.x - anchor.x + center.x) * ratio,
      target.y - center.y + (position.y - anchor.y + center.y) * ratio,
      nextZoom,
    );
    setZoom(nextZoom);
  }

  function resetView() {
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  }

  function moveInstrument(x: number, y: number, scale = zoom) {
    const stage = stageRef.current;
    const instrument = board.current;
    if (!stage || !instrument) return;
    const limitX = Math.max(0, (stage.clientWidth + instrument.clientWidth * scale) / 2 - 60);
    const limitY = Math.max(0, (stage.clientHeight + instrument.clientHeight * scale) / 2 - 60);
    setPosition({
      x: Math.max(-limitX, Math.min(limitX, x)),
      y: Math.max(-limitY, Math.min(limitY, y)),
    });
  }

  function heldFret(index: number) {
    let fret = 0;
    for (const finger of pointers.current.values()) {
      if (finger.fretting && finger.contact.string === index) {
        fret = Math.max(fret, finger.contact.fret);
      }
    }
    return fret;
  }

  useEffect(() => {
    if (audioRef.current) {
      updateAcousticBusSettings(audioRef.current, tonePreset, echoAmount);
    }
  }, [tonePreset, echoAmount]);

  function getPlayOptions(): GuitarPlayOptions {
    return {
      preset: tonePreset,
      echoAmount,
      harmonic: harmonicMode,
      sustain: sustainPedal,
    };
  }

  function playChord(pitches: number[], style?: ChordPlayStyle) {
    const context = audioRef.current ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const start = context.currentTime;
    if (style) {
      const pattern = buildChordPattern(pitches, style);
      const opts = getPlayOptions();
      pattern.forEach(({ note, delaySec, attack }) =>
        playGuitarNote(context, hz * 2 ** ((note - 69) / 12), attack, start + delaySec, opts)
      );
      return;
    }
    scheduleChord(context, pitches, start);
  }

  function scheduleChord(context: BaseAudioContext, pitches: number[], start: number, referenceHz = hz) {
    const opts = getPlayOptions();
    pitches.forEach((note, index) =>
      playGuitarNote(context, referenceHz * 2 ** ((note - 69) / 12), .22, start + index * .032, opts)
    );
  }

  function pluck(index: number, attack: number, fret = heldFret(index), touchX?: number) {
    const note = activeMidi[index] + fret;
    const displayedNote = harmonicMode ? note + 12 : note;
    const frequency = hz * 2 ** ((note - 69) / 12);
    setLastPluck({ note: displayedNote, frequency: harmonicMode ? frequency * 2 : frequency, attack });
    setLastTouch({ string: index, fret });
    const x = touchX ?? (fret ? frets[fret - 1].x : (bridgeX + neckJoinX) / 2);
    const flash = {
      note: displayedNote,
      frequency: harmonicMode ? frequency * 2 : frequency,
      x,
      y: stringPosition(index, x),
      id: ++nextFlash.current,
    };
    setFlashes((current) => [...current.slice(-23), flash]);
    const path = vibrations.current[index];
    path?.getAnimations().forEach((animation) => animation.cancel());
    const rest = stringPath(index, 0, fret);
    const offsets = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? [0, 0]
      : [0, 1, -.8, .62, -.46, .31, -.18, .09, 0];
    path?.animate(offsets.map((offset, frame) => ({
      d: `path("${offset ? stringPath(index, offset * (3 + 10 * attack), fret) : rest}")`,
      opacity: 1 - frame / (offsets.length - 1),
      stroke: noteColor(displayedNote),
    })), { duration: 260 });

    const context = audioRef.current ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    playGuitarNote(context, frequency, attack, context.currentTime, getPlayOptions());
  }

  function strumPoint(clientX: number, clientY: number, time: number) {
    const transform = board.current?.getScreenCTM();
    if (!transform) return;
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(transform.inverse());
    let string = 0;
    while (string < notes.length - 1 &&
      y > (stringPosition(string, x) + stringPosition(string + 1, x)) / 2) string++;
    const fret = x < nutX ? frets.find((position) => x >= position.x)?.number ?? 0 : 0;
    return { x, y, string, fret, time };
  }

  return (
    <section className="tarot-full-guitar" aria-label="Guitarra verde"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}>
      <div className="tarot-guitar-controls" role="group" aria-label="Afinador y metrónomo">
        <GuitarTuner hz={hz} onChange={setHz} lastPluck={lastPluck} openStrings={activeMidi} onString={(index) => pluck(index, .35, 0)} />
        <GuitarMetronome tempo={tempo} onTempoChange={setTempo} />
      </div>
      <CircleOfFifths onChord={playChord} playStyle={chordStyle} onChangePlayStyle={setChordStyle} />
      <div ref={stageRef} className="tarot-full-guitar-stage" hidden={touchRange !== null}
        data-dragging={drag.current !== null} data-locked={guitarLocked}
        onPointerDown={(event) => {
          if (guitarLocked || event.button !== 0 || drag.current ||
            (event.target instanceof Element && event.target.closest('button, [role="button"], .tarot-full-guitar-strings'))) return;
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: position.x, startY: position.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const contact = drag.current;
          if (!contact || contact.id !== event.pointerId) return;
          moveInstrument(contact.startX + event.clientX - contact.x, contact.startY + event.clientY - contact.y);
        }}
        onPointerUp={(event) => {
          if (drag.current?.id === event.pointerId) drag.current = null;
        }}
        onPointerCancel={(event) => {
          if (drag.current?.id === event.pointerId) drag.current = null;
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.id === event.pointerId) drag.current = null;
        }}>
          <div className="tarot-full-guitar-board" style={{ transform: `translate(${position.x}px, ${position.y}px) scale(${zoom})` }}>
            <svg ref={board} viewBox="0 0 1000 360" preserveAspectRatio="none"
              role="group" aria-label="Guitarra con 19 trastes numerados">
              <defs>
                <clipPath id={face}><path d="M888 155H892L917 140H962L981 161V196L962 213H917L892 201H888Z" /></clipPath>
                <filter id={matte} colorInterpolationFilters="sRGB">
                  <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.7 5.7 .6 0 -.69" result="matte" />
                  <feComposite in="SourceGraphic" in2="matte" operator="in" />
                </filter>
                <clipPath id={photoClip}>
                  <path transform="translate(0 12.5)" d="M0 145C1 81 29 33 86 28C147 22 204 54 272 59
                    C323 60 358 29 416 28C469 26 492 67 496 123L495 200C486 253 461 283 423 292
                    C355 310 332 267 271 266C221 261 175 291 112 296C45 302 4 267 0 196Z" />
                </clipPath>
                <pattern id={grain} width="101" height="14" patternUnits="userSpaceOnUse">
                  <path d="M-8 2Q20 6 46 2T109 2M-8 8Q22 3 54 8T109 8M-8 12Q25 14 51 11T109 12"
                    fill="none" stroke="#ddb47b" strokeOpacity=".36" strokeWidth=".65" />
                </pattern>
                <linearGradient id={neckFinish} x2="0" y2="1">
                  <stop stopColor="#24140b" />
                  <stop offset=".18" stopColor="#704921" />
                  <stop offset=".45" stopColor="#412112" />
                  <stop offset=".78" stopColor="#59331c" />
                  <stop offset="1" stopColor="#1a0e08" />
                </linearGradient>
              </defs>
              <image href={guitarReference} x="0" y="12.5" width="540.44" height="331.07"
                preserveAspectRatio="none" clipPath={`url(#${photoClip})`} />
              <path d="M389 136L894 159V206L389 224Q385 223 385 220V140Q385 137 389 136Z" fill="#21160e" stroke="#120d08" strokeWidth="2" />
              <path d="M389 132L891 155V202L389 220Q385 219 385 216V136Q385 133 389 132Z"
                fill={`url(#${neckFinish})`} stroke="#bd9150" strokeWidth="2.5" />
              <path d="M390 134L891 157V200L390 218Z" fill={`url(#${grain})`} opacity=".6" />
              <image href={headstock} x="888" y="119" width="108.24" height="207.8" preserveAspectRatio="none" filter={`url(#${matte})`} />
              <image href={headstock} x="888" y="119" width="108.24" height="207.8" preserveAspectRatio="none" clipPath={`url(#${face})`} />
              {notes.map((label, index) => (
                <g key={label} role="button" tabIndex={0} aria-label={`Tocar ${label} al aire`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => pluck(index, .35, 0)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      pluck(index, .35, 0);
                    }
                  }}>
                  <rect x={914.1 + (index % 3) * 18.5} y={index < 3 ? 120 : 198} width="18" height="34" rx="4" fill="transparent" />
                </g>
              ))}
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <line key={index} x1={nutX} y1={nutY(index)} x2={923.1 + (index % 3) * 18.5}
                  y2={index < 3 ? 150 : 203.2} stroke={noteColor(activeMidi[index])} strokeWidth="1.4" />
              ))}
              {frets.map(({ number, distance, x }) => (
                <g key={number} data-fret={number}>
                  <line x1={x} x2={x} y1={155 - distance * 15} y2={202 + distance * 13}
                    stroke="#cdaa70" strokeWidth="2.6" />
                  <text x={x} y="238" fontSize="10" textAnchor="middle" fill="#ffe6aa" stroke="#3b2515" strokeWidth="2" paintOrder="stroke">{number}</text>
                </g>
              ))}
              {activeStringLabels.map((note, index) => (
                <g key={`${index}-${note}`} fill="none">
                  <path d={`M${bridgeX} ${bridgeY(index)} H${neckJoinX} L${nutX} ${nutY(index)}`}
                    transform="translate(0 1.1)" stroke="#20150c" strokeWidth={3.5 - index * .18} opacity=".65" />
                  <path d={`M${bridgeX} ${bridgeY(index)} H${neckJoinX} L${nutX} ${nutY(index)}`}
                    stroke={noteColor(activeMidi[index])} strokeWidth={3.1 - index * .22} strokeLinecap="round" />
                  <path d={`M${bridgeX} ${bridgeY(index)} H${neckJoinX} L${nutX} ${nutY(index)}`}
                    transform="translate(0 -.55)" stroke="#fef0d4" strokeWidth=".65"
                    opacity=".58" strokeDasharray={index < 3 ? '1 .6' : undefined} />
                  <path ref={(element) => { vibrations.current[index] = element; }}
                    d={stringPath(index)} stroke="#fff3b0" strokeWidth="3" opacity="0" />
                </g>
              ))}
              <g aria-hidden="true" pointerEvents="none">
                {flashes.map(({ id, note, frequency, x, y }) => (
                  <g key={id} transform={`translate(${x} ${y})`}>
                    <text className="tarot-guitar-note-flash" y="-7" textAnchor="middle" fill={noteColor(note)}
                      stroke="#130e0a" strokeWidth="2.8" paintOrder="stroke"
                      onAnimationEnd={() => setFlashes((current) => current.filter((flash) => flash.id !== id))}>
                      {note === activeMidi[0] ? activeStringLabels[0] : note === activeMidi[5] ? activeStringLabels[5] : pitchNames[note % 12]}
                      <tspan dx="5" fontSize="12">{formatGuitarFrequency(frequency)}</tspan>
                    </text>
                  </g>
                ))}
              </g>
            </svg>
            <div className="tarot-full-guitar-strings" role="group"
              style={{ clipPath: `polygon(${bridgeX / 10}% ${(bridgeY(0) - 8) / 3.6}%, ${neckJoinX / 10}% ${(bridgeY(0) - 8) / 3.6}%, ${nutX / 10}% ${(nutY(0) - 4) / 3.6}%, ${nutX / 10}% ${(nutY(5) + 4) / 3.6}%, ${neckJoinX / 10}% ${(bridgeY(5) + 8) / 3.6}%, ${bridgeX / 10}% ${(bridgeY(5) + 8) / 3.6}%)` }} aria-label="Cuerdas de guitarra"
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                const point = strumPoint(event.clientX, event.clientY, event.timeStamp);
                if (!point) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                pointers.current.set(event.pointerId, { contact: point, fretting: point.fret > 0 });
                pluck(point.string, event.pointerType === 'pen' ? event.pressure : .22, undefined, point.x);
              }}
              onPointerMove={(event) => {
                const finger = pointers.current.get(event.pointerId);
                if (!finger) return;
                const previous = finger.contact;
                const next = strumPoint(event.clientX, event.clientY, event.timeStamp);
                if (!next) return;
                finger.contact = next;
                const speed = Math.hypot(next.x - previous.x, next.y - previous.y) / Math.max(1, next.time - previous.time);
                const attack = Math.min(1, .16 + speed / 2);
                if (finger.fretting) {
                  if (next.string !== previous.string || next.fret !== previous.fret) pluck(next.string, attack, undefined, next.x);
                  return;
                }
                if (previous.string === next.string) return;
                const direction = Math.sign(next.string - previous.string);
                for (let index = previous.string + direction; index !== next.string + direction; index += direction) {
                  pluck(index, attack, undefined, next.x);
                }
              }}
              onPointerUp={(event) => pointers.current.delete(event.pointerId)}
              onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
              onLostPointerCapture={(event) => pointers.current.delete(event.pointerId)}>
              {activeStringLabels.map((note, index) => (
                <button key={`${index}-${note}`} type="button" style={{ top: `${nutY(index) / 3.6}%`, color: noteColor(activeMidi[index]), pointerEvents: 'none' }}
                  onClick={() => pluck(index, .35, 0)}>{note}</button>
              ))}
            </div>
          </div>
      </div>
      {touchRange !== null && (
        <div className="tarot-touch-frets" aria-label="Diapasón táctil">
          <div className="tarot-touch-fret-ranges" role="group" aria-label="Elegir tramo de trastes">
            {[1, 6, 11, 16].map((first) => (
              <button key={first} type="button" aria-pressed={touchRange === first}
                onClick={() => setTouchRange(first)}>{first}–{Math.min(first + 4, frets.length)}</button>
            ))}
          </div>
          {lastPluck && (
            <output className="tarot-touch-frequency">
              {pitchNames[lastPluck.note % 12]} · {formatGuitarFrequency(lastPluck.frequency)}
            </output>
          )}
          {activeStringLabels.map((label, string) => (
            <div key={`${string}-${label}`} className="tarot-touch-fret-row">
              <button type="button" style={{ color: noteColor(activeMidi[string]) }}
                data-current={lastTouch?.string === string && lastTouch.fret === 0}
                aria-label={`Tocar ${label} al aire`}
                onPointerDown={(event) => { if (event.button === 0) pluck(string, .35, 0); }}
                onClick={(event) => { if (event.detail === 0) pluck(string, .35, 0); }}>
                <strong className="tarot-touch-open-label">{label}</strong><span>Al aire</span>
              </button>
              {frets.slice(touchRange - 1, touchRange + 4).map(({ number }) => {
                const note = activeMidi[string] + number;
                return (
                  <button key={number} type="button" style={{ color: noteColor(note) }}
                    data-current={lastTouch?.string === string && lastTouch.fret === number}
                    aria-label={`${label}, traste ${number}, ${pitchNames[note % 12]}`}
                    onPointerDown={(event) => {
                      if (event.button === 0) pluck(string, .35, number);
                    }}
                    onClick={(event) => {
                      if (event.detail === 0) pluck(string, .35, number);
                    }}>
                    <strong>{number}</strong><span>{pitchNames[note % 12]}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <div className="tarot-full-guitar-actions">
        <button
          type="button"
          title={GUITAR_TONE_PRESETS.find((p) => p.id === tonePreset)?.description}
          onClick={() => {
            const idx = GUITAR_TONE_PRESETS.findIndex((p) => p.id === tonePreset);
            const next = GUITAR_TONE_PRESETS[(idx + 1) % GUITAR_TONE_PRESETS.length];
            setTonePreset(next.id);
            setEchoAmount(next.defaultEcho);
          }}
        >
          Tono: {GUITAR_TONE_PRESETS.find((p) => p.id === tonePreset)?.label}
        </button>
        <button
          type="button"
          title={`${activeTuning.description} (${activeTuning.shortLabel})`}
          onClick={() => {
            const idx = GUITAR_TUNINGS.findIndex((t) => t.id === tuningId);
            const next = GUITAR_TUNINGS[(idx + 1) % GUITAR_TUNINGS.length];
            setTuningId(next.id);
          }}
        >
          {activeTuning.label} · {activeTuning.shortLabel}
        </button>
        <label className="tarot-guitar-echo" title="Cantidad de eco y reverberación de sala">
          <span>Eco</span>
          <input
            type="range"
            min="0"
            max="100"
            value={echoAmount}
            aria-label="Cantidad de eco y reverberación"
            onChange={(event) => setEchoAmount(Number(event.target.value))}
          />
          <span>{echoAmount}%</span>
        </label>
        <button
          type="button"
          aria-pressed={harmonicMode}
          title="Activar armónicos naturales cristalinos estilo arpa (octava superior)"
          onClick={() => setHarmonicMode((v) => !v)}
        >
          Armónico
        </button>
        <button
          type="button"
          aria-pressed={sustainPedal}
          title={sustainPedal ? 'Pedal de resonancia largo activo' : 'Resonancia corta activa'}
          onClick={() => setSustainPedal((v) => !v)}
        >
          Pedal
        </button>
        <button
          type="button"
          title="Silenciar suavemente las cuerdas que siguen vibrando"
          onClick={() => dampGuitarStrings(audioRef.current)}
        >
          Silenciar
        </button>
        <button type="button" aria-pressed={touchRange !== null}
          onClick={() => setTouchRange((range) => range === null ? 1 : null)}>
          {touchRange === null ? 'Trastes táctiles' : 'Volver a la guitarra'}
        </button>
        {touchRange === null && <>
        <button type="button" aria-label="Alejar guitarra" onClick={() => adjustZoom(1 / 1.35)}>−</button>
        <button type="button" aria-label="Centrar guitarra y restablecer zoom" onClick={resetView}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Acercar guitarra" onClick={() => adjustZoom(1.35)}>+</button>
        <button type="button" className="tarot-guitar-lock"
          aria-pressed={guitarLocked}
          aria-label={guitarLocked ? 'Desbloquear guitarra para moverla' : 'Bloquear guitarra para evitar que se mueva'}
          title={guitarLocked ? 'Desbloquear guitarra' : 'Bloquear guitarra'}
          onClick={() => {
            drag.current = null;
            setGuitarLocked((locked) => !locked);
          }}>
          {guitarLocked ? <Lock size={16} aria-hidden="true" /> : <Unlock size={16} aria-hidden="true" />}
          <span>{guitarLocked ? 'Bloqueada' : 'Bloquear'}</span>
        </button>
        </>}
        <button ref={close} type="button" onClick={onClose}>Volver a la lectura</button>
      </div>
      <button type="button" className="tarot-guitar-add-score" aria-label="Abrir lector de partituras" title="Abrir lector de partituras"
        onClick={() => setScoreOpen(true)}>+</button>
      {scoreOpen && (
        <GuitarScore
          hz={hz}
          onHzChange={setHz}
          tempo={tempo}
          onTempoChange={setTempo}
          onPlay={playChord}
          onExport={(notes, beat, exportHz) =>
            scoreMp3(notes, beat, (ctx, pitches, start) => scheduleChord(ctx, pitches, start, exportHz))
          }
          onClose={() => setScoreOpen(false)}
        />
      )}
    </section>
  );
}
