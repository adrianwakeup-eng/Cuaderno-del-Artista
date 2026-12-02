import React, { useEffect, useRef } from 'react';

interface CrochetTransitionProps {
  active: boolean;
  onMidpointSwitch?: () => void;
  onComplete?: () => void;
}

interface LightFilament {
  coreColor: string;
  glowColor: string;
  width: number;
  delay: number;
  angle: number;
  reach: number;
  waveFreq: number;
  waveAmp: number;
  phase: number;
  curl: number;
  pearlOffset: number;
}

interface MagicButterfly {
  delay: number;
  angle: number;
  speed: number;
  size: number;
  flapSpeed: number;
  flapPhase: number;
  swayFreq: number;
  swayAmp: number;
  hue: 'gold' | 'ivory' | 'rose' | 'champagne';
  driftY: number;
}

interface CelestialSpark {
  delay: number;
  angle: number;
  speed: number;
  size: number;
  twinklePhase: number;
  twinkleSpeed: number;
  driftY: number;
  kind: 'star' | 'bokeh' | 'dust';
  warmth: number;
}

interface VolumetricRay {
  angle: number;
  width: number;
  lengthFactor: number;
  rotSpeed: number;
  alpha: number;
  phase: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function easeInOutQuart(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 8 * u * u * u * u : 1 - Math.pow(-2 * u + 2, 4) / 2;
}

function easeOutExpo(t: number): number {
  const u = clamp01(t);
  return u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
}

/**
 * Draws a luminous 4-point celestial star with soft radial halo.
 */
function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
  rot: number,
  warmTint: string
) {
  if (alpha <= 0.01 || size <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Soft outer halo
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 3.1);
  halo.addColorStop(0, `rgba(255, 249, 224, ${alpha * 0.72})`);
  halo.addColorStop(0.35, warmTint.replace('ALPHA', (alpha * 0.36).toFixed(3)));
  halo.addColorStop(1, 'rgba(255, 220, 130, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, size * 3.1, 0, Math.PI * 2);
  ctx.fill();

  // Sharp 4-point diamond flare
  ctx.fillStyle = `rgba(255, 252, 238, ${alpha})`;
  ctx.beginPath();
  const inner = size * 0.22;
  const outer = size * 1.45;
  ctx.moveTo(0, -outer);
  ctx.quadraticCurveTo(inner * 0.5, -inner * 0.5, outer, 0);
  ctx.quadraticCurveTo(inner * 0.5, inner * 0.5, 0, outer);
  ctx.quadraticCurveTo(-inner * 0.5, inner * 0.5, -outer, 0);
  ctx.quadraticCurveTo(-inner * 0.5, -inner * 0.5, 0, -outer);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a delicate luminous golden-lace butterfly fluttering out of the opening pages.
 */
function drawLuminousButterfly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  heading: number,
  flap: number,
  alpha: number,
  hue: MagicButterfly['hue']
) {
  if (alpha <= 0.01 || size <= 1) return;
  const wingSpread = 0.28 + Math.abs(Math.sin(flap)) * 0.72;

  const palette =
    hue === 'ivory'
      ? { inner: '255, 251, 236', edge: '245, 214, 152' }
      : hue === 'rose'
        ? { inner: '255, 232, 220', edge: '240, 174, 146' }
        : hue === 'champagne'
          ? { inner: '255, 245, 210', edge: '238, 194, 108' }
          : { inner: '255, 244, 194', edge: '246, 186, 72' };

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading + Math.PI / 2);

  // Ethereal wing aura
  const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.9);
  aura.addColorStop(0, `rgba(${palette.inner}, ${alpha * 0.55})`);
  aura.addColorStop(0.5, `rgba(${palette.edge}, ${alpha * 0.22})`);
  aura.addColorStop(1, `rgba(${palette.edge}, 0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Symmetric left & right translucent filigree wings
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * wingSpread, 1);

    // Upper wing
    const upperGrad = ctx.createRadialGradient(size * 0.35, -size * 0.25, 0, size * 0.5, -size * 0.2, size * 1.15);
    upperGrad.addColorStop(0, `rgba(${palette.inner}, ${alpha * 0.92})`);
    upperGrad.addColorStop(0.6, `rgba(${palette.edge}, ${alpha * 0.62})`);
    upperGrad.addColorStop(1, `rgba(${palette.edge}, ${alpha * 0.14})`);

    ctx.beginPath();
    ctx.moveTo(0, -size * 0.08);
    ctx.bezierCurveTo(size * 0.55, -size * 0.98, size * 1.25, -size * 0.65, size * 0.98, -size * 0.02);
    ctx.bezierCurveTo(size * 0.72, size * 0.22, size * 0.28, size * 0.14, 0, size * 0.06);
    ctx.closePath();
    ctx.fillStyle = upperGrad;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 250, 228, ${alpha * 0.75})`;
    ctx.lineWidth = Math.max(0.7, size * 0.055);
    ctx.stroke();

    // Lower wing
    ctx.beginPath();
    ctx.moveTo(0, size * 0.05);
    ctx.bezierCurveTo(size * 0.62, size * 0.12, size * 0.84, size * 0.68, size * 0.36, size * 0.86);
    ctx.bezierCurveTo(size * 0.12, size * 0.92, size * 0.02, size * 0.52, 0, size * 0.24);
    ctx.closePath();
    ctx.fillStyle = upperGrad;
    ctx.fill();
    ctx.stroke();

    // Delicate golden filigree dot on wing
    ctx.beginPath();
    ctx.arc(size * 0.52, -size * 0.26, Math.max(0.9, size * 0.08), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 254, 244, ${alpha * 0.9})`;
    ctx.fill();

    ctx.restore();
  }

  // Luminous body thread
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.32);
  ctx.lineTo(0, size * 0.36);
  ctx.strokeStyle = `rgba(255, 250, 225, ${alpha * 0.95})`;
  ctx.lineWidth = Math.max(1, size * 0.09);
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws an intricate unfolding 12-petal sacred golden crochet-lace mandala in pure light.
 */
function drawSacredGoldenMandala(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  alpha: number,
  unfold: number
) {
  if (alpha <= 0.01 || radius <= 4) return;
  const petals = 12;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalCompositeOperation = 'lighter';

  // Inner concentric golden lace rings
  const ringRatios = [0.24, 0.48, 0.72, 0.94, 1.04];
  ringRatios.forEach((ratio, idx) => {
    const r = radius * ratio * (0.65 + 0.35 * unfold);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 226, 152, ${alpha * (idx === 3 ? 0.72 : 0.42)})`;
    ctx.lineWidth = idx === 3 ? 1.8 : 1.1;
    if (idx === 1 || idx === 4) {
      ctx.setLineDash([4, 7]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 12-fold luminous crochet-lace petals & picot arches
  for (let i = 0; i < petals; i++) {
    const ang = (i / petals) * Math.PI * 2;
    ctx.save();
    ctx.rotate(ang);

    const pLen = radius * (0.58 + 0.38 * unfold);
    const pWid = radius * 0.16 * (0.5 + 0.5 * unfold);

    // Outer lotus-lace arch
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.18);
    ctx.bezierCurveTo(pWid, -pLen * 0.48, pWid * 0.9, -pLen * 0.88, 0, -pLen);
    ctx.bezierCurveTo(-pWid * 0.9, -pLen * 0.88, -pWid, -pLen * 0.48, 0, -radius * 0.18);
    ctx.strokeStyle = `rgba(255, 236, 178, ${alpha * 0.62})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Inner delicate diamond stitch
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.24);
    ctx.lineTo(pWid * 0.42, -pLen * 0.52);
    ctx.lineTo(0, -pLen * 0.78);
    ctx.lineTo(-pWid * 0.42, -pLen * 0.52);
    ctx.closePath();
    ctx.strokeStyle = `rgba(255, 248, 224, ${alpha * 0.42})`;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Glowing pearl picot at each petal crown
    ctx.beginPath();
    ctx.arc(0, -pLen * 1.03, Math.max(1.5, radius * 0.017), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 250, 232, ${alpha * 0.9})`;
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

export const CrochetTransition: React.FC<CrochetTransitionProps> = ({
  active,
  onMidpointSwitch,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const midpointCbRef = useRef(onMidpointSwitch);
  const completeCbRef = useRef(onComplete);
  midpointCbRef.current = onMidpointSwitch;
  completeCbRef.current = onComplete;

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const maxDim = Math.hypot(width, height);

    // 14 volumetric golden sunbeams rotating gently out of the opening book
    const rays: VolumetricRay[] = Array.from({ length: 14 }, (_, i) => ({
      angle: (i / 14) * Math.PI * 2 + (i % 2 === 0 ? 0.08 : -0.05),
      width: 0.055 + (i % 4) * 0.028,
      lengthFactor: 0.42 + (i % 3) * 0.16,
      rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 4) * 0.04),
      alpha: 0.16 + (i % 3) * 0.06,
      phase: i * 0.9,
    }));

    // 22 luminous liquid-gold & champagne silk aurora filaments spiraling out of the pages
    const filamentColors = [
      { core: '#fff9e6', glow: 'rgba(255, 214, 114, 0.55)' }, // Oro solar
      { core: '#fff3d6', glow: 'rgba(244, 184, 96, 0.48)' },  // Champán cálido
      { core: '#ffe9d2', glow: 'rgba(232, 148, 112, 0.42)' }, // Rosa dorado
      { core: '#f6ffea', glow: 'rgba(196, 224, 162, 0.34)' }, // Salvia luz
      { core: '#ffffff', glow: 'rgba(255, 232, 168, 0.52)' }, // Perla marfil
    ];
    const filaments: LightFilament[] = Array.from({ length: 22 }, (_, i) => {
      const col = filamentColors[i % filamentColors.length];
      return {
        coreColor: col.core,
        glowColor: col.glow,
        width: 1.4 + (i % 4) * 0.75,
        delay: (i % 7) * 0.032,
        angle: (i / 22) * Math.PI * 2 - Math.PI * 0.4,
        reach: maxDim * (0.44 + (i % 4) * 0.12),
        waveFreq: 2.2 + (i % 3) * 0.95,
        waveAmp: 20 + (i % 5) * 10,
        phase: i * 0.82,
        curl: (i % 2 === 0 ? 1 : -1) * (0.58 + (i % 4) * 0.18),
        pearlOffset: (i * 0.19) % 1,
      };
    });

    // 16 graceful luminous golden-lace butterflies fluttering from the book pages
    const butterflyHues: MagicButterfly['hue'][] = ['gold', 'ivory', 'champagne', 'rose'];
    const butterflies: MagicButterfly[] = Array.from({ length: 16 }, (_, i) => {
      const angle = ((i / 16) * Math.PI * 1.85 - Math.PI * 0.92) + (i % 2 === 0 ? 0.12 : -0.1);
      return {
        delay: 0.08 + (i % 8) * 0.055,
        angle,
        speed: maxDim * (0.2 + (i % 5) * 0.062),
        size: Math.max(10, Math.min(22, width * 0.0135)) * (0.72 + (i % 4) * 0.18),
        flapSpeed: 11 + (i % 5) * 2.2,
        flapPhase: i * 1.4,
        swayFreq: 2.6 + (i % 3) * 0.9,
        swayAmp: 16 + (i % 4) * 8,
        hue: butterflyHues[i % butterflyHues.length],
        driftY: -height * (0.1 + (i % 4) * 0.045),
      };
    });

    // 140 multi-depth celestial stars, soft bokeh orbs, and fairy stardust
    const sparks: CelestialSpark[] = Array.from({ length: 140 }, (_, i) => {
      const kind: CelestialSpark['kind'] =
        i < 28 ? 'star' : i < 58 ? 'bokeh' : 'dust';
      return {
        delay: (i % 12) * 0.032,
        angle: (i / 140) * Math.PI * 2 + ((i * 1.6180339) % 0.45),
        speed:
          kind === 'bokeh'
            ? maxDim * (0.14 + (i % 5) * 0.065)
            : maxDim * (0.18 + (i % 7) * 0.085),
        size:
          kind === 'bokeh'
            ? 8 + (i % 5) * 6.5
            : kind === 'star'
              ? 3.2 + (i % 4) * 2.1
              : 1.1 + (i % 4) * 0.75,
        twinklePhase: i * 0.97,
        twinkleSpeed: 6 + (i % 5) * 2.4,
        driftY: -height * (0.04 + (i % 5) * 0.032),
        kind,
        warmth: (i % 4) / 3,
      };
    });

    const TOTAL_DURATION = 2.35; // seconds
    const MIDPOINT_TIME = 1.14; // switch cover -> open notebook right at peak golden radiance!
    let midpointFired = false;
    let rafId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      const t = (now - startTime) / 1000;

      if (!midpointFired && t >= MIDPOINT_TIME) {
        midpointFired = true;
        midpointCbRef.current?.();
      }

      ctx.clearRect(0, 0, width, height);

      // Origin starts right at the embossed leather book opening (x≈70%, y≈52%)
      // and glides gracefully to screen center (50%, 50%) as the portal blooms.
      const centerGlide = easeInOutQuart(clamp01((t - 0.1) / 0.95));
      const originX = width * (0.7 - 0.2 * centerGlide);
      const originY = height * (0.52 - 0.02 * centerGlide);

      const veilIn = easeOutCubic(clamp01((t - 0.14) / 0.86));
      const revealP = easeInOutQuart(clamp01((t - 1.16) / 0.96));

      // 1. Candlelit Enchanted Atelier Veil with Blooming Golden-Lace Portal Reveal
      if (veilIn > 0.004 && revealP < 0.996) {
        ctx.save();

        const veilAlpha = veilIn * (1 - revealP * 0.28);
        const bgGrad = ctx.createRadialGradient(
          originX,
          originY,
          maxDim * 0.02,
          originX,
          originY,
          maxDim * 0.86
        );
        bgGrad.addColorStop(0, `rgba(176, 118, 46, ${veilAlpha * 0.9})`);
        bgGrad.addColorStop(0.28, `rgba(92, 52, 20, ${veilAlpha * 0.95})`);
        bgGrad.addColorStop(0.68, `rgba(38, 20, 10, ${veilAlpha * 0.97})`);
        bgGrad.addColorStop(1, `rgba(16, 8, 4, ${veilAlpha * 0.99})`);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Phase 3 (t > 1.16): Luminous feathered portal expands from center to unveil the open notebook
        if (revealP > 0.001) {
          const portalRadius = revealP * maxDim * 0.82;
          const feather = Math.max(70, maxDim * 0.11);
          ctx.globalCompositeOperation = 'destination-out';
          const portalGrad = ctx.createRadialGradient(
            width * 0.5,
            height * 0.5,
            Math.max(0, portalRadius - feather),
            width * 0.5,
            height * 0.5,
            portalRadius + 28
          );
          portalGrad.addColorStop(0, 'rgba(0,0,0,1)');
          portalGrad.addColorStop(0.72, 'rgba(0,0,0,0.94)');
          portalGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = portalGrad;
          ctx.beginPath();
          ctx.arc(width * 0.5, height * 0.5, portalRadius + 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';

          // Radiant golden-filigree halo framing the opening portal edge
          const rimAlpha = Math.sin(clamp01(1 - revealP) * Math.PI * 0.5) * 0.92;
          if (rimAlpha > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const rimGlow = ctx.createRadialGradient(
              width * 0.5,
              height * 0.5,
              Math.max(0, portalRadius - 26),
              width * 0.5,
              height * 0.5,
              portalRadius + 38
            );
            rimGlow.addColorStop(0, 'rgba(255, 232, 164, 0)');
            rimGlow.addColorStop(0.45, `rgba(255, 224, 138, ${rimAlpha * 0.58})`);
            rimGlow.addColorStop(0.65, `rgba(255, 249, 222, ${rimAlpha * 0.42})`);
            rimGlow.addColorStop(1, 'rgba(244, 182, 74, 0)');
            ctx.fillStyle = rimGlow;
            ctx.beginPath();
            ctx.arc(width * 0.5, height * 0.5, portalRadius + 38, 0, Math.PI * 2);
            ctx.fill();

            // Delicate double rotating golden lace circles
            ctx.translate(width * 0.5, height * 0.5);
            ctx.rotate(revealP * 0.72);
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(8, portalRadius), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 232, 168, ${rimAlpha * 0.82})`;
            ctx.lineWidth = 2.4;
            ctx.setLineDash([10, 8, 2, 8]);
            ctx.stroke();

            ctx.rotate(-revealP * 1.3);
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(6, portalRadius + 14), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 246, 214, ${rimAlpha * 0.5})`;
            ctx.lineWidth = 1.25;
            ctx.setLineDash([3, 11]);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.restore();
      }

      // 2. Volumetric Golden Sunbeams (God-Rays) radiating from the opening book
      const rayEnv =
        t < 0.75
          ? easeOutCubic(t / 0.55)
          : Math.max(0, 1 - (t - 0.75) / 0.92);
      if (rayEnv > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(originX, originY);
        for (const ray of rays) {
          const ang = ray.angle + t * ray.rotSpeed;
          const pulse = 0.78 + 0.22 * Math.sin(t * 4.2 + ray.phase);
          const len = maxDim * ray.lengthFactor * (0.45 + 0.55 * easeOutCubic(t / 0.9));
          const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, len);
          grad.addColorStop(0, `rgba(255, 248, 218, ${ray.alpha * rayEnv * pulse * 1.45})`);
          grad.addColorStop(0.42, `rgba(248, 198, 102, ${ray.alpha * rayEnv * pulse * 0.75})`);
          grad.addColorStop(1, 'rgba(244, 178, 72, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, len, ang - ray.width, ang + ray.width);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Unfolding Sacred Golden Crochet-Lace Mandala in Pure Light
      const mandalaIn = easeOutExpo(clamp01((t - 0.08) / 0.85));
      const mandalaOut = 1 - easeOutCubic(clamp01((t - 1.02) / 0.75));
      const mandalaAlpha = mandalaIn * mandalaOut;
      if (mandalaAlpha > 0.01) {
        const mandalaR = Math.min(width, height) * (0.12 + 0.34 * easeOutCubic(clamp01(t / 1.35)));
        drawSacredGoldenMandala(
          ctx,
          originX,
          originY,
          mandalaR,
          t * 0.42,
          mandalaAlpha * 0.88,
          mandalaIn
        );
      }

      // 4. Radiant Solar Core Flash right at book opening & midpoint handoff
      const burstGlow =
        t < 0.72
          ? easeOutCubic(t / 0.45)
          : Math.max(0, 1 - (t - 0.72) / 0.92);
      if (burstGlow > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glowR = maxDim * (0.13 + easeOutCubic(clamp01(t / 1.15)) * 0.34);
        const burstGrad = ctx.createRadialGradient(originX, originY, 2, originX, originY, glowR);
        burstGrad.addColorStop(0, `rgba(255, 252, 234, ${burstGlow * 0.92})`);
        burstGrad.addColorStop(0.24, `rgba(255, 224, 140, ${burstGlow * 0.56})`);
        burstGrad.addColorStop(0.58, `rgba(235, 168, 72, ${burstGlow * 0.22})`);
        burstGrad.addColorStop(1, 'rgba(235, 168, 72, 0)');
        ctx.fillStyle = burstGrad;
        ctx.beginPath();
        ctx.arc(originX, originY, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Spiraling Liquid-Gold & Champagne Silk Light Filaments
      const filamentFadeOut = 1 - easeOutCubic(clamp01((t - 1.35) / 0.88));
      if (filamentFadeOut > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const fil of filaments) {
          const lt = t - fil.delay;
          if (lt <= 0) continue;

          const grow = easeOutCubic(clamp01(lt / 0.95));
          const sweep = easeInOutQuart(clamp01((lt - 0.86) / 1.15));
          const baseAngle = fil.angle + fil.curl * grow * 0.88 + sweep * fil.curl * 0.55;
          const startDist = sweep * maxDim * 0.38;
          const endDist = startDist + grow * fil.reach;
          const alpha = Math.min(1, grow * 1.35) * filamentFadeOut;
          if (alpha <= 0.01) continue;

          const steps = 24;
          let pearlX = originX;
          let pearlY = originY;
          const pearlStep = Math.round(steps * clamp01(0.3 + fil.pearlOffset * 0.65));

          ctx.beginPath();
          for (let s = 0; s <= steps; s++) {
            const frac = s / steps;
            const dist = startDist + (endDist - startDist) * frac;
            const swirl = baseAngle + Math.sin(frac * Math.PI * 1.75 + fil.phase) * 0.28 * fil.curl;
            const wave =
              Math.sin(frac * fil.waveFreq * Math.PI - lt * 5.8 + fil.phase) *
              fil.waveAmp *
              Math.sin(frac * Math.PI);
            const px = originX + Math.cos(swirl) * dist - Math.sin(swirl) * wave;
            const py = originY + Math.sin(swirl) * dist + Math.cos(swirl) * wave;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
            if (s === pearlStep) {
              pearlX = px;
              pearlY = py;
            }
          }

          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          // Outer soft aurora glow
          ctx.globalAlpha = alpha * 0.42;
          ctx.strokeStyle = fil.glowColor;
          ctx.lineWidth = fil.width * 3.4;
          ctx.stroke();

          // Luminous silk core
          ctx.globalAlpha = alpha * 0.78;
          ctx.strokeStyle = fil.coreColor;
          ctx.lineWidth = fil.width;
          ctx.stroke();

          // Tiny glowing pearl node riding along the filament
          ctx.globalAlpha = alpha * 0.9;
          ctx.beginPath();
          ctx.arc(pearlX, pearlY, fil.width * 1.15, 0, Math.PI * 2);
          ctx.fillStyle = '#fffdf2';
          ctx.fill();
        }
        ctx.restore();
      }

      // 6. Luminous Golden-Lace Butterflies fluttering gracefully out of the book
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of butterflies) {
        const lt = t - b.delay;
        if (lt <= 0) continue;

        const life = clamp01(lt / 2.05);
        const travel = easeOutCubic(life);
        const fadeIn = easeOutCubic(clamp01(lt / 0.22));
        const fadeOut = 1 - easeOutCubic(clamp01((t - 1.65) / 0.68));
        const alpha = fadeIn * fadeOut;
        if (alpha <= 0.01) continue;

        const dist = travel * b.speed * 1.35;
        const sway = Math.sin(lt * b.swayFreq + b.flapPhase) * b.swayAmp;
        const perpX = -Math.sin(b.angle);
        const perpY = Math.cos(b.angle);

        const bx = originX + Math.cos(b.angle) * dist + perpX * sway;
        const by = originY + Math.sin(b.angle) * dist + perpY * sway + b.driftY * travel;

        // Estimate tangent heading for natural flight orientation
        const prevTravel = easeOutCubic(clamp01((lt - 0.025) / 2.05));
        const prevDist = prevTravel * b.speed * 1.35;
        const prevSway = Math.sin((lt - 0.025) * b.swayFreq + b.flapPhase) * b.swayAmp;
        const px = originX + Math.cos(b.angle) * prevDist + perpX * prevSway;
        const py = originY + Math.sin(b.angle) * prevDist + perpY * prevSway + b.driftY * prevTravel;
        const heading = Math.atan2(by - py, bx - px);

        const scalePop = 0.35 + 0.72 * easeOutCubic(clamp01(lt / 0.42));
        drawLuminousButterfly(
          ctx,
          bx,
          by,
          b.size * scalePop,
          heading,
          lt * b.flapSpeed + b.flapPhase,
          alpha * 0.95,
          b.hue
        );
      }
      ctx.restore();

      // 7. Multi-Depth Celestial Diamond Stars, Soft Golden Bokeh & Fairy Stardust
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const sp of sparks) {
        const lt = t - sp.delay;
        if (lt <= 0) continue;

        const progress = easeOutCubic(clamp01(lt / 1.95));
        const px =
          originX +
          Math.cos(sp.angle + progress * 0.22) * sp.speed * progress;
        const py =
          originY +
          Math.sin(sp.angle + progress * 0.22) * sp.speed * progress +
          sp.driftY * progress;

        const fadeIn = easeOutCubic(clamp01(lt / 0.18));
        const fadeOut = 1 - easeOutCubic(clamp01((t - 1.55) / 0.78));
        const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * sp.twinkleSpeed + sp.twinklePhase));
        const alpha = fadeIn * fadeOut * twinkle;
        if (alpha <= 0.01) continue;

        if (sp.kind === 'star') {
          const tint =
            sp.warmth > 0.5
              ? 'rgba(255, 214, 118, ALPHA)'
              : 'rgba(255, 240, 186, ALPHA)';
          drawFourPointStar(ctx, px, py, sp.size, alpha, t * 0.8 + sp.twinklePhase, tint);
        } else if (sp.kind === 'bokeh') {
          const bGrad = ctx.createRadialGradient(px, py, 0, px, py, sp.size);
          bGrad.addColorStop(0, `rgba(255, 240, 192, ${alpha * 0.36})`);
          bGrad.addColorStop(0.55, `rgba(244, 192, 92, ${alpha * 0.18})`);
          bGrad.addColorStop(1, 'rgba(244, 192, 92, 0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(px, py, sp.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, sp.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 248, 222, ${alpha * 0.85})`;
          ctx.fill();
        }
      }
      ctx.restore();

      if (t < TOTAL_DURATION) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
        completeCbRef.current?.();
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[120] pointer-events-none"
    />
  );
};
