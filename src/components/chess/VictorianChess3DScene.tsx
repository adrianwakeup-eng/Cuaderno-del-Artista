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
  theme: ChessVisualTheme;
  cameraPreset: ChessCameraPreset;
  flipped: boolean;
  interactive: boolean;
  onSquareClick: (sq: number) => void;
}

const SQ_SIZE = 1.0;
const BOARD_HALF = 4 * SQ_SIZE;

function sqToWorld(sq: number): [number, number] {
  const [row, col] = sqToRc(sq);
  const x = (col - 3.5) * SQ_SIZE;
  const z = (row - 3.5) * SQ_SIZE;
  return [x, z];
}

// ============================================================================
// PROCEDURAL LUXURY TEXTURES (100% OFFLINE — MARBLE, BRUSHED GOLD & MAHOGANY)
// ============================================================================

function createMarbleOrWoodTexture(kind: 'marbleLight' | 'goldDark' | 'mapleLight' | 'mahoganyDark'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'marbleLight') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#fdf8ec');
    grad.addColorStop(0.5, '#f4ead3');
    grad.addColorStop(1, '#faf2df');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Delicate golden-champagne marble veining
    ctx.strokeStyle = 'rgba(196, 152, 68, 0.22)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      let x = (i * 37) % size;
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 0; step < 8; step++) {
        x += Math.sin(step * 1.1 + i) * 26 + 10;
        y += size / 8;
        ctx.lineTo(x, y);
      }
      ctx.lineWidth = i % 3 === 0 ? 2.1 : 1.0;
      ctx.stroke();
    }
  } else if (kind === 'goldDark') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#c9932c');
    grad.addColorStop(0.45, '#a8741c');
    grad.addColorStop(0.75, '#d5a33c');
    grad.addColorStop(1, '#8c5d12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine brushed satin metallic striations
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
      ctx.bezierCurveTo(size * 0.33, y + Math.sin(y * 0.09) * 4, size * 0.66, y - Math.cos(y * 0.07) * 4, size, y);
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
      ctx.strokeStyle =
        y % 6 === 0 ? 'rgba(26, 9, 3, 0.24)' : 'rgba(138, 70, 32, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + Math.sin(y * 0.08) * 5, size * 0.7, y - Math.sin(y * 0.06) * 5, size, y);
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
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme === 'gold' ? '#fff3c4' : '#f2d399';
  ctx.shadowColor = 'rgba(25, 10, 2, 0.75)';
  ctx.shadowBlur = 4;
  ctx.fillText(label, 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
// SCULPTED 3D STAUNTON CHESS PIECES (VICTORIAN & 24K GOLD CRAFTSMANSHIP)
// ============================================================================

function latheFromProfile(points: [number, number][], segments = 32): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

function createKnightHeadGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.17, 0.0);
  shape.quadraticCurveTo(-0.22, 0.18, -0.17, 0.42);
  shape.quadraticCurveTo(-0.14, 0.62, -0.04, 0.74);
  // Ears
  shape.lineTo(-0.08, 0.85);
  shape.lineTo(0.02, 0.78);
  shape.lineTo(0.08, 0.85);
  shape.lineTo(0.11, 0.72);
  // Forehead & muzzle
  shape.quadraticCurveTo(0.24, 0.62, 0.28, 0.48);
  shape.quadraticCurveTo(0.28, 0.39, 0.19, 0.37);
  shape.lineTo(0.12, 0.41);
  // Jaw & arched chest
  shape.quadraticCurveTo(0.08, 0.34, 0.14, 0.24);
  shape.quadraticCurveTo(0.21, 0.12, 0.17, 0.0);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.036,
    bevelSegments: 4,
    curveSegments: 16,
  });
  extrude.center();
  // Rotate so horse looks forward along -Z (facing opponent for white; rotated PI for black)
  extrude.rotateY(Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

interface PieceGeometryBank {
  lathe: Record<PieceType, THREE.BufferGeometry>;
  collarRing: THREE.BufferGeometry;
  knightHead: THREE.BufferGeometry;
  rookMerlon: THREE.BufferGeometry;
  queenSpike: THREE.BufferGeometry;
  kingCrossV: THREE.BufferGeometry;
  kingCrossH: THREE.BufferGeometry;
  topOrb: THREE.BufferGeometry;
}

function createPieceGeometryBank(): PieceGeometryBank {
  const pawn = latheFromProfile([
    [0.01, 0.0],
    [0.31, 0.0],
    [0.32, 0.05],
    [0.27, 0.11],
    [0.24, 0.16],
    [0.16, 0.25],
    [0.11, 0.48],
    [0.18, 0.54],
    [0.11, 0.6],
    [0.17, 0.72],
    [0.16, 0.84],
    [0.09, 0.91],
    [0.01, 0.94],
  ]);

  const rook = latheFromProfile([
    [0.01, 0.0],
    [0.35, 0.0],
    [0.36, 0.06],
    [0.3, 0.13],
    [0.26, 0.2],
    [0.2, 0.3],
    [0.17, 0.68],
    [0.24, 0.75],
    [0.26, 0.88],
    [0.26, 0.98],
    [0.18, 0.98],
    [0.18, 0.9],
    [0.01, 0.9],
  ]);

  const knightBase = latheFromProfile([
    [0.01, 0.0],
    [0.35, 0.0],
    [0.36, 0.06],
    [0.3, 0.14],
    [0.25, 0.22],
    [0.22, 0.34],
    [0.24, 0.39],
    [0.19, 0.43],
    [0.01, 0.43],
  ]);

  const bishop = latheFromProfile([
    [0.01, 0.0],
    [0.35, 0.0],
    [0.36, 0.06],
    [0.29, 0.14],
    [0.25, 0.22],
    [0.16, 0.35],
    [0.12, 0.74],
    [0.22, 0.8],
    [0.14, 0.86],
    [0.22, 1.02],
    [0.18, 1.18],
    [0.09, 1.29],
    [0.01, 1.33],
  ]);

  const queen = latheFromProfile([
    [0.01, 0.0],
    [0.38, 0.0],
    [0.39, 0.07],
    [0.32, 0.15],
    [0.28, 0.24],
    [0.18, 0.38],
    [0.14, 0.88],
    [0.25, 0.95],
    [0.17, 1.03],
    [0.27, 1.24],
    [0.23, 1.32],
    [0.14, 1.35],
    [0.01, 1.37],
  ]);

  const king = latheFromProfile([
    [0.01, 0.0],
    [0.4, 0.0],
    [0.41, 0.07],
    [0.34, 0.16],
    [0.29, 0.25],
    [0.19, 0.4],
    [0.15, 0.96],
    [0.27, 1.04],
    [0.18, 1.13],
    [0.27, 1.38],
    [0.22, 1.46],
    [0.11, 1.5],
    [0.01, 1.52],
  ]);

  return {
    lathe: { p: pawn, r: rook, n: knightBase, b: bishop, q: queen, k: king },
    collarRing: new THREE.TorusGeometry(0.28, 0.028, 12, 32),
    knightHead: createKnightHeadGeometry(),
    rookMerlon: new THREE.BoxGeometry(0.11, 0.13, 0.09),
    queenSpike: new THREE.ConeGeometry(0.045, 0.16, 10),
    kingCrossV: new THREE.BoxGeometry(0.065, 0.28, 0.065),
    kingCrossH: new THREE.BoxGeometry(0.2, 0.065, 0.065),
    topOrb: new THREE.SphereGeometry(0.072, 18, 18),
  };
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

  // Gilded Victorian collar ring around pedestal base
  const collar = new THREE.Mesh(bank.collarRing, accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.13;
  const collarScale =
    piece.type === 'k' ? 1.12 : piece.type === 'q' ? 1.06 : piece.type === 'p' ? 0.86 : 0.98;
  collar.scale.set(collarScale, collarScale, 1);
  group.add(collar);

  if (piece.type === 'r') {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const merlon = new THREE.Mesh(bank.rookMerlon, bodyMat);
      merlon.position.set(Math.cos(ang) * 0.21, 1.03, Math.sin(ang) * 0.21);
      merlon.rotation.y = -ang;
      merlon.castShadow = true;
      group.add(merlon);
    }
  } else if (piece.type === 'n') {
    const head = new THREE.Mesh(bank.knightHead, bodyMat);
    head.position.set(0, 0.78, 0.02);
    head.castShadow = true;
    head.receiveShadow = true;
    group.add(head);
    // Face toward opponent
    group.rotation.y = piece.color === 'w' ? 0 : Math.PI;
  } else if (piece.type === 'b') {
    const finial = new THREE.Mesh(bank.topOrb, accentMat);
    finial.scale.setScalar(0.85);
    finial.position.y = 1.37;
    finial.castShadow = true;
    group.add(finial);
  } else if (piece.type === 'q') {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const spike = new THREE.Mesh(bank.queenSpike, accentMat);
      spike.position.set(Math.cos(ang) * 0.21, 1.36, Math.sin(ang) * 0.21);
      spike.rotation.z = -Math.cos(ang) * 0.25;
      spike.rotation.x = Math.sin(ang) * 0.25;
      spike.castShadow = true;
      group.add(spike);
    }
    const crownOrb = new THREE.Mesh(bank.topOrb, accentMat);
    crownOrb.position.y = 1.44;
    crownOrb.castShadow = true;
    group.add(crownOrb);
  } else if (piece.type === 'k') {
    const crossV = new THREE.Mesh(bank.kingCrossV, accentMat);
    crossV.position.y = 1.65;
    crossV.castShadow = true;
    const crossH = new THREE.Mesh(bank.kingCrossH, accentMat);
    crossH.position.y = 1.68;
    crossH.castShadow = true;
    group.add(crossV, crossH);
  }

  return group;
}

