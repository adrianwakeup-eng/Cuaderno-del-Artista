import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { WardrobeSeasonId } from '../types/crochet';
import { audioEngine } from '../utils/audioEngine';
import { WARDROBE_SEASONS, type WardrobeSeasonMeta } from '../utils/wardrobeSeasons';

export const WARDROBE_SPRITE_SRC = '/vestidor/victorian-wardrobe.webp';
const LEFT_DOOR_FRAME_SRC = '/vestidor/victorian-door-left-frame.webp';
const RIGHT_DOOR_FRAME_SRC = '/vestidor/victorian-door-right-frame.webp';

// Exact geometry measured from the classic Victorian wardrobe sprite (1488 x 1004, pure transparent RGBA)
const STAGE_W = 686;
const STAGE_H = 1004;

// Exact closed door cavity on closed wardrobe (width = 467px, height = 684px)
const LEFT_HINGE_X = 116;
const CENTER_SEAM_X = 346;
const RIGHT_HINGE_X = 583;
const DOOR_TOP_Y = 152;
const DOOR_BOTTOM_Y = 836;
const DOOR_H = DOOR_BOTTOM_Y - DOOR_TOP_Y; // 684px
const CAVITY_W = RIGHT_HINGE_X - LEFT_HINGE_X; // 467px
const LEFT_DOOR_W = CENTER_SEAM_X - LEFT_HINGE_X; // 230px
const RIGHT_DOOR_W = RIGHT_HINGE_X - CENTER_SEAM_X; // 237px

// Exact matching open wardrobe interior cavity (865..1332 = 467px wide, 152..836 = 684px tall)
const OPEN_CAVITY_X = 865;
const OPEN_CAVITY_Y = 152;

// Exact painted inner-door panels from the open wardrobe (used for realistic 3D door back-faces)
const OPEN_LEFT_INNER_DOOR = { x: 736, y: 136, w: 112, h: 720 };
const OPEN_RIGHT_INNER_DOOR = { x: 1354, y: 136, w: 112, h: 720 };

// Normalized percentages on the exact 686x1004 cabinet stage
const CAVITY_PCT = {
  left: `${(LEFT_HINGE_X / STAGE_W) * 100}%`,
  top: `${(DOOR_TOP_Y / STAGE_H) * 100}%`,
  width: `${(CAVITY_W / STAGE_W) * 100}%`,
  height: `${(DOOR_H / STAGE_H) * 100}%`,
};

const LEFT_DOOR_PCT = {
  left: `${(LEFT_HINGE_X / STAGE_W) * 100}%`,
  top: `${(DOOR_TOP_Y / STAGE_H) * 100}%`,
  width: `${(LEFT_DOOR_W / STAGE_W) * 100}%`,
  height: `${(DOOR_H / STAGE_H) * 100}%`,
};

const RIGHT_DOOR_PCT = {
  left: `${(CENTER_SEAM_X / STAGE_W) * 100}%`,
  top: `${(DOOR_TOP_Y / STAGE_H) * 100}%`,
  width: `${(RIGHT_DOOR_W / STAGE_W) * 100}%`,
  height: `${(DOOR_H / STAGE_H) * 100}%`,
};

// Portrait niche bounding box inside each door (matching the carved gilded arch cutout)
const LEFT_NICHE_PCT = {
  left: `${(27 / LEFT_DOOR_W) * 100}%`,
  top: `${(82 / DOOR_H) * 100}%`,
  width: `${(165 / LEFT_DOOR_W) * 100}%`,
  height: `${(520 / DOOR_H) * 100}%`,
};

const RIGHT_NICHE_PCT = {
  left: `${(34 / RIGHT_DOOR_W) * 100}%`,
  top: `${(82 / DOOR_H) * 100}%`,
  width: `${(165 / RIGHT_DOOR_W) * 100}%`,
  height: `${(520 / DOOR_H) * 100}%`,
};

interface VictorianSprites {
  cabinetWithInterior: string;
  leftDoorBack: string;
  rightDoorBack: string;
}

let cachedSpritesPromise: Promise<VictorianSprites> | null = null;

