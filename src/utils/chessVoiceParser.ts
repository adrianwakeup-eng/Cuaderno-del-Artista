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

export type ChessVoiceCommandResult =
  | { kind: 'move'; move: ChessMove; summary: string }
  | { kind: 'action'; action: 'undo' | 'hint' | 'new_game'; summary: string }
  | { kind: 'error'; message: string };

const PIECE_ALIASES: Record<string, PieceType> = {
  peon: 'p',
  pion: 'p',
  peones: 'p',
  caballo: 'n',
  cavallo: 'n',
  caballos: 'n',
  potro: 'n',
  alfil: 'b',
  alfin: 'b',
  alfiles: 'b',
  torre: 'r',
  torres: 'r',
  dama: 'q',
  reina: 'q',
  reyna: 'q',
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
  d: 3,
  de: 3,
  delta: 3,
  e: 4,
  eh: 4,
  eco: 4,
  echo: 4,
  f: 5,
  efe: 5,
  foxtrot: 5,
  g: 6,
  ge: 6,
  je: 6,
  golf: 6,
  h: 7,
  hache: 7,
  ache: 7,
  hotel: 7,
};

const RANK_WORD_MAP: Record<string, number> = {
  '1': 1,
  uno: 1,
  una: 1,
  primera: 1,
  '2': 2,
  dos: 2,
  segunda: 2,
  '3': 3,
  tres: 3,
  tercera: 3,
  '4': 4,
  cuatro: 4,
  cuarta: 4,
  '5': 5,
  cinco: 5,
  quinta: 5,
  '6': 6,
  seis: 6,
  sexta: 6,
  '7': 7,
  siete: 7,
  septima: 7,
  '8': 8,
  ocho: 8,
  octava: 8,
};

