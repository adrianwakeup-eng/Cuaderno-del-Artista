import {
  getAllLegalMoves,
  PIECE_NAMES_ES,
  rcToSq,
  sqToAlgebraic,
  sqToRc,
  type ChessGameState,
  type ChessMove,
  type PieceType,
} from './chessEngine';

export interface ChessVoiceContext {
  selectedSquare?: number | null;
  activePieceFilter?: PieceType | null;
  pendingPromotionMoves?: ChessMove[] | null;
}

export type ChessVoiceCommandResult =
  | { kind: 'move'; move: ChessMove; summary: string; confidence: 'high' | 'medium' }
  | { kind: 'promote'; move: ChessMove; summary: string }
  | {
      kind: 'select_piece';
      pieceType: PieceType;
      originSquares: number[];
      moves: ChessMove[];
      summary: string;
    }
  | { kind: 'select_square'; square: number; moves: ChessMove[]; summary: string }
  | { kind: 'disambiguate'; candidates: ChessMove[]; summary: string }
  | {
      kind: 'action';
      action: 'undo' | 'hint' | 'new_game' | 'flip' | 'cancel';
      summary: string;
    }
  | { kind: 'error'; message: string };

const PIECE_ALIASES: Record<string, PieceType> = {
  peon: 'p',
  pion: 'p',
  peones: 'p',
  soldado: 'p',
  caballo: 'n',
  cavallo: 'n',
  caballos: 'n',
  caballero: 'n',
  potro: 'n',
  alfil: 'b',
  alfin: 'b',
  alfiles: 'b',
  obispo: 'b',
  torre: 'r',
  torres: 'r',
  castillo: 'r',
  dama: 'q',
  reina: 'q',
  reyna: 'q',
  damas: 'q',
  rey: 'k',
  rei: 'k',
};

const FILE_WORD_MAP: Record<string, number> = {
  a: 0,
  ah: 0,
  alfa: 0,
  alpha: 0,
  b: 1,
  be: 1,
  ve: 1,
  bravo: 1,
  c: 2,
  ce: 2,
  se: 2,
  charlie: 2,
  casa: 2,
  d: 3,
  de: 3,
  delta: 3,
  dedo: 3,
  e: 4,
  eh: 4,
  he: 4,
  eco: 4,
  echo: 4,
  f: 5,
  efe: 5,
  ef: 5,
  fe: 5,
  jefe: 5,
  foxtrot: 5,
  g: 6,
  ge: 6,
  je: 6,
  golf: 6,
  gato: 6,
  h: 7,
  hache: 7,
  ache: 7,
  hacha: 7,
  hotel: 7,
};

const RANK_WORD_MAP: Record<string, number> = {
  '1': 1,
  uno: 1,
  una: 1,
  primero: 1,
  primera: 1,
  '2': 2,
  dos: 2,
  segundo: 2,
  segunda: 2,
  '3': 3,
  tres: 3,
  tercero: 3,
  tercera: 3,
  '4': 4,
  cuatro: 4,
  cuarto: 4,
  cuarta: 4,
  '5': 5,
  cinco: 5,
  quinto: 5,
  quinta: 5,
  '6': 6,
  seis: 6,
  sexto: 6,
  sexta: 6,
  '7': 7,
  siete: 7,
  septimo: 7,
  septima: 7,
  '8': 8,
  ocho: 8,
  octavo: 8,
  octava: 8,
};

// Compound spoken forms that STT sometimes glues together without a space
const SPOKEN_FILE_PREFIXES: [string, number][] = [
  ['hache', 7],
  ['ache', 7],
  ['alfa', 0],
  ['bravo', 1],
  ['delta', 3],
  ['jefe', 5],
  ['efe', 5],
  ['eco', 4],
  ['be', 1],
  ['ve', 1],
  ['ce', 2],
  ['se', 2],
  ['de', 3],
  ['ge', 6],
  ['je', 6],
  ['fe', 5],
];

const SPOKEN_RANK_WORDS: [string, number][] = [
  ['cuatro', 4],
  ['cinco', 5],
  ['siete', 7],
  ['ocho', 8],
  ['tres', 3],
  ['seis', 6],
  ['uno', 1],
  ['una', 1],
  ['dos', 2],
];

