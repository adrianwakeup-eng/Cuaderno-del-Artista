export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessDifficulty = 'facil' | 'medio' | 'dificil';

export interface ChessPiece {
  id: string;
  color: PieceColor;
  type: PieceType;
}

export interface ChessMove {
  from: number; // 0..63 (row * 8 + col, row 0 = rank 8 black side, row 7 = rank 1 white side)
  to: number;
  piece: ChessPiece;
  captured?: ChessPiece;
  promotion?: PieceType;
  isCastleKingside?: boolean;
  isCastleQueenside?: boolean;
  isEnPassant?: boolean;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export type GameOutcome =
  | 'playing'
  | 'checkmate_white_wins'
  | 'checkmate_black_wins'
  | 'stalemate'
  | 'draw_insufficient'
  | 'draw_50move';

export interface ChessGameState {
  board: (ChessPiece | null)[];
  turn: PieceColor;
  castling: CastlingRights;
  enPassantTarget: number | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  lastMove: ChessMove | null;
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  inCheck: boolean;
  outcome: GameOutcome;
}

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

export const PIECE_NAMES_ES: Record<PieceType, string> = {
  p: 'Peón',
  n: 'Caballo',
  b: 'Alfil',
  r: 'Torre',
  q: 'Dama',
  k: 'Rey',
};

export const PIECE_UNICODE: Record<PieceColor, Record<PieceType, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

export function rcToSq(row: number, col: number): number {
  return row * 8 + col;
}

export function sqToRc(sq: number): [number, number] {
  return [Math.floor(sq / 8), sq % 8];
}

export function sqToAlgebraic(sq: number): string {
  const [r, c] = sqToRc(sq);
  return `${'abcdefgh'[c]}${8 - r}`;
}

export function createInitialGameState(): ChessGameState {
  const board: (ChessPiece | null)[] = Array(64).fill(null);
  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

  for (let c = 0; c < 8; c++) {
    board[rcToSq(0, c)] = { id: `b-${backRank[c]}-${c}`, color: 'b', type: backRank[c] };
    board[rcToSq(1, c)] = { id: `b-p-${c}`, color: 'b', type: 'p' };
    board[rcToSq(6, c)] = { id: `w-p-${c}`, color: 'w', type: 'p' };
    board[rcToSq(7, c)] = { id: `w-${backRank[c]}-${c}`, color: 'w', type: backRank[c] };
  }

  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassantTarget: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    lastMove: null,
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: false,
    outcome: 'playing',
  };
}

