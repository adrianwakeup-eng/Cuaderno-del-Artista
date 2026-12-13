import { TarotGuitar, playGuitarNote } from './TarotGuitar';
import React, { useCallback, useEffect, useLayoutEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, MoonStar, Sparkles, Volume2, Pause, X } from 'lucide-react';
import roomWings from './habitacion-laterales.webp';
import readerHands from './lector-manos.webp';
import readerMotion from './lector-bucle.mp4';
import { TarotPalmLights } from './TarotPalmLights';
import './tarot.css';

const CARD_READING_TRANSFORM = 'translate3d(0,0,0) perspective(850px) rotateX(0deg) rotateZ(0deg) scale(1)';
const CARD_FLIGHT_EASING = 'cubic-bezier(.42,0,.30,1)';

const deck = [
  { name: 'El Sol', artwork: 0, reading: 'Haz espacio para lo que te devuelve la alegría.', action: 'Escribe a alguien con quien siempre te ríes y proponle un momento para ponerse al día.' },
  { name: 'La Luna', artwork: 1, reading: 'Date tiempo para entender lo que hoy parece confuso.', action: 'Anota qué sabes, qué estás suponiendo y una pregunta que te ayudaría a aclararlo.' },
  { name: 'La Estrella', artwork: 2, reading: 'Elige un pequeño paso hacia algo que te ilusiona.', action: 'Elige algo que te ilusiona y dedícale diez minutos hoy.' },
  { name: 'La Fuerza', artwork: 3, reading: 'La paciencia también es una forma de valentía.', action: 'Antes de responder a algo que te irrite, respira y escribe lo que quieres decir en una sola frase.' },
  { name: 'La Templanza', artwork: 4, reading: 'Busca equilibrio entre dar a los demás y cuidar de ti.', action: 'Aparta un rato para ayudar a alguien y otro para descansar tú.' },
  { name: 'El Ermitaño', artwork: 5, reading: 'Reserva un momento de calma para escucharte.', action: 'Pasa cinco minutos sin pantalla y anota la idea que más se repita.' },
  { name: 'El Mundo', artwork: 6, reading: 'Reconoce algo que has terminado antes de empezar lo siguiente.', action: 'Escribe una cosa que terminaste esta semana y celebra ese avance con un gesto sencillo.' },
  { name: 'La Emperatriz', artwork: 7, reading: 'Dedica tiempo a algo que quieras ver crecer.', action: 'Cuida una planta, prepara algo en casa o dedica quince minutos a un proyecto creativo.' },
  { name: 'El Mago', artwork: 8, reading: 'Empieza con los recursos que ya tienes a mano.', action: 'Escoge una tarea pendiente y empieza con algo que ya tienes a mano.' },
  { name: 'La Rueda', artwork: 9, reading: 'Observa qué puedes ajustar cuando cambien tus planes.', action: 'Si cambia un plan, anota dos alternativas sencillas y elige una.' },
  { name: 'La Justicia', artwork: 10, reading: 'Antes de decidir, escucha las dos versiones.', action: 'Si hay un desacuerdo, pregunta primero cómo lo vivió la otra persona.' },
  { name: 'El Carro', artwork: 11, reading: 'Escoge una dirección y concentra ahí tu energía.', action: 'Elige una prioridad y reserva veinte minutos para avanzar sin interrupciones.' },
];

const artworkFiles = import.meta.glob<string>('./cartas/*.webp', {
  eager: true, import: 'default', query: '?url',
});

const narrationFiles = import.meta.glob<string>('./voz/*.mp3', {
  eager: true, import: 'default', query: '?url',
});

const getArtwork = (card: (typeof deck)[number]) => artworkFiles[`./cartas/${card.artwork}.webp`];

const positions = ['Energía de hoy', 'El desafío', 'Tu guía'];