function normalizeSpanish(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,;:!?¡¿()"'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts all chess squares mentioned in a Spanish utterance.
 * Supports BOTH letter+number ("e4", "f 3", "efe tres") AND number+letter ("4e", "3 f", "cuatro e").
 */
function extractSquares(normalized: string): number[] {
  const tokens = normalized.split(' ').filter(Boolean);
  const squares: number[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    // 1. Combined token like "e4" or "4e"
    const letterNum = tok.match(/^([a-h])([1-8])$/);
    if (letterNum) {
      const col = letterNum[1].charCodeAt(0) - 97;
      const rank = Number(letterNum[2]);
      squares.push(rcToSq(8 - rank, col));
      continue;
    }
    const numLetter = tok.match(/^([1-8])([a-h])$/);
    if (numLetter) {
      const rank = Number(numLetter[1]);
      const col = numLetter[2].charCodeAt(0) - 97;
      squares.push(rcToSq(8 - rank, col));
      continue;
    }

    // 2. Spoken pair: file word + rank word (e.g. "efe tres", "e 4", "c cuatro")
    // Guard: ignore "a" as preposition when followed by another letter-rank pair ("caballo a f3")
    if (i + 1 < tokens.length) {
      const next = tokens[i + 1];
      const f1 = FILE_WORD_MAP[tok];
      const r2 = RANK_WORD_MAP[next];
      if (f1 !== undefined && r2 !== undefined) {
        // Make sure "de" isn't confused with "d" when next token isn't actually a rank (already checked r2)
        // Only treat "a" + rank as square a1..a8 (e.g. "torre a 4" -> a4!)
        squares.push(rcToSq(8 - r2, f1));
        i += 1;
        continue;
      }

      // 3. Spoken pair: rank word + file word (e.g. "cuatro e", "3 efe", "6 c")
      const r1 = RANK_WORD_MAP[tok];
      const f2 = FILE_WORD_MAP[next];
      if (r1 !== undefined && f2 !== undefined) {
        // Avoid misreading "a" preposition after a number if there's another file+rank immediately after
        const isPrepA =
          next === 'a' &&
          i + 2 < tokens.length &&
          (FILE_WORD_MAP[tokens[i + 2]] !== undefined ||
            /^[a-h][1-8]$/.test(tokens[i + 2]) ||
            /^[1-8][a-h]$/.test(tokens[i + 2]));
        if (!isPrepA) {
          squares.push(rcToSq(8 - r1, f2));
          i += 1;
          continue;
        }
      }
    }
  }

  return squares;
}

export function parseSpanishChessCommand(
  rawTranscript: string,
  state: ChessGameState
): ChessVoiceCommandResult | null {
  const norm = normalizeSpanish(rawTranscript);
  if (!norm) return null;

  // Quick utility voice commands
  if (/\b(deshacer|atras|devolver jugada|volver jugada)\b/.test(norm)) {
    return { kind: 'action', action: 'undo', summary: 'Deshaciendo última jugada' };
  }
  if (/\b(pista|sugerencia|ayuda)\b/.test(norm)) {
    return { kind: 'action', action: 'hint', summary: 'Mostrando jugada sugerida' };
  }
  if (/\b(nueva partida|reiniciar partida|empezar de nuevo)\b/.test(norm)) {
    return { kind: 'action', action: 'new_game', summary: 'Iniciando partida nueva' };
  }

  const legalMoves = getAllLegalMoves(state);
  if (legalMoves.length === 0) {
    return { kind: 'error', message: 'La partida ya ha terminado.' };
  }

  // Castling voice commands
  if (/\b(enroque|enrocar)\b/.test(norm)) {
    const wantsLong = /\b(largo|grande|izquierda|dama|reina)\b/.test(norm);
    const castleMove = legalMoves.find((m) =>
      wantsLong ? m.isCastleQueenside : m.isCastleKingside
    ) ?? legalMoves.find((m) => m.isCastleKingside || m.isCastleQueenside);

    if (castleMove) {
      return {
        kind: 'move',
        move: castleMove,
        summary: castleMove.isCastleQueenside ? 'Enroque largo' : 'Enroque corto',
      };
    }
    return { kind: 'error', message: 'El enroque no está disponible en esta posición.' };
  }

  // Detect piece type mentioned (optional — defaults intelligently if omitted)
  const tokens = norm.split(' ');
  let requestedPiece: PieceType | null = null;
  for (const tok of tokens) {
    if (PIECE_ALIASES[tok]) {
      requestedPiece = PIECE_ALIASES[tok];
      break;
    }
  }

  const squares = extractSquares(norm);
  if (squares.length === 0) {
    return null; // Wait for more speech or ignore unrelated chatter
  }

  // Filter promotions to Queen by default unless another piece is explicitly named at the end
  const pickPreferredPromotion = (candidates: ChessMove[]): ChessMove => {
    const queenPromo = candidates.find((m) => m.promotion === 'q');
    return queenPromo ?? candidates[0];
  };

  // Case A: User named BOTH origin and destination (e.g. "peon e2 a e4" or "torre a1 d1")
  if (squares.length >= 2) {
    const fromSq = squares[0];
    const toSq = squares[squares.length - 1];
    let matches = legalMoves.filter((m) => m.from === fromSq && m.to === toSq);
    if (requestedPiece && matches.length > 0) {
      const typed = matches.filter((m) => m.piece.type === requestedPiece);
      if (typed.length > 0) matches = typed;
    }
    if (matches.length > 0) {
      const chosen = pickPreferredPromotion(matches);
      return {
        kind: 'move',
        move: chosen,
        summary: `${PIECE_NAMES_ES[chosen.piece.type]} ${sqToAlgebraic(chosen.from).toUpperCase()} → ${sqToAlgebraic(chosen.to).toUpperCase()}`,
      };
    }
  }

  // Case B: User named piece + destination square (e.g. "caballo f3", "peon 4 e", "alfil a c4")
  const targetSq = squares[squares.length - 1];
  let candidates = legalMoves.filter((m) => m.to === targetSq);

  if (requestedPiece) {
    candidates = candidates.filter((m) => m.piece.type === requestedPiece);
  } else if (candidates.length > 1) {
    // Standard algebraic convention: if no piece named, prefer pawn if a pawn can reach it
    const pawnOnly = candidates.filter((m) => m.piece.type === 'p');
    if (pawnOnly.length === 1) candidates = pawnOnly;
  }

  // Optional file disambiguation (e.g. "caballo de b a d2")
  if (candidates.length > 1) {
    const targetFile = sqToRc(targetSq)[1];
    for (const tok of tokens) {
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

  if (candidates.length > 0) {
    const chosen = pickPreferredPromotion(candidates);
    return {
      kind: 'move',
      move: chosen,
      summary: `${PIECE_NAMES_ES[chosen.piece.type]} → ${sqToAlgebraic(chosen.to).toUpperCase()}`,
    };
  }

  const pieceLabel = requestedPiece ? PIECE_NAMES_ES[requestedPiece] : 'pieza';
  return {
    kind: 'error',
    message: `No hay jugada legal para ${pieceLabel} en ${sqToAlgebraic(targetSq).toUpperCase()}.`,
  };
}