export function isSquareAttacked(
  board: (ChessPiece | null)[],
  sq: number,
  byColor: PieceColor
): boolean {
  const [r, c] = sqToRc(sq);

  // Pawn attacks
  const pawnFromRow = byColor === 'w' ? r + 1 : r - 1;
  if (pawnFromRow >= 0 && pawnFromRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = c + dc;
      if (pc >= 0 && pc < 8) {
        const p = board[rcToSq(pawnFromRow, pc)];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[rcToSq(nr, nc)];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = board[rcToSq(nr, nc)];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diagDirs = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  for (const [dr, dc] of diagDirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[rcToSq(nr, nc)];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Orthogonal rays (Rook / Queen)
  const orthoDirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of orthoDirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const p = board[rcToSq(nr, nc)];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function findKingSquare(board: (ChessPiece | null)[], color: PieceColor): number {
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

function generatePseudoLegalMovesForSquare(state: ChessGameState, from: number): ChessMove[] {
  const { board, castling, enPassantTarget } = state;
  const piece = board[from];
  if (!piece) return [];

  const moves: ChessMove[] = [];
  const [r, c] = sqToRc(from);
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const oneStep = r + dir;
    if (oneStep >= 0 && oneStep < 8 && !board[rcToSq(oneStep, c)]) {
      if (oneStep === promoRow) {
        for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
          moves.push({ from, to: rcToSq(oneStep, c), piece, promotion: promo });
        }
      } else {
        moves.push({ from, to: rcToSq(oneStep, c), piece });
        const twoStep = r + dir * 2;
        if (r === startRow && !board[rcToSq(twoStep, c)]) {
          moves.push({ from, to: rcToSq(twoStep, c), piece });
        }
      }
    }

    for (const dc of [-1, 1]) {
      const nc = c + dc;
      if (oneStep < 0 || oneStep >= 8 || nc < 0 || nc >= 8) continue;
      const to = rcToSq(oneStep, nc);
      const target = board[to];
      if (target && target.color === enemy) {
        if (oneStep === promoRow) {
          for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) {
            moves.push({ from, to, piece, captured: target, promotion: promo });
          }
        } else {
          moves.push({ from, to, piece, captured: target });
        }
      } else if (enPassantTarget === to) {
        const capSq = rcToSq(r, nc);
        const capPawn = board[capSq];
        if (capPawn && capPawn.color === enemy && capPawn.type === 'p') {
          moves.push({ from, to, piece, captured: capPawn, isEnPassant: true });
        }
      }
    }
    return moves;
  }

  if (piece.type === 'n') {
    const offsets = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
      const to = rcToSq(nr, nc);
      const target = board[to];
      if (!target || target.color === enemy) {
        moves.push({ from, to, piece, captured: target ?? undefined });
      }
    }
    return moves;
  }

  if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
        const to = rcToSq(nr, nc);
        const target = board[to];
        if (!target || target.color === enemy) {
          moves.push({ from, to, piece, captured: target ?? undefined });
        }
      }
    }

    // Castling
    if (piece.color === 'w' && from === 60 && !isSquareAttacked(board, 60, 'b')) {
      if (
        castling.wK &&
        !board[61] &&
        !board[62] &&
        board[63]?.type === 'r' &&
        board[63]?.color === 'w' &&
        !isSquareAttacked(board, 61, 'b') &&
        !isSquareAttacked(board, 62, 'b')
      ) {
        moves.push({ from: 60, to: 62, piece, isCastleKingside: true });
      }
      if (
        castling.wQ &&
        !board[59] &&
        !board[58] &&
        !board[57] &&
        board[56]?.type === 'r' &&
        board[56]?.color === 'w' &&
        !isSquareAttacked(board, 59, 'b') &&
        !isSquareAttacked(board, 58, 'b')
      ) {
        moves.push({ from: 60, to: 58, piece, isCastleQueenside: true });
      }
    } else if (piece.color === 'b' && from === 4 && !isSquareAttacked(board, 4, 'w')) {
      if (
        castling.bK &&
        !board[5] &&
        !board[6] &&
        board[7]?.type === 'r' &&
        board[7]?.color === 'b' &&
        !isSquareAttacked(board, 5, 'w') &&
        !isSquareAttacked(board, 6, 'w')
      ) {
        moves.push({ from: 4, to: 6, piece, isCastleKingside: true });
      }
      if (
        castling.bQ &&
        !board[3] &&
        !board[2] &&
        !board[1] &&
        board[0]?.type === 'r' &&
        board[0]?.color === 'b' &&
        !isSquareAttacked(board, 3, 'w') &&
        !isSquareAttacked(board, 2, 'w')
      ) {
        moves.push({ from: 4, to: 2, piece, isCastleQueenside: true });
      }
    }

    return moves;
  }

  // Sliding pieces (b, r, q)
  const dirs: [number, number][] = [];
  if (piece.type === 'b' || piece.type === 'q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  if (piece.type === 'r' || piece.type === 'q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  for (const [dr, dc] of dirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const to = rcToSq(nr, nc);
      const target = board[to];
      if (!target) {
        moves.push({ from, to, piece });
      } else {
        if (target.color === enemy) {
          moves.push({ from, to, piece, captured: target });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return moves;
}

function applyMoveBoardOnly(board: (ChessPiece | null)[], move: ChessMove): (ChessPiece | null)[] {
  const next = board.slice();
  const movingPiece: ChessPiece = move.promotion
    ? { ...move.piece, type: move.promotion }
    : move.piece;

  next[move.from] = null;
  next[move.to] = movingPiece;

  if (move.isEnPassant) {
    const [fromR] = sqToRc(move.from);
    const [, toC] = sqToRc(move.to);
    next[rcToSq(fromR, toC)] = null;
  } else if (move.isCastleKingside) {
    const row = move.piece.color === 'w' ? 7 : 0;
    next[rcToSq(row, 5)] = next[rcToSq(row, 7)];
    next[rcToSq(row, 7)] = null;
  } else if (move.isCastleQueenside) {
    const row = move.piece.color === 'w' ? 7 : 0;
    next[rcToSq(row, 3)] = next[rcToSq(row, 0)];
    next[rcToSq(row, 0)] = null;
  }

  return next;
}

export function getLegalMovesForSquare(state: ChessGameState, from: number): ChessMove[] {
  const piece = state.board[from];
  if (!piece || piece.color !== state.turn) return [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';
  const pseudo = generatePseudoLegalMovesForSquare(state, from);
  const legal: ChessMove[] = [];
  for (const m of pseudo) {
    const nextBoard = applyMoveBoardOnly(state.board, m);
    const kingSq = findKingSquare(nextBoard, piece.color);
    if (kingSq >= 0 && !isSquareAttacked(nextBoard, kingSq, enemy)) {
      legal.push(m);
    }
  }
  return legal;
}

export function getAllLegalMoves(state: ChessGameState): ChessMove[] {
  const all: ChessMove[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = state.board[sq];
    if (p && p.color === state.turn) {
      all.push(...getLegalMovesForSquare(state, sq));
    }
  }
  return all;
}

function isInsufficientMaterial(board: (ChessPiece | null)[]): boolean {
  const minors: { color: PieceColor; type: PieceType; sq: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || p.type === 'k') continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
    minors.push({ color: p.color, type: p.type, sq: i });
  }
  if (minors.length <= 1) return true;
  if (minors.length === 2 && minors[0].type === 'b' && minors[1].type === 'b') {
    const [r0, c0] = sqToRc(minors[0].sq);
    const [r1, c1] = sqToRc(minors[1].sq);
    return (r0 + c0) % 2 === (r1 + c1) % 2;
  }
  return false;
}

export function applyMove(state: ChessGameState, move: ChessMove): ChessGameState {
  const nextBoard = applyMoveBoardOnly(state.board, move);
  const nextCastling: CastlingRights = { ...state.castling };

  if (move.piece.type === 'k') {
    if (move.piece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.from === 63 || move.to === 63) nextCastling.wK = false;
  if (move.from === 56 || move.to === 56) nextCastling.wQ = false;
  if (move.from === 7 || move.to === 7) nextCastling.bK = false;
  if (move.from === 0 || move.to === 0) nextCastling.bQ = false;

  let nextEnPassant: number | null = null;
  if (move.piece.type === 'p' && Math.abs(move.to - move.from) === 16) {
    nextEnPassant = (move.from + move.to) / 2;
  }

  const nextTurn: PieceColor = state.turn === 'w' ? 'b' : 'w';
  const nextHalfMove = move.piece.type === 'p' || move.captured ? 0 : state.halfMoveClock + 1;
  const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const capturedByWhite = state.capturedByWhite.slice();
  const capturedByBlack = state.capturedByBlack.slice();
  if (move.captured) {
    if (move.piece.color === 'w') capturedByWhite.push(move.captured.type);
    else capturedByBlack.push(move.captured.type);
  }

  const nextKingSq = findKingSquare(nextBoard, nextTurn);
  const inCheck = nextKingSq >= 0 && isSquareAttacked(nextBoard, nextKingSq, state.turn);

  const tentative: ChessGameState = {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassantTarget: nextEnPassant,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
    lastMove: move,
    capturedByWhite,
    capturedByBlack,
    inCheck,
    outcome: 'playing',
  };

  const replyMoves = getAllLegalMoves(tentative);
  if (replyMoves.length === 0) {
    tentative.outcome = inCheck
      ? state.turn === 'w'
        ? 'checkmate_white_wins'
        : 'checkmate_black_wins'
      : 'stalemate';
  } else if (isInsufficientMaterial(nextBoard)) {
    tentative.outcome = 'draw_insufficient';
  } else if (nextHalfMove >= 100) {
    tentative.outcome = 'draw_50move';
  }

  return tentative;
}

// ============================================================================
// PIECE-SQUARE TABLES & ALPHA-BETA AI (Fast, Smooth & Fun at All 3 Levels)
// ============================================================================

const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 12, 22, 32, 32, 22, 12, 12,
  6, 6, 12, 27, 27, 12, 6, 6,
  0, 0, 4, 24, 24, 4, 0, 0,
  5, -4, -8, 2, 2, -8, -4, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 2, 2, 0, -20, -40,
  -30, 4, 14, 18, 18, 14, 4, -30,
  -30, 6, 18, 24, 24, 18, 6, -30,
  -30, 4, 18, 24, 24, 18, 4, -30,
  -30, 6, 14, 18, 18, 14, 6, -30,
  -40, -20, 0, 6, 6, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 4, 0, 0, 0, 0, 4, -10,
  -10, 6, 10, 12, 12, 10, 6, -10,
  -10, 6, 12, 14, 14, 12, 6, -10,
  -10, 4, 12, 14, 14, 12, 4, -10,
  -10, 10, 10, 12, 12, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 2, 6, 6, 2, 0, 0,
  6, 12, 12, 12, 12, 12, 12, 6,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  0, 0, 4, 10, 10, 4, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 2, 0, 0, 0, 0, -10,
  -10, 2, 6, 6, 6, 6, 2, -10,
  -5, 0, 6, 8, 8, 6, 0, -5,
  0, 0, 6, 8, 8, 6, 0, -5,
  -10, 4, 6, 6, 6, 6, 0, -10,
  -10, 0, 4, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  18, 20, 0, 0, 0, 0, 20, 18,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_MAP: Record<PieceType, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

function evaluateState(state: ChessGameState): number {
  if (state.outcome === 'checkmate_white_wins') return 99999;
  if (state.outcome === 'checkmate_black_wins') return -99999;
  if (state.outcome !== 'playing') return 0;

  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = state.board[sq];
    if (!p) continue;
    const pst = PST_MAP[p.type];
    const [r, c] = sqToRc(sq);
    const pstIdx = p.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
    const val = PIECE_VALUES[p.type] + pst[pstIdx];
    score += p.color === 'w' ? val : -val;
  }
  return score;
}

function scoreMoveOrder(m: ChessMove): number {
  let s = 0;
  if (m.captured) s += 10 * PIECE_VALUES[m.captured.type] - PIECE_VALUES[m.piece.type];
  if (m.promotion) s += PIECE_VALUES[m.promotion];
  if (m.isCastleKingside || m.isCastleQueenside) s += 80;
  return s;
}

function alphaBeta(
  state: ChessGameState,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean
): number {
  if (depth === 0 || state.outcome !== 'playing') {
    return evaluateState(state);
  }

  const moves = getAllLegalMoves(state).sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
  if (moves.length === 0) return evaluateState(state);

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const val = alphaBeta(applyMove(state, m), depth - 1, alpha, beta, false);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const val = alphaBeta(applyMove(state, m), depth - 1, alpha, beta, true);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseAiMove(
  state: ChessGameState,
  difficulty: ChessDifficulty
): ChessMove | null {
  const moves = getAllLegalMoves(state);
  if (moves.length === 0) return null;

  const isWhite = state.turn === 'w';
  const depth = difficulty === 'facil' ? 1 : difficulty === 'medio' ? 2 : 3;
  const ordered = moves.slice().sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  const scored: { move: ChessMove; score: number }[] = [];
  for (const m of ordered) {
    const next = applyMove(state, m);
    const s = alphaBeta(next, depth - 1, -Infinity, Infinity, !isWhite);
    const jitter =
      difficulty === 'facil'
        ? (Math.random() - 0.5) * 145
        : difficulty === 'medio'
          ? (Math.random() - 0.5) * 28
          : (Math.random() - 0.5) * 6;
    scored.push({ move: m, score: s + jitter });
  }

  scored.sort((a, b) => (isWhite ? b.score - a.score : a.score - b.score));
  if (difficulty === 'facil' && scored.length > 2 && Math.random() < 0.35) {
    return scored[Math.min(scored.length - 1, 1 + Math.floor(Math.random() * 2))].move;
  }
  return scored[0].move;
}

export function getHintMove(state: ChessGameState): ChessMove | null {
  return chooseAiMove(state, 'medio');
}

export function computeMaterialDiff(state: ChessGameState): number {
  let diff = 0;
  for (const p of state.board) {
    if (!p || p.type === 'k') continue;
    const pts = Math.round(PIECE_VALUES[p.type] / 100);
    diff += p.color === 'w' ? pts : -pts;
  }
  return diff;
}