const signs = ['Aries', 'Tauro', 'Géminis', 'Cáncer', 'Leo', 'Virgo', 'Libra', 'Escorpio', 'Sagitario', 'Capricornio', 'Acuario', 'Piscis'] as const;
type Sign = (typeof signs)[number];

// The zodiac repeats in the order fire, earth, air, water.
const elementCards = [[0, 3, 11], [4, 6, 7], [2, 8, 10], [1, 5, 9]];

function drawDailyCards(date: Date, familyId: string, sign: Sign) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  let seed = 2_166_136_261;
  for (const character of `${day}/${familyId}/${sign}`) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16_777_619) >>> 0;
  }
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i--) {
    seed = (Math.imul(1_664_525, seed) + 1_013_904_223) >>> 0;
    const j = Math.floor((seed / 4_294_967_296) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const element = elementCards[signs.indexOf(sign) % elementCards.length];
  const guide = cards.find((card) => element.includes(card.artwork))!;
  return [...cards.filter((card) => card !== guide).slice(0, positions.length - 1), guide];
}

function readSign(key: string): Sign | '' {
  try {
    const value = localStorage.getItem(key);
    return signs.find((sign) => sign === value) ?? '';
  } catch {
    return '';
  }
}

export function TarotView({ onBack }: { onBack: () => void }) {
  const familyId = 'cuaderno-artista';
  return <PersonalTarot key={familyId} familyId={familyId} onBack={onBack} />;
}

function PersonalTarot({ familyId, onBack }: { familyId: string; onBack: () => void }) {
  const storageKey = `nazco-tarot-sign:${familyId}`;
  const [sign, setSign] = useState(() => readSign(storageKey));
  const [draft, setDraft] = useState(sign);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [sign]);

  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    const refreshDate = () => setDate((current) => {
      const now = new Date();
      return current.toDateString() === now.toDateString() ? current : now;
    });
    const timer = window.setInterval(refreshDate, 30_000);
    window.addEventListener('focus', refreshDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshDate);
    };
  }, []);

  if (sign) {
    return <TarotReading key={`${sign}/${date.toDateString()}`} date={date} familyId={familyId} sign={sign}
      onBack={onBack} />;
  }

  return (
    <section className="tarot-room tarot-sign-setup mx-auto max-w-2xl" aria-labelledby="tarot-sign-title">
      <button type="button" className="tarot-back" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden="true" /> Volver a la portada
      </button>
      <MoonStar aria-hidden="true" className="tarot-sign-icon" />
      <h1 id="tarot-sign-title" className="font-editorial">Tu tarot del día</h1>
      <p>Elige tu signo para recibir tu tirada simbólica de tres cartas cada día.</p>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!draft) return;
        try { localStorage.setItem(storageKey, draft); } catch { /* Keep the preference for this visit. */ }
        setSign(draft);
      }}>
        <label htmlFor="tarot-zodiac">Signo zodiacal</label>
        <select id="tarot-zodiac" required value={draft}
          onChange={(event) => setDraft(signs.find((option) => option === event.target.value) ?? '')}>
          <option value="">Elige tu signo</option>
          {signs.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        <div className="tarot-sign-actions">
          <button className="tarot-launch" type="submit" disabled={!draft}>Ver mi tirada</button>
          {sign && <button className="tarot-back" type="button" onClick={() => {
            setDraft(sign);
              }}>Cancelar</button>}
        </div>
      </form>
    </section>
  );
}

