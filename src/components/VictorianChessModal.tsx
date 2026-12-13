import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Crown,
  Lightbulb,
  Maximize2,
  Minimize2,
  RotateCcw,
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

const DEFAULT_W = 760;
const DEFAULT_H = 620;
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

  // Clear AI timer on unmount / close
  useEffect(() => {
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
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

      // If clicking a legal target square for the currently selected piece, move it!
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

      // Otherwise select a white piece (or deselect if clicking same/empty)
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

  const handleNewGame = () => {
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
  };

  const handleUndo = () => {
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
  };

  const handleHint = () => {
    if (aiThinking || gameState.turn !== 'w' || gameState.outcome !== 'playing') return;
    const suggestion = getHintMove(gameState);
    if (suggestion) {
      audioEngine.playYarnPluck(6);
      setHintMove(suggestion);
      setSelectedSquare(suggestion.from);
    }
  };

  // Board scale slider control (smoothly enlarges or shrinks window & 3D board at will)
  const maxAvailW = typeof window !== 'undefined' ? Math.max(MIN_W, window.innerWidth - 28) : 1280;
  const maxAvailH = typeof window !== 'undefined' ? Math.max(MIN_H, window.innerHeight - 36) : 860;
  const sizePercent = Math.round(
    ((size.w - MIN_W) / Math.max(1, maxAvailW - MIN_W)) * 100
  );

  const applyBoardSizePercent = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setIsFullscreen(false);
    const nextW = Math.round(MIN_W + ((maxAvailW - MIN_W) * clamped) / 100);
    const nextH = Math.round(MIN_H + ((maxAvailH - MIN_H) * clamped) / 100);
    setSize({ w: nextW, h: nextH });
    setPos((prev) => ({
      x: Math.max(12, Math.min(window.innerWidth - nextW - 12, prev.x)),
      y: Math.max(14, Math.min(window.innerHeight - nextH - 14, prev.y)),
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
    const maxX = Math.max(12, window.innerWidth - size.w - 12);
    const maxY = Math.max(14, window.innerHeight - size.h - 14);
    setPos({
      x: Math.max(12, Math.min(maxX, dragWindowRef.current.origX + dx)),
      y: Math.max(14, Math.min(maxY, dragWindowRef.current.origY + dy)),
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
    const maxW = Math.max(MIN_W, window.innerWidth - pos.x - 12);
    const maxH = Math.max(MIN_H, window.innerHeight - pos.y - 14);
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
    return 'Tu turno · Mueve las piezas doradas';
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
              ? { inset: '10px', width: 'calc(100vw - 20px)', height: 'calc(100vh - 20px)' }
              : { left: `${pos.x}px`, top: `${pos.y}px`, width: `${size.w}px`, height: `${size.h}px` }
          }
          className={`fixed z-[85] flex flex-col rounded-[22px] overflow-hidden select-none shadow-[0_28px_72px_rgba(12,5,2,0.58)] backdrop-blur-md ${
            isGold
              ? 'border-2 border-[#f7cf6a]/85 bg-[#1e1007]/32'
              : 'border-2 border-[#c89648]/80 bg-[#1a0d06]/36'
          }`}
        >
          {/* ORNATE VICTORIAN-GOLD DRAGGABLE HEADER (Translucent Smoked Glass) */}
          <div
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={handleHeaderPointerUp}
            onPointerCancel={handleHeaderPointerUp}
            className={`relative flex items-center justify-between gap-2 px-3.5 py-2 border-b shrink-0 backdrop-blur-md ${
              isFullscreen ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
            } ${
              isGold
                ? 'bg-gradient-to-r from-[#3f200b]/78 via-[#5d3110]/76 to-[#3f200b]/78 border-[#f4c75c]/50'
                : 'bg-gradient-to-r from-[#32150a]/78 via-[#471f0f]/76 to-[#32150a]/78 border-[#c99646]/45'
            }`}
          >
            {/* Left Title & Emblem */}
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center border shadow-inner shrink-0 ${
                  isGold
                    ? 'bg-gradient-to-b from-[#ffe685] to-[#cc8a14] border-[#fff4c4] text-[#3a1a04]'
                    : 'bg-gradient-to-b from-[#e4bc72] to-[#8f5b1e] border-[#f6dda2] text-[#281105]'
                }`}
              >
                <ChessKnightLogoIcon className="w-4 h-4" />
              </span>
              <div className="leading-tight min-w-0">
                <h2 className="font-display text-sm sm:text-[15px] font-extrabold tracking-wide text-[#ffe9a8] truncate">
                  Ajedrez Real 3D
                </h2>
                <p className="text-[10px] text-[#e7c58a]/85 truncate">
                  Arrastra para girar · Rueda para acercar
                </p>
              </div>
            </div>

            {/* Center: Theme Switcher (Dorado Brillante / Victoriano) + Difficulty */}
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center p-0.5 rounded-full bg-black/35 border border-[#e3b564]/40">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playStitchClick();
                    setTheme('gold');
                  }}
                  title="Tema Dorado Brillante 24k"
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${
                    theme === 'gold'
                      ? 'bg-gradient-to-b from-[#ffe478] to-[#df9712] text-[#3d1b05] shadow-sm'
                      : 'text-[#e8cb96] hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Dorado</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playStitchClick();
                    setTheme('victorian');
                  }}
                  title="Tema Victoriano Clásico (Caoba, Marfil y Latón)"
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold transition-all cursor-pointer ${
                    theme === 'victorian'
                      ? 'bg-gradient-to-b from-[#e7c17a] to-[#9b6523] text-[#271004] shadow-sm'
                      : 'text-[#e8cb96] hover:text-white'
                  }`}
                >
                  <Crown className="w-3 h-3" />
                  <span>Victoriano</span>
                </button>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-full bg-black/35 border border-[#e3b564]/35">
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
            </div>

            {/* Right Window Controls: Fullscreen + Close */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playStitchClick();
                  setIsFullscreen((prev) => !prev);
                }}
                title={isFullscreen ? 'Restaurar ventana flotante' : 'Ampliar tablero a pantalla completa'}
                aria-label={isFullscreen ? 'Restaurar tamaño' : 'Pantalla completa'}
                className="w-7 h-7 rounded-full bg-black/30 hover:bg-[#f5c555]/25 border border-[#e8bc6a]/45 text-[#ffebc2] flex items-center justify-center cursor-pointer transition-colors"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playToggleChime(false);
                  onClose();
                }}
                title="Cerrar ajedrez"
                aria-label="Cerrar ajedrez"
                className="w-7 h-7 rounded-full bg-[#7a1e28]/80 hover:bg-[#a62635] border border-[#f7b8bf]/45 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* INTUITIVE TOOLBAR: BOARD SIZE SLIDER + QUICK GAME & CAMERA BUTTONS */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#1b0e06]/52 backdrop-blur-sm border-b border-[#d4a253]/28 shrink-0">
            {/* Board Size Controller (Enlarge / Shrink freely at will!) */}
            <div
              title="Ajusta el tamaño del tablero de ajedrez a voluntad"
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2c170b]/90 border border-[#d6a352]/45 text-[#f6deb2]"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#e8c37c]">
                Tamaño
              </span>
              <button
                type="button"
                onClick={() => applyBoardSizePercent(sizePercent - 15)}
                title="Reducir tamaño del tablero"
                className="w-4 h-4 rounded-full bg-[#4a2812] hover:bg-[#693a1a] text-[#ffe9b5] text-[11px] font-extrabold flex items-center justify-center cursor-pointer"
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
                aria-label="Tamaño del tablero de ajedrez"
                className="w-20 sm:w-28 accent-[#f2c04c] cursor-pointer h-1.5"
              />
              <button
                type="button"
                onClick={() => applyBoardSizePercent(sizePercent + 15)}
                title="Aumentar tamaño del tablero"
                className="w-4 h-4 rounded-full bg-[#4a2812] hover:bg-[#693a1a] text-[#ffe9b5] text-[11px] font-extrabold flex items-center justify-center cursor-pointer"
              >
                +
              </button>
            </div>

            {/* Game Controls (Pista · Deshacer · Nueva) + Camera Views */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={handleHint}
                disabled={aiThinking || gameState.turn !== 'w' || gameState.outcome !== 'playing'}
                title="Mostrar una jugada sugerida en el tablero"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#224733]/90 hover:bg-[#2b5b41] border border-[#8ce0b3]/45 text-[#dcffec] text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-45"
              >
                <Lightbulb className="w-3 h-3 text-[#7cf2b6]" />
                <span>Pista</span>
              </button>

              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                title="Deshacer tu última jugada"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-40"
              >
                <Undo2 className="w-3 h-3" />
                <span>Deshacer</span>
              </button>

              <button
                type="button"
                onClick={handleNewGame}
                title="Comenzar una partida nueva"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[11px] font-bold cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Nueva</span>
              </button>

              {/* Camera Angle Switcher */}
              <div className="inline-flex items-center p-0.5 rounded-full bg-black/35 border border-[#d6a352]/35 ml-0.5">
                <Eye className="w-3 h-3 text-[#e8c37c] ml-1.5 mr-0.5" />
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
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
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
                title="Girar el tablero 180°"
                aria-label="Girar tablero"
                className="inline-flex items-center gap-1 h-7 px-2 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[10.5px] font-bold cursor-pointer transition-colors"
              >
                <FlipVertical2 className="w-3 h-3" />
                <span className="hidden md:inline">Girar</span>
              </button>
            </div>
          </div>

          {/* 3D INTERACTIVE BOARD VIEWPORT (Translucent Glass Aura) */}
          <div
            className="relative flex-1 min-h-0 overflow-hidden"
            style={{
              background: isGold
                ? 'radial-gradient(ellipse 76% 72% at 50% 46%, rgba(255, 214, 120, 0.14) 0%, rgba(36, 18, 7, 0.18) 62%, rgba(16, 8, 3, 0.28) 100%)'
                : 'radial-gradient(ellipse 76% 72% at 50% 46%, rgba(224, 174, 98, 0.12) 0%, rgba(32, 14, 7, 0.20) 62%, rgba(14, 6, 3, 0.30) 100%)',
            }}
          >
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
                  className="absolute inset-0 z-30 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
                >
                  <div className="rounded-2xl bg-gradient-to-b from-[#3d210e] to-[#241107] border-2 border-[#f7cf6a] p-4 shadow-2xl text-center">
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
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-2 rounded-full bg-gradient-to-r from-[#4b270e]/95 via-[#6b3a12]/95 to-[#4b270e]/95 border-2 border-[#ffe078] shadow-2xl backdrop-blur-md"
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

          {/* ELEGANT BOTTOM STATUS & CAPTURED PIECES BAR */}
          <div className="relative flex items-center justify-between gap-2 px-3.5 py-1.5 bg-[#1b0e06]/58 backdrop-blur-sm border-t border-[#d4a253]/30 text-[11px] shrink-0">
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
            </div>

            <div className="flex items-center gap-3 shrink-0 pr-5">
              {gameState.capturedByWhite.length > 0 && (
                <span
                  title="Piezas capturadas por ti"
                  className="text-[#f4d48e] tracking-tight text-xs"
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
              {gameState.capturedByBlack.length > 0 && (
                <span
                  title="Piezas capturadas por el programa"
                  className="text-[#c9a87a] tracking-tight text-xs"
                >
                  {gameState.capturedByBlack.map((pt, idx) => (
                    <span key={`b-${idx}`}>{PIECE_UNICODE.w[pt]}</span>
                  ))}
                  {materialDiff < 0 && (
                    <span className="ml-1 text-[10px] font-mono-tab text-[#f59c9c] font-bold">
                      +{Math.abs(materialDiff)}
                    </span>
                  )}
                </span>
              )}
            </div>

            {/* Free Drag-to-Resize Corner Handle */}
            {!isFullscreen && (
              <div
                onPointerDown={handleCornerResizeDown}
                onPointerMove={handleCornerResizeMove}
                onPointerUp={handleCornerResizeUp}
                onPointerCancel={handleCornerResizeUp}
                title="Arrastra esta esquina para cambiar el tamaño del tablero libremente"
                className="absolute right-0.5 bottom-0.5 w-6 h-6 flex items-center justify-center text-[#e8be6c]/75 hover:text-[#ffe699] cursor-nwse-resize"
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