// ============================================================================
// REACT THREE.JS INTERACTIVE COMPONENT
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

  // Imperative scene refs for reactive updates without rebuilding WebGL context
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

  // 1. Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      39,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting rig (warm luxury gilded chandelier + crisp specular rim)
    const ambient = new THREE.AmbientLight(0xfff1d6, 0.65);
    const hemi = new THREE.HemisphereLight(0xfff7e6, 0x3b2110, 0.85);
    const key = new THREE.DirectionalLight(0xfff5dc, 2.25);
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

    const fill = new THREE.PointLight(0xffd27a, 16, 26, 1.5);
    fill.position.set(-7, 6.5, -5.5);

    const rim = new THREE.PointLight(0xffe6a8, 12, 24, 1.5);
    rim.position.set(6.5, 5.5, -6.5);

    scene.add(ambient, hemi, key, fill, rim);

    // Textures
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

    const materials = {
      lightSq: new THREE.MeshStandardMaterial({
        map: textures.marbleLight,
        roughness: 0.24,
        metalness: 0.08,
      }),
      darkSq: new THREE.MeshStandardMaterial({
        map: textures.goldDark,
        roughness: 0.26,
        metalness: 0.58,
      }),
      frameMain: new THREE.MeshStandardMaterial({
        color: 0x4c2411,
        roughness: 0.3,
        metalness: 0.25,
      }),
      frameAccent: new THREE.MeshStandardMaterial({
        color: 0xf0be4d,
        roughness: 0.2,
        metalness: 0.85,
      }),
      velvetTrim: new THREE.MeshStandardMaterial({
        color: 0x6b1724,
        roughness: 0.82,
        metalness: 0.05,
      }),
      whitePiece: new THREE.MeshStandardMaterial({
        color: 0xf4ca5f,
        roughness: 0.2,
        metalness: 0.76,
      }),
      blackPiece: new THREE.MeshStandardMaterial({
        color: 0x261a14,
        roughness: 0.24,
        metalness: 0.62,
      }),
      goldAccent: new THREE.MeshStandardMaterial({
        color: 0xffd56b,
        roughness: 0.18,
        metalness: 0.88,
      }),
    };

    // Board base + ornate Victorian stepped frame
    const frameGroup = new THREE.Group();
    const outerPlinth = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.48, 9.5), materials.frameMain);
    outerPlinth.position.y = -0.34;
    outerPlinth.receiveShadow = true;
    outerPlinth.castShadow = true;
    frameGroup.add(outerPlinth);

    const steppedBase = new THREE.Mesh(new THREE.BoxGeometry(9.88, 0.2, 9.88), materials.frameAccent);
    steppedBase.position.y = -0.56;
    steppedBase.receiveShadow = true;
    frameGroup.add(steppedBase);

    // Gilded inner bevel rails around the 8x8 playing grid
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

    // Victorian burgundy velvet/gold outer border molding
    const outerRailLong = new THREE.BoxGeometry(9.58, 0.08, 0.14);
    const outerRailShort = new THREE.BoxGeometry(0.14, 0.08, 9.58);
    const oN = new THREE.Mesh(outerRailLong, materials.velvetTrim);
    oN.position.set(0, -0.08, -4.72);
    const oS = new THREE.Mesh(outerRailLong, materials.velvetTrim);
    oS.position.set(0, -0.08, 4.72);
    const oW = new THREE.Mesh(outerRailShort, materials.velvetTrim);
    oW.position.set(-4.72, -0.08, 0);
    const oE = new THREE.Mesh(outerRailShort, materials.velvetTrim);
    oE.position.set(4.72, -0.08, 0);
    frameGroup.add(oN, oS, oW, oE);

    // 4 Carved Gilded Corner Rosettes
    const rosetteGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.1, 16);
    const rosetteGemGeo = new THREE.SphereGeometry(0.11, 14, 14);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ros = new THREE.Mesh(rosetteGeo, materials.frameAccent);
        ros.position.set(sx * 4.42, -0.05, sz * 4.42);
        const gem = new THREE.Mesh(rosetteGemGeo, materials.goldAccent);
        gem.position.set(sx * 4.42, 0.02, sz * 4.42);
        frameGroup.add(ros, gem);
      }
    }
    scene.add(frameGroup);

    // 64 Interactive Board Squares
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
      dist: 12.8,
      targetYaw: 0,
      targetPitch: 0.72,
      targetDist: 12.8,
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
      lights: { ambient, hemi, key, fill, rim },
      cameraSpherical,
      hoveredPieceId: null as string | null,
      selectedSquare: null as number | null,
    };
    sceneCtxRef.current = ctxObj;

    // Pointer interaction: click to select/move, drag to orbit 3D camera, wheel to zoom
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

      // Check pieces first so tall pieces are super easy to click in 3D!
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

      // Hover feedback on friendly movable pieces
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

    // Responsive ResizeObserver so board stays razor-sharp when resized to any dimension
    const resizeObs = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    // Smooth 60fps render loop
    let rafId = 0;
    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);

      // Smooth damped camera orbit
      const lerp = 0.12;
      cameraSpherical.yaw += (cameraSpherical.targetYaw - cameraSpherical.yaw) * lerp;
      cameraSpherical.pitch += (cameraSpherical.targetPitch - cameraSpherical.pitch) * lerp;
      cameraSpherical.dist += (cameraSpherical.targetDist - cameraSpherical.dist) * lerp;

      const rHoriz = Math.cos(cameraSpherical.pitch) * cameraSpherical.dist;
      const camY = Math.sin(cameraSpherical.pitch) * cameraSpherical.dist;
      const camX = Math.sin(cameraSpherical.yaw) * rHoriz;
      const camZ = Math.cos(cameraSpherical.yaw) * rHoriz;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0, 0.22, 0);

      // Piece glide & selection levitation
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

      // Gentle pulse on highlight rings
      const pulse = 0.94 + Math.sin(now * 0.0055) * 0.06;
      highlightsGroup.children.forEach((child) => {
        if (child.userData?.pulse) {
          child.scale.set(pulse, pulse, 1);
        }
      });

      // Golden capture sparkles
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

      Object.values(bank.lathe).forEach((g) => g.dispose());
      bank.collarRing.dispose();
      bank.knightHead.dispose();
      bank.rookMerlon.dispose();
      bank.queenSpike.dispose();
      bank.kingCrossV.dispose();
      bank.kingCrossH.dispose();
      bank.topOrb.dispose();
      sqGeo.dispose();
      rosetteGeo.dispose();
      rosetteGemGeo.dispose();
      Object.values(textures).forEach((t) => t.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      renderer.dispose();
      sceneCtxRef.current = null;
    };
  }, []);

  // 2. Apply theme materials & coordinate engravings dynamically
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const { materials, textures, lights, coordGroup } = ctx;
    if (theme === 'gold') {
      materials.lightSq.map = textures.marbleLight;
      materials.lightSq.color.setHex(0xffffff);
      materials.lightSq.roughness = 0.22;
      materials.lightSq.metalness = 0.1;

      materials.darkSq.map = textures.goldDark;
      materials.darkSq.color.setHex(0xffffff);
      materials.darkSq.roughness = 0.24;
      materials.darkSq.metalness = 0.62;

      materials.frameMain.color.setHex(0x522a0f);
      materials.frameMain.roughness = 0.26;
      materials.frameMain.metalness = 0.34;

      materials.frameAccent.color.setHex(0xf6c954);
      materials.frameAccent.roughness = 0.16;
      materials.frameAccent.metalness = 0.9;

      materials.velvetTrim.color.setHex(0xb87b16);
      materials.velvetTrim.roughness = 0.32;
      materials.velvetTrim.metalness = 0.72;

      materials.whitePiece.color.setHex(0xf7ce63);
      materials.whitePiece.roughness = 0.18;
      materials.whitePiece.metalness = 0.82;

      materials.blackPiece.color.setHex(0x231915);
      materials.blackPiece.roughness = 0.22;
      materials.blackPiece.metalness = 0.68;

      materials.goldAccent.color.setHex(0xffe184);
      materials.goldAccent.roughness = 0.15;
      materials.goldAccent.metalness = 0.92;

      lights.key.intensity = 2.45;
      lights.fill.color.setHex(0xffd97d);
      lights.fill.intensity = 18;
    } else {
      // Classic Victorian Mahogany, Royal Ivory & Antique Brass
      materials.lightSq.map = textures.mapleLight;
      materials.lightSq.color.setHex(0xffffff);
      materials.lightSq.roughness = 0.32;
      materials.lightSq.metalness = 0.04;

      materials.darkSq.map = textures.mahoganyDark;
      materials.darkSq.color.setHex(0xffffff);
      materials.darkSq.roughness = 0.3;
      materials.darkSq.metalness = 0.08;

      materials.frameMain.color.setHex(0x3a180a);
      materials.frameMain.roughness = 0.32;
      materials.frameMain.metalness = 0.14;

      materials.frameAccent.color.setHex(0xc89843);
      materials.frameAccent.roughness = 0.28;
      materials.frameAccent.metalness = 0.76;

      materials.velvetTrim.color.setHex(0x6e1423);
      materials.velvetTrim.roughness = 0.84;
      materials.velvetTrim.metalness = 0.04;

      materials.whitePiece.color.setHex(0xf3e5c8);
      materials.whitePiece.roughness = 0.26;
      materials.whitePiece.metalness = 0.1;

      materials.blackPiece.color.setHex(0x30160b);
      materials.blackPiece.roughness = 0.24;
      materials.blackPiece.metalness = 0.18;

      materials.goldAccent.color.setHex(0xd4a44a);
      materials.goldAccent.roughness = 0.26;
      materials.goldAccent.metalness = 0.8;

      lights.key.intensity = 2.1;
      lights.fill.color.setHex(0xffc978);
      lights.fill.intensity = 15;
    }

    Object.values(materials).forEach((m) => {
      m.needsUpdate = true;
    });

    // Rebuild engraved A-H / 1-8 coordinate decals on the wooden bezel
    while (coordGroup.children.length > 0) {
      const ch = coordGroup.children.pop() as THREE.Mesh;
      ch.geometry.dispose();
      const mat = ch.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    const labelGeo = new THREE.PlaneGeometry(0.36, 0.36);
    const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    for (let i = 0; i < 8; i++) {
      const fTex = createCoordinateTexture(files[i], theme);
      const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: true, depthWrite: false });
      const fSouth = new THREE.Mesh(labelGeo.clone(), fMat);
      fSouth.rotation.x = -Math.PI / 2;
      fSouth.position.set((i - 3.5) * SQ_SIZE, -0.04, 4.38);
      coordGroup.add(fSouth);

      const rTex = createCoordinateTexture(String(8 - i), theme);
      const rMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, depthWrite: false });
      const rWest = new THREE.Mesh(labelGeo.clone(), rMat);
      rWest.rotation.x = -Math.PI / 2;
      rWest.position.set(-4.38, -0.04, (i - 3.5) * SQ_SIZE);
      coordGroup.add(rWest);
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
      ctx.cameraSpherical.targetDist = 11.4;
    } else {
      ctx.cameraSpherical.targetPitch = 1.44;
      ctx.cameraSpherical.targetDist = 13.0;
    }
  }, [cameraPreset, flipped]);

  // 4. Sync 3D chess pieces with game state (smooth gliding + capture gold sparkles!)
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

    // Remove captured pieces & spawn celebratory golden sparkle burst
    pieceMeshes.forEach((entry, id) => {
      if (!activeIds.has(id)) {
        const pos = entry.group.position.clone();
        piecesGroup.remove(entry.group);
        pieceMeshes.delete(id);
        animations.delete(id);

        if (gameState.lastMove?.captured) {
          const sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
          for (let i = 0; i < 12; i++) {
            const mat = new THREE.MeshBasicMaterial({
              color: i % 2 === 0 ? 0xffe073 : 0xffaa33,
              transparent: true,
              opacity: 1,
            });
            const m = new THREE.Mesh(sparkGeo.clone(), mat);
            m.position.set(pos.x, 0.45, pos.z);
            const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
            const speed = 1.4 + Math.random() * 1.4;
            particlesGroup.add(m);
            particles.push({
              mesh: m,
              vel: new THREE.Vector3(Math.cos(ang) * speed, 2.2 + Math.random() * 1.4, Math.sin(ang) * speed),
              born: now,
              life: 520 + Math.random() * 180,
            });
          }
          sparkGeo.dispose();
        }
      }
    });
  }, [gameState]);

  // 5. Render luminous 3D square highlights (selected, legal moves, captures, last move, hint, check!)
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

    // Last move subtle golden highlight
    if (gameState.lastMove) {
      addSquareOverlay(gameState.lastMove.from, { color: 0xf4c44e, opacity: 0.24, size: 0.96, y: 0.008 });
      addSquareOverlay(gameState.lastMove.to, { color: 0xf4c44e, opacity: 0.34, size: 0.96, y: 0.009 });
    }

    // Hint move glowing emerald-gold rings
    if (hintMove) {
      addSquareOverlay(hintMove.from, { tex: textures.ringHint, opacity: 0.95, size: 0.96, y: 0.014, pulse: true });
      addSquareOverlay(hintMove.to, { tex: textures.ringHint, opacity: 1.0, size: 1.0, y: 0.015, pulse: true });
    }

    // Selected square luminous gold ring
    if (selectedSquare !== null) {
      addSquareOverlay(selectedSquare, { tex: textures.ringGold, opacity: 1.0, size: 0.98, y: 0.016, pulse: true });
    }

    // Legal destination markers (deduplicated for promotion squares)
    const seenTargets = new Set<number>();
    for (const m of legalMovesForSelected) {
      if (seenTargets.has(m.to)) continue;
      seenTargets.add(m.to);
      if (m.captured) {
        addSquareOverlay(m.to, { tex: textures.ringCapture, opacity: 0.98, size: 1.0, y: 0.017, pulse: true });
      } else {
        // Soft floating golden jewel disc on empty legal square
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

    // King in check radiant crimson halo
    if (gameState.inCheck) {
      const kingSq = findKingSquare(gameState.board, gameState.turn);
      if (kingSq >= 0) {
        addSquareOverlay(kingSq, { tex: textures.ringCheck, opacity: 1.0, size: 1.06, y: 0.018, pulse: true });
      }
    }
  }, [gameState, selectedSquare, legalMovesForSelected, hintMove]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[260px] select-none touch-none overflow-hidden"
      aria-label="Tablero de ajedrez tridimensional interactivo"
    />
  );
};