function TarotReading({ date, familyId, sign, onBack }: {
  date: Date;
  familyId: string;
  sign: Sign;
  onBack: () => void;
}) {
  const cards = useMemo(() => drawDailyCards(date, familyId, sign), [date, familyId, sign]);
  const [guitarOpen, setGuitarOpen] = useState(false);
  const guitarButton = useRef<SVGSVGElement>(null);
  const guitarChime = useRef<AudioContext | null>(null);
  const [guitarEntering, setGuitarEntering] = useState(false);
  const [lightOrigin, setLightOrigin] = useState({ x: 0, y: 0 });
  const guitarContourId = useId();
  const [revealed, setRevealed] = useState<number[]>([]);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);
  const [audioMessage, setAudioMessage] = useState('');
  const [narrating, setNarrating] = useState(false);
  const readerRef = useRef<HTMLVideoElement>(null);
  const [lightBurst, setLightBurst] = useState(0);
  const [burstCard, setBurstCard] = useState<number | null>(null);
  const [readerPlaying, setReaderPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setReducedMotion(preference.matches);
      if (preference.matches) setReaderPlaying(false);
    };
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const narrationRef = useRef<HTMLAudioElement | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const tableCards = useRef<(HTMLSpanElement | null)[]>([]);
  const cardGesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const flightRef = useRef<Animation | null>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const pressedOutsideRef = useRef(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailReturning, setDetailReturning] = useState(false);
  const activeCard = selectedIndex === null ? null : cards[selectedIndex];

  const stopNarration = useCallback(() => {
    const audio = narrationRef.current;
    narrationRef.current = null;
    if (audio) {
      audio.onplaying = null;
      audio.onpause = null;
      audio.onended = null;
      audio.pause();
    }
    setNarrating(false);
  }, []);

  const readCard = (index: number, resume = false) => {
    if (resume && narrationRef.current && !narrationRef.current.paused) {
      narrationRef.current.pause();
      return;
    }
    if (!resume) stopNarration();
    const track = narrationFiles[`./voz/${cards[index].artwork}.mp3`];
    if (!track) {
      setAudioMessage('La narración de esta carta no está disponible.');
      return;
    }
    const audio = narrationRef.current ?? new Audio(track);
    narrationRef.current = audio;
    const updatePlayback = () => {
      if (narrationRef.current === audio) setNarrating(!audio.paused && !audio.ended);
    };
    audio.onplaying = audio.onpause = audio.onended = updatePlayback;
    setAudioMessage('');
    void audio.play().catch(() => {
      if (narrationRef.current === audio) {
        setNarrating(false);
        setAudioMessage('No se pudo reproducir la voz. Puedes volver a pulsar Escuchar.');
      }
    });
  };

  const openCard = (index: number) => {
    if (closingRef.current || selectedIndex !== null) return;
    setRevealed((current) => current.includes(index) ? current : [...current, index]);
    setDetailReturning(false);
    setDetailVisible(false);
    setSelectedIndex(index);
    setBurstCard(index);
    setLightBurst((value) => value + 1);
    readCard(index);
  };

  const getTableTransform = (index: number) => {
    const from = tableCards.current[index]?.getBoundingClientRect();
    const to = previewRef.current?.getBoundingClientRect();
    if (!from || !to || !to.width || !to.height) return null;
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    const angle = [-7, 1, 9.2][index];
    return `translate3d(${x}px,${y}px,0) perspective(850px) rotateX(65deg) rotateZ(${angle}deg) scale(${from.width / to.width})`;
  };

  const finalizeClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    flightRef.current?.cancel();
    flightRef.current = null;
    stopNarration();
    closingRef.current = false;
    pressedOutsideRef.current = false;
    setDetailReturning(false);
    setDetailVisible(false);
    setAudioMessage('');
    setSelectedIndex(null);
  }, [stopNarration]);

  useLayoutEffect(() => {
    const preview = previewRef.current;
    if (selectedIndex === null || !preview) return;
    closingRef.current = false;
    const tableTransform = getTableTransform(selectedIndex);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!tableTransform || reduceMotion) {
      setDetailVisible(true);
      return;
    }
    const fadeFrame = requestAnimationFrame(() => {
      if (!closingRef.current) setDetailVisible(true);
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!closingRef.current) setDetailVisible(true);
    }, 120);
    try {
      flightRef.current = preview.animate([
        { transform: tableTransform },
        { transform: CARD_READING_TRANSFORM },
      ], { duration: 520, easing: CARD_FLIGHT_EASING });
    } catch {
      flightRef.current = null;
    }
    return () => {
      cancelAnimationFrame(fadeFrame);
      window.clearTimeout(fallbackTimer);
      flightRef.current?.cancel();
      flightRef.current = null;
    };
  }, [selectedIndex]);

  const returnToTable = useCallback(() => {
    if (selectedIndex === null) return;
    // If already mid-close and user clicks again, immediately complete close (never deadlock!)
    if (closingRef.current) {
      finalizeClose();
      return;
    }
    stopNarration();
    const preview = previewRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !preview) {
      finalizeClose();
      return;
    }

    closingRef.current = true;
    setDetailReturning(true);
    setDetailVisible(false);

    // Guaranteed safety timeout so close can NEVER hang even if WAAPI animation stalls/cancels
    closeTimerRef.current = window.setTimeout(() => {
      finalizeClose();
    }, 520);

    const openingFlight = flightRef.current;
    if (openingFlight?.playState === 'running') {
      try {
        openingFlight.reverse();
        openingFlight.finished.then(finalizeClose, finalizeClose);
        return;
      } catch {
        finalizeClose();
        return;
      }
    }

    openingFlight?.cancel();
    const tableTransform = getTableTransform(selectedIndex);
    if (!tableTransform) {
      finalizeClose();
      return;
    }

    try {
      const flight = preview.animate([
        { transform: CARD_READING_TRANSFORM },
        { transform: tableTransform },
      ], { duration: 420, easing: CARD_FLIGHT_EASING, fill: 'forwards' });
      flightRef.current = flight;
      flight.finished.then(finalizeClose, finalizeClose);
    } catch {
      finalizeClose();
    }
  }, [selectedIndex, finalizeClose, stopNarration]);

  // Intercept Escape key when a card reading is open so it closes ONLY the card reading (not the whole Tarot dialog)
  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        returnToTable();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [selectedIndex, returnToTable]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
  }, []);

  function enterGuitar() {
    if (guitarEntering || guitarOpen) return;
    const body = guitarButton.current?.querySelector('.tarot-guitar-hit')?.getBoundingClientRect();
    if (body) setLightOrigin({ x: body.left + body.width / 2, y: body.top + body.height * .72 });
    setGuitarEntering(true);
    try {
      const context = guitarChime.current ??= new AudioContext();
      const play = () => {
        const start = context.currentTime + .01;
        [48, 55, 60, 64, 67, 72, 64, 67].forEach((note, index) => {
          playGuitarNote(context, 528 * 2 ** ((note - 72) / 12), .26, start + index * .113);
        });
      };
      if (context.state === 'running') play();
      else void context.resume().then(play).catch(() => {});
    } catch {
      // Audio is optional for opening the instrument.
    }
  }

  useEffect(() => () => {
    void guitarChime.current?.close().catch(() => {});
  }, []);

  useEffect(() => {
    if (!guitarEntering) return;
    const timer = window.setTimeout(() => {
      setGuitarEntering(false);
      setGuitarOpen(true);
    }, reducedMotion ? 0 : 1150);
    return () => window.clearTimeout(timer);
  }, [guitarEntering, reducedMotion]);

  useEffect(() => () => narrationRef.current?.pause(), []);

  return (
    <>
      <div className="tarot-sanctuary" aria-hidden="true">
        <div className="tarot-sanctuary-mist" />
        <div className="tarot-room-side tarot-room-side-potions" />
        <div className="tarot-room-side tarot-room-side-guitar" />
      </div>
      <svg ref={guitarButton} className="tarot-room-side tarot-guitar-hover" viewBox="0 0 337 750"
        preserveAspectRatio="none" role="button" tabIndex={0} aria-label="Abrir guitarra"
        data-entering={guitarEntering}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            enterGuitar();
          }
        }}>
        <defs>
          <path id={guitarContourId} d="M 153,163 Q 170,157 188,167 L 184,178 Q 197,170 195,181 L 187,185 L 186,192 Q 196,186 194,196 L 185,200 L 184,205 Q 193,199 192,209 L 181,214 L 160,340 C 191,339 208,354 205,379 C 204,390 194,406 196,420 C 200,444 222,470 222,494 C 228,535 199,555 136,554 C 84,555 46,543 44,509 C 40,478 52,452 71,429 C 81,415 90,399 84,386 C 73,355 98,338 130,339 L 145,214 Q 132,216 136,205 L 145,206 L 146,197 Q 135,201 139,191 L 147,191 L 148,183 Q 139,188 142,178 L 150,178 Z" />
          <clipPath id={`${guitarContourId}-clip`}><use href={`#${guitarContourId}`} /></clipPath>
        </defs>
        <g className="tarot-guitar-relief">
          <image href={roomWings} x={-337} width={674} height={750} preserveAspectRatio="none"
            clipPath={`url(#${guitarContourId}-clip)`} />
          <use href={`#${guitarContourId}`} className="tarot-guitar-edge" />
        </g>
        <use href={`#${guitarContourId}`} className="tarot-guitar-hit"
          onClick={enterGuitar} />
      </svg>
      {guitarEntering && !reducedMotion && (
        <div aria-hidden="true" className="tarot-guitar-screen-glow"
          style={{ backgroundImage: `radial-gradient(circle at ${lightOrigin.x}px ${lightOrigin.y}px, #fffbe6, #ffdb83 60%, #efb956)`,
            clipPath: `circle(var(--guitar-flash-radius) at ${lightOrigin.x}px ${lightOrigin.y}px)` }} />
      )}
      {guitarOpen && <TarotGuitar onClose={() => {
        setGuitarOpen(false);
        guitarButton.current?.focus();
      }} />}
      <section className="tarot-room tarot-reading-room mx-auto max-w-2xl" aria-labelledby="tarot-title">
        <div className="tarot-heading">
          <button type="button" className="tarot-back" onClick={onBack}>
            <ArrowLeft size={17} aria-hidden="true" /> Volver a la portada
          </button>
          <h1 id="tarot-title" className="font-editorial"><MoonStar aria-hidden="true" /> Tarot del día</h1>
          <p>Toca o desliza una carta para descubrir tu lectura.</p>
        </div>
        <div className="tarot-scene">
          <div className="tarot-table" data-revealing={revealed.length > 0} data-motion-video={readerPlaying}>
            <img className="tarot-reader" src={readerHands} alt="El lector de tarot con sus manos abiertas detrás de su mesa de cartas"
              width={928} height={1152} fetchPriority="high" />
            {!reducedMotion && (
              <video ref={readerRef} className="tarot-reader tarot-reader-motion" data-playing={readerPlaying}
                src={readerMotion} poster={readerHands} autoPlay muted loop playsInline preload="metadata"
                onPlaying={() => setReaderPlaying(true)} onError={() => setReaderPlaying(false)}
                aria-hidden="true" />
            )}
            {!reducedMotion && (
              <TarotPalmLights
                videoRef={readerRef}
                cardRefs={tableCards}
                playing={readerPlaying}
                burst={lightBurst}
                burstCard={burstCard}
                hoveredCard={hoveredCard}
              />
            )}
            {reducedMotion && revealed.length > 0 && (
              <div className="tarot-light-show" key={revealed.length} aria-hidden="true">
                <span className="tarot-light-rays" />
                <span className="tarot-palm-glow tarot-palm-glow-left" />
                <span className="tarot-palm-glow tarot-palm-glow-right" />
              </div>
            )}
            <div className="tarot-deck">
              {cards.map((card, index) => {
                const isRevealed = revealed.includes(index);
                return (
                  <button key={card.name} type="button" className="tarot-card" data-lifted={selectedIndex === index}
                    aria-label={isRevealed ? `${positions[index]}: ${card.name}. ${card.reading}` : `Revelar carta: ${positions[index]}`}
                    onPointerEnter={() => setHoveredCard(index)}
                    onPointerLeave={() => setHoveredCard((cur) => cur === index ? null : cur)}
                    onFocus={() => setHoveredCard(index)}
                    onBlur={() => setHoveredCard((cur) => cur === index ? null : cur)}
                    onPointerDown={(event) => {
                      if (!event.isPrimary || event.button !== 0) return;
                      setHoveredCard(index);
                      cardGesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                      try {
                        event.currentTarget.setPointerCapture(event.pointerId);
                      } catch {
                        // Ignore pointer capture errors on virtual pointers
                      }
                    }}
                    onPointerCancel={(event) => {
                      cardGesture.current = null;
                      try {
                        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                          event.currentTarget.releasePointerCapture(event.pointerId);
                        }
                      } catch {
                        // ignore
                      }
                    }}
                    onPointerUp={(event) => {
                      try {
                        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                          event.currentTarget.releasePointerCapture(event.pointerId);
                        }
                      } catch {
                        // ignore
                      }
                      const start = cardGesture.current;
                      if (!start || start.id !== event.pointerId) return;
                      cardGesture.current = null;
                      const dx = event.clientX - start.x;
                      const dy = event.clientY - start.y;
                      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 18) openCard(index);
                    }}
                    onClick={() => openCard(index)}>
                    <span className="tarot-card-flip" data-revealed={isRevealed} aria-hidden="true"
                      ref={(node) => { tableCards.current[index] = node; }}>
                      <span className="tarot-card-face tarot-card-back"><Sparkles size={18} /><span>{positions[index]}</span></span>
                      <span className="tarot-card-face tarot-card-front">
                        {isRevealed && <img src={getArtwork(card)} alt="" />}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {activeCard && selectedIndex !== null && (
          <div
            ref={detailRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Lectura de la carta: ${activeCard.name}`}
            className="tarot-detail"
            data-open="true"
            data-visible={detailVisible ? 'true' : undefined}
            data-returning={detailReturning ? 'true' : undefined}
            onPointerDown={(event) => {
              pressedOutsideRef.current = event.target === event.currentTarget;
            }}
            onPointerCancel={() => { pressedOutsideRef.current = false; }}
            onClick={(event) => {
              if (pressedOutsideRef.current && event.target === event.currentTarget) returnToTable();
              pressedOutsideRef.current = false;
            }}
          >
            <div className="tarot-detail-content">
              <button
                type="button"
                className="tarot-detail-close"
                aria-label="Cerrar lectura y volver a la mesa"
                title="Volver a la mesa (Esc)"
                onClick={() => returnToTable()}
              >
                <X size={18} aria-hidden="true" />
              </button>
              <div ref={previewRef} className="tarot-detail-card">
                <img className="tarot-detail-art" src={getArtwork(activeCard)} alt={activeCard.name} />
              </div>
              <div className="tarot-detail-text">
                <p>{positions[selectedIndex]}</p>
                <h2 className="font-editorial">{activeCard.name}</h2>
                <p>{activeCard.reading}</p>
                <p><strong>Consejo del lector:</strong> {activeCard.action}</p>
                <div className="tarot-detail-actions">
                  <button type="button" className="tarot-listen" onClick={() => readCard(selectedIndex, true)}>
                    {narrating ? <Pause size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                    {narrating ? 'Pausar' : 'Escuchar'}
                  </button>
                  <button type="button" className="tarot-detail-return" onClick={() => returnToTable()}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    Volver a la mesa
                  </button>
                </div>
                {narrating && <p className="tarot-audio-status" role="status">Narrando: {activeCard.name}</p>}
                {audioMessage && <p role="status">{audioMessage}</p>}
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
