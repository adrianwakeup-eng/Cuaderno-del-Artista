import { useId, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import wood from './madera-circulo.webp';
import type { ChordPlayStyle } from './guitarAudio';

const chordStyles: Array<{ id: ChordPlayStyle; label: string }> = [
  { id: 'arpa', label: 'Arpa' },
  { id: 'rasgueo', label: 'Rasgueo' },
  { id: 'balada', label: 'Balada' },
];

const rings = [
  { label: 'Menores', inner: 55, outer: 68, root: 9, intervals: [0, 3, 7], notes: 'Am Em Bm F♯m C♯m G♯m D♯m B♭m Fm Cm Gm Dm'.split(' ') },
  { label: 'Mayores', inner: 40, outer: 55, root: 0, intervals: [0, 4, 7], notes: 'C G D A E B F♯ D♭ A♭ E♭ B♭ F'.split(' ') },
  { label: 'Disminuidos', inner: 27, outer: 40, root: 11, intervals: [0, 3, 6], notes: 'Bdim F♯dim C♯dim G♯dim D♯dim A♯dim E♯dim Cdim Gdim Ddim Adim Edim'.split(' ') },
];
const windows = [
  { ring: 0, offset: -1, degree: 'ii' }, { ring: 0, offset: 0, degree: 'vi' }, { ring: 0, offset: 1, degree: 'iii' },
  { ring: 1, offset: -1, degree: 'IV' }, { ring: 1, offset: 0, degree: 'I' }, { ring: 1, offset: 1, degree: 'V' },
  { ring: 2, offset: 0, degree: 'vii°' },
];
const colors = ['#e26466', '#e99151', '#e6b153', '#e4cb63', '#bfd270', '#8fc080', '#66b798', '#69b1c5', '#7c9cda', '#9d8fcf', '#bd85c3', '#d685a0'];
const step = 30;
const spin = (degrees: number) => `rotate(${degrees} 72 72)`;
const snap = (degrees: number) => Math.round(degrees / step) * step;
const chordIndex = (degrees: number) => ((Math.round(degrees / step) % 12) + 12) % 12;

function sector(inner: number, outer: number, halfDegrees = 15) {
  const angle = halfDegrees * Math.PI / 180;
  const point = (radius: number, sign: number) => `${72 + sign * radius * Math.sin(angle)} ${72 - radius * Math.cos(angle)}`;
  return `M${point(outer, -1)}A${outer} ${outer} 0 0 1 ${point(outer, 1)}L${point(inner, 1)}A${inner} ${inner} 0 0 0 ${point(inner, -1)}Z`;
}

function pointerAngle(event: PointerEvent<SVGSVGElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return Math.atan2((event.clientX - bounds.left) / bounds.width - .5, .5 - (event.clientY - bounds.top) / bounds.height) * 180 / Math.PI;
}

type Gesture = { id: number; ring: number; chord: number | null; angle: number; value: number; travel: number };

export function CircleOfFifths({
  onChord,
  playStyle = 'arpa',
  onChangePlayStyle,
}: {
  onChord: (pitches: number[], style?: ChordPlayStyle) => void;
  playStyle?: ChordPlayStyle;
  onChangePlayStyle?: (style: ChordPlayStyle) => void;
}) {
  const woodId = useId();
  const maskId = useId();
  const [selector, setSelector] = useState(0);
  const [rotations, setRotations] = useState([0, 0, 0]);
  const [target, setTarget] = useState(-1);
  const [width, setWidth] = useState<number>();
  const panel = useRef<HTMLDivElement>(null);
  const resize = useRef<{ x: number; width: number; id: number } | null>(null);
  function resizeTo(px: number) {
    setWidth(Math.max(96, Math.min(window.innerWidth * .9, window.innerHeight * .65, px)));
  }
  const [played, setPlayed] = useState('');
  const gesture = useRef<Gesture | null>(null);
  const visible = windows.map(({ ring, offset }) => chordIndex(selector + offset * step - rotations[ring]));

  const seventh = rings[2].notes[visible[6]];
  const root = 48 + (11 + visible[6] * 7) % 12;
  const base = 'CDEFGAB'.indexOf(seventh[0]);
  const viewer = [0, 3, 6].map((interval, index) => {
    const letter = (base + index * 2) % 7;
    const pitch = root + interval;
    const accidental = (pitch - [0, 2, 4, 5, 7, 9, 11][letter] + 6) % 12 - 6;
    return { pitch, name: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'][letter] +
      (accidental < 0 ? '♭'.repeat(-accidental) : '♯'.repeat(accidental)) };
  });

  function turn(ring: number, value: number, align = false) {
    if (ring < 0) {
      setSelector(value);
      if (align) setRotations((current) => current.map(() => current[1]));
    } else {
      setRotations((current) => current.map((angle, index) => index === ring ? value : angle));
    }
  }

  function play(windowIndex: number) {
    const ring = rings[windows[windowIndex].ring];
    const index = visible[windowIndex];
    const root = 48 + (ring.root + index * 7) % 12;
    onChord(ring.intervals.map((interval) => root + interval), playStyle);
    setPlayed(ring.notes[index]);
  }

  function finish(event: PointerEvent<SVGSVGElement>, tapped: boolean) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    gesture.current = null;
    if (active.travel >= 4 || (tapped && active.ring < 0)) {
      turn(active.ring, snap(active.value), active.ring < 0);
    } else if (tapped && active.chord !== null) {
      play(active.chord);
    }
  }

  return (
    <div ref={panel} className="tarot-fifths" role="group" aria-label="Círculo de quintas" style={{ width }}>
      <div className="tarot-fifths-header">
        <button type="button" className="tarot-fifths-resize" aria-label="Redimensionar círculo de quintas"
          onPointerDown={(event) => {
            if (event.button !== 0 || !panel.current || resize.current) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            resize.current = { id: event.pointerId, x: event.clientX, width: panel.current.offsetWidth };
          }}
          onPointerMove={(event) => {
            const start = resize.current;
            if (start?.id === event.pointerId) resizeTo(start.width + start.x - event.clientX);
          }}
          onLostPointerCapture={() => { resize.current = null; }}
          onKeyDown={(event) => {
            if (!panel.current || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            resizeTo(panel.current.offsetWidth + (event.key === 'ArrowLeft' ? 16 : -16));
          }}>◤</button>
        <span className="tarot-fifths-label">Círculo de quintas</span>
      </div>
      <svg viewBox="-15 -15 174 174" aria-label="Rueda de madera con siete ventanas"
        onPointerDown={(event) => {
          if (event.button !== 0 || gesture.current || !(event.target instanceof Element)) return;
          const piece = event.target.closest('[data-wheel-piece]');
          if (!piece) return;
          const ring = Number(piece.getAttribute('data-wheel-piece'));
          const chord = piece.getAttribute('data-chord');
          event.currentTarget.setPointerCapture(event.pointerId);
          gesture.current = { id: event.pointerId, ring, chord: chord === null ? null : Number(chord),
            angle: pointerAngle(event), value: ring < 0 ? selector : rotations[ring], travel: 0 };
        }}
        onPointerMove={(event) => {
          const active = gesture.current;
          if (!active || active.id !== event.pointerId) return;
          const angle = pointerAngle(event);
          const delta = (angle - active.angle + 540) % 360 - 180;
          active.angle = angle;
          active.value += delta;
          active.travel += Math.abs(delta);
          if (active.travel >= 4) turn(active.ring, active.value);
        }}
        onPointerUp={(event) => finish(event, true)}
        onLostPointerCapture={(event) => finish(event, false)}>
        <defs>
          <pattern id={woodId} width="144" height="144" patternUnits="userSpaceOnUse"><image href={wood} width="144" height="144" /></pattern>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="-15" y="-15" width="174" height="174">
            <rect x="-15" y="-15" width="174" height="174" fill="white" />
            <path d="M72-6c-2 0-3 3-3 5a4 4 0 1 0 6 0c0-2-1-5-3-5Z" fill="black" />
            {windows.map(({ ring, offset, degree }) => <path key={degree} d={sector(rings[ring].inner + .8, rings[ring].outer - .8, 14)} transform={spin(offset * step)} fill="black" />)}
          </mask>
        </defs>
        <circle cx="72" cy="72" r="45" fill="none" stroke={`url(#${woodId})`} strokeWidth="50" />
        <circle cx="72" cy="72" r="70" fill="none" stroke="#58371f" strokeWidth="1.5" />
        <circle cx="72" cy="72" r="20" fill="none" stroke="#795030" strokeWidth="1.5" />
        {rings.map(({ label, inner, outer, notes }, ring) => (
          <g key={label} data-ring={label} data-wheel-piece={ring} transform={spin(rotations[ring])}>
            {notes.map((note, index) => {
              const y = 72 - (inner + outer) / 2;
              return <g key={note} transform={spin(index * step)}>
                <path d={sector(inner, outer)} fill={colors[index]} stroke="#593e25" strokeWidth=".8" />
                <text className={ring === 1 ? undefined : "tarot-fifths-small-note"} x="72" y={y} transform={`rotate(${-rotations[ring] - index * step} 72 ${y})`}>{note}</text>
              </g>;
            })}
          </g>
        ))}
        <g transform={spin(selector)}>
          <g mask={`url(#${maskId})`} data-wheel-piece="-1">
            <path d="M59 2C47 4 25 13 16 26Q13 30 17 34L51 58Q54 60 57 57A22 22 0 0 1 87 57Q90 60 93 58L127 34Q131 30 128 26C119 13 97 4 85 2C86-5 80-12 72-12S58-5 59 2Z"
              fill={`url(#${woodId})`} stroke="#51311b" strokeWidth="1.8" />
            <path d="M69 49L72 45L75 49Z" fill="#492d17" />
          </g>
          {windows.map(({ ring, offset, degree }, index) => (
            <g key={degree} transform={spin(offset * step)}>
              <text className="tarot-fifths-degree" x="72" y={73 - rings[ring].inner}>{degree}</text>
              <path role="button" tabIndex={0} fill="transparent" className="tarot-fifths-window"
                aria-label={`Tocar ${rings[ring].notes[visible[index]]}, grado ${degree}`}
                data-wheel-piece={ring} data-chord={index}
                d={sector(rings[ring].inner + .8, rings[ring].outer - .8, 14)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    play(index);
                  }
                }} />
            </g>
          ))}
        </g>
      </svg>
      <span className="tarot-fifths-label">↑ Tonalidad mayor · {rings[1].notes[visible[4]]}</span>
      {onChangePlayStyle && (
        <div className="tarot-fifths-styles" role="group" aria-label="Estilo de acorde">
          {chordStyles.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={playStyle === item.id}
              onClick={() => onChangePlayStyle(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <div className="tarot-fifths-note-viewer" role="group" aria-label={`Notas del grado séptimo, ${seventh}`}>
        <span>vii° · {seventh}</span>
        <div>{viewer.map(({ pitch, name }) => <button key={pitch} type="button" aria-label={`Tocar nota ${name}`}
          onClick={() => { onChord([pitch]); setPlayed(name); }}>{name}</button>)}</div>
      </div>
      <div className="tarot-fifths-controls">
        <button type="button" aria-label="Quinta anterior" onClick={() => turn(target, (target < 0 ? selector : rotations[target]) - step, true)}>‹</button>
        <select aria-label="Pieza para girar" value={target} onChange={(event) => setTarget(Number(event.target.value))}>
          <option value={-1}>Selector</option>
          {rings.map(({ label }, index) => <option key={label} value={index}>{label}</option>)}
        </select>
        <button type="button" aria-label="Quinta siguiente" onClick={() => turn(target, (target < 0 ? selector : rotations[target]) + step, true)}>›</button>
      </div>
      <output className="sr-only" aria-label="Acorde tocado">{played}</output>
    </div>
  );
}
