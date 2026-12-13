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
  Volume2,
  VolumeX,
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
  getAllLegalMoves,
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
  getAvailablePieceTypes,
  getMovesForPieceType,
  parseSpanishChessAlternatives,
  parseSpanishChessCommand,
  type ChessVoiceCommandResult,
} from '../utils/chessVoiceParser';
import {
  startOfflineChessVoiceSession,
  type OfflineChessVoiceSession,
} from '../utils/chessOfflineSpeech';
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
      length: number;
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

interface ElectronChessVoiceAPI {
  startNativeChessVoice?: () => Promise<{ started: boolean; culture?: string; reason?: string }>;
  stopNativeChessVoice?: () => Promise<{ stopped: boolean }>;
  onNativeChessVoiceTranscript?: (cb: (transcript: string) => void) => () => void;
}

const DEFAULT_W = 780;
const DEFAULT_H = 640;
const MIN_W = 480;
const MIN_H = 440;

function speakChessSpanish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'es-ES';
    utt.rate = 1.08;
    utt.pitch = 1.0;
    const voices = synth.getVoices();
    const castilian =
      voices.find((v) => /^es[-_]ES/i.test(v.lang)) ??
      voices.find((v) => /^es/i.test(v.lang));
    if (castilian) utt.voice = castilian;
    synth.speak(utt);
  } catch {
    // ignore speech synthesis errors
  }
}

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

  // Fluid Spanish voice & guided dictation state
  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isLoadingVoiceModel, setIsLoadingVoiceModel] = useState<boolean>(false);
  const [voiceEchoEnabled, setVoiceEchoEnabled] = useState<boolean>(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string>('');
  const [voiceFeedbackTone, setVoiceFeedbackTone] = useState<'neutral' | 'ok' | 'warn'>('neutral');
  const [voiceLiveTranscript, setVoiceLiveTranscript] = useState<string>('');
  const [manualCommand, setManualCommand] = useState<string>('');
  const [activePieceFilter, setActivePieceFilter] = useState<PieceType | null>(null);
  const [disambiguateMoves, setDisambiguateMoves] = useState<ChessMove[] | null>(null);
  const [hoveredPreviewMove, setHoveredPreviewMove] = useState<ChessMove | null>(null);
  const [micLevel, setMicLevel] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const offlineVoiceRef = useRef<OfflineChessVoiceSession | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const keepListeningRef = useRef<boolean>(false);
  const nativeVoiceActiveRef = useRef<boolean>(false);
  const nativeUnsubRef = useRef<(() => void) | null>(null);
  const interimExecTimerRef = useRef<number | null>(null);
  const inputDictateTimerRef = useRef<number | null>(null);
  const lastExecutedRef = useRef<{ sig: string; at: number }>({ sig: '', at: 0 });
  const micMeterRef = useRef<{
    stream: MediaStream | null;
    ctx: AudioContext | null;
    rafId: number;
  }>({ stream: null, ctx: null, rafId: 0 });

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

  const isPlayerTurn = !aiThinking && gameState.turn === 'w' && gameState.outcome === 'playing';

  const legalMovesForSelected = useMemo(() => {
    if (selectedSquare === null || !isPlayerTurn) return [];
    return getLegalMovesForSquare(gameState, selectedSquare);
  }, [gameState, selectedSquare, isPlayerTurn]);

  const availablePieces = useMemo(
    () => (isPlayerTurn ? getAvailablePieceTypes(gameState) : []),
    [gameState, isPlayerTurn]
  );

  const castlingMoves = useMemo(() => {
    if (!isPlayerTurn) return [];
    return getAllLegalMoves(gameState).filter((m) => m.isCastleKingside || m.isCastleQueenside);
  }, [gameState, isPlayerTurn]);

  // Destinations shown in guided dictation strip when a piece type OR specific square is active
  const guidedDestinations = useMemo(() => {
    if (!isPlayerTurn) return [];
    let moves: ChessMove[] = [];
    if (selectedSquare !== null) {
      moves = legalMovesForSelected;
    } else if (activePieceFilter) {
      moves = getMovesForPieceType(gameState, activePieceFilter);
    }
    // Deduplicate promotion variants for clean UI chips (prefer Queen promotion)
    const byKey = new Map<string, ChessMove>();
    for (const m of moves) {
      const key = `${m.from}-${m.to}`;
      const existing = byKey.get(key);
      if (!existing || m.promotion === 'q') byKey.set(key, m);
    }
    return Array.from(byKey.values());
  }, [isPlayerTurn, selectedSquare, legalMovesForSelected, activePieceFilter, gameState]);

  // Live preview parsed directly from what the user is speaking or typing
  const liveInputText = voiceLiveTranscript || manualCommand;
  const liveParsedPreview = useMemo<ChessVoiceCommandResult | null>(() => {
    const trimmed = liveInputText.trim();
    if (!trimmed || !isPlayerTurn) return null;
    return parseSpanishChessCommand(trimmed, gameState, {
      selectedSquare,
      activePieceFilter,
      pendingPromotionMoves,
    });
  }, [liveInputText, isPlayerTurn, gameState, selectedSquare, activePieceFilter, pendingPromotionMoves]);

  // Highlighted pieces & move preview on the 3D board during dictation
  const voicePreviewMove = useMemo<ChessMove | null>(() => {
    if (hoveredPreviewMove) return hoveredPreviewMove;
    if (liveParsedPreview?.kind === 'move' || liveParsedPreview?.kind === 'promote') {
      return liveParsedPreview.move;
    }
    return null;
  }, [hoveredPreviewMove, liveParsedPreview]);

  const voiceHighlightSquares = useMemo<number[]>(() => {
    if (disambiguateMoves && disambiguateMoves.length > 0) {
      return Array.from(new Set(disambiguateMoves.map((m) => m.from)));
    }
    if (liveParsedPreview?.kind === 'select_piece') {
      return liveParsedPreview.originSquares;
    }
    if (liveParsedPreview?.kind === 'select_square') {
      return [liveParsedPreview.square];
    }
    if (liveParsedPreview?.kind === 'disambiguate') {
      return Array.from(new Set(liveParsedPreview.candidates.map((m) => m.from)));
    }
    if (activePieceFilter && isPlayerTurn) {
      return Array.from(new Set(getMovesForPieceType(gameState, activePieceFilter).map((m) => m.from)));
    }
    return [];
  }, [disambiguateMoves, liveParsedPreview, activePieceFilter, isPlayerTurn, gameState]);

  // Stop microphone audio-level visualizer cleanly
  const stopMicMeter = useCallback(() => {
    const meter = micMeterRef.current;
    if (meter.rafId) {
      window.cancelAnimationFrame(meter.rafId);
      meter.rafId = 0;
    }
    if (meter.stream) {
      meter.stream.getTracks().forEach((t) => t.stop());
      meter.stream = null;
    }
    if (meter.ctx) {
      meter.ctx.close().catch(() => {});
      meter.ctx = null;
    }
    setMicLevel(0);
  }, []);

  const startMicMeter = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    stopMicMeter();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      micMeterRef.current = { stream, ctx, rafId: 0 };

      const tick = () => {
        if (!micMeterRef.current.stream) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(1, rms * 6.5));
        micMeterRef.current.rafId = window.requestAnimationFrame(tick);
      };
      micMeterRef.current.rafId = window.requestAnimationFrame(tick);
    } catch {
      // Silently skip meter if mic stream unavailable
    }
  }, [stopMicMeter]);

  const clearInterimExecTimer = useCallback(() => {
    if (interimExecTimerRef.current !== null) {
      window.clearTimeout(interimExecTimerRef.current);
      interimExecTimerRef.current = null;
    }
    if (inputDictateTimerRef.current !== null) {
      window.clearTimeout(inputDictateTimerRef.current);
      inputDictateTimerRef.current = null;
    }
  }, []);

  const stopVoiceListening = useCallback(() => {
    keepListeningRef.current = false;
    clearInterimExecTimer();
    setIsLoadingVoiceModel(false);
    setIsListening(false);
    setVoiceLiveTranscript('');
    stopMicMeter();

    if (offlineVoiceRef.current) {
      try {
        offlineVoiceRef.current.stop();
      } catch {
        // ignore
      }
      offlineVoiceRef.current = null;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (nativeUnsubRef.current) {
      nativeUnsubRef.current();
      nativeUnsubRef.current = null;
    }
    if (nativeVoiceActiveRef.current) {
      nativeVoiceActiveRef.current = false;
      const api = (window as unknown as { electronAPI?: ElectronChessVoiceAPI }).electronAPI;
      api?.stopNativeChessVoice?.().catch(() => {});
    }
  }, [clearInterimExecTimer, stopMicMeter]);

  // Clear timers & speech recognition on unmount
  useEffect(() => {
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
      stopVoiceListening();
    };
  }, [stopVoiceListening]);

  // Auto-focus dictation input when voice bar opens so typing or macOS Dictation (Fn Fn) works immediately
  useEffect(() => {
    if (voiceOpen) {
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [voiceOpen]);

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
        if (voiceEchoEnabled) {
          const pieceName = PIECE_NAMES_ES[reply.piece.type];
          const dest = sqToAlgebraic(reply.to).toUpperCase();
          const checkNote = next.outcome === 'checkmate_black_wins'
            ? '. Jaque mate.'
            : next.inCheck
              ? '. Jaque.'
              : '';
          speakChessSpanish(`El programa juega ${pieceName} a ${dest}${checkNote}`);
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
  }, [gameState, difficulty, isOpen, voiceEchoEnabled]);

  const executePlayerMove = useCallback(
    (move: ChessMove, speakSummary?: string) => {
      const moveSig = `${move.from}-${move.to}-${gameState.fullMoveNumber}-${gameState.turn}`;
      const now = Date.now();
      if (lastExecutedRef.current.sig === moveSig && now - lastExecutedRef.current.at < 1600) {
        return;
      }
      lastExecutedRef.current = { sig: moveSig, at: now };

      setHistory((prev) => [...prev, gameState]);
      const next = applyMove(gameState, move);
      setGameState(next);
      setSelectedSquare(null);
      setHintMove(null);
      setPendingPromotionMoves(null);
      setActivePieceFilter(null);
      setDisambiguateMoves(null);
      setHoveredPreviewMove(null);
      setVoiceLiveTranscript('');
      setManualCommand('');

      if (next.outcome === 'checkmate_white_wins') {
        audioEngine.playSaveChime();
      } else if (move.captured) {
        audioEngine.playYarnPluck(5);
      } else {
        audioEngine.playStitchClick();
      }

      if (voiceEchoEnabled && speakSummary) {
        speakChessSpanish(speakSummary);
      }
    },
    [gameState, voiceEchoEnabled]
  );

  const handleSquareClick = useCallback(
    (sq: number) => {
      if (!isPlayerTurn || pendingPromotionMoves) return;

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
          setActivePieceFilter(null);
          setDisambiguateMoves(null);
        } else {
          setSelectedSquare(sq);
          setActivePieceFilter(clickedPiece.type);
          setDisambiguateMoves(null);
          audioEngine.playStitchClick();
        }
      } else {
        setSelectedSquare(null);
        setActivePieceFilter(null);
        setDisambiguateMoves(null);
      }
    },
    [
      isPlayerTurn,
      pendingPromotionMoves,
      selectedSquare,
      legalMovesForSelected,
      gameState,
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
    setActivePieceFilter(null);
    setDisambiguateMoves(null);
    setHoveredPreviewMove(null);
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
    setActivePieceFilter(null);
    setDisambiguateMoves(null);
    setHoveredPreviewMove(null);
    setAiThinking(false);
  }, [history]);

  const handleHint = useCallback(() => {
    if (!isPlayerTurn) return;
    const suggestion = getHintMove(gameState);
    if (suggestion) {
      audioEngine.playYarnPluck(6);
      setHintMove(suggestion);
      setSelectedSquare(suggestion.from);
      setActivePieceFilter(suggestion.piece.type);
      setDisambiguateMoves(null);
    }
  }, [isPlayerTurn, gameState]);

  const applyParsedCommand = useCallback(
    (parsed: ChessVoiceCommandResult, rawText: string) => {
      if (parsed.kind === 'promote') {
        setVoiceFeedbackTone('ok');
        setVoiceFeedback(`✓ ${parsed.summary}`);
        executePlayerMove(parsed.move, parsed.summary);
        return;
      }

      if (parsed.kind === 'action') {
        setVoiceFeedbackTone('ok');
        setVoiceFeedback(`✓ ${parsed.summary}`);
        if (parsed.action === 'undo') handleUndo();
        else if (parsed.action === 'hint') handleHint();
        else if (parsed.action === 'new_game') handleNewGame();
        else if (parsed.action === 'flip') {
          audioEngine.playStitchClick();
          setFlipped((f) => !f);
        } else if (parsed.action === 'cancel') {
          setSelectedSquare(null);
          setActivePieceFilter(null);
          setDisambiguateMoves(null);
          setHoveredPreviewMove(null);
        }
        setManualCommand('');
        setVoiceLiveTranscript('');
        return;
      }

      if (parsed.kind === 'move') {
        if (!isPlayerTurn) {
          setVoiceFeedbackTone('warn');
          setVoiceFeedback('Espera tu turno...');
          return;
        }
        setVoiceFeedbackTone('ok');
        setVoiceFeedback(`✓ ${parsed.summary}`);
        executePlayerMove(parsed.move, parsed.summary);
        return;
      }

      if (parsed.kind === 'select_piece') {
        audioEngine.playStitchClick();
        setActivePieceFilter(parsed.pieceType);
        setDisambiguateMoves(null);
        if (parsed.originSquares.length === 1) {
          setSelectedSquare(parsed.originSquares[0]);
        } else {
          setSelectedSquare(null);
        }
        setVoiceFeedbackTone('ok');
        setVoiceFeedback(parsed.summary);
        setManualCommand('');
        setVoiceLiveTranscript('');
        return;
      }

      if (parsed.kind === 'select_square') {
        audioEngine.playStitchClick();
        setSelectedSquare(parsed.square);
        setActivePieceFilter(gameState.board[parsed.square]?.type ?? null);
        setDisambiguateMoves(null);
        setVoiceFeedbackTone('ok');
        setVoiceFeedback(parsed.summary);
        setManualCommand('');
        setVoiceLiveTranscript('');
        return;
      }

      if (parsed.kind === 'disambiguate') {
        audioEngine.playStitchClick();
        setDisambiguateMoves(parsed.candidates);
        setSelectedSquare(null);
        setVoiceFeedbackTone('neutral');
        setVoiceFeedback(parsed.summary);
        setManualCommand('');
        setVoiceLiveTranscript('');
        return;
      }

      // Error
      setVoiceFeedbackTone('warn');
      setVoiceFeedback(parsed.message || `No entendí «${rawText}».`);
    },
    [isPlayerTurn, gameState, executePlayerMove, handleUndo, handleHint, handleNewGame]
  );

  // Process spoken alternatives or typed Spanish command
  const processAlternatives = useCallback(
    (alternatives: string[], isFinal: boolean) => {
      const cleaned = alternatives.map((s) => s.trim()).filter(Boolean);
      if (cleaned.length === 0) return;

      if (aiThinking) {
        if (isFinal) {
          setVoiceFeedbackTone('neutral');
          setVoiceFeedback('Espera a que responda el programa...');
        }
        return;
      }

      const resolved = parseSpanishChessAlternatives(cleaned, gameState, {
        selectedSquare,
        activePieceFilter,
        pendingPromotionMoves,
      });

      if (!resolved) {
        if (isFinal) {
          setVoiceFeedbackTone('warn');
          setVoiceFeedback(`Di pieza y casilla, ej. «Caballo F3», «Peón 4 E» o toca una pieza abajo`);
        }
        return;
      }

      if (isFinal) {
        clearInterimExecTimer();
        applyParsedCommand(resolved.result, resolved.transcript);
        return;
      }

      // FLUID INTERIM MODE:
      // Show immediate 3D board feedback as the user speaks, and allow enough breath (680ms)
      // so full phrases like "peón d3 mover d4" finish cleanly before executing!
      if (resolved.result.kind === 'move' && resolved.result.confidence === 'high') {
        clearInterimExecTimer();
        setVoiceFeedbackTone('ok');
        setVoiceFeedback(`Escuchado: ${resolved.result.summary}…`);
        const capturedResult = resolved.result;
        const capturedText = resolved.transcript;
        interimExecTimerRef.current = window.setTimeout(() => {
          interimExecTimerRef.current = null;
          applyParsedCommand(capturedResult, capturedText);
        }, 680);
      } else if (resolved.result.kind === 'select_square') {
        clearInterimExecTimer();
        setSelectedSquare(resolved.result.square);
        setActivePieceFilter(gameState.board[resolved.result.square]?.type ?? null);
        setVoiceFeedbackTone('neutral');
        setVoiceFeedback(resolved.result.summary);
      } else if (resolved.result.kind === 'select_piece') {
        // Instantly light up the piece & destination pills as soon as the user says "Caballo..." or "Peón..."
        clearInterimExecTimer();
        setActivePieceFilter(resolved.result.pieceType);
        setVoiceFeedbackTone('neutral');
        setVoiceFeedback(resolved.result.summary);
      }
    },
    [
      aiThinking,
      gameState,
      selectedSquare,
      activePieceFilter,
      pendingPromotionMoves,
      clearInterimExecTimer,
      applyParsedCommand,
    ]
  );

  const processAlternativesRef = useRef(processAlternatives);
  processAlternativesRef.current = processAlternatives;

  const startVoiceListening = useCallback(async () => {
    stopVoiceListening();
    setVoiceOpen(true);
    setVoiceFeedbackTone('neutral');

    // Layer 1 (PRIMARY — 100% OFFLINE on macOS, Windows, Linux & Android):
    // Embedded Vosk WebAssembly Spanish ASR with constrained Spanish Chess Kaldi Grammar.
    // Stays open continuously until you manually stop it!
    try {
      setIsLoadingVoiceModel(true);
      const session = await startOfflineChessVoiceSession({
        onLoading: (msg) => {
          setVoiceFeedbackTone('neutral');
          setVoiceFeedback(msg);
        },
        onListening: () => {
          setIsLoadingVoiceModel(false);
          setIsListening(true);
          setVoiceFeedbackTone('ok');
          setVoiceFeedback('Escuchando continuo · Di ej. «Peón D3 mover D4», «Caballo F3» o «Peón 4 E»');
        },
        onPartial: (partialText) => {
          setVoiceLiveTranscript(partialText);
          processAlternativesRef.current([partialText], false);
        },
        onResult: (finalText) => {
          setVoiceLiveTranscript('');
          processAlternativesRef.current([finalText], true);
        },
        onLevel: (lvl) => {
          setMicLevel(lvl);
        },
      });
      offlineVoiceRef.current = session;
      return;
    } catch (err) {
      setIsLoadingVoiceModel(false);
      const errName = (err as { name?: string })?.name || String(err);
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setIsListening(false);
        setVoiceFeedbackTone('warn');
        setVoiceFeedback('Permite el micrófono en tu sistema o usa el dictado rápido / pieza → casilla');
        return;
      }
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setIsListening(false);
        setVoiceFeedbackTone('warn');
        setVoiceFeedback('Sin micrófono detectado · Usa el dictado rápido por texto o pieza → casilla');
        return;
      }
      // Fall through cleanly to native Windows / browser fallback if Vosk model failed to initialize
    }

    // Layer 2: Windows 100% offline native SpeechRecognitionEngine via Electron IPC
    const api = (window as unknown as { electronAPI?: ElectronChessVoiceAPI }).electronAPI;
    if (api?.startNativeChessVoice && api?.onNativeChessVoiceTranscript) {
      const nativeRes = await api.startNativeChessVoice().catch(() => ({ started: false }));
      if (nativeRes.started) {
        nativeVoiceActiveRef.current = true;
        setIsListening(true);
        setVoiceFeedback('Micrófono offline activo · Di «Peón D3 mover D4», «Caballo F3» o «Peón 4 E»');
        void startMicMeter();
        nativeUnsubRef.current?.();
        nativeUnsubRef.current = api.onNativeChessVoiceTranscript((text) => {
          setVoiceLiveTranscript(text);
          processAlternativesRef.current([text], true);
        });
        return;
      }
    }

    // Layer 3: Browser / WebView SpeechRecognition fallback
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechCtor) {
      setIsListening(false);
      setVoiceFeedback('Dictado guiado listo · Escribe o toca una pieza y su casilla');
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = 'es-ES';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    recognitionRef.current = rec;
    keepListeningRef.current = true;

    rec.onstart = () => {
      setIsListening(true);
      setVoiceFeedback('Escuchando… Di «Peón D3 mover D4», «Caballo F3» o «Peón 4 E»');
      void startMicMeter();
    };

    rec.onresult = (event) => {
      let interimCombined = '';
      const interimAlts: string[] = [];

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const alts: string[] = [];
        for (let a = 0; a < res.length; a++) {
          const t = res[a]?.transcript?.trim();
          if (t) alts.push(t);
        }
        if (alts.length === 0) continue;

        if (res.isFinal) {
          setVoiceLiveTranscript('');
          processAlternativesRef.current(alts, true);
        } else {
          interimCombined += (interimCombined ? ' ' : '') + alts[0];
          interimAlts.push(...alts);
        }
      }

      if (interimCombined) {
        setVoiceLiveTranscript(interimCombined);
        processAlternativesRef.current([interimCombined, ...interimAlts], false);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      keepListeningRef.current = false;
      setIsListening(false);
      stopMicMeter();
      setVoiceFeedback('Dictado guiado listo · Escribe tu jugada o toca pieza → casilla');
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
            stopMicMeter();
          }
        }, 200);
      } else {
        setIsListening(false);
        stopMicMeter();
      }
    };

    try {
      rec.start();
    } catch {
      keepListeningRef.current = false;
      setIsListening(false);
      stopMicMeter();
      setVoiceFeedback('Dictado guiado listo · Escribe tu jugada o toca pieza → casilla');
    }
  }, [stopVoiceListening, startMicMeter, stopMicMeter]);

  const handleToggleVoice = useCallback(() => {
    audioEngine.playToggleChime(!voiceOpen);
    if (voiceOpen) {
      stopVoiceListening();
      setVoiceOpen(false);
      setVoiceFeedback('');
      setActivePieceFilter(null);
      setDisambiguateMoves(null);
      setHoveredPreviewMove(null);
    } else {
      void startVoiceListening();
    }
  }, [voiceOpen, stopVoiceListening, startVoiceListening]);

  // Quick keyboard ergonomics: Space opens/focuses dictation, Escape clears selection
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      const inInput = activeTag === 'input' || activeTag === 'textarea';
      if (e.key === 'Escape') {
        if (disambiguateMoves || activePieceFilter || selectedSquare !== null) {
          setDisambiguateMoves(null);
          setActivePieceFilter(null);
          setSelectedSquare(null);
          setHoveredPreviewMove(null);
        } else if (voiceOpen) {
          stopVoiceListening();
          setVoiceOpen(false);
        }
      } else if (e.code === 'Space' && !inInput) {
        e.preventDefault();
        if (!voiceOpen) {
          void startVoiceListening();
        } else {
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, disambiguateMoves, activePieceFilter, selectedSquare, voiceOpen, stopVoiceListening, startVoiceListening]);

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
                title="Dictado de jugadas por voz o guiado · Di pieza y casilla (ej. «Caballo F3», «Peón 4 E») o pulsa Espacio"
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

          {/* FLUID GUIDED DICTATION & NATURAL SPANISH VOICE COMMAND PANEL */}
          <AnimatePresence>
            {voiceOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-auto mt-1.5 mx-auto w-full max-w-[610px] flex flex-col gap-1.5 px-3 py-2 rounded-2xl bg-[#182e22]/84 border border-[#84e8b4]/60 shadow-[0_10px_28px_rgba(8,22,14,0.5)] backdrop-blur-md shrink-0"
              >
                {/* Row 1: Mic + Live Wave + Auto-focused Input + Live Preview Badge + Echo Toggle */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => (isListening || isLoadingVoiceModel ? stopVoiceListening() : void startVoiceListening())}
                    title={
                      isLoadingVoiceModel
                        ? 'Preparando reconocimiento offline…'
                        : isListening
                          ? 'Pausar micrófono'
                          : 'Escuchar con micrófono'
                    }
                    className={`relative w-8 h-8 rounded-full flex items-center justify-center border shrink-0 cursor-pointer transition-all ${
                      isListening
                        ? 'bg-[#2dbd74] border-[#c8ffdf] text-[#072415] shadow-[0_0_12px_rgba(72,224,148,0.65)]'
                        : isLoadingVoiceModel
                          ? 'bg-[#d99b24] border-[#fff0b3] text-[#2a1204] animate-pulse'
                          : 'bg-[#264734] border-[#84e8b4]/50 text-[#d8ffea] hover:bg-[#315d44]'
                    }`}
                  >
                    {isListening || isLoadingVoiceModel ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5" />
                    )}
                    {isListening && (
                      <span
                        className="absolute inset-0 rounded-full border-2 border-[#a8ffd0] pointer-events-none transition-transform duration-75"
                        style={{ transform: `scale(${1 + micLevel * 0.35})`, opacity: 0.45 + micLevel * 0.55 }}
                      />
                    )}
                  </button>

                  {/* Live 4-bar audio equalizer when microphone is listening */}
                  {isListening && (
                    <div className="flex items-center gap-0.5 h-5 shrink-0" aria-hidden="true">
                      {[0.55, 1.0, 0.78, 0.45].map((mult, idx) => (
                        <span
                          key={idx}
                          className="w-0.5 rounded-full bg-[#7ef7ba] transition-all duration-75"
                          style={{ height: `${Math.max(4, Math.round(4 + micLevel * 16 * mult))}px` }}
                        />
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = (voiceLiveTranscript || manualCommand).trim();
                      if (!text) return;
                      processAlternatives([text], true);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1.5"
                  >
                    <div className="relative flex-1 min-w-0">
                      <input
                        ref={inputRef}
                        type="text"
                        value={voiceLiveTranscript || manualCommand}
                        onChange={(e) => {
                          const prevVal = manualCommand;
                          const nextVal = e.target.value;
                          setVoiceLiveTranscript('');
                          setManualCommand(nextVal);
                          if (inputDictateTimerRef.current !== null) {
                            window.clearTimeout(inputDictateTimerRef.current);
                            inputDictateTimerRef.current = null;
                          }
                          // If OS keyboard dictation (macOS Fn Fn / Win+H / Android voice) inserts a full phrase,
                          // preview it on the 3D board and execute smoothly without needing Enter.
                          const insertedChunk = nextVal.length - prevVal.length;
                          if (insertedChunk >= 4 && isPlayerTurn) {
                            const preview = parseSpanishChessCommand(nextVal, gameState, {
                              selectedSquare,
                              activePieceFilter,
                              pendingPromotionMoves,
                            });
                            if (
                              preview &&
                              ((preview.kind === 'move' && preview.confidence === 'high') ||
                                preview.kind === 'promote' ||
                                preview.kind === 'action')
                            ) {
                              inputDictateTimerRef.current = window.setTimeout(() => {
                                inputDictateTimerRef.current = null;
                                applyParsedCommand(preview, nextVal);
                              }, 460);
                            }
                          }
                        }}
                        placeholder={
                          activePieceFilter
                            ? `Destino para ${PIECE_NAMES_ES[activePieceFilter]}… ej. «D4», «F3» o «4 E»`
                            : 'Dicta o escribe: «Peón D3 mover D4», «Caballo F3», «Peón 4 E»…'
                        }
                        aria-label="Dictado de jugada de ajedrez"
                        className="w-full h-8 pl-3 pr-24 rounded-full bg-black/38 border border-[#8ce6b7]/45 focus:border-[#c6ffe0] text-[12px] font-medium text-[#f2fff8] placeholder:text-[#a2dec0]/75 outline-none transition-colors"
                      />

                      {/* Live instant parsed move preview pill right inside the input */}
                      {liveParsedPreview &&
                        (liveParsedPreview.kind === 'move' || liveParsedPreview.kind === 'promote') && (
                          <button
                            type="button"
                            onClick={() => applyParsedCommand(liveParsedPreview, liveInputText)}
                            title="Pulsa Enter o clic para ejecutar al instante"
                            className="absolute right-1 top-1/2 -translate-y-1/2 h-6 px-2 rounded-full bg-[#2bc476] hover:bg-[#35db86] text-[#062213] text-[10px] font-extrabold shadow cursor-pointer transition-colors"
                          >
                            ✓ {liveParsedPreview.summary}
                          </button>
                        )}
                    </div>

                    <button
                      type="submit"
                      title="Ejecutar jugada (Enter)"
                      aria-label="Ejecutar jugada"
                      className="h-8 px-2.5 rounded-full bg-gradient-to-b from-[#ffe273] to-[#dc9410] hover:brightness-105 text-[#3a1804] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 shadow-sm"
                    >
                      <Send className="w-3 h-3" />
                      <span>Mover</span>
                    </button>
                  </form>

                  {/* Optional spoken confirmation toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playStitchClick();
                      setVoiceEchoEnabled((v) => !v);
                    }}
                    title={
                      voiceEchoEnabled
                        ? 'Confirmación hablada activa (anuncia tus jugadas y las del programa)'
                        : 'Activar confirmación hablada de jugadas'
                    }
                    className={`w-7 h-7 rounded-full flex items-center justify-center border shrink-0 cursor-pointer transition-colors ${
                      voiceEchoEnabled
                        ? 'bg-[#f4c65a]/90 border-[#fff0b3] text-[#3a1804]'
                        : 'bg-black/30 border-[#84e8b4]/35 text-[#b6f2d3] hover:text-white'
                    }`}
                  >
                    {voiceEchoEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Row 2: Intuitive Fluid Guided Strip (Disambiguation -> Destinations -> Piece Chips) */}
                {isPlayerTurn && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                    {disambiguateMoves && disambiguateMoves.length > 0 ? (
                      <>
                        <span className="text-[10px] font-bold text-[#ffe59c] shrink-0 mr-0.5">
                          Elige:
                        </span>
                        {disambiguateMoves.map((m) => (
                          <button
                            key={`${m.from}-${m.to}`}
                            type="button"
                            onMouseEnter={() => setHoveredPreviewMove(m)}
                            onMouseLeave={() => setHoveredPreviewMove(null)}
                            onClick={() => executePlayerMove(m, `${PIECE_NAMES_ES[m.piece.type]} a ${sqToAlgebraic(m.to).toUpperCase()}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#ffe273] to-[#d99114] text-[#3a1804] text-[10.5px] font-extrabold shrink-0 cursor-pointer hover:brightness-110 shadow-xs"
                          >
                            <span>{PIECE_UNICODE.w[m.piece.type]}</span>
                            <span>
                              {sqToAlgebraic(m.from).toUpperCase()} → {sqToAlgebraic(m.to).toUpperCase()}
                            </span>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setDisambiguateMoves(null);
                            setHoveredPreviewMove(null);
                          }}
                          title="Cancelar"
                          className="w-5 h-5 rounded-full bg-black/35 text-[#c7f5dc] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (activePieceFilter || selectedSquare !== null) && guidedDestinations.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSquare(null);
                            setActivePieceFilter(null);
                            setHoveredPreviewMove(null);
                            setVoiceFeedback('');
                          }}
                          title="Cambiar pieza"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ffe273] text-[#3a1804] text-[10.5px] font-extrabold shrink-0 cursor-pointer"
                        >
                          <span>
                            {PIECE_UNICODE.w[
                              activePieceFilter ?? gameState.board[selectedSquare ?? 0]?.type ?? 'p'
                            ]}
                          </span>
                          <span>
                            {
                              PIECE_NAMES_ES[
                                activePieceFilter ?? gameState.board[selectedSquare ?? 0]?.type ?? 'p'
                              ]
                            }
                          </span>
                          <X className="w-2.5 h-2.5 ml-0.5" />
                        </button>

                        {guidedDestinations.map((m) => {
                          const fromLbl = sqToAlgebraic(m.from).toUpperCase();
                          const toLbl = sqToAlgebraic(m.to).toUpperCase();
                          const duplicateDest =
                            guidedDestinations.filter((other) => other.to === m.to).length > 1;
                          return (
                            <button
                              key={`${m.from}-${m.to}`}
                              type="button"
                              onMouseEnter={() => setHoveredPreviewMove(m)}
                              onMouseLeave={() => setHoveredPreviewMove(null)}
                              onClick={() => {
                                const summary = `${PIECE_NAMES_ES[m.piece.type]} ${m.captured ? '×' : '→'} ${toLbl}`;
                                setVoiceFeedbackTone('ok');
                                setVoiceFeedback(`✓ ${summary}`);
                                executePlayerMove(m, summary);
                              }}
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0 cursor-pointer border transition-all ${
                                m.captured
                                  ? 'bg-[#7d1f2a]/90 hover:bg-[#a62938] border-[#ffb3bc]/70 text-[#ffecee]'
                                  : 'bg-[#264f3a]/90 hover:bg-[#336b4e] border-[#8ce6b7]/55 text-[#eafff4]'
                              }`}
                            >
                              {duplicateDest && <span className="opacity-75 text-[9.5px]">{fromLbl}→</span>}
                              <span>{m.captured ? `×${toLbl}` : toLbl}</span>
                            </button>
                          );
                        })}
                      </>
                    ) : (
                      <>
                        <span className="text-[10px] font-bold text-[#a8e8c7]/90 shrink-0 mr-0.5">
                          Pieza:
                        </span>
                        {availablePieces.map((pt) => (
                          <button
                            key={pt}
                            type="button"
                            onClick={() => {
                              audioEngine.playStitchClick();
                              const moves = getMovesForPieceType(gameState, pt);
                              const origins = Array.from(new Set(moves.map((m) => m.from)));
                              setActivePieceFilter(pt);
                              setDisambiguateMoves(null);
                              setSelectedSquare(origins.length === 1 ? origins[0] : null);
                              setVoiceFeedbackTone('neutral');
                              setVoiceFeedback(`${PIECE_NAMES_ES[pt]} seleccionado · Di o toca la casilla destino`);
                              inputRef.current?.focus();
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/32 hover:bg-[#2a5940] border border-[#8ce6b7]/35 hover:border-[#b7ffd8] text-[#e8fff3] text-[10.5px] font-bold shrink-0 cursor-pointer transition-colors"
                          >
                            <span className="text-xs leading-none">{PIECE_UNICODE.w[pt]}</span>
                            <span>{PIECE_NAMES_ES[pt]}</span>
                          </button>
                        ))}
                        {castlingMoves.map((cm) => (
                          <button
                            key={cm.isCastleKingside ? 'oo' : 'ooo'}
                            type="button"
                            onMouseEnter={() => setHoveredPreviewMove(cm)}
                            onMouseLeave={() => setHoveredPreviewMove(null)}
                            onClick={() => {
                              const label = cm.isCastleQueenside ? 'Enroque largo' : 'Enroque corto';
                              setVoiceFeedbackTone('ok');
                              setVoiceFeedback(`✓ ${label}`);
                              executePlayerMove(cm, label);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4a2e10]/90 hover:bg-[#694216] border border-[#f5c85c]/60 text-[#ffebb5] text-[10.5px] font-extrabold shrink-0 cursor-pointer transition-colors"
                          >
                            <span>♖ {cm.isCastleQueenside ? 'Enroque largo' : 'Enroque'}</span>
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                )}

                {voiceFeedback && (
                  <p
                    className={`text-[10.5px] font-bold pl-1 truncate ${
                      voiceFeedbackTone === 'ok'
                        ? 'text-[#9bffc9]'
                        : voiceFeedbackTone === 'warn'
                          ? 'text-[#ffd48a]'
                          : 'text-[#d2ffea]/90'
                    }`}
                  >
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
              voiceHighlightSquares={voiceHighlightSquares}
              voicePreviewMove={voicePreviewMove}
              theme={theme}
              cameraPreset={cameraPreset}
              flipped={flipped}
              interactive={isPlayerTurn}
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
                      Coronación · Elige o dicta tu pieza
                    </p>
                    <div className="flex items-center gap-2">
                      {(['q', 'r', 'b', 'n'] as PieceType[]).map((pt) => {
                        const move = pendingPromotionMoves.find((m) => m.promotion === pt);
                        if (!move) return null;
                        return (
                          <button
                            key={pt}
                            type="button"
                            onClick={() => executePlayerMove(move, `Coronación a ${PIECE_NAMES_ES[pt]}`)}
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
                disabled={!isPlayerTurn}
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
                className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#3a1f0f]/90 hover:bg-[#522d16] border border-[#d6a352]/45 text-[#fae5be] text-[10.5px] font-bold cursor-pointer transition-colors"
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