function loadVictorianSprites(): Promise<VictorianSprites> {
  if (cachedSpritesPromise) return cachedSpritesPromise;

  cachedSpritesPromise = new Promise<VictorianSprites>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // 1. Stationary Victorian cabinet body + real open crochet interior inside the 467x684 cavity
        const cabCanvas = document.createElement('canvas');
        cabCanvas.width = STAGE_W;
        cabCanvas.height = STAGE_H;
        const cabCtx = cabCanvas.getContext('2d');
        if (!cabCtx) throw new Error('2D context unavailable');

        cabCtx.drawImage(img, 0, 0, STAGE_W, STAGE_H, 0, 0, STAGE_W, STAGE_H);

        cabCtx.save();
        cabCtx.beginPath();
        cabCtx.rect(LEFT_HINGE_X, DOOR_TOP_Y, CAVITY_W, DOOR_H);
        cabCtx.clip();
        cabCtx.drawImage(
          img,
          OPEN_CAVITY_X,
          OPEN_CAVITY_Y,
          CAVITY_W,
          DOOR_H,
          LEFT_HINGE_X,
          DOOR_TOP_Y,
          CAVITY_W,
          DOOR_H
        );

        const topGrad = cabCtx.createLinearGradient(0, DOOR_TOP_Y, 0, DOOR_TOP_Y + 28);
        topGrad.addColorStop(0, 'rgba(28, 12, 2, 0.56)');
        topGrad.addColorStop(1, 'rgba(28, 12, 2, 0)');
        cabCtx.fillStyle = topGrad;
        cabCtx.fillRect(LEFT_HINGE_X, DOOR_TOP_Y, CAVITY_W, 28);

        const leftGrad = cabCtx.createLinearGradient(LEFT_HINGE_X, 0, LEFT_HINGE_X + 18, 0);
        leftGrad.addColorStop(0, 'rgba(28, 12, 2, 0.45)');
        leftGrad.addColorStop(1, 'rgba(28, 12, 2, 0)');
        cabCtx.fillStyle = leftGrad;
        cabCtx.fillRect(LEFT_HINGE_X, DOOR_TOP_Y, 18, DOOR_H);

        const rightGrad = cabCtx.createLinearGradient(RIGHT_HINGE_X - 18, 0, RIGHT_HINGE_X, 0);
        rightGrad.addColorStop(0, 'rgba(28, 12, 2, 0)');
        rightGrad.addColorStop(1, 'rgba(28, 12, 2, 0.45)');
        cabCtx.fillStyle = rightGrad;
        cabCtx.fillRect(RIGHT_HINGE_X - 18, DOOR_TOP_Y, 18, DOOR_H);
        cabCtx.restore();

        const cabinetWithInterior = cabCanvas.toDataURL('image/png');

        // 2. Left door back-face (real gilded floral & cherub inner panel)
        const lBackCanvas = document.createElement('canvas');
        lBackCanvas.width = LEFT_DOOR_W;
        lBackCanvas.height = DOOR_H;
        const lbCtx = lBackCanvas.getContext('2d');
        if (!lbCtx) throw new Error('2D context unavailable');
        lbCtx.drawImage(
          img,
          OPEN_LEFT_INNER_DOOR.x,
          OPEN_LEFT_INNER_DOOR.y,
          OPEN_LEFT_INNER_DOOR.w,
          OPEN_LEFT_INNER_DOOR.h,
          0,
          0,
          LEFT_DOOR_W,
          DOOR_H
        );
        lbCtx.strokeStyle = 'rgba(132, 78, 16, 0.72)';
        lbCtx.lineWidth = 4;
        lbCtx.strokeRect(2, 2, LEFT_DOOR_W - 4, DOOR_H - 4);
        const leftDoorBack = lBackCanvas.toDataURL('image/png');

        // 3. Right door back-face (real gilded floral & cherub inner panel)
        const rBackCanvas = document.createElement('canvas');
        rBackCanvas.width = RIGHT_DOOR_W;
        rBackCanvas.height = DOOR_H;
        const rbCtx = rBackCanvas.getContext('2d');
        if (!rbCtx) throw new Error('2D context unavailable');
        rbCtx.drawImage(
          img,
          OPEN_RIGHT_INNER_DOOR.x,
          OPEN_RIGHT_INNER_DOOR.y,
          OPEN_RIGHT_INNER_DOOR.w,
          OPEN_RIGHT_INNER_DOOR.h,
          0,
          0,
          RIGHT_DOOR_W,
          DOOR_H
        );
        rbCtx.strokeStyle = 'rgba(132, 78, 16, 0.72)';
        rbCtx.lineWidth = 4;
        rbCtx.strokeRect(2, 2, RIGHT_DOOR_W - 4, DOOR_H - 4);
        const rightDoorBack = rBackCanvas.toDataURL('image/png');

        resolve({
          cabinetWithInterior,
          leftDoorBack,
          rightDoorBack,
        });
      } catch (err) {
        cachedSpritesPromise = null;
        reject(err);
      }
    };
    img.onerror = () => {
      cachedSpritesPromise = null;
      reject(new Error('No se pudo cargar la imagen del armario victoriano'));
    };
    img.src = WARDROBE_SPRITE_SRC;
  });

  return cachedSpritesPromise;
}

