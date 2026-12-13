import { scoreMp3 } from './scoreFiles';
import { GuitarScore } from './GuitarScore';
import { formatGuitarFrequency, GuitarTuner, resolveEffectiveConcertHz } from './GuitarTuner';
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

const MIN_GUITAR_ZOOM = 0.8;
const MAX_GUITAR_ZOOM = 8.0;
const FINE_ZOOM_STEP = 0.1;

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
  const [isDraggingStage, setIsDraggingStage] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; startX: number; startY: number } | null>(null);
  const stagePointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startPosX: number;
    startPosY: number;
    startMidX: number;
    startMidY: number;
  } | null>(null);
  const zoomRef = useRef(zoom);
  const posRef = useRef(position);
  const lockedRef = useRef(guitarLocked);
  zoomRef.current = zoom;
  posRef.current = position;
  lockedRef.current = guitarLocked;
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

  function clampZoom(value: number) {
    return Math.max(MIN_GUITAR_ZOOM, Math.min(MAX_GUITAR_ZOOM, Number(value.toFixed(2))));
  }

  function applyZoomTo(targetZoom: number, from?: { x: number; y: number }, to = from) {
    const bounds = stageRef.current?.getBoundingClientRect();
    const currentZoom = zoomRef.current;
    const currentPos = posRef.current;
    const nextZoom = clampZoom(targetZoom);
    if (!bounds) {
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      return;
    }
    const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
    const anchor = from ?? center;
    const target = to ?? center;
    const ratio = nextZoom / currentZoom;
    moveInstrument(
      target.x - center.x + (currentPos.x - anchor.x + center.x) * ratio,
      target.y - center.y + (currentPos.y - anchor.y + center.y) * ratio,
      nextZoom,
    );
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  }

  function stepZoom(delta: number, from?: { x: number; y: number }) {
    applyZoomTo(zoomRef.current + delta, from);
  }

  function resetView() {
    zoomRef.current = 1;
    posRef.current = { x: 0, y: 0 };
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  }

  function moveInstrument(x: number, y: number, scale = zoomRef.current) {
    const stage = stageRef.current;
    const instrument = board.current;
    if (!stage || !instrument) return;
    const limitX = Math.max(0, (stage.clientWidth + instrument.clientWidth * scale) / 2 - 48);
    const limitY = Math.max(0, (stage.clientHeight + instrument.clientHeight * scale) / 2 - 48);
    const nextPos = {
      x: Math.max(-limitX, Math.min(limitX, x)),
      y: Math.max(-limitY, Math.min(limitY, y)),
    };
    posRef.current = nextPos;
    setPosition(nextPos);
  }

  // Smooth, delicate mouse-wheel / trackpad zoom centered on pointer (disabled while locked)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (lockedRef.current) return;
      event.preventDefault();
      const step = event.ctrlKey || event.metaKey ? 0.06 : 0.08;
      const delta = event.deltaY > 0 ? -step : step;
      applyZoomTo(zoomRef.current + delta * Math.max(1, zoomRef.current * 0.45), {
        x: event.clientX,
        y: event.clientY,
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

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
    const effectiveHz = resolveEffectiveConcertHz(hz);
    if (style) {
      const pattern = buildChordPattern(pitches, style);
      const opts = getPlayOptions();
      pattern.forEach(({ note, delaySec, attack }) =>
        playGuitarNote(context, effectiveHz * 2 ** ((note - 69) / 12), attack, start + delaySec, opts)
      );
      return;
    }
    scheduleChord(context, pitches, start);
  }

  function scheduleChord(context: BaseAudioContext, pitches: number[], start: number, referenceHz = hz) {
    const opts = getPlayOptions();
    const effectiveHz = resolveEffectiveConcertHz(referenceHz);
    pitches.forEach((note, index) =>
      playGuitarNote(context, effectiveHz * 2 ** ((note - 69) / 12), .22, start + index * .032, opts)
    );
  }

  function pluck(index: number, attack: number, fret = heldFret(index), touchX?: number) {
    const note = activeMidi[index] + fret;
    const displayedNote = harmonicMode ? note + 12 : note;
    const effectiveHz = resolveEffectiveConcertHz(hz);
    const frequency = effectiveHz * 2 ** ((note - 69) / 12);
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

  // Pixel-exact SVG coordinate mapping using getBoundingClientRect() (immune to Chromium/Windows
  // getScreenCTM() drift under CSS transform scale/translate and Windows display DPI scaling!).
  function strumPoint(clientX: number, clientY: number, time: number) {
    const rect = board.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * 1000;
    const y = ((clientY - rect.top) / rect.height) * 360;
    let string = 0;
    while (string < notes.length - 1 &&
      y > (stringPosition(string, x) + stringPosition(string + 1, x)) / 2) string++;
    const fret = x < nutX ? frets.find((position) => x >= position.x)?.number ?? 0 : 0;
    return { x, y, string, fret, time };
  }

  return (
    <section
      className="tarot-full-guitar"
      data-locked={guitarLocked}
      aria-label="Guitarra verde"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (guitarLocked) {
            setGuitarLocked(false);
            return;
          }
          onClose();
        }
      }}
    >
      {guitarLocked && (
        <button
          type="button"
          className="tarot-guitar-unlock-fab"
          aria-label="Desbloquear guitarra y mostrar controles"
          title="Desbloquear guitarra y mostrar controles (Esc)"
          onClick={() => {
            drag.current = null;
            setIsDraggingStage(false);
            setGuitarLocked(false);
          }}
        >
          <Lock size={15} aria-hidden="true" />
          <span>Desbloquear</span>
        </button>
      )}
      {!guitarLocked && (
        <div className="tarot-guitar-controls" role="group" aria-label="Afinador y metrónomo">
          <GuitarTuner hz={hz} onChange={setHz} lastPluck={lastPluck} openStrings={activeMidi} onString={(index) => pluck(index, .35, 0)} />
          <GuitarMetronome tempo={tempo} onTempoChange={setTempo} />
        </div>
      )}
      {!guitarLocked && (
        <CircleOfFifths onChord={playChord} playStyle={chordStyle} onChangePlayStyle={setChordStyle} />
      )}
      <div ref={stageRef} className="tarot-full-guitar-stage" hidden={touchRange !== null}
        data-dragging={isDraggingStage} data-locked={guitarLocked}
        onPointerDown={(event) => {
          if (guitarLocked) return;
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          if (event.target instanceof Element && event.target.closest('button, [role="button"], .tarot-full-guitar-strings')) return;

          stagePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // ignore
          }

          // Two-finger delicate pinch-to-zoom on stage background (never steals string touches!)
          if (stagePointers.current.size === 2) {
            const pts = Array.from(stagePointers.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            drag.current = null;
            pinchRef.current = {
              active: true,
              startDist: Math.max(12, dist),
              startZoom: zoomRef.current,
              startPosX: posRef.current.x,
              startPosY: posRef.current.y,
              startMidX: (pts[0].x + pts[1].x) / 2,
              startMidY: (pts[0].y + pts[1].y) / 2,
            };
            setIsDraggingStage(true);
            return;
          }

          if (drag.current) return;
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: posRef.current.x, startY: posRef.current.y };
          setIsDraggingStage(true);
        }}
        onPointerMove={(event) => {
          if (stagePointers.current.has(event.pointerId)) {
            stagePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          }

          if (pinchRef.current?.active && stagePointers.current.size >= 2) {
            const pts = Array.from(stagePointers.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const ratio = dist / pinchRef.current.startDist;
            const nextZoom = clampZoom(pinchRef.current.startZoom * ratio);
            const bounds = stageRef.current?.getBoundingClientRect();
            if (bounds) {
              const centerX = bounds.left + bounds.width / 2;
              const centerY = bounds.top + bounds.height / 2;
              const zoomScale = nextZoom / pinchRef.current.startZoom;
              moveInstrument(
                midX - centerX + (pinchRef.current.startPosX - pinchRef.current.startMidX + centerX) * zoomScale,
                midY - centerY + (pinchRef.current.startPosY - pinchRef.current.startMidY + centerY) * zoomScale,
                nextZoom,
              );
            }
            zoomRef.current = nextZoom;
            setZoom(nextZoom);
            return;
          }

          const contact = drag.current;
          if (!contact || contact.id !== event.pointerId) return;
          moveInstrument(contact.startX + event.clientX - contact.x, contact.startY + event.clientY - contact.y);
        }}
        onPointerUp={(event) => {
          stagePointers.current.delete(event.pointerId);
          if (stagePointers.current.size < 2) pinchRef.current = null;
          if (drag.current?.id === event.pointerId) drag.current = null;
          if (stagePointers.current.size === 0 && !drag.current) setIsDraggingStage(false);
        }}
        onPointerCancel={(event) => {
          stagePointers.current.delete(event.pointerId);
          if (stagePointers.current.size < 2) pinchRef.current = null;
          if (drag.current?.id === event.pointerId) drag.current = null;
          if (stagePointers.current.size === 0 && !drag.current) setIsDraggingStage(false);
        }}
        onLostPointerCapture={(event) => {
          stagePointers.current.delete(event.pointerId);
          if (stagePointers.current.size < 2) pinchRef.current = null;
          if (drag.current?.id === event.pointerId) drag.current = null;
          if (stagePointers.current.size === 0 && !drag.current) setIsDraggingStage(false);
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
                  onPointerDown={(event) => {
                    if (event.pointerType === 'mouse' && event.button !== 0) return;
                    event.stopPropagation();
                    pluck(index, .35, 0);
                  }}
                  onClick={(event) => {
                    if (event.detail === 0) pluck(index, .35, 0);
                  }}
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
            {/* Generous multi-touch string & fretboard hit zone (expands over entire body when locked so strumming never misses!) */}
            <div className="tarot-full-guitar-strings" role="group"
              style={{
                clipPath: guitarLocked
                  ? `polygon(${(bridgeX - 55) / 10}% 12%, ${neckJoinX / 10}% 14%, ${(nutX + 45) / 10}% 24%, ${(nutX + 45) / 10}% 76%, ${neckJoinX / 10}% 86%, ${(bridgeX - 55) / 10}% 88%)`
                  : `polygon(${(bridgeX - 28) / 10}% ${(bridgeY(0) - 30) / 3.6}%, ${neckJoinX / 10}% ${(bridgeY(0) - 28) / 3.6}%, ${(nutX + 28) / 10}% ${(nutY(0) - 24) / 3.6}%, ${(nutX + 28) / 10}% ${(nutY(5) + 24) / 3.6}%, ${neckJoinX / 10}% ${(bridgeY(5) + 28) / 3.6}%, ${(bridgeX - 28) / 10}% ${(bridgeY(5) + 30) / 3.6}%)`,
              }}
              aria-label="Cuerdas de guitarra"
              onPointerDown={(event) => {
                if (event.pointerType === 'mouse' && event.button !== 0) return;
                event.stopPropagation();
                const point = strumPoint(event.clientX, event.clientY, event.timeStamp);
                if (!point) return;
                try {
                  event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                  // Allow multi-touch even if capture fails on a secondary touch point
                }
                pointers.current.set(event.pointerId, { contact: point, fretting: point.fret > 0 });
                const attack =
                  event.pointerType === 'pen' && event.pressure > 0
                    ? Math.max(0.24, Math.min(1, event.pressure))
                    : 0.34;
                // Only pluck immediately if finger touches within the string band;
                // if starting a wide strum above/below the strings in locked mode, pluck on crossing!
                const minBandY = stringPosition(0, point.x) - 26;
                const maxBandY = stringPosition(notes.length - 1, point.x) + 26;
                if (point.y >= minBandY && point.y <= maxBandY) {
                  pluck(point.string, attack, undefined, point.x);
                }
              }}
              onPointerMove={(event) => {
                const finger = pointers.current.get(event.pointerId);
                if (!finger) return;
                const previous = finger.contact;
                const next = strumPoint(event.clientX, event.clientY, event.timeStamp);
                if (!next) return;
                finger.contact = next;
                const speed = Math.hypot(next.x - previous.x, next.y - previous.y) / Math.max(1, next.time - previous.time);
                const attack = Math.max(0.22, Math.min(1, .20 + speed / 2));
                if (finger.fretting) {
                  if (next.string !== previous.string || next.fret !== previous.fret) {
                    pluck(next.string, attack, undefined, next.x);
                  }
                  return;
                }
                const prevMin = stringPosition(0, previous.x) - 26;
                const prevMax = stringPosition(notes.length - 1, previous.x) + 26;
                const nextMin = stringPosition(0, next.x) - 26;
                const nextMax = stringPosition(notes.length - 1, next.x) + 26;
                const wasOutside = previous.y < prevMin || previous.y > prevMax;
                const isInside = next.y >= nextMin && next.y <= nextMax;
                if (wasOutside && isInside) {
                  pluck(next.string, attack, undefined, next.x);
                  return;
                }
                if (previous.string === next.string) return;
                const direction = Math.sign(next.string - previous.string);
                for (let index = previous.string + direction; index !== next.string + direction; index += direction) {
                  pluck(index, attack, undefined, next.x);
                }
              }}
              onPointerUp={(event) => {
                pointers.current.delete(event.pointerId);
                try {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                    event.currentTarget.releasePointerCapture(event.pointerId);
                  }
                } catch {
                  // ignore
                }
              }}
              onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
              onLostPointerCapture={(event) => pointers.current.delete(event.pointerId)}>
              {activeStringLabels.map((note, index) => (
                <button
                  key={`${index}-${note}`}
                  type="button"
                  style={{
                    top: `${nutY(index) / 3.6}%`,
                    right: '8.5%',
                    color: noteColor(activeMidi[index]),
                    pointerEvents: 'auto',
                  }}
                  onPointerDown={(event) => {
                    if (event.pointerType === 'mouse' && event.button !== 0) return;
                    event.stopPropagation();
                    pluck(index, 0.35, 0, nutX);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (event.detail === 0) pluck(index, 0.35, 0, nutX);
                  }}
                >
                  {note}
                </button>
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
      {!guitarLocked && (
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
        <div className="tarot-guitar-zoom-group" role="group" aria-label="Zoom preciso de la guitarra (80% a 800%)">
          <button
            type="button"
            aria-label="Alejar guitarra (-10%)"
            title="Alejar guitarra (-10%)"
            onClick={() => stepZoom(-FINE_ZOOM_STEP)}
          >
            −
          </button>
          <input
            type="range"
            min={Math.round(MIN_GUITAR_ZOOM * 100)}
            max={Math.round(MAX_GUITAR_ZOOM * 100)}
            step={5}
            value={Math.round(zoom * 100)}
            aria-label="Porcentaje de zoom de la guitarra"
            title="Desliza para un zoom fino de 80% a 800%"
            onChange={(event) => applyZoomTo(Number(event.target.value) / 100)}
          />
          <button
            type="button"
            aria-label="Acercar guitarra (+10%)"
            title="Acercar guitarra (+10%)"
            onClick={() => stepZoom(FINE_ZOOM_STEP)}
          >
            +
          </button>
          <button
            type="button"
            className="tarot-guitar-zoom-pct"
            aria-label="Centrar guitarra y restablecer zoom al 100%"
            title="Restablecer zoom al 100% y centrar"
            onClick={resetView}
          >
            {Math.round(zoom * 100)}%
          </button>
        </div>
        <button type="button" className="tarot-guitar-lock"
          aria-pressed={guitarLocked}
          aria-label="Bloquear pantalla y mostrar solo la guitarra"
          title="Bloquear posición y dejar únicamente la guitarra en pantalla"
          onClick={() => {
            drag.current = null;
            setIsDraggingStage(false);
            setTouchRange(null);
            setGuitarLocked(true);
          }}>
          <Unlock size={16} aria-hidden="true" />
          <span>Bloquear</span>
        </button>
        </>}
        <button ref={close} type="button" onClick={onClose}>Volver a la lectura</button>
      </div>
      )}
      {!guitarLocked && (
        <button type="button" className="tarot-guitar-add-score" aria-label="Abrir lector de partituras" title="Abrir lector de partituras"
          onClick={() => setScoreOpen(true)}>+</button>
      )}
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