function normalizeSpanish(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\[unk\]/g, ' ')
    .replace(/[.,;:!?¡¿()"'→\-_/]+/g, ' ')
    .replace(/\bal\s+fin\b/g, 'alfil')
    .replace(/\ben\s+roque\b/g, 'enroque')
    .replace(/\bpe\s+on\b/g, 'peon')
    .replace(/\b(b|be)\s+(grande|larga)\b/g, 'be')
    .replace(/\b(v|ve)\s+(corta|chica)\b/g, 'be')
    .replace(/\bcasilla\b|\bcuadro\b|\bcolumna\b|\bfila\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tryParseGluedSquare(tok: string): number | null {
  // Standard "e4" or reversed "4e"
  const ln = tok.match(/^([a-h])([1-8])$/);
  if (ln) return rcToSq(8 - Number(ln[2]), ln[1].charCodeAt(0) - 97);

  const nl = tok.match(/^([1-8])([a-h])$/);
  if (nl) return rcToSq(8 - Number(nl[1]), nl[2].charCodeAt(0) - 97);

  // Spoken file + digit: "efe3", "ce4", "be3", "de4", "hache4"
  for (const [fw, col] of SPOKEN_FILE_PREFIXES) {
    if (tok.startsWith(fw) && tok.length === fw.length + 1) {
      const d = Number(tok[tok.length - 1]);
      if (d >= 1 && d <= 8) return rcToSq(8 - d, col);
    }
    if (tok.endsWith(fw) && tok.length === fw.length + 1) {
      const d = Number(tok[0]);
      if (d >= 1 && d <= 8) return rcToSq(8 - d, col);
    }
  }

  // Single letter + rank word glued: "ecuatro", "ftres", "c4"
  if (/^[a-h]/.test(tok)) {
    const rest = tok.slice(1);
    for (const [rw, rank] of SPOKEN_RANK_WORDS) {
      if (rest === rw) return rcToSq(8 - rank, tok.charCodeAt(0) - 97);
    }
  }
  // Rank word + single letter glued: "cuatroe", "tresf"
  if (/[a-h]$/.test(tok)) {
    const head = tok.slice(0, -1);
    for (const [rw, rank] of SPOKEN_RANK_WORDS) {
      if (head === rw) return rcToSq(8 - rank, tok.charCodeAt(tok.length - 1) - 97);
    }
  }

  return null;
}

interface ExtractedCoordinate {
  sq: number;
  startIdx: number;
  endIdx: number;
  usedPrepWord: boolean; // true if matched using ambiguous Spanish preposition "a" or "de"
}

/**
 * Extracts all chess squares mentioned in a Spanish utterance.
 * Supports BOTH letter+number ("e4", "f 3", "efe tres", "de cuatro")
 * AND number+letter ("4e", "3 f", "cuatro e", "tres efe").
 */
function extractCoordinates(tokens: string[]): ExtractedCoordinate[] {
  const coords: ExtractedCoordinate[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    // 1. Single glued token: "e4", "4e", "efe3", "cuatroe"
    const glued = tryParseGluedSquare(tok);
    if (glued !== null) {
      coords.push({ sq: glued, startIdx: i, endIdx: i, usedPrepWord: false });
      continue;
    }

    if (i + 1 < tokens.length) {
      const next = tokens[i + 1];

      // Guard: if "a" or "de" is followed by a glued square ("caballo a f3", "peon de e2"),
      // it's a Spanish preposition, NOT file A/D!
      if ((tok === 'a' || tok === 'de') && tryParseGluedSquare(next) !== null) {
        continue;
      }

      // Guard: "caballo a efe 3" or "peon de e 2" -> "a"/"de" is preposition before file+rank!
      if (
        (tok === 'a' || tok === 'de') &&
        i + 2 < tokens.length &&
        FILE_WORD_MAP[next] !== undefined &&
        RANK_WORD_MAP[tokens[i + 2]] !== undefined
      ) {
        continue;
      }

      // Guard: "peon a 4 e" or "caballo a tres efe" -> "a"/"de" is preposition before rank+file!
      if (
        (tok === 'a' || tok === 'de') &&
        i + 2 < tokens.length &&
        RANK_WORD_MAP[next] !== undefined &&
        FILE_WORD_MAP[tokens[i + 2]] !== undefined &&
        tokens[i + 2] !== 'a'
      ) {
        continue;
      }

      // 2. Spoken pair: file word + rank word (e.g. "efe tres", "e 4", "de cuatro", "a cuatro")
      const f1 = FILE_WORD_MAP[tok];
      const r2 = RANK_WORD_MAP[next];
      if (f1 !== undefined && r2 !== undefined) {
        coords.push({
          sq: rcToSq(8 - r2, f1),
          startIdx: i,
          endIdx: i + 1,
          usedPrepWord: tok === 'a' || tok === 'de',
        });
        i += 1;
        continue;
      }

      // 3. Spoken pair: rank word + file word (e.g. "cuatro e", "3 efe", "6 c")
      const r1 = RANK_WORD_MAP[tok];
      const f2 = FILE_WORD_MAP[next];
      if (r1 !== undefined && f2 !== undefined) {
        // Avoid misreading "2 a e4" -> "2 a" when "a" is preposition before another square
        const nextIsPrep =
          (next === 'a' || next === 'de') &&
          i + 2 < tokens.length &&
          (tryParseGluedSquare(tokens[i + 2]) !== null ||
            (FILE_WORD_MAP[tokens[i + 2]] !== undefined &&
              i + 3 < tokens.length &&
              RANK_WORD_MAP[tokens[i + 3]] !== undefined));
        if (!nextIsPrep) {
          coords.push({
            sq: rcToSq(8 - r1, f2),
            startIdx: i,
            endIdx: i + 1,
            usedPrepWord: next === 'a' || next === 'de',
          });
          i += 1;
          continue;
        }
      }
    }
  }

  return coords;
}

function pickPreferredPromotion(candidates: ChessMove[], tokens: string[]): ChessMove {
  // Check if user explicitly named a promotion piece at the end ("a dama", "a caballo", "en torre")
  for (let i = tokens.length - 1; i >= 0; i--) {
    const pt = PIECE_ALIASES[tokens[i]];
    if (pt && pt !== 'p' && pt !== 'k') {
      const exact = candidates.find((m) => m.promotion === pt);
      if (exact) return exact;
    }
  }
  return candidates.find((m) => m.promotion === 'q') ?? candidates[0];
}

function formatMoveSummary(move: ChessMove): string {
  if (move.isCastleKingside) return 'Enroque corto';
  if (move.isCastleQueenside) return 'Enroque largo';
  const pieceName = PIECE_NAMES_ES[move.piece.type];
  const dest = sqToAlgebraic(move.to).toUpperCase();
  const arrow = move.captured ? '×' : '→';
  return `${pieceName} ${arrow} ${dest}`;
}

export function getAvailablePieceTypes(state: ChessGameState): PieceType[] {
  const legal = getAllLegalMoves(state);
  const present = new Set<PieceType>(legal.map((m) => m.piece.type));
  const order: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];
  return order.filter((pt) => present.has(pt));
}

export function getMovesForPieceType(state: ChessGameState, pieceType: PieceType): ChessMove[] {
  return getAllLegalMoves(state).filter((m) => m.piece.type === pieceType);
}

export function parseSpanishChessCommand(
  rawTranscript: string,
  state: ChessGameState,
  ctx: ChessVoiceContext = {}
): ChessVoiceCommandResult | null {
  const norm = normalizeSpanish(rawTranscript);
  if (!norm) return null;

  const tokens = norm.split(' ').filter(Boolean);

  // 0. If pawn promotion dialog is open, allow choosing the piece directly by voice
  if (ctx.pendingPromotionMoves && ctx.pendingPromotionMoves.length > 0) {
    for (const tok of tokens) {
      const pt = PIECE_ALIASES[tok];
      if (pt && pt !== 'p' && pt !== 'k') {
        const promo = ctx.pendingPromotionMoves.find((m) => m.promotion === pt);
        if (promo) {
          return {
            kind: 'promote',
            move: promo,
            summary: `Coronación a ${PIECE_NAMES_ES[pt]}`,
          };
        }
      }
    }
  }

  // 1. Utility voice commands
  if (/\b(deshacer|deshaz|atras|devolver|volver jugada|anular)\b/.test(norm)) {
    return { kind: 'action', action: 'undo', summary: 'Deshaciendo última jugada' };
  }
  if (/\b(pista|sugerencia|sugerir|ayuda|recomienda)\b/.test(norm)) {
    return { kind: 'action', action: 'hint', summary: 'Mostrando jugada sugerida' };
  }
  if (/\b(nueva partida|reiniciar|empezar de nuevo|otra partida)\b/.test(norm)) {
    return { kind: 'action', action: 'new_game', summary: 'Iniciando partida nueva' };
  }
  if (/\b(girar|voltear|rotar tablero|dar vuelta)\b/.test(norm)) {
    return { kind: 'action', action: 'flip', summary: 'Girando tablero' };
  }
  if (/^(cancelar|cancela|soltar|ninguna|limpiar|borrar)$/.test(norm)) {
    return { kind: 'action', action: 'cancel', summary: 'Selección limpia' };
  }

  const legalMoves = getAllLegalMoves(state);
  if (legalMoves.length === 0) {
    return { kind: 'error', message: 'La partida ya ha terminado.' };
  }

  // 2. Castling voice commands
  if (/\b(enroque|enrocar|enroca|enrocarse)\b/.test(norm)) {
    const wantsLong = /\b(largo|grande|izquierda|izquierdo|dama|reina)\b/.test(norm);
    const wantsShort = /\b(corto|chico|pequeno|derecha|derecho|rey)\b/.test(norm);
    const castleMove = wantsLong
      ? legalMoves.find((m) => m.isCastleQueenside)
      : wantsShort
        ? legalMoves.find((m) => m.isCastleKingside)
        : legalMoves.find((m) => m.isCastleKingside || m.isCastleQueenside);

    if (castleMove) {
      return {
        kind: 'move',
        move: castleMove,
        summary: castleMove.isCastleQueenside ? 'Enroque largo' : 'Enroque corto',
        confidence: 'high',
      };
    }
    return { kind: 'error', message: 'El enroque no está disponible en esta posición.' };
  }

  // 3. Detect mentioned piece type (explicitly spoken or inherited from activePieceFilter)
  let spokenPiece: PieceType | null = null;
  for (const tok of tokens) {
    if (PIECE_ALIASES[tok]) {
      spokenPiece = PIECE_ALIASES[tok];
      break;
    }
  }
  const effectivePiece = spokenPiece ?? ctx.activePieceFilter ?? null;
  const wantsCapture = /\b(come|comer|captura|capturar|mata|matar|toma|tomar|por)\b/.test(norm);
  const wantsAdvance = /\b(avanza|avanzar|sube|subir|adelante)\b/.test(norm);

  const coords = extractCoordinates(tokens);
  const squares = coords.map((c) => c.sq);

  // 4. Special case: "peón de e2 a 4" (origin square + single rank number after "a")
  if (squares.length === 1 && tokens.length >= 3) {
    const lastTok = tokens[tokens.length - 1];
    const rankOnly = RANK_WORD_MAP[lastTok];
    const usedInCoord = coords[0].endIdx >= tokens.length - 1;
    if (rankOnly !== undefined && !usedInCoord) {
      const originSq = squares[0];
      const [, originCol] = sqToRc(originSq);
      const inferredDest = rcToSq(8 - rankOnly, originCol);
      const exactMatch = legalMoves.filter((m) => m.from === originSq && m.to === inferredDest);
      if (exactMatch.length > 0) {
        const chosen = pickPreferredPromotion(exactMatch, tokens);
        return {
          kind: 'move',
          move: chosen,
          summary: formatMoveSummary(chosen),
          confidence: 'high',
        };
      }
    }
  }

  // 5. No square mentioned yet — handle intuitive piece selection, capture, or selected-piece rank move!
  if (squares.length === 0) {
    // 5a. Selected square + standalone rank ("cuatro", "avanza a cuatro")
    if (ctx.selectedSquare !== null && ctx.selectedSquare !== undefined) {
      const selectedMoves = legalMoves.filter((m) => m.from === ctx.selectedSquare);
      if (selectedMoves.length > 0) {
        // Standalone rank for selected piece (e.g. pawn on e2, user says "cuatro")
        for (let i = tokens.length - 1; i >= 0; i--) {
          const r = RANK_WORD_MAP[tokens[i]];
          if (r !== undefined) {
            const byRank = selectedMoves.filter((m) => 8 - sqToRc(m.to)[0] === r);
            if (byRank.length === 1) {
              return {
                kind: 'move',
                move: byRank[0],
                summary: formatMoveSummary(byRank[0]),
                confidence: 'high',
              };
            }
          }
        }
        // "come" / "captura" for selected piece
        if (wantsCapture) {
          const captures = selectedMoves.filter((m) => Boolean(m.captured));
          if (captures.length === 1) {
            return {
              kind: 'move',
              move: captures[0],
              summary: formatMoveSummary(captures[0]),
              confidence: 'high',
            };
          }
          if (captures.length > 1) {
            return {
              kind: 'disambiguate',
              candidates: captures,
              summary: 'Elige qué captura realizar',
            };
          }
        }
        // "avanza" for selected piece when only 1 non-capture forward move exists
        if (wantsAdvance && selectedMoves.length === 1) {
          return {
            kind: 'move',
            move: selectedMoves[0],
            summary: formatMoveSummary(selectedMoves[0]),
            confidence: 'medium',
          };
        }
      }
    }

    // 5b. Spoken capture without square (e.g. "caballo come", "peón captura", "comer")
    if (wantsCapture) {
      let captures = legalMoves.filter((m) => Boolean(m.captured));
      if (effectivePiece) {
        captures = captures.filter((m) => m.piece.type === effectivePiece);
      }
      if (captures.length === 1) {
        return {
          kind: 'move',
          move: captures[0],
          summary: formatMoveSummary(captures[0]),
          confidence: 'high',
        };
      }
      if (captures.length > 1) {
        return {
          kind: 'disambiguate',
          candidates: captures.slice(0, 6),
          summary: 'Elige la captura en el tablero o di la casilla',
        };
      }
    }

    // 5c. User named ONLY a piece (e.g. "caballo", "alfil", "dama", "peón", "torre")
    // -> Two-step fluid dictation: highlight the piece(s) and show destination squares!
    if (spokenPiece) {
      const pieceMoves = legalMoves.filter((m) => m.piece.type === spokenPiece);
      if (pieceMoves.length === 0) {
        return {
          kind: 'error',
          message: `Tu ${PIECE_NAMES_ES[spokenPiece].toLowerCase()} no tiene jugadas legales ahora.`,
        };
      }
      const uniqueOrigins = Array.from(new Set(pieceMoves.map((m) => m.from)));
      const destList = Array.from(new Set(pieceMoves.map((m) => sqToAlgebraic(m.to).toUpperCase())))
        .slice(0, 5)
        .join(', ');
      return {
        kind: 'select_piece',
        pieceType: spokenPiece,
        originSquares: uniqueOrigins,
        moves: pieceMoves,
        summary: `${PIECE_NAMES_ES[spokenPiece]} listo · Di destino (${destList})`,
      };
    }

    // 5d. User spoke just a file letter while a piece filter/disambiguation is active (e.g. "el de b")
    return null;
  }

  // 6. Case A: User named BOTH origin and destination
  //    e.g. "peon d3 mover d4", "peon de tres mover de cuatro", "peon e2 a e4", "d3 mover d4", "peon de e2 a 4"
  if (squares.length >= 2) {
    const fromSq = squares[0];
    const lastCoord = coords[coords.length - 1];
    const toSq = lastCoord.sq;
    let matches = legalMoves.filter((m) => m.from === fromSq && m.to === toSq);
    if (matches.length === 0 && lastCoord.usedPrepWord && tokens[lastCoord.startIdx] === 'a') {
      // "peon de e2 a 4" or "peon d3 mover a 4" -> "a" was preposition, rank applies to origin file
      const [toRow] = sqToRc(toSq);
      const [, fromCol] = sqToRc(fromSq);
      const inferredDest = rcToSq(toRow, fromCol);
      matches = legalMoves.filter((m) => m.from === fromSq && m.to === inferredDest);
    }
    // Also check any pair of extracted coordinates in order (handles 3+ accidental words/numbers gracefully)
    if (matches.length === 0 && squares.length > 2) {
      for (let i = 0; i < squares.length - 1 && matches.length === 0; i++) {
        for (let j = squares.length - 1; j > i && matches.length === 0; j--) {
          const pairMatches = legalMoves.filter((m) => m.from === squares[i] && m.to === squares[j]);
          if (pairMatches.length > 0) matches = pairMatches;
        }
      }
    }
    if (spokenPiece && matches.length > 0) {
      const typed = matches.filter((m) => m.piece.type === spokenPiece);
      if (typed.length > 0) matches = typed;
    }
    if (matches.length > 0) {
      const chosen = pickPreferredPromotion(matches, tokens);
      return {
        kind: 'move',
        move: chosen,
        summary: formatMoveSummary(chosen),
        confidence: 'high',
      };
    }
  }

  // 7. Case B: Single coordinate mentioned
  const lastCoord = coords[coords.length - 1];
  const targetSq = lastCoord.sq;

  // 7a. If a piece is ALREADY selected on the board (and user didn't name a different piece),
  // prioritize moving that selected piece directly to targetSq (or same file if user said "a 4")!
  if (ctx.selectedSquare !== null && ctx.selectedSquare !== undefined) {
    let selectedMatches = legalMoves.filter(
      (m) =>
        m.from === ctx.selectedSquare &&
        m.to === targetSq &&
        (!spokenPiece || m.piece.type === spokenPiece)
    );
    if (selectedMatches.length === 0 && lastCoord.usedPrepWord && tokens[lastCoord.startIdx] === 'a') {
      const [toRow] = sqToRc(targetSq);
      const [, selCol] = sqToRc(ctx.selectedSquare);
      const inferredDest = rcToSq(toRow, selCol);
      selectedMatches = legalMoves.filter(
        (m) =>
          m.from === ctx.selectedSquare &&
          m.to === inferredDest &&
          (!spokenPiece || m.piece.type === spokenPiece)
      );
    }
    if (selectedMatches.length > 0) {
      const chosen = pickPreferredPromotion(selectedMatches, tokens);
      return {
        kind: 'move',
        move: chosen,
        summary: formatMoveSummary(chosen),
        confidence: 'high',
      };
    }
  }

  // 7b. Standard destination resolution: piece (spoken or active filter) + target square
  let candidates = legalMoves.filter((m) => m.to === targetSq);

  if (spokenPiece) {
    candidates = candidates.filter((m) => m.piece.type === spokenPiece);
  } else if (ctx.activePieceFilter) {
    const filtered = candidates.filter((m) => m.piece.type === ctx.activePieceFilter);
    if (filtered.length > 0) candidates = filtered;
  } else if (candidates.length > 1) {
    if (wantsCapture) {
      const capOnly = candidates.filter((m) => Boolean(m.captured));
      if (capOnly.length > 0) candidates = capOnly;
    }
    if (candidates.length > 1) {
      // Algebraic convention: when no piece is named, prefer pawn if a single pawn can reach it
      const pawnOnly = candidates.filter((m) => m.piece.type === 'p');
      if (pawnOnly.length === 1) candidates = pawnOnly;
    }
  }

  // Optional file/rank disambiguation (e.g. "caballo de b a d2" or "torre 1 d3")
  if (candidates.length > 1) {
    const targetFile = sqToRc(targetSq)[1];
    for (let i = 0; i < tokens.length; i++) {
      // Skip tokens that were already consumed by the target coordinate
      const lastCoord = coords[coords.length - 1];
      if (i >= lastCoord.startIdx && i <= lastCoord.endIdx) continue;
      const tok = tokens[i];
      if (tok === 'a' || tok === 'de') continue;
      const f = FILE_WORD_MAP[tok];
      if (f !== undefined && f !== targetFile) {
        const byFile = candidates.filter((m) => sqToRc(m.from)[1] === f);
        if (byFile.length > 0) {
          candidates = byFile;
          break;
        }
      }
    }
  }

  // Deduplicate promotion variants that share the exact same from->to
  const uniqueFromTo = new Map<string, ChessMove[]>();
  for (const m of candidates) {
    const key = `${m.from}-${m.to}`;
    const arr = uniqueFromTo.get(key) ?? [];
    arr.push(m);
    uniqueFromTo.set(key, arr);
  }

  if (uniqueFromTo.size === 1) {
    const onlyGroup = Array.from(uniqueFromTo.values())[0];
    const chosen = pickPreferredPromotion(onlyGroup, tokens);
    return {
      kind: 'move',
      move: chosen,
      summary: formatMoveSummary(chosen),
      confidence: spokenPiece || ctx.activePieceFilter || !coords[coords.length - 1].usedPrepWord ? 'high' : 'medium',
    };
  }

  if (uniqueFromTo.size > 1) {
    const reps = Array.from(uniqueFromTo.values()).map((grp) => pickPreferredPromotion(grp, tokens));
    const optionsText = reps
      .map((m) => `${PIECE_NAMES_ES[m.piece.type]} ${sqToAlgebraic(m.from).toUpperCase()}`)
      .join(' o ');
    return {
      kind: 'disambiguate',
      candidates: reps,
      summary: `¿Cuál mueve a ${sqToAlgebraic(targetSq).toUpperCase()}? ${optionsText}`,
    };
  }

  // 7c. If NO move ends on targetSq, check if the user named the ORIGIN square of one of their own pieces!
  // (e.g. user says "e2" or "peón e2" to select the piece first, then will say "e4"!)
  const originMoves = legalMoves.filter(
    (m) => m.from === targetSq && (!spokenPiece || m.piece.type === spokenPiece)
  );
  if (originMoves.length > 0) {
    const pieceType = originMoves[0].piece.type;
    const destList = Array.from(new Set(originMoves.map((m) => sqToAlgebraic(m.to).toUpperCase())))
      .slice(0, 5)
      .join(', ');
    return {
      kind: 'select_square',
      square: targetSq,
      moves: originMoves,
      summary: `${PIECE_NAMES_ES[pieceType]} en ${sqToAlgebraic(targetSq).toUpperCase()} · Destinos: ${destList}`,
    };
  }

  // 7d. Fallback: if user had an activePieceFilter, check if ANY piece (ignoring old filter) can legally move to targetSq
  if (!spokenPiece && ctx.activePieceFilter) {
    const anyPieceCandidates = legalMoves.filter((m) => m.to === targetSq);
    if (anyPieceCandidates.length === 1) {
      return {
        kind: 'move',
        move: anyPieceCandidates[0],
        summary: formatMoveSummary(anyPieceCandidates[0]),
        confidence: 'medium',
      };
    }
  }

  const pieceLabel = spokenPiece ? PIECE_NAMES_ES[spokenPiece] : 'pieza';
  return {
    kind: 'error',
    message: `No hay jugada legal para ${pieceLabel} en ${sqToAlgebraic(targetSq).toUpperCase()}.`,
  };
}

/**
 * Evaluates multiple speech-recognition alternatives in priority order so minor Spanish STT
 * quirks ("caballo jefe 3" vs "caballo f3") resolve silently and accurately on the first try.
 */
export function parseSpanishChessAlternatives(
  alternatives: string[],
  state: ChessGameState,
  ctx: ChessVoiceContext = {}
): { transcript: string; result: ChessVoiceCommandResult } | null {
  let bestFallback: { transcript: string; result: ChessVoiceCommandResult } | null = null;
  const priority = (r: ChessVoiceCommandResult): number => {
    switch (r.kind) {
      case 'promote':
        return 6;
      case 'move':
        return r.confidence === 'high' ? 5 : 4;
      case 'action':
        return 4;
      case 'disambiguate':
        return 3;
      case 'select_square':
        return 2;
      case 'select_piece':
        return 2;
      case 'error':
        return 1;
    }
  };

  for (const raw of alternatives) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const res = parseSpanishChessCommand(trimmed, state, ctx);
    if (!res) continue;
    if (res.kind === 'move' && res.confidence === 'high') {
      return { transcript: trimmed, result: res };
    }
    if (res.kind === 'promote' || res.kind === 'action') {
      return { transcript: trimmed, result: res };
    }
    if (!bestFallback || priority(res) > priority(bestFallback.result)) {
      bestFallback = { transcript: trimmed, result: res };
    }
  }

  return bestFallback;
}