/**
 * Living animated portrait of the seasonal model framed inside each carved
 * Victorian gilded arch (subtle breathing, lean-in on hover, golden light shimmer & petals).
 */
const LivingVictorianModelPortrait: React.FC<{
  season: WardrobeSeasonMeta;
  hovered: boolean;
  reducedMotion: boolean;
}> = ({ season, hovered, reducedMotion }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredRef = useRef(hovered);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    hoveredRef.current = hovered;
  }, [hovered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let alive = true;
    let rafId = 0;

    const bgImg = new Image();
    const leaningImg = new Image();
    leaningImg.src = season.leaningImage;
    let leanProgress = 0;
    let previousFrameTime = 0;

    const particles = Array.from({ length: 10 }, (_, idx) => ({
      x: ((idx * 37 + season.doorNumber * 19) % 100) / 100,
      y: ((idx * 53 + season.doorNumber * 29) % 100) / 100,
      r: 1.3 + (idx % 3) * 0.85,
      speedY: 0.017 + (idx % 4) * 0.007,
      drift: 0.012 + (idx % 3) * 0.005,
      phase: idx * 1.15,
    }));

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const cw = Math.max(1, Math.round(rect.width * dpr));
      const ch = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
    };

    const drawFrame = (nowMs: number) => {
      if (!alive) return false;
      syncSize();
      const cw = canvas.width;
      const ch = canvas.height;
      if (cw < 4 || ch < 4 || !bgImg.naturalWidth) return false;

      const t = nowMs / 1000 + season.heroAnim.phaseOffsetSec;
      const isHover = hoveredRef.current;
      const elapsed = previousFrameTime ? Math.min(nowMs - previousFrameTime, 50) : 0;
      previousFrameTime = nowMs;

      const wantsLean = leaningImg.complete && leaningImg.naturalWidth > 0 && (isHover || t % 13 > 9.4);
      const leanStep = elapsed / (wantsLean ? 760 : 560);
      leanProgress = Math.min(1, Math.max(0, leanProgress + (wantsLean ? leanStep : -leanStep)));
      const lean = leanProgress * leanProgress * (3 - 2 * leanProgress);

      const imgW = bgImg.naturalWidth;
      const imgH = bgImg.naturalHeight;
      // Fit full model head-to-toe comfortably inside the baroque arched window above the bottom scroll
      const portraitScale = Math.min((cw * 1.18) / imgW, (ch * 0.90) / imgH);
      const drawW = imgW * portraitScale;
      const drawH = imgH * portraitScale;
      const baseDrawX = (cw - drawW) * 0.5;
      const baseDrawY = ch * 0.045;

      const breath = Math.sin(t * 1.45);
      const swayX = Math.sin(t * 0.68) * cw * 0.005;
      const breathScaleX = 1 + breath * 0.005;
      const breathScaleY = 1 + breath * 0.01;
      const liftY = -breath * ch * 0.004;

      ctx.clearRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.save();
      const pivotX = cw * 0.5;
      const pivotY = ch * 0.72;
      ctx.translate(pivotX + swayX - cw * 0.055 * lean, pivotY + liftY + ch * 0.006 * lean);
      ctx.scale(breathScaleX, breathScaleY);
      ctx.translate(-pivotX, -pivotY);

      ctx.globalAlpha = 1 - lean;
      ctx.drawImage(bgImg, baseDrawX, baseDrawY, drawW, drawH);
      if (lean > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = lean;
        ctx.drawImage(leaningImg, baseDrawX, baseDrawY, drawW, drawH);
      }
      ctx.restore();

      // Gentle antique chandelier golden sheen
      const sheenPos = ((t * 0.13) % 1.8) - 0.4;
      const grad = ctx.createLinearGradient(
        cw * (sheenPos - 0.25),
        0,
        cw * (sheenPos + 0.35),
        ch * 0.85
      );
      grad.addColorStop(0, 'rgba(255,248,220,0)');
      grad.addColorStop(0.5, isHover ? 'rgba(255,244,204,0.14)' : 'rgba(255,244,204,0.06)');
      grad.addColorStop(1, 'rgba(255,248,220,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      // Delicate floating petals / golden dust motes
      ctx.save();
      for (const p of particles) {
        const py = ((p.y + t * p.speedY) % 1.08) - 0.04;
        const px = p.x + Math.sin(t * 1.1 + p.phase) * p.drift;
        const alpha = (isHover ? 0.56 : 0.3) * Math.sin(Math.max(0, Math.min(1, py)) * Math.PI);
        if (alpha <= 0.02) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = season.heroAnim.particleHex;
        ctx.beginPath();
        if (season.id === 'primavera') {
          ctx.ellipse(px * cw, py * ch, p.r * 1.6, p.r * 0.85, t * 0.9 + p.phase, 0, Math.PI * 2);
        } else {
          ctx.arc(px * cw, py * ch, p.r * 1.05, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.restore();
      return true;
    };

    const startLoop = () => {
      let firstPainted = false;
      const tick = (now: number) => {
        if (drawFrame(now) && !firstPainted) {
          firstPainted = true;
          setReady(true);
        }
        if (alive) rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    };

    bgImg.onload = () => {
      if (alive) startLoop();
    };
    bgImg.src = season.doorImage;

    return () => {
      alive = false;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [season, reducedMotion]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <img
        src={season.doorImage}
        alt={`Modelo ${season.label}`}
        draggable={false}
        className={`pointer-events-none absolute inset-x-0 top-[4.5%] h-[90%] w-full object-contain transition-opacity duration-300 ${
          ready && !reducedMotion ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 w-full h-full transition-opacity duration-300 ${
            ready ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

const GOLDEN_MOTES = [
  { left: '28%', top: '30%', size: 4.5, delay: 0 },
  { left: '54%', top: '25%', size: 4, delay: 0.35 },
  { left: '46%', top: '52%', size: 5.5, delay: 0.7 },
  { left: '66%', top: '60%', size: 4, delay: 1.0 },
  { left: '36%', top: '68%', size: 4.5, delay: 0.2 },
];

const PRIMAVERA_MODEL = WARDROBE_SEASONS[0];
const VERANO_MODEL = WARDROBE_SEASONS[1];

export interface CrochetWardrobe3DProps {
  onEnterDressingRoom?: (season?: WardrobeSeasonId) => void;
  disabled?: boolean;
  className?: string;
}

export const CrochetWardrobe3D: React.FC<CrochetWardrobe3DProps> = ({
  onEnterDressingRoom,
  disabled = false,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [sprites, setSprites] = useState<VictorianSprites | null>(null);
  const [hoveredDoor, setHoveredDoor] = useState<'primavera' | 'verano' | null>(null);
  const [hoverAjarBoost, setHoverAjarBoost] = useState(0);
  const [phase, setPhase] = useState<'closed' | 'opening' | 'entering'>('closed');
  const outerRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number } | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void loadVictorianSprites()
      .then((res) => {
        if (active) setSprites(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Fit the classic 686:1004 Victorian armoire cleanly inside its container with zero distortion
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const updateSize = () => {
      const availW = el.clientWidth;
      const availH = el.clientHeight;
      if (availW <= 0 || availH <= 0) return;
      const ratio = STAGE_W / STAGE_H;
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setBoxSize({ w: Math.round(w), h: Math.round(h) });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);
    };
  }, []);

  const isHovered = hoveredDoor !== null;
  const isOpeningOrEntering = phase === 'opening' || phase === 'entering';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || phase !== 'closed') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = (e.clientX - rect.left) / rect.width;
    setHoveredDoor(relX < 0.5 ? 'primavera' : 'verano');
    const distFromCenter = Math.min(1, Math.abs(relX - 0.5) * 2);
    setHoverAjarBoost((1 - distFromCenter) * 8);
  };

  const handlePointerLeave = () => {
    setHoveredDoor(null);
    setHoverAjarBoost(0);
  };

  const handleOpenAndEnter = (targetSeason: WardrobeSeasonId) => {
    if (disabled || phase !== 'closed') return;
    audioEngine.playWardrobeDoor(true);
    window.setTimeout(() => audioEngine.playToggleChime(true), 160);
    setPhase('opening');

    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);

    if (prefersReducedMotion) {
      openTimerRef.current = window.setTimeout(() => {
        setPhase('closed');
        onEnterDressingRoom?.(targetSeason);
      }, 220);
      return;
    }

    openTimerRef.current = window.setTimeout(() => {
      setPhase('entering');
    }, 840);

    navTimerRef.current = window.setTimeout(() => {
      onEnterDressingRoom?.(targetSeason);
      setPhase('closed');
      setHoveredDoor(null);
      setHoverAjarBoost(0);
    }, 1180);
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.25;
    handleOpenAndEnter(relX < 0.5 ? 'primavera' : 'verano');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      handleOpenAndEnter(hoveredDoor ?? 'primavera');
    }
  };

  const hoverAngle = 24 + hoverAjarBoost;
  const leftDoorAngle = prefersReducedMotion
    ? 0
    : isOpeningOrEntering
      ? -132
      : isHovered
        ? -(hoveredDoor === 'primavera' ? hoverAngle + 4 : hoverAngle - 5)
        : 0;
  const rightDoorAngle = prefersReducedMotion
    ? 0
    : isOpeningOrEntering
      ? 132
      : isHovered
        ? hoveredDoor === 'verano'
          ? hoverAngle + 4
          : hoverAngle - 5
        : 0;

  const doorTransition = isOpeningOrEntering
    ? { duration: 0.9, ease: [0.22, 1, 0.36, 1] as const }
    : isHovered
      ? { type: 'spring' as const, stiffness: 112, damping: 18, mass: 0.9 }
      : { type: 'spring' as const, stiffness: 96, damping: 20, mass: 1.05 };

  return (
    <div
      ref={outerRef}
      className={`relative flex items-center justify-center w-full h-full select-none ${className}`}
    >
      {/* Classic Antique Victorian Gilded 2-Door Wardrobe Stage (686:1004) */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Armario victoriano clásico de crochet con modelos Primavera y Verano. Pasa el cursor para entreabrir las puertas y haz clic para entrar al vestidor."
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        style={{
          width: boxSize ? `${boxSize.w}px` : '100%',
          height: boxSize ? `${boxSize.h}px` : '100%',
          perspective: '1380px',
          perspectiveOrigin: '50% 48%',
        }}
        className={`relative outline-none focus-visible:ring-2 focus-visible:ring-[#c98b34] rounded-xl ${
          disabled ? 'pointer-events-none' : 'cursor-pointer'
        }`}
      >
        <div
          style={{ transformStyle: 'preserve-3d' }}
          className="relative w-full h-full drop-shadow-[0_14px_24px_rgba(24,10,2,0.52)]"
        >
          {sprites ? (
            <>
              {/* LAYER 1: Stationary Antique Victorian Gilded Cabinet + Real Open Crochet Interior */}
              <img
                src={sprites.cabinetWithInterior}
                alt="Armario victoriano clásico dorado de crochet"
                draggable={false}
                style={{ transform: 'translateZ(0px)' }}
                className="pointer-events-none absolute inset-0 w-full h-full object-fill"
              />

              {/* Interior Depth Shadow */}
              <motion.div
                aria-hidden="true"
                style={{ ...CAVITY_PCT, transform: 'translateZ(1px)' }}
                animate={{
                  opacity: isOpeningOrEntering ? 0 : isHovered ? 0.24 : 0.72,
                }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute bg-[#1c0c03]"
              />

              {/* Warm Golden Interior Glow illuminating the hanging crochet garments */}
              <motion.div
                aria-hidden="true"
                style={{ ...CAVITY_PCT, transform: 'translateZ(2px)' }}
                animate={{
                  opacity:
                    phase === 'entering'
                      ? 0.92
                      : phase === 'opening'
                        ? 0.54
                        : isHovered
                          ? 0.32
                          : 0,
                }}
                transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute bg-[radial-gradient(ellipse_at_50%_46%,rgba(255,236,174,0.82)_0%,rgba(235,178,72,0.28)_52%,transparent_84%)] mix-blend-screen"
              />

              {/* Subtle Golden Dust Motes drifting out while ajar/open */}
              {(isHovered || isOpeningOrEntering) && !prefersReducedMotion && (
                <div
                  aria-hidden="true"
                  style={{ ...CAVITY_PCT, transform: 'translateZ(4px)' }}
                  className="pointer-events-none absolute overflow-hidden"
                >
                  {GOLDEN_MOTES.map((mote, i) => (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, y: 8, scale: 0.65 }}
                      animate={{
                        opacity: [0, 0.85, 0.3, 0.8, 0],
                        y: [6, -12, -24],
                        x: [0, i % 2 === 0 ? 4 : -4, 0],
                        scale: [0.7, 1.15, 0.85],
                      }}
                      transition={{
                        duration: 2.8,
                        delay: mote.delay * 0.4,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      style={{
                        left: mote.left,
                        top: mote.top,
                        width: mote.size,
                        height: mote.size,
                      }}
                      className="absolute rounded-full bg-[#fff5cf] shadow-[0_0_8px_rgba(255,222,125,0.95)]"
                    />
                  ))}
                </div>
              )}

              {/* LAYER 2: Double-Sided 3D Hinged Victorian Doors with Models I (Primavera) & II (Verano) */}
              <div
                style={{
                  transformStyle: 'preserve-3d',
                  transform: 'translateZ(3px)',
                }}
                className="pointer-events-none absolute inset-0"
              >
                {/* LEFT VICTORIAN DOOR — Modelo I · Primavera */}
                <motion.div
                  style={{
                    ...LEFT_DOOR_PCT,
                    transformOrigin: '0% 50%',
                    transformStyle: 'preserve-3d',
                  }}
                  animate={{ rotateY: leftDoorAngle }}
                  transition={doorTransition}
                  className="absolute will-change-transform"
                >
                  {/* Front Carved Face with Modelo Primavera inside the Gilded Arch */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                    className="absolute inset-0"
                  >
                    {/* Arched Portrait Niche Backdrop + Living Model 1 (Primavera) */}
                    <div
                      style={{
                        ...LEFT_NICHE_PCT,
                        background:
                          'radial-gradient(ellipse at 50% 34%, #5e7756 0%, #31442c 56%, #182214 100%)',
                        borderRadius: '48% 48% 44% 44% / 16% 16% 15% 15%',
                      }}
                      className="absolute overflow-hidden"
                    >
                      <LivingVictorianModelPortrait
                        season={PRIMAVERA_MODEL}
                        hovered={hoveredDoor === 'primavera'}
                        reducedMotion={Boolean(prefersReducedMotion)}
                      />
                      {/* Recessed antique frame shadow inside arch */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_22px_rgba(14,8,2,0.72)]"
                      />
                    </div>

                    {/* Pixel-Exact Carved 24K Gold Victorian Left Door Frame Overlay */}
                    <img
                      src={LEFT_DOOR_FRAME_SRC}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="relative z-10 w-full h-full object-fill"
                    />

                    {/* Subtle Gold Season Crest Pill on Hover */}
                    <motion.span
                      aria-hidden="true"
                      animate={{
                        opacity: hoveredDoor === 'primavera' && phase === 'closed' ? 1 : 0.78,
                      }}
                      transition={{ duration: 0.22 }}
                      className="pointer-events-none absolute z-20 bottom-[3.2%] left-[47%] -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#241104]/85 border border-[#f2ca74]/75 font-display text-[9px] sm:text-[10px] tracking-[0.14em] uppercase text-[#fff1cb] shadow-md whitespace-nowrap"
                    >
                      I · Primavera
                    </motion.span>

                    {/* Natural directional shading as door turns outward */}
                    <motion.div
                      aria-hidden="true"
                      animate={{
                        opacity: isOpeningOrEntering ? 0.26 : isHovered ? 0.14 : 0,
                      }}
                      transition={{ duration: 0.35 }}
                      className="absolute inset-0 z-20 bg-gradient-to-r from-black/32 via-transparent to-[#ffe8a8]/22"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 right-0 z-20 w-[3px] bg-gradient-to-b from-[#fae09b] via-[#c78628] to-[#73420d]"
                    />
                  </div>

                  {/* Back Painted Inner Face (Revealed past 90° -> 132°) */}
                  <div
                    style={{
                      transform: 'rotateY(180deg)',
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                    className="absolute inset-0 drop-shadow-[-6px_8px_14px_rgba(32,14,4,0.42)]"
                  >
                    <img
                      src={sprites.leftDoorBack}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-full h-full object-fill"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-l from-black/22 via-transparent to-[#fff0bc]/16"
                    />
                  </div>
                </motion.div>

                {/* RIGHT VICTORIAN DOOR — Modelo II · Verano */}
                <motion.div
                  style={{
                    ...RIGHT_DOOR_PCT,
                    transformOrigin: '100% 50%',
                    transformStyle: 'preserve-3d',
                  }}
                  animate={{ rotateY: rightDoorAngle }}
                  transition={doorTransition}
                  className="absolute will-change-transform"
                >
                  {/* Front Carved Face with Modelo Verano inside the Gilded Arch */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                    className="absolute inset-0"
                  >
                    {/* Arched Portrait Niche Backdrop + Living Model 2 (Verano) */}
                    <div
                      style={{
                        ...RIGHT_NICHE_PCT,
                        background:
                          'radial-gradient(ellipse at 50% 34%, #8d6830 0%, #4e3414 58%, #221306 100%)',
                        borderRadius: '48% 48% 44% 44% / 16% 16% 15% 15%',
                      }}
                      className="absolute overflow-hidden"
                    >
                      <LivingVictorianModelPortrait
                        season={VERANO_MODEL}
                        hovered={hoveredDoor === 'verano'}
                        reducedMotion={Boolean(prefersReducedMotion)}
                      />
                      {/* Recessed antique frame shadow inside arch */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_22px_rgba(14,8,2,0.72)]"
                      />
                    </div>

                    {/* Pixel-Exact Carved 24K Gold Victorian Right Door Frame Overlay */}
                    <img
                      src={RIGHT_DOOR_FRAME_SRC}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="relative z-10 w-full h-full object-fill"
                    />

                    {/* Subtle Gold Season Crest Pill on Hover */}
                    <motion.span
                      aria-hidden="true"
                      animate={{
                        opacity: hoveredDoor === 'verano' && phase === 'closed' ? 1 : 0.78,
                      }}
                      transition={{ duration: 0.22 }}
                      className="pointer-events-none absolute z-20 bottom-[3.2%] left-[52%] -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#241104]/85 border border-[#f2ca74]/75 font-display text-[9px] sm:text-[10px] tracking-[0.14em] uppercase text-[#fff1cb] shadow-md whitespace-nowrap"
                    >
                      II · Verano
                    </motion.span>

                    {/* Natural directional shading as door turns outward */}
                    <motion.div
                      aria-hidden="true"
                      animate={{
                        opacity: isOpeningOrEntering ? 0.26 : isHovered ? 0.14 : 0,
                      }}
                      transition={{ duration: 0.35 }}
                      className="absolute inset-0 z-20 bg-gradient-to-l from-black/32 via-transparent to-[#ffe8a8]/22"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 z-20 w-[3px] bg-gradient-to-b from-[#fae09b] via-[#c78628] to-[#73420d]"
                    />
                  </div>

                  {/* Back Painted Inner Face (Revealed past 90° -> 132°) */}
                  <div
                    style={{
                      transform: 'rotateY(180deg)',
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                    className="absolute inset-0 drop-shadow-[6px_8px_14px_rgba(32,14,4,0.42)]"
                  >
                    <img
                      src={sprites.rightDoorBack}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-full h-full object-fill"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-black/22 via-transparent to-[#fff0bc]/16"
                    />
                  </div>
                </motion.div>
              </div>

              {/* Soft Golden Portal Bloom right as we step into El Vestidor Dorado */}
              {phase === 'entering' && (
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0.78 }}
                  animate={{ opacity: 0.94, scale: 1.15 }}
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transform: 'translateZ(12px)' }}
                  className="pointer-events-none absolute inset-[6%] rounded-full bg-[radial-gradient(circle,rgba(255,248,218,0.96)_0%,rgba(235,190,94,0.68)_48%,rgba(196,138,44,0)_80%)] blur-[6px]"
                />
              )}
            </>
          ) : (
            /* Zero-flash cropped fallback while canvas sprites prepare */
            <div className="relative w-full h-full overflow-hidden">
              <img
                src={WARDROBE_SPRITE_SRC}
                alt="Armario victoriano clásico de crochet"
                draggable={false}
                style={{
                  width: '216.9%',
                  maxWidth: 'none',
                  height: '100%',
                  objectFit: 'fill',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
