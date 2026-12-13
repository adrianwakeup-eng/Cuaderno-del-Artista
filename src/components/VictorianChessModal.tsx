import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Crown,
  Lightbulb,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  Undo2,
  X,
  Eye,
  FlipVertical2,
  GripHorizontal,
} from 'lucide-react';
import {
  applyMove,
  chooseAiMove,
  computeMaterialDiff,
  createInitialGameState,
  getHintMove,
  getLegalMovesForSquare,
  PIECE_NAMES_ES,
  PIECE_UNICODE,
  sqToAlgebraic,
  type ChessDifficulty,
  type ChessGameState,
  type ChessMove,
  type PieceType,
} from '../utils/chessEngine';
import { parseSpanishChessCommand } from '../utils/chessVoiceParser';
import {
  VictorianChess3DScene,
  type ChessCameraPreset,
  type ChessVisualTheme,
} from './chess/VictorianChess3DScene';
import { audioEngine } from '../utils/audioEngine';

interface VictorianChessModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const DEFAULT_W = 780;
const DEFAULT_H = 640;
const MIN_W = 480;
const MIN_H = 440;

export const ChessKnightLogoIcon: React.FC<{ className?: string }> = ({
  className = 'w-3.5 h-3.5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5.5 20.5h13" />
    <path d="M6.8 17.8h10.4l.8 2.7H6l.8-2.7Z" />
    <path d="M8.4 17.8c.2-2.8 1.2-4.6 2.8-6.1-.8-.3-1.6-.2-2.6.4l-1.5-1.4c1.3-2.5 2.7-4.5 4.8-5.7L12.6 3l1.7 1.3c2.5.8 4 3 4 6.2 0 2.6-1.1 5-2.1 7.3" />
    <circle cx="11.8" cy="7.6" r="0.65" fill="currentColor" stroke="none" />
  </svg>
);

export const VictorianChessModal: React.FC<VictorianChessModalProps> = ({ isOpen, onClose }) => {
  const [gameState, setGameState] = useState<ChessGameState>(() => createInitialGameState());
  const [history, setHistory] = useState<ChessGameState[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<ChessMove | null>(null);
  const [pendingPromotionMoves, setPendingPromotionMoves] = useState<ChessMove[] | null>(null);
  const [aiThinking, setAiThinking] = useState<boolean>(false);

  const [theme, setTheme] = useState<ChessVisualTheme>('gold');
  const [difficulty, setDifficulty] = useState<ChessDifficulty>('facil');
  const [cameraPreset, setCameraPreset] = useState<ChessCameraPreset>('clasica');
  const [flipped, setFlipped] = useState<boolean>(false);

  // Voice & natural Spanish chess command state
  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string>('');
  const [voiceLiveTranscript, setVoiceLiveTranscript] = useState<string>('');
  const [manualCommand, setManualCommand] = useState<string>('');
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const keepListeningRef = useRef<boolean>(false);

  // Floating window position, free size & fullscreen toggle
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [size, setSize] = useState<{ w: number; h: number }>(() => {
    if (typeof window === 'undefined') return { w: DEFAULT_W, h: DEFAULT_H };
    return {
      w: Math.min(DEFAULT_W, Math.max(MIN_W, window.innerWidth - 48)),
      h: Math.min(DEFAULT_H, Math.max(MIN_H, window.innerHeight - 64)),
    };
  });
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 80, y: 40 };
    const w = Math.min(DEFAULT_W, Math.max(MIN_W, window.innerWidth - 48));
    const h = Math.min(DEFAULT_H, Math.max(MIN_H, window.innerHeight - 64));
    return {
      x: Math.max(16, Math.round((window.innerWidth - w) / 2)),
      y: Math.max(24, Math.round((window.innerHeight - h) / 2)),
    };
  });

  const dragWindowRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const resizeWindowRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  }>({ active: false, startX: 0, startY: 0, origW: DEFAULT_W, origH: DEFAULT_H });

  const aiTimerRef = useRef<number | null>(null);

  const legalMovesForSelected = useMemo(() => {
    if (selectedSquare === null || gameState.turn !== 'w' || gameState.outcome !== 'playing') {
      return [];
    }
    return getLegalMovesForSquare(gameState, selectedSquare);
  }, [gameState, selectedSquare]);

  // Clear AI timer and speech recognition on unmount
  useEffect(() => {
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
      keepListeningRef.current = false;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    };
  }, []);

  // Trigger AI move automatically when it's Black's turn
  useEffect(() => {
    if (!isOpen) return;
    if (gameState.turn !== 'b' || gameState.outcome !== 'playing') {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    const delay = difficulty === 'facil' ? 380 : difficulty === 'medio' ? 460 : 520;
    aiTimerRef.current = window.setTimeout(() => {
      const reply = chooseAiMove(gameState, difficulty);
      if (reply) {
        const next = applyMove(gameState, reply);
        setGameState(next);
        setHintMove(null);
        if (next.outcome !== 'playing') {
          audioEngine.playSaveChime();
        } else if (reply.captured) {
          audioEngine.playYarnPluck(2);
        } else {
          audioEngine.playStitchClick();
        }
      }
      setAiThinking(false);
      aiTimerRef.current = null;
    }, delay);

    return () => {
      if (aiTimerRef.current) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [gameState, difficulty, isOpen]);

  const executePlayerMove = useCallback(
    (move: ChessMove) => {
      setHistory((prev) => [...prev, gameState]);
      const next = applyMove(gameState, move);
      setGameState(next);
      setSelectedSquare(null);
      setHintMove(null);
      setPendingPromotionMoves(null);

      if (next.outcome === 'checkmate_white_wins') {
        audioEngine.playSaveChime();
      } else if (move.captured) {
        audioEngine.playYarnPluck(5);
      } else {
        audioEngine.playStitchClick();
      }
    },
    [gameState]
  );

  const handleSquareClick = useCallback(
    (sq: number) => {
      if (aiThinking || gameState.turn !== 'w' || gameState.outcome !== 'playing') return;
      if (pendingPromotionMoves) return;

      if (selectedSquare !== null) {
        const matching = legalMovesForSelected.filter((m) => m.to === sq);
        if (matching.length > 0) {
          if (matching.length > 1 && matching[0].promotion) {
            setPendingPromotionMoves(matching);
            audioEngine.playStitchClick();
            return;
          }
          executePlayerMove(matching[0]);
          return;
        }
      }

      const clickedPiece = gameState.board[sq];
      if (clickedPiece && clickedPiece.color === 'w') {
        if (selectedSquare === sq) {
          setSelectedSquare(null);
        } else {
          setSelectedSquare(sq);
          audioEngine.playStitchClick();
        }
      } else {
        setSelectedSquare(null);
      }
    },
    [
      aiThinking,
      gameState,
      pendingPromotionMoves,
      selectedSquare,
      legalMovesForSelected,
      executePlayerMove,
    ]
  );

  const handleNewGame = useCallback(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    audioEngine.playToggleChime(true);
    setGameState(createInitialGameState());
    setHistory([]);
    setSelectedSquare(null);
    setHintMove(null);
    setPendingPromotionMoves(null);
    setAiThinking(false);
  }, []);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    audioEngine.playStitchClick();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGameState(prev);
    setSelectedSquare(null);
    setHintMove(null);
    setPendingPromotionMoves(null);
    setAiThinking(false);
  }, [history]);

  const handleHint = useCallback(() => {
    if (aiThinking || gameState.turn !== 'w' || gameState.outcome !== 'playing') return;
    const suggestion = getHintMove(gameState);
    if (suggestion) {
      audioEngine.playYarnPluck(6);
      setHintMove(suggestion);
      setSelectedSquare(suggestion.from);
    }
  }, [aiThinking, gameState]);

  // Process spoken or typed Spanish chess command
  const processSpanishCommand = useCallback(
    (transcript: string) => {
      const trimmed = transcript.trim();
      if (!trimmed) return;
      if (aiThinking) {
        setVoiceFeedback('Espera a que mueva el programa...');
        return;
      }
      const parsed = parseSpanishChessCommand(trimmed, gameState);
      if (!parsed) {
        setVoiceFeedback(`No entendí «${trimmed}». Ej: «Caballo F3» o «Peón 4 E»`);
        return;
      }
      if (parsed.kind === 'action') {
        setVoiceFeedback(`✓ ${parsed.summary}`);
        if (parsed.action === 'undo') handleUndo();
        else if (parsed.action === 'hint') handleHint();
        else if (parsed.action === 'new_game') handleNewGame();
        return;
      }
      if (parsed.kind === 'move') {
        if (gameState.turn !== 'w' || gameState.outcome !== 'playing') {
          setVoiceFeedback('No es tu turno en este momento.');
          return;
        }
        setVoiceFeedback(`✓ ${parsed.summary}`);
        executePlayerMove(parsed.move);
        return;
      }
      setVoiceFeedback(parsed.message);
    },
    [aiThinking, gameState, executePlayerMove, handleUndo, handleHint, handleNewGame]
  );

  const processCommandRef = useRef(processSpanishCommand);
  processCommandRef.current = processSpanishCommand;

  const stopVoiceListening = useCallback(() => {
    keepListeningRef.current = false;
    setIsListening(false);
    setVoiceLiveTranscript('');
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startVoiceListening = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    setVoiceOpen(true);

    if (!SpeechCtor) {
      setIsListening(false);
      setVoiceFeedback('Dictado directo disponible abajo: escribe ej. «Caballo F3» o «Peón 4 E»');
      return;
    }

    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new SpeechCtor();
    rec.lang = 'es-ES';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    recognitionRef.current = rec;
    keepListeningRef.current = true;

    rec.onstart = () => {
      setIsListening(true);
      setVoiceFeedback('Escuchando… Di ej. «Caballo F3», «Peón 4 E» o «Enroque»');
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript?.trim() ?? '';
        if (!text) continue;
        if (res.isFinal) {
          setVoiceLiveTranscript('');
          processCommandRef.current(text);
        } else {
          interim += (interim ? ' ' : '') + text;
        }
      }
      if (interim) setVoiceLiveTranscript(interim);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        keepListeningRef.current = false;
        setIsListening(false);
        setVoiceFeedback('Micrófono sin permiso · Puedes escribir la jugada aquí (ej. «Caballo F3»)');
      } else if (ev.error === 'audio-capture') {
        keepListeningRef.current = false;
        setIsListening(false);
        setVoiceFeedback('Sin micrófono detectado · Escribe tu jugada aquí (ej. «Peón 4 E»)');
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        keepListeningRef.current = false;
        setIsListening(false);
        setVoiceFeedback('Usa el cuadro de comandos: ej. «Caballo F3» o «Peón 4 E»');
      }
    };

    rec.onend = () => {
      if (keepListeningRef.current) {
        window.setTimeout(() => {
          if (!keepListeningRef.current) return;
          try {
            rec.start();
          } catch {
            keepListeningRef.current = false;
            setIsListening(false);
          }
        }, 240);
      } else {
        setIsListening(false);
      }
    };

    try {
      rec.start();
    } catch {
      keepListeningRef.current = false;
      setIsListening(false);
      setVoiceFeedback('Usa el cuadro de comandos: ej. «Caballo F3» o «Peón 4 E»');
    }
  }, []);

  const handleToggleVoice = () => {
    audioEngine.playToggleChime(!voiceOpen);
    if (voiceOpen) {
      stopVoiceListening();
      setVoiceOpen(false);
      setVoiceFeedback('');
    } else {
      startVoiceListening();
    }
  };

  // Board scale slider control (enlarge or shrink freely at will!)
  const maxAvailW = typeof window !== 'undefined' ? Math.max(MIN_W, window.innerWidth - 24) : 1280;
  const maxAvailH = typeof window !== 'undefined' ? Math.max(MIN_H, window.innerHeight - 28) : 860;
  const sizePercent = Math.round(((size.w - MIN_W) / Math.max(1, maxAvailW - MIN_W)) * 100);

  const applyBoardSizePercent = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setIsFullscreen(false);
    const nextW = Math.round(MIN_W + ((maxAvailW - MIN_W) * clamped) / 100);
    const nextH = Math.round(MIN_H + ((maxAvailH - MIN_H) * clamped) / 100);
    setSize({ w: nextW, h: nextH });
    setPos((prev) => ({
      x: Math.max(10, Math.min(window.innerWidth - nextW - 10, prev.x)),
      y: Math.max(12, Math.min(window.innerHeight - nextH - 12, prev.y)),
    }));
  };

  // Draggable header handlers
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isFullscreen) return;
    if ((e.target as HTMLElement).closest('button, input')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragWindowRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragWindowRef.current.active) return;
    const dx = e.clientX - dragWindowRef.current.startX;
    const dy = e.clientY - dragWindowRef.current.startY;
    const maxX = Math.max(10, window.innerWidth - size.w - 10);
    const maxY = Math.max(12, window.innerHeight - size.h - 12);
    setPos({
      x: Math.max(10, Math.min(maxX, dragWindowRef.current.origX + dx)),
      y: Math.max(12, Math.min(maxY, dragWindowRef.current.origY + dy)),
    });
  };

  const handleHeaderPointerUp = () => {
    dragWindowRef.current.active = false;
  };

  // Free corner resize handle
  const handleCornerResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setIsFullscreen(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeWindowRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origW: size.w,
      origH: size.h,
    };
  };

  const handleCornerResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeWindowRef.current.active) return;
    const dx = e.clientX - resizeWindowRef.current.startX;
    const dy = e.clientY - resizeWindowRef.current.startY;
    const maxW = Math.max(MIN_W, window.innerWidth - pos.x - 10);
    const maxH = Math.max(MIN_H, window.innerHeight - pos.y - 12);
    setSize({
      w: Math.max(MIN_W, Math.min(maxW, resizeWindowRef.current.origW + dx)),
      h: Math.max(MIN_H, Math.min(maxH, resizeWindowRef.current.origH + dy)),
    });
  };

  const handleCornerResizeUp = () => {
    resizeWindowRef.current.active = false;
  };

  const materialDiff = useMemo(() => computeMaterialDiff(gameState), [gameState]);

  const statusText = useMemo(() => {
    if (gameState.outcome === 'checkmate_white_wins') return '¡Jaque Mate! Ganaste la partida';
    if (gameState.outcome === 'checkmate_black_wins') return 'Jaque Mate · Gana el programa';
    if (gameState.outcome === 'stalemate') return 'Tablas por ahogado';
    if (gameState.outcome === 'draw_insufficient' || gameState.outcome === 'draw_50move') {
      return 'Partida en tablas';
    }
    if (aiThinking) return 'El programa está pensando...';
    if (gameState.inCheck) return '¡Jaque! Protege a tu Rey';
    if (hintMove) {
      return `Pista: ${PIECE_NAMES_ES[hintMove.piece.type]} ${sqToAlgebraic(hintMove.from)} → ${sqToAlgebraic(hintMove.to)}`;
    }
    return 'Tu turno · Mueve o dicta tu jugada';
  }, [gameState, aiThinking, hintMove]);

  const isGold = theme === 'gold';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.94 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          style={
            isFullscreen
              ? { inset: '8px', width: 'calc(100vw - 16px)', height: 'calc(100vh - 16px)' }
              : { left: `${pos.x}px`, top: `${pos.y}px`, width: `${size.w}px`, height: `${size.h}px` }
          }
          className="fixed z-[85] flex flex-col bg-transparent select-none pointer-events-none"
        >
          {/* FLOATING COMPACT VICTORIAN-GOLD HEADER PILL (100% transparent around it!) */}
          <div
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={handleHeaderPointerUp}
            onPointerCancel={handleHeaderPointerUp}
            className={`pointer-events-auto relative mx-auto w-full flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-2xl border shadow-[0_10px_28px_rgba(12,5,2,0.52)] backdrop-blur-md shrink-0 ${
              isFullscreen ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
            } ${
              isGold
                ? 'bg-[#2b1508]/78 border-[#f7cf6a]/70'
                : 'bg-[#241007]/80 border-[#c99646]/65'
            }`}
          >
            {/* Left Title & Emblem */}
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center border shadow-inner shrink-0 ${
                  isGold
                    ? 'bg-gradient-to-b from-[#ffe685] to-[#cc8a14] border-[#fff4c4] text-[#3a1a04]'
                    : 'bg-gradient-to-b from-[#e4bc72] to-[#8f5b1e] border-[#f6dda2] text-[#281105]'
                }`}
              >
                <ChessKnightLogoIcon className="w-3.5 h-3.5" />
              </span>
              <h2 className="font-display text-xs sm:text-sm font-extrabold tracking-wide text-[#ffe9a8] truncate">
                Ajedrez Real 3D
              </h2>
            </div>

            {/* Center: Theme + Difficulty + Board Size */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {/* Theme Switcher */}
              <div className="inline-flex items-center p-0.5 rounded-full bg-black/40 border border-[#e3b564]/40">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playStitchClick();
                    setTheme('gold');
                  }}
                  title="Tema Dorado Brillante 24k"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
                    theme === 'gold'
                      ? 'bg-gradient-to-b from-[#ffe478] to-[#df9712] text-[#3d1b05] shadow-sm'
                      : 'text-[#e8cb96] hover:text-white'
                  }`}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>Dorado</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playStitchClick();
                    setTheme('victorian');
                  }}
                  title="Tema Victoriano Clásico"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
                    theme === 'victorian'
                      ? 'bg-gradient-to-b from-[#e7c17a] to-[#9b6523] text-[#271004] shadow-sm'
                      : 'text-[#e8cb96] hover:text-white'
                  }`}
                >
                  <Crown className="w-2.5 h-2.5" />
                  <span>Victoriano</span>
                </button>
              </div>

              {/* Difficulty */}
              <div className="hidden sm:inline-flex items-center p-0.5 rounded-full bg-black/40 border border-[#e3b564]/35">
                {(
                  [
                    { id: 'facil', label: 'Fácil' },
                    { id: 'medio', label: 'Medio' },
                    { id: 'dificil', label: 'Difícil' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playStitchClick();
                      setDifficulty(lvl.id);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
                      difficulty === lvl.id
                        ? 'bg-[#f4c65a] text-[#381804] shadow-xs'
                        : 'text-[#e6c78d] hover:text-white'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>

              {/* Board Size Slider */}
              <div
                title="Aumenta o reduce el tamaño del tablero a voluntad"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/40 border border-[#d6a352]/40 text-[#f6deb2]"
              >
                <button
                  type="button"
                  onClick={() => applyBoardSizePercent(sizePercent - 15)}
                  title="Reducir tablero"
                  className="w-4 h-4 rounded-full bg-[#4a2812] hover:bg-[#693a1a] text-[#ffe9b5] text-[10.5px] font-extrabold flex items-center justify-center cursor-pointer"
                >
                  −
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={isFullscreen ? 100 : Math.max(0, Math.min(100, sizePercent))}
                  onChange={(e) => applyBoardSizePercent(Number(e.target.value))}
                  aria-label="Tamaño del tablero"
                  className="w-16 sm:w-20 accent-[#f2c04c] cursor-pointer h-1.5"
                />
                <button
                  type="button"
                  onClick={() => applyBoardSizePercent(sizePercent + 15)}
                  title="Aumentar tablero"
                  className="w-4 h-4 rounded-full bg-[#4a2812] hover:bg-[#693a1a] text-[#ffe9b5] text-[10.5px] font-extrabold flex items-center justify-center cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Right Controls: Voice Mic + Fullscreen + Close */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleVoice}
                title="Comandos de voz en español · Di la pieza y la casilla (ej. «Caballo F3», «Peón 4 E», «Enroque»)"
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full border text-[11px] font-extrabold cursor-pointer transition-all ${
                  voiceOpen
                    ? 'bg-gradient-to-b from-[#2f9c66] to-[#1d6e46] border-[#a5f5cc] text-white shadow-[0_0_12px_rgba(72,224,148,0.55)]'
                    : 'bg-[#3c210e]/90 hover:bg-[#573015] border-[#f0c766]/65 text-[#ffe8ad]'
                }`}
              >
                {voiceOpen ? (
                  <>
                    <Mic className={`w-3.5 h-3.5 ${isListening ? 'animate-pulse' : ''}`} />
                    <span>Voz</span>
                  </>
                ) : (
                  <>
                    <MicOff className="w-3.5 h-3.5 opacity-85" />
                    <span>Voz</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playStitchClick();
                  setIsFullscreen((prev) => !prev);
                }}
                title={isFullscreen ? 'Restaurar ventana flotante' : 'Ampliar a pantalla completa'}
                aria-label={isFullscreen ? 'Restaurar tamaño' : 'Pantalla completa'}
                className="w-7 h-7 rounded-full bg-black/35 hover:bg-[#f5c555]/25 border border-[#e8bc6a]/45 text-[#ffebc2] flex items-center justify-center cursor-pointer transition-colors"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopVoiceListening();
                  audioEngine.playToggleChime(false);
                  onClose();
                }}
                title="Cerrar ajedrez"
                aria-label="Cerrar ajedrez"
                className="w-7 h-7 rounded-full bg-[#7a1e28]/85 hover:bg-[#a62635] border border-[#f7b8bf]/45 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* VOICE / NATURAL SPANISH CHESS COMMAND BAR (Opens when clicking Mic icon) */}
          <AnimatePresence>
            {voiceOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                className="pointer-events-auto mt-1.5 mx-auto w-full max-w-[560px] flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#1d3427]/86 border border-[#84e8b4]/60 shadow-lg backdrop-blur-md shrink-0"
              >
                <button
                  type="button"
                  onClick={() => (isListening ? stopVoiceListening() : startVoiceListening())}
                  title={isListening ? 'Pausar micrófono' : 'Activar micrófono'}
                  className={`w-7 h-7 rounded-full flex items-center justify-center border shrink-0 cursor-pointer transition-all ${
                    isListening
                      ? 'bg-[#2dbd74] border-[#c8ffdf] text-[#082415] animate-pulse'
                      : 'bg-[#2a4b38] border-[#84e8b4]/50 text-[#d8ffea] hover:bg-[#356148]'
                  }`}
                >
                  {isListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!manualCommand.trim()) return;
                    processSpanishCommand(manualCommand);
                    setManualCommand('');
                  }}
                  className="flex-1 min-w-[180px] flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={voiceLiveTranscript || manualCommand}
                    onChange={(e) => {
                      setVoiceLiveTranscript('');
                      setManualCommand(e.target.value);
                    }}
                    placeholder="Di o escribe: «Caballo F3», «Peón 4 E», «Alfil C4», «Enroque»"
                    aria-label="Comando de ajedrez por voz o texto"
                    className="flex-1 h-7 px-2.5 rounded-full bg-black/35 border border-[#8ce6b7]/40 focus:border-[#b7ffd8] text-[11.5px] font-medium text-[#ebfff4] placeholder:text-[#9bdcb9]/80 outline-none"
                  />
                  <button
                    type="submit"
                    title="Ejecutar comando"
                    aria-label="Ejecutar comando de movimiento"
                    className="h-7 px-2.5 rounded-full bg-gradient-to-b from-[#ffe273] to-[#dc9410] hover:brightness-105 text-[#3a1804] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Send className="w-3 h-3" />
                    <span>Mover</span>
                  </button>
                </form>

                {voiceFeedback && (
                  <p className="w-full text-[10.5px] font-bold text-[#d2ffea] pl-9 -mt-0.5 truncate">
                    {voiceFeedback}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 100% FULLY TRANSPARENT 3D INTERACTIVE BOARD VIEWPORT */}
          <div className="pointer-events-auto relative flex-1 min-h-0 overflow-hidden bg-transparent">
            <VictorianChess3DScene
              gameState={gameState}
              selectedSquare={selectedSquare}
              legalMovesForSelected={legalMovesForSelected}
              hintMove={hintMove}
              theme={theme}
              cameraPreset={cameraPreset}
              flipped={flipped}
              interactive={!aiThinking && gameState.turn === 'w' && gameState.outcome === 'playing'}
              onSquareClick={handleSquareClick}
            />

            {/* Pawn Promotion Choice Overlay */}
            <AnimatePresence>
              {pendingPromotionMoves && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  className="absolute inset-0 z-30 flex items-center justify-center p-4"
                >
                  <div className="rounded-2xl bg-[#2a1408]/92 backdrop-blur-md border-2 border-[#f7cf6a] p-4 shadow-2xl text-center">
                    <p className="font-display text-sm font-extrabold text-[#ffe9a8] mb-3">
                      Coronación · Elige tu pieza
                    </p>
                    <div className="flex items-center gap-2">
                      {(['q', 'r', 'b', 'n'] as PieceType[]).map((pt) => {
                        const move = pendingPromotionMoves.find((m) => m.promotion === pt);
                        if (!move) return null;
                        return (
                          <button
                            key={pt}
                            type="button"
                            onClick={() => executePlayerMove(move)}
                            className="flex flex-col items-center gap-1 px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#ffe273] to-[#d99214] hover:brightness-110 border border-[#fff2b8] text-[#3a1804] font-extrabold shadow-md cursor-pointer transition-transform hover:scale-105"
                          >
                            <span className="text-2xl leading-none">{PIECE_UNICODE.w[pt]}</span>
                            <span className="text-[10.5px]">{PIECE_NAMES_ES[pt]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Victory / Draw Banner */}
            <AnimatePresence>
              {gameState.outcome !== 'playing' && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-2 rounded-full bg-[#3b1e0b]/92 border-2 border-[#ffe078] shadow-2xl backdrop-blur-md"
                >
                  <Crown className="w-4 h-4 text-[#ffe074] shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-[#fff2c8] whitespace-nowrap">
                    {statusText}
                  </span>
                  <button
                    type="button"
                    onClick={handleNewGame}
                    className="px-3 py-1 rounded-full bg-gradient-to-b from-[#ffe273] to-[#dc9410] text-[#3a1804] text-xs font-extrabold shadow cursor-pointer hover:brightness-105 whitespace-nowrap"
                  >
                    Jugar otra vez
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* FLOATING COMPACT BOTTOM CONTROL & STATUS PILL (Zero background box around the 3D board!) */}
          <div className="pointer-events-auto relative mx-auto w-full flex flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 rounded-2xl bg-[#241207]/76 backdrop-blur-md border border-[#e3b564]/55 shadow-[0_10px_28px_rgba(12,5,2,0.52)] text-[11px] shrink-0">
            {/* Turn status + captured pieces */}
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  gameState.inCheck
                    ? 'bg-[#ff5a5a] animate-pulse shadow-[0_0_8px_#ff5a5a]'
                    : aiThinking
                      ? 'bg-[#f4c65a] animate-pulse'
                      : 'bg-[#57d98b] shadow-[0_0_6px_#57d98b]'
                }`}
              />
              <span className="font-bold text-[#ffebc2] truncate">{statusText}</span>

              {gameState.capturedByWhite.length > 0 && (
                <span
                  title="Piezas capturadas por ti"
                  className="hidden md:inline text-[#f4d48e] tracking-tight text-xs ml-1"
                >
                  {gameState.capturedByWhite.map((pt, idx) => (
                    <span key={`w-${idx}`}>{PIECE_UNICODE.b[pt]}</span>
                  ))}
                  {materialDiff > 0 && (
                    <span className="ml-1 text-[10px] font-mono-tab text-[#84f0b2] font-bold">
                      +{materialDiff}
                    </span>
                  )}
                </span>
              )}
            </div>

            {/* Game & Camera Quick Actions */}
            <div className="flex flex-wrap items-center gap-1 pr-4">
              <button
                type="button"
                onClick={handleHint}
                disabled={aiThinking || gameState.turn !== 'w' || gameState.outcome !== 'playing'}
                title="Mostrar una jugada sugerida"
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#224733]/90 hover:bg-[#2b5b41] border border-[#8ce0b3]/45 text-[#dcffec] text-[10.5px] font-bold cursor-pointer transition-colors disabled:opacity-45"
              >
                <Lightbulb className="w-3 h-3 text-[#7cf2b6]" />
                <span>Pista</span>
              </button>

              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                title="Deshacer última jugada"
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[10.5px] font-bold cursor-pointer transition-colors disabled:opacity-40"
              >
                <Undo2 className="w-3 h-3" />
                <span>Deshacer</span>
              </button>

              <button
                type="button"
                onClick={handleNewGame}
                title="Partida nueva"
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[10.5px] font-bold cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Nueva</span>
              </button>

              <div className="inline-flex items-center p-0.5 rounded-full bg-black/35 border border-[#d6a352]/35">
                <Eye className="w-3 h-3 text-[#e8c37c] ml-1 mr-0.5" />
                {(
                  [
                    { id: 'clasica', label: '3D' },
                    { id: 'baja', label: 'Baja' },
                    { id: 'cenital', label: 'Arriba' },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playStitchClick();
                      setCameraPreset(cam.id);
                    }}
                    className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer ${
                      cameraPreset === cam.id
                        ? 'bg-[#f4c65a] text-[#3a1a04]'
                        : 'text-[#e5c58b] hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playStitchClick();
                  setFlipped((f) => !f);
                }}
                title="Girar tablero 180°"
                aria-label="Girar tablero"
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[10px] font-bold cursor-pointer transition-colors"
              >
                <FlipVertical2 className="w-3 h-3" />
              </button>
            </div>

            {/* Free Drag-to-Resize Corner Handle */}
            {!isFullscreen && (
              <div
                onPointerDown={handleCornerResizeDown}
                onPointerMove={handleCornerResizeMove}
                onPointerUp={handleCornerResizeUp}
                onPointerCancel={handleCornerResizeUp}
                title="Arrastra esta esquina para cambiar el tamaño del tablero libremente"
                className="absolute right-0.5 bottom-0.5 w-6 h-6 flex items-center justify-center text-[#e8be6c]/80 hover:text-[#ffe699] cursor-nwse-resize"
              >
                <GripHorizontal className="w-3.5 h-3.5 -rotate-45" />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
