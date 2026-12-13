import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  findKingSquare,
  sqToRc,
  type ChessGameState,
  type ChessMove,
  type PieceColor,
  type PieceType,
} from '../../utils/chessEngine';

export type ChessVisualTheme = 'gold' | 'victorian';
export type ChessCameraPreset = 'clasica' | 'baja' | 'cenital';

interface VictorianChess3DSceneProps {
  gameState: ChessGameState;
  selectedSquare: number | null;
  legalMovesForSelected: ChessMove[];
  hintMove: ChessMove | null;
  voiceHighlightSquares?: number[];
  voicePreviewMove?: ChessMove | null;
  theme: ChessVisualTheme;
  cameraPreset: ChessCameraPreset;
  flipped: boolean;
  interactive: boolean;
  onSquareClick: (sq: number) => void;
}

const SQ_SIZE = 1.0;

function sqToWorld(sq: number): [number, number] {
  const [row, col] = sqToRc(sq);
  const x = (col - 3.5) * SQ_SIZE;
  const z = (row - 3.5) * SQ_SIZE;
  return [x, z];
}

// ============================================================================
// PROCEDURAL RENAISSANCE GALLERY ENVIRONMENT MAP (FOR REALISTIC GOLD & IVORY)
// ============================================================================

function createRenaissanceEnvTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm sunlit Florentine gallery dome gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#fff7e0');
  bg.addColorStop(0.24, '#f3d59c');
  bg.addColorStop(0.48, '#7a4b25');
  bg.addColorStop(0.54, '#361b0c');
  bg.addColorStop(1.0, '#1a0c05');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft arched studio window & golden chandelier specular reflections
  const drawGlow = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.35)'));
    g.addColorStop(1, 'rgba(255,245,210,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawGlow(w * 0.22, h * 0.28, 72, 46, 'rgba(255, 250, 228, 0.96)');
  drawGlow(w * 0.52, h * 0.18, 86, 38, 'rgba(255, 234, 170, 0.92)');
  drawGlow(w * 0.80, h * 0.30, 68, 44, 'rgba(255, 244, 206, 0.88)');
  drawGlow(w * 0.36, h * 0.44, 42, 24, 'rgba(255, 208, 120, 0.65)');
  drawGlow(w * 0.68, h * 0.44, 42, 24, 'rgba(255, 214, 132, 0.62)');

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

// ============================================================================
// PROCEDURAL RENAISSANCE CARVED RELIEF MAPS (COLOR + BUMP + ROUGHNESS)
// ============================================================================

interface RenaissanceMaterialMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function createRenaissancePieceMaps(
  variant: 'gold24k' | 'obsidianBronze' | 'antiqueIvory' | 'victorianWalnut'
): RenaissanceMaterialMaps {
  const size = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const palettes = {
    gold24k: {
      baseTop: '#fae08a',
      baseMid: '#e8b643',
      baseLow: '#b97e18',
      patina: 'rgba(84, 46, 8, 0.48)',
      highlight: 'rgba(255, 250, 224, 0.52)',
      roughBase: '#343434',
      roughGroove: '#969696',
    },
    obsidianBronze: {
      baseTop: '#423026',
      baseMid: '#241914',
      baseLow: '#140d0a',
      patina: 'rgba(8, 4, 2, 0.62)',
      highlight: 'rgba(218, 168, 86, 0.34)',
      roughBase: '#3a3a3a',
      roughGroove: '#9a9a9a',
    },
    antiqueIvory: {
      baseTop: '#faf1dd',
      baseMid: '#eddcc0',
      baseLow: '#d7be96',
      patina: 'rgba(122, 84, 42, 0.38)',
      highlight: 'rgba(255, 253, 246, 0.48)',
      roughBase: '#484848',
      roughGroove: '#a8a8a8',
    },
    victorianWalnut: {
      baseTop: '#562914',
      baseMid: '#36170a',
      baseLow: '#200c05',
      patina: 'rgba(14, 5, 2, 0.56)',
      highlight: 'rgba(184, 118, 62, 0.28)',
      roughBase: '#424242',
      roughGroove: '#a2a2a2',
    },
  }[variant];

  // Base vertical gradient
  const g = cCtx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, palettes.baseTop);
  g.addColorStop(0.55, palettes.baseMid);
  g.addColorStop(1, palettes.baseLow);
  cCtx.fillStyle = g;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = palettes.roughBase;
  rCtx.fillRect(0, 0, size, size);

  // 1. Fine organic craft grain (hammered gold stipple / ivory striations / walnut wood grain)
  for (let i = 0; i < 180; i++) {
    const x = (i * 29) % size;
    const y = (i * 53) % size;
    if (variant === 'victorianWalnut' || variant === 'antiqueIvory') {
      cCtx.strokeStyle = i % 2 === 0 ? palettes.patina : palettes.highlight;
      cCtx.lineWidth = variant === 'victorianWalnut' ? 1.8 : 0.9;
      cCtx.beginPath();
      cCtx.moveTo(x, 0);
      cCtx.bezierCurveTo(x + Math.sin(i) * 14, size * 0.35, x - Math.cos(i) * 14, size * 0.7, x, size);
      cCtx.stroke();
    } else {
      cCtx.fillStyle = i % 2 === 0 ? palettes.highlight : palettes.patina;
      cCtx.beginPath();
      cCtx.arc(x, y, 1.8 + (i % 3), 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = i % 2 === 0 ? '#969696' : '#6c6c6c';
      bCtx.beginPath();
      bCtx.arc(x, y, 2.2, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // 2. Classical Renaissance vertical fluting channels along the column shaft (middle band)
  const fluteCount = 16;
  const fluteStep = size / fluteCount;
  for (let i = 0; i < fluteCount; i++) {
    const cx = i * fluteStep + fluteStep * 0.5;
    // Recessed channel
    const fg = cCtx.createLinearGradient(cx - fluteStep * 0.38, 0, cx + fluteStep * 0.38, 0);
    fg.addColorStop(0, palettes.highlight);
    fg.addColorStop(0.5, palettes.patina);
    fg.addColorStop(1, palettes.highlight);
    cCtx.fillStyle = fg;
    cCtx.fillRect(cx - fluteStep * 0.34, size * 0.28, fluteStep * 0.68, size * 0.42);

    const bg = bCtx.createLinearGradient(cx - fluteStep * 0.38, 0, cx + fluteStep * 0.38, 0);
    bg.addColorStop(0, '#cfcfcf');
    bg.addColorStop(0.5, '#343434');
    bg.addColorStop(1, '#cfcfcf');
    bCtx.fillStyle = bg;
    bCtx.fillRect(cx - fluteStep * 0.34, size * 0.28, fluteStep * 0.68, size * 0.42);

    rCtx.fillStyle = palettes.roughGroove;
    rCtx.fillRect(cx - fluteStep * 0.16, size * 0.28, fluteStep * 0.32, size * 0.42);
  }

  // 3. Carved Renaissance acanthus scrollwork & pearl-beading friezes (base, waist & crown bands)
  const drawAcanthusBand = (bandY: number, bandH: number, repeats: number) => {
    const step = size / repeats;
    // Recessed frieze channel
    cCtx.fillStyle = palettes.patina;
    cCtx.fillRect(0, bandY - bandH * 0.52, size, bandH * 1.04);
    bCtx.fillStyle = '#484848';
    bCtx.fillRect(0, bandY - bandH * 0.52, size, bandH * 1.04);
    rCtx.fillStyle = palettes.roughGroove;
    rCtx.fillRect(0, bandY - bandH * 0.52, size, bandH * 1.04);

    // Raised Renaissance vine-scrolls & carved medallions
    for (let i = 0; i < repeats; i++) {
      const x0 = i * step;
      const mid = x0 + step * 0.5;

      // S-scroll filigree
      cCtx.strokeStyle = palettes.highlight;
      cCtx.lineWidth = 3.2;
      cCtx.beginPath();
      cCtx.moveTo(x0 + 3, bandY + bandH * 0.22);
      cCtx.bezierCurveTo(
        x0 + step * 0.28,
        bandY - bandH * 0.46,
        x0 + step * 0.72,
        bandY + bandH * 0.46,
        x0 + step - 3,
        bandY - bandH * 0.22
      );
      cCtx.stroke();

      bCtx.strokeStyle = '#ececec';
      bCtx.lineWidth = 4.2;
      bCtx.beginPath();
      bCtx.moveTo(x0 + 3, bandY + bandH * 0.22);
      bCtx.bezierCurveTo(
        x0 + step * 0.28,
        bandY - bandH * 0.46,
        x0 + step * 0.72,
        bandY + bandH * 0.46,
        x0 + step - 3,
        bandY - bandH * 0.22
      );
      bCtx.stroke();

      // Raised acanthus rosette pearl
      cCtx.fillStyle = palettes.highlight;
      cCtx.beginPath();
      cCtx.arc(mid, bandY, bandH * 0.22, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.arc(mid, bandY, bandH * 0.25, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = '#242424';
      rCtx.beginPath();
      rCtx.arc(mid, bandY, bandH * 0.24, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Top & bottom raised pearl-beaded borders
    for (const borderY of [bandY - bandH * 0.52, bandY + bandH * 0.52]) {
      for (let bx = 6; bx < size; bx += 14) {
        cCtx.fillStyle = palettes.highlight;
        cCtx.beginPath();
        cCtx.arc(bx, borderY, 3.2, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.fillStyle = '#f5f5f5';
        bCtx.beginPath();
        bCtx.arc(bx, borderY, 3.6, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  };

  drawAcanthusBand(size * 0.14, 46, 12);
  drawAcanthusBand(size * 0.74, 42, 10);
  drawAcanthusBand(size * 0.89, 36, 14);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

function createMarbleOrWoodTexture(
  kind: 'marbleLight' | 'goldDark' | 'mapleLight' | 'mahoganyDark'
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'marbleLight') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#fdf8ec');
    grad.addColorStop(0.5, '#f3e7ce');
    grad.addColorStop(1, '#faf2df');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(198, 154, 66, 0.24)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      let x = (i * 37) % size;
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 0; step < 8; step++) {
        x += Math.sin(step * 1.1 + i) * 26 + 10;
        y += size / 8;
        ctx.lineTo(x, y);
      }
      ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.0;
      ctx.stroke();
    }
  } else if (kind === 'goldDark') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#cf9930');
    grad.addColorStop(0.45, '#a87219');
    grad.addColorStop(0.75, '#dba840');
    grad.addColorStop(1, '#8a5b11');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle Renaissance brocade diamond inlay on golden squares
    ctx.strokeStyle = 'rgba(255, 240, 185, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(12, 12, size - 24, size - 24);
    for (let y = 0; y < size; y += 2) {
      const alpha = 0.04 + (Math.sin(y * 0.45) * 0.5 + 0.5) * 0.06;
      ctx.fillStyle = y % 4 === 0 ? `rgba(255, 236, 175, ${alpha})` : `rgba(58, 30, 5, ${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (kind === 'mapleLight') {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#eed9b5');
    grad.addColorStop(0.5, '#e2c596');
    grad.addColorStop(1, '#ebd4ad');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
      ctx.strokeStyle = `rgba(145, 96, 48, ${0.07 + ((y * 13) % 7) * 0.014})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.33,
        y + Math.sin(y * 0.09) * 4,
        size * 0.66,
        y - Math.cos(y * 0.07) * 4,
        size,
        y
      );
      ctx.stroke();
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#5a2813');
    grad.addColorStop(0.5, '#431c0c');
    grad.addColorStop(1, '#542410');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
      ctx.strokeStyle = y % 6 === 0 ? 'rgba(26, 9, 3, 0.24)' : 'rgba(138, 70, 32, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.3,
        y + Math.sin(y * 0.08) * 5,
        size * 0.7,
        y - Math.sin(y * 0.06) * 5,
        size,
        y
      );
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createCoordinateTexture(label: string, theme: ChessVisualTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 96, 96);
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(26, 10, 2, 0.85)';
  ctx.strokeText(label, 48, 50);
  ctx.fillStyle = theme === 'gold' ? '#fff6cf' : '#f8dfa8';
  ctx.shadowColor = 'rgba(25, 10, 2, 0.8)';
  ctx.shadowBlur = 5;
  ctx.fillText(label, 48, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGlowRingTexture(innerColor: string, outerColor: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, size * 0.18, cx, cx, size * 0.48);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.45, innerColor);
  grad.addColorStop(0.75, outerColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// RENAISSANCE HAND-CARVED 3D STAUNTON SCULPTURE BANK
// ============================================================================

function latheFromProfile(points: [number, number][], segments = 48): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

function createRenaissanceKnightHeadGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Arched sculpted neck & flowing Renaissance mane curve
  shape.moveTo(-0.18, 0.0);
  shape.quadraticCurveTo(-0.26, 0.16, -0.22, 0.36);
  shape.quadraticCurveTo(-0.20, 0.56, -0.07, 0.74);
  // Sculpted ears
  shape.lineTo(-0.10, 0.87);
  shape.lineTo(0.01, 0.79);
  shape.lineTo(0.08, 0.86);
  shape.lineTo(0.11, 0.73);
  // Noble curved brow, eye ridge & flared stallion muzzle
  shape.quadraticCurveTo(0.24, 0.65, 0.31, 0.49);
  shape.quadraticCurveTo(0.32, 0.40, 0.24, 0.36);
  shape.quadraticCurveTo(0.19, 0.35, 0.16, 0.40);
  shape.lineTo(0.11, 0.41);
  // Jawline & muscular arched Renaissance chest
  shape.quadraticCurveTo(0.08, 0.33, 0.15, 0.22);
  shape.quadraticCurveTo(0.23, 0.11, 0.18, 0.0);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.042,
    bevelSegments: 5,
    curveSegments: 22,
  });
  extrude.center();
  extrude.rotateY(Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

interface PieceGeometryBank {
  lathe: Record<PieceType, THREE.BufferGeometry>;
  collarRing: THREE.BufferGeometry;
  fineBead: THREE.BufferGeometry;
  fluteRib: THREE.BufferGeometry;
  knightHead: THREE.BufferGeometry;
  maneCrest: THREE.BufferGeometry;
  rookMerlon: THREE.BufferGeometry;
  queenSpike: THREE.BufferGeometry;
  kingCrownArch: THREE.BufferGeometry;
  kingCrossV: THREE.BufferGeometry;
  kingCrossH: THREE.BufferGeometry;
  topOrb: THREE.BufferGeometry;
}

function createPieceGeometryBank(): PieceGeometryBank {
  // Rich Renaissance multi-molding turned profiles (48 radial segments)
  const pawn = latheFromProfile([
    [0.01, 0.0],
    [0.32, 0.0],
    [0.33, 0.04],
    [0.29, 0.08],
    [0.30, 0.12],
    [0.25, 0.17],
    [0.22, 0.22],
    [0.15, 0.32],
    [0.115, 0.48],
    [0.195, 0.54],
    [0.13, 0.60],
    [0.185, 0.72],
    [0.175, 0.84],
    [0.10, 0.92],
    [0.01, 0.95],
  ]);

  const rook = latheFromProfile([
    [0.01, 0.0],
    [0.36, 0.0],
    [0.37, 0.05],
    [0.32, 0.10],
    [0.33, 0.14],
    [0.27, 0.20],
    [0.21, 0.30],
    [0.18, 0.66],
    [0.24, 0.73],
    [0.22, 0.78],
    [0.275, 0.87],
    [0.275, 0.99],
    [0.19, 0.99],
    [0.19, 0.91],
    [0.01, 0.91],
  ]);

  const knightBase = latheFromProfile([
    [0.01, 0.0],
    [0.36, 0.0],
    [0.37, 0.05],
    [0.32, 0.10],
    [0.33, 0.15],
    [0.26, 0.22],
    [0.22, 0.33],
    [0.26, 0.39],
    [0.20, 0.44],
    [0.01, 0.44],
  ]);

  const bishop = latheFromProfile([
    [0.01, 0.0],
    [0.36, 0.0],
    [0.37, 0.05],
    [0.32, 0.10],
    [0.33, 0.14],
    [0.26, 0.22],
    [0.17, 0.34],
    [0.125, 0.73],
    [0.23, 0.79],
    [0.14, 0.85],
    [0.16, 0.90],
    [0.235, 1.04],
    [0.19, 1.21],
    [0.095, 1.32],
    [0.01, 1.36],
  ]);

  const queen = latheFromProfile([
    [0.01, 0.0],
    [0.39, 0.0],
    [0.40, 0.06],
    [0.34, 0.11],
    [0.35, 0.16],
    [0.28, 0.24],
    [0.19, 0.38],
    [0.14, 0.86],
    [0.265, 0.93],
    [0.17, 1.01],
    [0.20, 1.08],
    [0.285, 1.25],
    [0.245, 1.33],
    [0.15, 1.37],
    [0.01, 1.39],
  ]);

  const king = latheFromProfile([
    [0.01, 0.0],
    [0.41, 0.0],
    [0.42, 0.06],
    [0.36, 0.12],
    [0.37, 0.17],
    [0.29, 0.26],
    [0.20, 0.40],
    [0.15, 0.94],
    [0.285, 1.02],
    [0.185, 1.11],
    [0.22, 1.19],
    [0.295, 1.37],
    [0.25, 1.45],
    [0.14, 1.49],
    [0.01, 1.51],
  ]);

  // Curved Renaissance imperial crown arch for the King
  const archCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.22, 1.39, 0),
    new THREE.Vector3(0, 1.66, 0),
    new THREE.Vector3(0.22, 1.39, 0)
  );
  const kingCrownArch = new THREE.TubeGeometry(archCurve, 16, 0.024, 10, false);

  return {
    lathe: { p: pawn, r: rook, n: knightBase, b: bishop, q: queen, k: king },
    collarRing: new THREE.TorusGeometry(0.28, 0.024, 14, 36),
    fineBead: new THREE.SphereGeometry(0.032, 10, 10),
    fluteRib: new THREE.CylinderGeometry(0.018, 0.026, 0.42, 8),
    knightHead: createRenaissanceKnightHeadGeometry(),
    maneCrest: new THREE.ConeGeometry(0.048, 0.15, 8),
    rookMerlon: new THREE.BoxGeometry(0.095, 0.135, 0.088),
    queenSpike: new THREE.ConeGeometry(0.038, 0.17, 10),
    kingCrownArch,
    kingCrossV: new THREE.BoxGeometry(0.062, 0.29, 0.062),
    kingCrossH: new THREE.BoxGeometry(0.21, 0.062, 0.062),
    topOrb: new THREE.SphereGeometry(0.072, 20, 20),
  };
}

function addPearlRing(
  parent: THREE.Group,
  beadGeo: THREE.BufferGeometry,
  mat: THREE.MeshStandardMaterial,
  radius: number,
  y: number,
  count: number,
  beadScale = 1.0
) {
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, mat);
    bead.position.set(Math.cos(ang) * radius, y, Math.sin(ang) * radius);
    bead.scale.setScalar(beadScale);
    parent.add(bead);
  }
}

function addColumnFlutes(
  parent: THREE.Group,
  fluteGeo: THREE.BufferGeometry,
  mat: THREE.MeshStandardMaterial,
  radius: number,
  yCenter: number,
  heightScale: number,
  count = 10
) {
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const rib = new THREE.Mesh(fluteGeo, mat);
    rib.position.set(Math.cos(ang) * radius, yCenter, Math.sin(ang) * radius);
    rib.scale.set(1, heightScale, 1);
    rib.castShadow = true;
    parent.add(rib);
  }
}

function buildPieceMesh(
  piece: { id: string; color: PieceColor; type: PieceType },
  bank: PieceGeometryBank,
  bodyMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  group.userData = { pieceId: piece.id, color: piece.color, type: piece.type };

  const body = new THREE.Mesh(bank.lathe[piece.type], bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Ornate gilded base molding + Renaissance pearl beading around pedestal
  const baseCollar = new THREE.Mesh(bank.collarRing, accentMat);
  baseCollar.rotation.x = Math.PI / 2;
  baseCollar.position.y = 0.13;
  const collarScale =
    piece.type === 'k' ? 1.24 : piece.type === 'q' ? 1.18 : piece.type === 'p' ? 0.96 : 1.08;
  baseCollar.scale.set(collarScale, collarScale, 1);
  group.add(baseCollar);

  if (piece.type === 'p') {
    addPearlRing(group, bank.fineBead, accentMat, 0.195, 0.54, 12, 0.72);
    const topPin = new THREE.Mesh(bank.fineBead, accentMat);
    topPin.position.y = 0.965;
    topPin.scale.setScalar(1.05);
    group.add(topPin);
  } else if (piece.type === 'r') {
    // 10 carved Renaissance masonry pilasters + beaded corbel gallery + 8 battlements
    addColumnFlutes(group, bank.fluteRib, bodyMat, 0.19, 0.48, 0.88, 10);
    addPearlRing(group, bank.fineBead, accentMat, 0.245, 0.75, 14, 0.78);
    const parapetRing = new THREE.Mesh(bank.collarRing, accentMat);
    parapetRing.rotation.x = Math.PI / 2;
    parapetRing.position.y = 0.86;
    parapetRing.scale.set(0.96, 0.96, 0.85);
    group.add(parapetRing);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const merlon = new THREE.Mesh(bank.rookMerlon, bodyMat);
      merlon.position.set(Math.cos(ang) * 0.225, 1.045, Math.sin(ang) * 0.225);
      merlon.rotation.y = -ang;
      merlon.castShadow = true;
      group.add(merlon);
    }
  } else if (piece.type === 'n') {
    // Sculpted Renaissance warhorse + carved gilded mane crests + collar pearl ring
    addPearlRing(group, bank.fineBead, accentMat, 0.255, 0.39, 14, 0.8);
    const head = new THREE.Mesh(bank.knightHead, bodyMat);
    head.position.set(0, 0.80, 0.02);
    head.castShadow = true;
    head.receiveShadow = true;
    group.add(head);

    // Sculpted gilded Renaissance mane plumes curving down the stallion's neck
    for (let i = 0; i < 5; i++) {
      const crest = new THREE.Mesh(bank.maneCrest, accentMat);
      const t = i / 4;
      crest.position.set(0, 1.07 - t * 0.42, 0.15 + Math.sin(t * Math.PI) * 0.07);
      crest.rotation.x = 1.05 + t * 0.42;
      crest.scale.set(0.85, 0.95 - t * 0.15, 0.85);
      crest.castShadow = true;
      group.add(crest);
    }
    // Gilded bridle collar ring
    const bridle = new THREE.Mesh(bank.collarRing, accentMat);
    bridle.rotation.x = Math.PI / 2 + 0.24;
    bridle.position.set(0, 0.56, 0.01);
    bridle.scale.set(0.62, 0.72, 0.7);
    group.add(bridle);

    group.rotation.y = piece.color === 'w' ? 0 : Math.PI;
  } else if (piece.type === 'b') {
    addColumnFlutes(group, bank.fluteRib, bodyMat, 0.15, 0.54, 0.95, 10);
    addPearlRing(group, bank.fineBead, accentMat, 0.23, 0.79, 14, 0.8);
    const miterBand = new THREE.Mesh(bank.collarRing, accentMat);
    miterBand.rotation.x = Math.PI / 2;
    miterBand.position.y = 0.91;
    miterBand.scale.set(0.62, 0.62, 0.8);
    group.add(miterBand);

    const finial = new THREE.Mesh(bank.topOrb, accentMat);
    finial.scale.setScalar(0.88);
    finial.position.y = 1.40;
    finial.castShadow = true;
    group.add(finial);
  } else if (piece.type === 'q') {
    addColumnFlutes(group, bank.fluteRib, bodyMat, 0.165, 0.62, 1.15, 12);
    addPearlRing(group, bank.fineBead, accentMat, 0.265, 0.93, 16, 0.85);
    const crownBand = new THREE.Mesh(bank.collarRing, accentMat);
    crownBand.rotation.x = Math.PI / 2;
    crownBand.position.y = 1.24;
    crownBand.scale.set(0.98, 0.98, 0.85);
    group.add(crownBand);

    // 10-point Renaissance Medici coronet with fleur spikes & pearls
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const spike = new THREE.Mesh(bank.queenSpike, accentMat);
      spike.position.set(Math.cos(ang) * 0.225, 1.37, Math.sin(ang) * 0.225);
      spike.rotation.z = -Math.cos(ang) * 0.26;
      spike.rotation.x = Math.sin(ang) * 0.26;
      spike.castShadow = true;
      group.add(spike);

      const tipPearl = new THREE.Mesh(bank.fineBead, accentMat);
      tipPearl.position.set(Math.cos(ang) * 0.25, 1.45, Math.sin(ang) * 0.25);
      tipPearl.scale.setScalar(0.75);
      group.add(tipPearl);
    }
    const crownOrb = new THREE.Mesh(bank.topOrb, accentMat);
    crownOrb.position.y = 1.46;
    crownOrb.castShadow = true;
    group.add(crownOrb);
  } else if (piece.type === 'k') {
    addColumnFlutes(group, bank.fluteRib, bodyMat, 0.175, 0.67, 1.25, 12);
    addPearlRing(group, bank.fineBead, accentMat, 0.285, 1.02, 16, 0.9);
    addPearlRing(group, bank.fineBead, accentMat, 0.285, 1.36, 16, 0.85);

    // Sculpted 4-arch Imperial Renaissance Crown
    for (let i = 0; i < 2; i++) {
      const arch = new THREE.Mesh(bank.kingCrownArch, accentMat);
      arch.rotation.y = (i * Math.PI) / 2;
      arch.castShadow = true;
      group.add(arch);
    }
    const orb = new THREE.Mesh(bank.topOrb, accentMat);
    orb.position.y = 1.56;
    orb.scale.setScalar(0.92);
    orb.castShadow = true;

    const crossV = new THREE.Mesh(bank.kingCrossV, accentMat);
    crossV.position.y = 1.72;
    crossV.castShadow = true;
    const crossH = new THREE.Mesh(bank.kingCrossH, accentMat);
    crossH.position.y = 1.75;
    crossH.castShadow = true;
    group.add(orb, crossV, crossH);
  }

  return group;
}

// ============================================================================
// REACT THREE.JS INTERACTIVE COMPONENT (TRANSLUCENT ALPHA CANVAS)
// ============================================================================

interface ActivePieceAnim {
  pieceId: string;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTime: number;
  duration: number;
  arcHeight: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  born: number;
  life: number;
}

export const VictorianChess3DScene: React.FC<VictorianChess3DSceneProps> = ({
  gameState,
  selectedSquare,
  legalMovesForSelected,
  hintMove,
  voiceHighlightSquares,
  voicePreviewMove,
  theme,
  cameraPreset,
  flipped,
  interactive,
  onSquareClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSquareClickRef = useRef(onSquareClick);
  onSquareClickRef.current = onSquareClick;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    bank: PieceGeometryBank;
    squareMeshes: THREE.Mesh[];
    frameGroup: THREE.Group;
    coordGroup: THREE.Group;
    piecesGroup: THREE.Group;
    highlightsGroup: THREE.Group;
    particlesGroup: THREE.Group;
    pieceMeshes: Map<string, { group: THREE.Group; sq: number; type: PieceType; color: PieceColor }>;
    animations: Map<string, ActivePieceAnim>;
    particles: SparkParticle[];
    materials: {
      lightSq: THREE.MeshStandardMaterial;
      darkSq: THREE.MeshStandardMaterial;
      frameMain: THREE.MeshStandardMaterial;
      frameAccent: THREE.MeshStandardMaterial;
      velvetTrim: THREE.MeshStandardMaterial;
      whitePiece: THREE.MeshStandardMaterial;
      blackPiece: THREE.MeshStandardMaterial;
      goldAccent: THREE.MeshStandardMaterial;
    };
    textures: Record<string, THREE.CanvasTexture>;
    pieceMaps: {
      gold24k: RenaissanceMaterialMaps;
      obsidianBronze: RenaissanceMaterialMaps;
      antiqueIvory: RenaissanceMaterialMaps;
      victorianWalnut: RenaissanceMaterialMaps;
    };
    lights: {
      ambient: THREE.AmbientLight;
      hemi: THREE.HemisphereLight;
      key: THREE.DirectionalLight;
      fill: THREE.PointLight;
      rim: THREE.PointLight;
    };
    cameraSpherical: {
      yaw: number;
      pitch: number;
      dist: number;
      targetYaw: number;
      targetPitch: number;
      targetDist: number;
    };
    hoveredPieceId: string | null;
    selectedSquare: number | null;
  } | null>(null);

  // 1. Initialize Three.js WebGL scene once with transparent alpha canvas & Renaissance env map
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Rich Renaissance gallery chandelier reflection map for metallic gold & carved reliefs!
    const envTex = createRenaissanceEnvTexture(renderer);
    scene.environment = envTex;

    const ambient = new THREE.AmbientLight(0xfff1d6, 0.55);
    const hemi = new THREE.HemisphereLight(0xfff7e6, 0x3b2110, 0.72);
    const key = new THREE.DirectionalLight(0xfff5dc, 2.35);
    key.position.set(6.5, 13.5, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 32;
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.bias = -0.0004;

    const fill = new THREE.PointLight(0xffd27a, 18, 26, 1.5);
    fill.position.set(-7, 6.5, -5.5);

    const rim = new THREE.PointLight(0xffe6a8, 14, 24, 1.5);
    rim.position.set(6.5, 5.5, -6.5);

    scene.add(ambient, hemi, key, fill, rim);

    const textures = {
      marbleLight: createMarbleOrWoodTexture('marbleLight'),
      goldDark: createMarbleOrWoodTexture('goldDark'),
      mapleLight: createMarbleOrWoodTexture('mapleLight'),
      mahoganyDark: createMarbleOrWoodTexture('mahoganyDark'),
      ringGold: createGlowRingTexture('rgba(255, 224, 118, 0.92)', 'rgba(229, 160, 28, 0.42)'),
      ringCapture: createGlowRingTexture('rgba(255, 112, 112, 0.95)', 'rgba(214, 42, 62, 0.45)'),
      ringHint: createGlowRingTexture('rgba(110, 245, 178, 0.95)', 'rgba(34, 184, 112, 0.42)'),
      ringCheck: createGlowRingTexture('rgba(255, 76, 76, 0.95)', 'rgba(186, 18, 28, 0.45)'),
    };

    const pieceMaps = {
      gold24k: createRenaissancePieceMaps('gold24k'),
      obsidianBronze: createRenaissancePieceMaps('obsidianBronze'),
      antiqueIvory: createRenaissancePieceMaps('antiqueIvory'),
      victorianWalnut: createRenaissancePieceMaps('victorianWalnut'),
    };

    const materials = {
      lightSq: new THREE.MeshStandardMaterial({
        map: textures.marbleLight,
        bumpMap: textures.marbleLight,
        bumpScale: 0.012,
        roughness: 0.22,
        metalness: 0.1,
        envMapIntensity: 0.95,
      }),
      darkSq: new THREE.MeshStandardMaterial({
        map: textures.goldDark,
        bumpMap: textures.goldDark,
        bumpScale: 0.02,
        roughness: 0.24,
        metalness: 0.62,
        envMapIntensity: 1.25,
      }),
      frameMain: new THREE.MeshStandardMaterial({
        map: pieceMaps.victorianWalnut.map,
        bumpMap: pieceMaps.victorianWalnut.bumpMap,
        bumpScale: 0.032,
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.25,
        envMapIntensity: 1.0,
      }),
      frameAccent: new THREE.MeshStandardMaterial({
        map: pieceMaps.gold24k.map,
        bumpMap: pieceMaps.gold24k.bumpMap,
        bumpScale: 0.035,
        color: 0xffd76c,
        roughness: 0.18,
        metalness: 0.88,
        envMapIntensity: 1.45,
      }),
      velvetTrim: new THREE.MeshStandardMaterial({
        color: 0x6b1724,
        roughness: 0.78,
        metalness: 0.08,
      }),
      whitePiece: new THREE.MeshStandardMaterial({
        map: pieceMaps.gold24k.map,
        bumpMap: pieceMaps.gold24k.bumpMap,
        bumpScale: 0.055,
        roughnessMap: pieceMaps.gold24k.roughnessMap,
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.84,
        envMapIntensity: 1.5,
      }),
      blackPiece: new THREE.MeshStandardMaterial({
        map: pieceMaps.obsidianBronze.map,
        bumpMap: pieceMaps.obsidianBronze.bumpMap,
        bumpScale: 0.055,
        roughnessMap: pieceMaps.obsidianBronze.roughnessMap,
        color: 0xffffff,
        roughness: 0.26,
        metalness: 0.68,
        envMapIntensity: 1.35,
      }),
      goldAccent: new THREE.MeshStandardMaterial({
        map: pieceMaps.gold24k.map,
        bumpMap: pieceMaps.gold24k.bumpMap,
        bumpScale: 0.03,
        color: 0xffe287,
        roughness: 0.16,
        metalness: 0.92,
        envMapIntensity: 1.6,
      }),
    };

    // Board base + ornate Renaissance carved plinth & gilded corner rosettes
    const frameGroup = new THREE.Group();
    const outerPlinth = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.48, 9.5), materials.frameMain);
    outerPlinth.position.y = -0.34;
    outerPlinth.receiveShadow = true;
    outerPlinth.castShadow = true;
    frameGroup.add(outerPlinth);

    const steppedBase = new THREE.Mesh(new THREE.BoxGeometry(9.92, 0.2, 9.92), materials.frameAccent);
    steppedBase.position.y = -0.56;
    steppedBase.receiveShadow = true;
    frameGroup.add(steppedBase);

    const railLong = new THREE.BoxGeometry(8.22, 0.14, 0.12);
    const railShort = new THREE.BoxGeometry(0.12, 0.14, 8.22);
    const rN = new THREE.Mesh(railLong, materials.frameAccent);
    rN.position.set(0, -0.02, -4.06);
    const rS = new THREE.Mesh(railLong, materials.frameAccent);
    rS.position.set(0, -0.02, 4.06);
    const rW = new THREE.Mesh(railShort, materials.frameAccent);
    rW.position.set(-4.06, -0.02, 0);
    const rE = new THREE.Mesh(railShort, materials.frameAccent);
    rE.position.set(4.06, -0.02, 0);
    frameGroup.add(rN, rS, rW, rE);

    const outerRailLong = new THREE.BoxGeometry(9.58, 0.09, 0.15);
    const outerRailShort = new THREE.BoxGeometry(0.15, 0.09, 9.58);
    const oN = new THREE.Mesh(outerRailLong, materials.velvetTrim);
    oN.position.set(0, -0.08, -4.72);
    const oS = new THREE.Mesh(outerRailLong, materials.velvetTrim);
    oS.position.set(0, -0.08, 4.72);
    const oW = new THREE.Mesh(outerRailShort, materials.velvetTrim);
    oW.position.set(-4.72, -0.08, 0);
    const oE = new THREE.Mesh(outerRailShort, materials.velvetTrim);
    oE.position.set(4.72, -0.08, 0);
    frameGroup.add(oN, oS, oW, oE);

    // Sculpted Renaissance Corner Medallions (stepped ring + carved central pearl)
    const rosetteGeo = new THREE.CylinderGeometry(0.26, 0.31, 0.1, 24);
    const rosetteRingGeo = new THREE.TorusGeometry(0.24, 0.032, 12, 24);
    const rosetteGemGeo = new THREE.SphereGeometry(0.12, 16, 16);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ros = new THREE.Mesh(rosetteGeo, materials.frameAccent);
        ros.position.set(sx * 4.42, -0.05, sz * 4.42);
        const rRing = new THREE.Mesh(rosetteRingGeo, materials.goldAccent);
        rRing.rotation.x = Math.PI / 2;
        rRing.position.set(sx * 4.42, 0.01, sz * 4.42);
        const gem = new THREE.Mesh(rosetteGemGeo, materials.goldAccent);
        gem.position.set(sx * 4.42, 0.04, sz * 4.42);
        frameGroup.add(ros, rRing, gem);
      }
    }
    scene.add(frameGroup);

    const squareMeshes: THREE.Mesh[] = [];
    const sqGeo = new THREE.BoxGeometry(SQ_SIZE, 0.14, SQ_SIZE);
    for (let sq = 0; sq < 64; sq++) {
      const [row, col] = sqToRc(sq);
      const isLight = (row + col) % 2 === 0;
      const mesh = new THREE.Mesh(sqGeo, isLight ? materials.lightSq : materials.darkSq);
      const [x, z] = sqToWorld(sq);
      mesh.position.set(x, -0.07, z);
      mesh.receiveShadow = true;
      mesh.userData = { square: sq };
      scene.add(mesh);
      squareMeshes.push(mesh);
    }

    const coordGroup = new THREE.Group();
    const piecesGroup = new THREE.Group();
    const highlightsGroup = new THREE.Group();
    const particlesGroup = new THREE.Group();
    scene.add(coordGroup, piecesGroup, highlightsGroup, particlesGroup);

    const bank = createPieceGeometryBank();

    const cameraSpherical = {
      yaw: 0,
      pitch: 0.72,
      dist: 12.6,
      targetYaw: 0,
      targetPitch: 0.72,
      targetDist: 12.6,
    };

    const ctxObj = {
      scene,
      camera,
      renderer,
      bank,
      squareMeshes,
      frameGroup,
      coordGroup,
      piecesGroup,
      highlightsGroup,
      particlesGroup,
      pieceMeshes: new Map(),
      animations: new Map<string, ActivePieceAnim>(),
      particles: [] as SparkParticle[],
      materials,
      textures,
      pieceMaps,
      lights: { ambient, hemi, key, fill, rim },
      cameraSpherical,
      hoveredPieceId: null as string | null,
      selectedSquare: null as number | null,
    };
    sceneCtxRef.current = ctxObj;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDown = false;
    let dragged = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;

    const getSquareFromEvent = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const pieceHits = raycaster.intersectObjects(piecesGroup.children, true);
      if (pieceHits.length > 0) {
        let obj: THREE.Object3D | null = pieceHits[0].object;
        while (obj && !obj.userData?.pieceId) {
          obj = obj.parent;
        }
        if (obj?.userData?.pieceId) {
          const entry = ctxObj.pieceMeshes.get(obj.userData.pieceId as string);
          if (entry) return entry.sq;
        }
      }

      const sqHits = raycaster.intersectObjects(squareMeshes, false);
      if (sqHits.length > 0 && typeof sqHits[0].object.userData?.square === 'number') {
        return sqHits[0].object.userData.square as number;
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDown = true;
      dragged = false;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (pointerDown) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
          dragged = true;
        }
        if (dragged) {
          cameraSpherical.targetYaw -= dx * 0.0075;
          cameraSpherical.targetPitch = Math.max(
            0.22,
            Math.min(1.48, cameraSpherical.targetPitch + dy * 0.0065)
          );
          renderer.domElement.style.cursor = 'grabbing';
        }
        return;
      }

      if (!interactiveRef.current) {
        ctxObj.hoveredPieceId = null;
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      const sq = getSquareFromEvent(e.clientX, e.clientY);
      if (sq !== null) {
        const p = gameStateRef.current.board[sq];
        if (p && p.color === gameStateRef.current.turn) {
          ctxObj.hoveredPieceId = p.id;
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      ctxObj.hoveredPieceId = null;
      renderer.domElement.style.cursor = sq !== null ? 'pointer' : 'grab';
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!pointerDown) return;
      pointerDown = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      renderer.domElement.style.cursor = 'grab';

      if (!dragged && interactiveRef.current) {
        const sq = getSquareFromEvent(e.clientX, e.clientY);
        if (sq !== null) {
          onSquareClickRef.current(sq);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraSpherical.targetDist = Math.max(
        8.2,
        Math.min(18.5, cameraSpherical.targetDist + e.deltaY * 0.009)
      );
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    const resizeObs = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    let rafId = 0;
    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);

      const lerp = 0.12;
      cameraSpherical.yaw += (cameraSpherical.targetYaw - cameraSpherical.yaw) * lerp;
      cameraSpherical.pitch += (cameraSpherical.targetPitch - cameraSpherical.pitch) * lerp;
      cameraSpherical.dist += (cameraSpherical.targetDist - cameraSpherical.dist) * lerp;

      const rHoriz = Math.cos(cameraSpherical.pitch) * cameraSpherical.dist;
      const camY = Math.sin(cameraSpherical.pitch) * cameraSpherical.dist;
      const camX = Math.sin(cameraSpherical.yaw) * rHoriz;
      const camZ = Math.cos(cameraSpherical.yaw) * rHoriz;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0, 0.24, 0);

      ctxObj.pieceMeshes.forEach((entry, id) => {
        const anim = ctxObj.animations.get(id);
        if (anim) {
          const t = Math.min(1, (now - anim.startTime) / anim.duration);
          const ease = 1 - Math.pow(1 - t, 3);
          const x = THREE.MathUtils.lerp(anim.startPos.x, anim.endPos.x, ease);
          const z = THREE.MathUtils.lerp(anim.startPos.z, anim.endPos.z, ease);
          const y = Math.sin(t * Math.PI) * anim.arcHeight;
          entry.group.position.set(x, y, z);
          if (t >= 1) {
            entry.group.position.set(anim.endPos.x, 0, anim.endPos.z);
            ctxObj.animations.delete(id);
          }
        } else {
          const isSelected = ctxObj.selectedSquare === entry.sq;
          const isHovered = ctxObj.hoveredPieceId === id;
          const targetY = isSelected
            ? 0.22 + Math.sin(now * 0.006) * 0.04
            : isHovered
              ? 0.09
              : 0;
          entry.group.position.y += (targetY - entry.group.position.y) * 0.2;
        }
      });

      const pulse = 0.94 + Math.sin(now * 0.0055) * 0.06;
      highlightsGroup.children.forEach((child) => {
        if (child.userData?.pulse) {
          child.scale.set(pulse, pulse, 1);
        }
      });

      for (let i = ctxObj.particles.length - 1; i >= 0; i--) {
        const pt = ctxObj.particles[i];
        const age = (now - pt.born) / pt.life;
        if (age >= 1) {
          particlesGroup.remove(pt.mesh);
          pt.mesh.geometry.dispose();
          (pt.mesh.material as THREE.Material).dispose();
          ctxObj.particles.splice(i, 1);
        } else {
          pt.mesh.position.addScaledVector(pt.vel, 0.016);
          pt.vel.y -= 0.045;
          const s = 1 - age;
          pt.mesh.scale.setScalar(Math.max(0.01, s));
          (pt.mesh.material as THREE.MeshBasicMaterial).opacity = s;
        }
      }

      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);
      renderer.domElement.removeEventListener('wheel', handleWheel);

      envTex.dispose();
      Object.values(bank.lathe).forEach((g) => g.dispose());
      bank.collarRing.dispose();
      bank.fineBead.dispose();
      bank.fluteRib.dispose();
      bank.knightHead.dispose();
      bank.maneCrest.dispose();
      bank.rookMerlon.dispose();
      bank.queenSpike.dispose();
      bank.kingCrownArch.dispose();
      bank.kingCrossV.dispose();
      bank.kingCrossH.dispose();
      bank.topOrb.dispose();
      sqGeo.dispose();
      rosetteGeo.dispose();
      rosetteRingGeo.dispose();
      rosetteGemGeo.dispose();
      Object.values(textures).forEach((t) => t.dispose());
      Object.values(pieceMaps).forEach((set) => {
        set.map.dispose();
        set.bumpMap.dispose();
        set.roughnessMap.dispose();
      });
      Object.values(materials).forEach((m) => m.dispose());
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // 2. Apply Renaissance Carved Theme Materials (Dorado Brillante vs Victoriano Clásico)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const { materials, textures, pieceMaps, lights, coordGroup } = ctx;
    if (theme === 'gold') {
      materials.lightSq.map = textures.marbleLight;
      materials.lightSq.bumpMap = textures.marbleLight;
      materials.lightSq.bumpScale = 0.012;
      materials.lightSq.roughness = 0.2;
      materials.lightSq.metalness = 0.1;

      materials.darkSq.map = textures.goldDark;
      materials.darkSq.bumpMap = textures.goldDark;
      materials.darkSq.bumpScale = 0.022;
      materials.darkSq.roughness = 0.22;
      materials.darkSq.metalness = 0.68;

      materials.frameMain.map = pieceMaps.victorianWalnut.map;
      materials.frameMain.bumpMap = pieceMaps.victorianWalnut.bumpMap;
      materials.frameMain.color.setHex(0xd4a472);
      materials.frameMain.roughness = 0.24;
      materials.frameMain.metalness = 0.36;

      materials.frameAccent.color.setHex(0xffda6e);
      materials.frameAccent.roughness = 0.16;
      materials.frameAccent.metalness = 0.92;

      materials.velvetTrim.color.setHex(0xc4861c);
      materials.velvetTrim.roughness = 0.26;
      materials.velvetTrim.metalness = 0.78;

      // White pieces: Hand-carved Renaissance 24k Gold with engraved acanthus & flutes
      materials.whitePiece.map = pieceMaps.gold24k.map;
      materials.whitePiece.bumpMap = pieceMaps.gold24k.bumpMap;
      materials.whitePiece.bumpScale = 0.06;
      materials.whitePiece.roughnessMap = pieceMaps.gold24k.roughnessMap;
      materials.whitePiece.color.setHex(0xffffff);
      materials.whitePiece.roughness = 0.22;
      materials.whitePiece.metalness = 0.86;
      materials.whitePiece.envMapIntensity = 1.65;

      // Black pieces: Burnished Renaissance Obsidian-Bronze with engraved relief
      materials.blackPiece.map = pieceMaps.obsidianBronze.map;
      materials.blackPiece.bumpMap = pieceMaps.obsidianBronze.bumpMap;
      materials.blackPiece.bumpScale = 0.06;
      materials.blackPiece.roughnessMap = pieceMaps.obsidianBronze.roughnessMap;
      materials.blackPiece.color.setHex(0xffffff);
      materials.blackPiece.roughness = 0.24;
      materials.blackPiece.metalness = 0.72;
      materials.blackPiece.envMapIntensity = 1.45;

      materials.goldAccent.color.setHex(0xffe58c);
      materials.goldAccent.roughness = 0.14;
      materials.goldAccent.metalness = 0.94;
      materials.goldAccent.envMapIntensity = 1.75;

      lights.key.intensity = 2.45;
      lights.fill.color.setHex(0xffd97d);
      lights.fill.intensity = 20;
    } else {
      // Classic Victorian Renaissance: Carved Royal Ivory & Aged Florentine Walnut + Antique Brass
      materials.lightSq.map = textures.mapleLight;
      materials.lightSq.bumpMap = textures.mapleLight;
      materials.lightSq.bumpScale = 0.015;
      materials.lightSq.roughness = 0.3;
      materials.lightSq.metalness = 0.05;

      materials.darkSq.map = textures.mahoganyDark;
      materials.darkSq.bumpMap = textures.mahoganyDark;
      materials.darkSq.bumpScale = 0.02;
      materials.darkSq.roughness = 0.28;
      materials.darkSq.metalness = 0.09;

      materials.frameMain.map = pieceMaps.victorianWalnut.map;
      materials.frameMain.bumpMap = pieceMaps.victorianWalnut.bumpMap;
      materials.frameMain.color.setHex(0xffffff);
      materials.frameMain.roughness = 0.3;
      materials.frameMain.metalness = 0.14;

      materials.frameAccent.color.setHex(0xd4a24a);
      materials.frameAccent.roughness = 0.24;
      materials.frameAccent.metalness = 0.82;

      materials.velvetTrim.color.setHex(0x6e1423);
      materials.velvetTrim.roughness = 0.82;
      materials.velvetTrim.metalness = 0.05;

      // White pieces: Carved Antique Renaissance Ivory with warm crevice patina
      materials.whitePiece.map = pieceMaps.antiqueIvory.map;
      materials.whitePiece.bumpMap = pieceMaps.antiqueIvory.bumpMap;
      materials.whitePiece.bumpScale = 0.06;
      materials.whitePiece.roughnessMap = pieceMaps.antiqueIvory.roughnessMap;
      materials.whitePiece.color.setHex(0xffffff);
      materials.whitePiece.roughness = 0.32;
      materials.whitePiece.metalness = 0.14;
      materials.whitePiece.envMapIntensity = 1.1;

      // Black pieces: Deep Carved Victorian Walnut & Rosewood with hand-rubbed lacquer sheen
      materials.blackPiece.map = pieceMaps.victorianWalnut.map;
      materials.blackPiece.bumpMap = pieceMaps.victorianWalnut.bumpMap;
      materials.blackPiece.bumpScale = 0.065;
      materials.blackPiece.roughnessMap = pieceMaps.victorianWalnut.roughnessMap;
      materials.blackPiece.color.setHex(0xffffff);
      materials.blackPiece.roughness = 0.3;
      materials.blackPiece.metalness = 0.22;
      materials.blackPiece.envMapIntensity = 1.15;

      materials.goldAccent.color.setHex(0xdcb056);
      materials.goldAccent.roughness = 0.22;
      materials.goldAccent.metalness = 0.85;
      materials.goldAccent.envMapIntensity = 1.4;

      lights.key.intensity = 2.2;
      lights.fill.color.setHex(0xffc978);
      lights.fill.intensity = 17;
    }

    Object.values(materials).forEach((m) => {
      m.needsUpdate = true;
    });

    while (coordGroup.children.length > 0) {
      const ch = coordGroup.children.pop() as THREE.Mesh;
      ch.geometry.dispose();
      const mat = ch.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    const labelGeo = new THREE.PlaneGeometry(0.44, 0.44);
    const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    for (let i = 0; i < 8; i++) {
      const fTex = createCoordinateTexture(files[i], theme);
      const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: true, depthWrite: false });
      const fSouth = new THREE.Mesh(labelGeo.clone(), fMat);
      fSouth.rotation.x = -Math.PI / 2;
      fSouth.position.set((i - 3.5) * SQ_SIZE, -0.036, 4.38);
      coordGroup.add(fSouth);

      const fNorth = new THREE.Mesh(labelGeo.clone(), fMat.clone());
      fNorth.rotation.x = -Math.PI / 2;
      fNorth.rotation.z = Math.PI;
      fNorth.position.set((i - 3.5) * SQ_SIZE, -0.036, -4.38);
      coordGroup.add(fNorth);

      const rTex = createCoordinateTexture(String(8 - i), theme);
      const rMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, depthWrite: false });
      const rWest = new THREE.Mesh(labelGeo.clone(), rMat);
      rWest.rotation.x = -Math.PI / 2;
      rWest.position.set(-4.38, -0.036, (i - 3.5) * SQ_SIZE);
      coordGroup.add(rWest);

      const rEast = new THREE.Mesh(labelGeo.clone(), rMat.clone());
      rEast.rotation.x = -Math.PI / 2;
      rEast.rotation.z = Math.PI;
      rEast.position.set(4.38, -0.036, (i - 3.5) * SQ_SIZE);
      coordGroup.add(rEast);
    }
    labelGeo.dispose();
  }, [theme]);

  // 3. Apply camera preset & board flip smoothly
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;
    const baseYaw = flipped ? Math.PI : 0;
    ctx.cameraSpherical.targetYaw = baseYaw;
    if (cameraPreset === 'clasica') {
      ctx.cameraSpherical.targetPitch = 0.72;
      ctx.cameraSpherical.targetDist = 12.6;
    } else if (cameraPreset === 'baja') {
      ctx.cameraSpherical.targetPitch = 0.44;
      ctx.cameraSpherical.targetDist = 11.2;
    } else {
      ctx.cameraSpherical.targetPitch = 1.44;
      ctx.cameraSpherical.targetDist = 13.0;
    }
  }, [cameraPreset, flipped]);

  // 4. Sync 3D chess pieces with game state
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const { bank, piecesGroup, pieceMeshes, animations, particlesGroup, particles, materials } = ctx;
    const activeIds = new Set<string>();
    const now = performance.now();

    for (let sq = 0; sq < 64; sq++) {
      const p = gameState.board[sq];
      if (!p) continue;
      activeIds.add(p.id);
      const [wx, wz] = sqToWorld(sq);
      const existing = pieceMeshes.get(p.id);

      if (existing && existing.type === p.type && existing.color === p.color) {
        if (existing.sq !== sq) {
          const startPos = existing.group.position.clone();
          const endPos = new THREE.Vector3(wx, 0, wz);
          animations.set(p.id, {
            pieceId: p.id,
            startPos,
            endPos,
            startTime: now,
            duration: p.type === 'n' ? 320 : 250,
            arcHeight: p.type === 'n' ? 1.15 : 0.28,
          });
          existing.sq = sq;
        }
      } else {
        if (existing) {
          piecesGroup.remove(existing.group);
          pieceMeshes.delete(p.id);
        }
        const bodyMat = p.color === 'w' ? materials.whitePiece : materials.blackPiece;
        const meshGroup = buildPieceMesh(p, bank, bodyMat, materials.goldAccent);
        meshGroup.position.set(wx, 0, wz);
        piecesGroup.add(meshGroup);
        pieceMeshes.set(p.id, { group: meshGroup, sq, type: p.type, color: p.color });
      }
    }

    pieceMeshes.forEach((entry, id) => {
      if (!activeIds.has(id)) {
        const pos = entry.group.position.clone();
        piecesGroup.remove(entry.group);
        pieceMeshes.delete(id);
        animations.delete(id);

        if (gameState.lastMove?.captured) {
          const sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
          for (let i = 0; i < 14; i++) {
            const mat = new THREE.MeshBasicMaterial({
              color: i % 2 === 0 ? 0xffe073 : 0xffaa33,
              transparent: true,
              opacity: 1,
            });
            const m = new THREE.Mesh(sparkGeo.clone(), mat);
            m.position.set(pos.x, 0.45, pos.z);
            const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
            const speed = 1.4 + Math.random() * 1.4;
            particlesGroup.add(m);
            particles.push({
              mesh: m,
              vel: new THREE.Vector3(
                Math.cos(ang) * speed,
                2.2 + Math.random() * 1.4,
                Math.sin(ang) * speed
              ),
              born: now,
              life: 540 + Math.random() * 180,
            });
          }
          sparkGeo.dispose();
        }
      }
    });
  }, [gameState]);

  // 5. Render luminous 3D square highlights
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    ctx.selectedSquare = selectedSquare;
    const { highlightsGroup, textures } = ctx;

    while (highlightsGroup.children.length > 0) {
      const ch = highlightsGroup.children.pop() as THREE.Mesh;
      ch.geometry.dispose();
      (ch.material as THREE.Material).dispose();
    }

    const addSquareOverlay = (
      sq: number,
      options: {
        tex?: THREE.CanvasTexture;
        color?: number;
        opacity: number;
        size?: number;
        y?: number;
        pulse?: boolean;
      }
    ) => {
      const [wx, wz] = sqToWorld(sq);
      const sz = options.size ?? 0.94;
      const geo = new THREE.PlaneGeometry(sz, sz);
      const mat = new THREE.MeshBasicMaterial({
        map: options.tex ?? null,
        color: options.color ?? 0xffffff,
        transparent: true,
        opacity: options.opacity,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(geo, mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(wx, options.y ?? 0.012, wz);
      plane.userData = { pulse: Boolean(options.pulse) };
      highlightsGroup.add(plane);
    };

    if (gameState.lastMove) {
      addSquareOverlay(gameState.lastMove.from, { color: 0xf4c44e, opacity: 0.24, size: 0.96, y: 0.008 });
      addSquareOverlay(gameState.lastMove.to, { color: 0xf4c44e, opacity: 0.34, size: 0.96, y: 0.009 });
    }

    if (hintMove) {
      addSquareOverlay(hintMove.from, { tex: textures.ringHint, opacity: 0.95, size: 0.96, y: 0.014, pulse: true });
      addSquareOverlay(hintMove.to, { tex: textures.ringHint, opacity: 1.0, size: 1.0, y: 0.015, pulse: true });
    }

    if (voicePreviewMove) {
      addSquareOverlay(voicePreviewMove.from, {
        tex: textures.ringGold,
        opacity: 0.96,
        size: 0.98,
        y: 0.016,
        pulse: true,
      });
      addSquareOverlay(voicePreviewMove.to, {
        tex: voicePreviewMove.captured ? textures.ringCapture : textures.ringHint,
        opacity: 1.0,
        size: 1.04,
        y: 0.018,
        pulse: true,
      });
    }

    if (voiceHighlightSquares && voiceHighlightSquares.length > 0) {
      for (const vsq of voiceHighlightSquares) {
        if (vsq === selectedSquare) continue;
        addSquareOverlay(vsq, {
          tex: textures.ringHint,
          opacity: 0.9,
          size: 0.96,
          y: 0.015,
          pulse: true,
        });
      }
    }

    if (selectedSquare !== null) {
      addSquareOverlay(selectedSquare, { tex: textures.ringGold, opacity: 1.0, size: 0.98, y: 0.016, pulse: true });
    }

    const seenTargets = new Set<number>();
    for (const m of legalMovesForSelected) {
      if (seenTargets.has(m.to)) continue;
      seenTargets.add(m.to);
      if (m.captured) {
        addSquareOverlay(m.to, { tex: textures.ringCapture, opacity: 0.98, size: 1.0, y: 0.017, pulse: true });
      } else {
        const [wx, wz] = sqToWorld(m.to);
        const discGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.035, 22);
        const discMat = new THREE.MeshBasicMaterial({
          color: 0xffe074,
          transparent: true,
          opacity: 0.88,
        });
        const disc = new THREE.Mesh(discGeo, discMat);
        disc.position.set(wx, 0.025, wz);
        highlightsGroup.add(disc);
      }
    }

    if (gameState.inCheck) {
      const kingSq = findKingSquare(gameState.board, gameState.turn);
      if (kingSq >= 0) {
        addSquareOverlay(kingSq, { tex: textures.ringCheck, opacity: 1.0, size: 1.06, y: 0.018, pulse: true });
      }
    }
  }, [gameState, selectedSquare, legalMovesForSelected, hintMove, voiceHighlightSquares, voicePreviewMove]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[260px] select-none touch-none overflow-hidden bg-transparent"
      aria-label="Tablero de ajedrez tridimensional renacentista interactivo"
    />
  );
};
