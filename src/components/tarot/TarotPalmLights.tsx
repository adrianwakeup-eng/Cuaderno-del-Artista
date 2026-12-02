import React, { useEffect, useRef } from 'react';

// Palm centers measured from the forward half of the 834 × 1112 video.
// The second half runs in reverse, so both directions share the same landmarks.
const palmTrack = [
  [0, .207, .763, .795, .757],
  [.5, .217, .769, .783, .771],
  [1, .230, .765, .781, .765],
  [1.5, .235, .763, .781, .764],
  [2, .222, .700, .797, .695],
  [2.5, .206, .686, .817, .687],
  [3, .177, .732, .832, .752],
  [3.5, .158, .779, .850, .793],
  [4, .165, .808, .857, .819],
  [4.5, .177, .812, .856, .831],
  [5, .188, .821, .853, .831],
  [5.37, .191, .823, .854, .832],
];

// Normalized card anchor centers inside .tarot-table for soft interactive light beams
const cardAnchors: readonly [number, number][] = [
  [.30, .91],
  [.50, .91],
  [.70, .91],
];

function trackedPalms(seconds: number) {
  const forward = Math.min(seconds, 322 / 30 - seconds);
  const next = palmTrack.findIndex(([time]) => time > forward);
  if (next <= 0) return palmTrack[next === 0 ? 0 : palmTrack.length - 1].slice(1);
  const [start, ...from] = palmTrack[next - 1];
  const [end, ...to] = palmTrack[next];
  const m = (forward - start) / (end - start);
  return from.map((value, i) => value + (to[i] - value) * m);
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  ttl: number;
  size: number;
  phase: number;
  warmth: number;
  glint: boolean;
}

export function TarotPalmLights({ videoRef, playing, burst, hoveredCard }: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  playing: boolean;
  burst: number;
  hoveredCard: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstRef = useRef(0);
  const hoveredRef = useRef<number | null>(hoveredCard);
  const playingRef = useRef(playing);
  const hoverSmoothRef = useRef<[number, number, number]>([0, 0, 0]);

  hoveredRef.current = hoveredCard;
  playingRef.current = playing;

  useEffect(() => {
    if (burst > 0) burstRef.current = performance.now();
  }, [burst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let lastFrame = 0;
    let lastSpawn = 0;
    let width = 0;
    let height = 0;
    let scale = 1;
    let sparks: Spark[] = [];
    let previousPalms: { x: number; y: number }[] = [];

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      scale = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      sparks = [];
      previousPalms = [];
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const drawLightBeam = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      baseWidth: number,
      tipWidth: number,
      intensity: number
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, `rgba(255, 236, 182, ${intensity * 0.9})`);
      grad.addColorStop(0.45, `rgba(255, 198, 96, ${intensity * 0.55})`);
      grad.addColorStop(0.85, `rgba(242, 166, 68, ${intensity * 0.28})`);
      grad.addColorStop(1, 'rgba(226, 134, 42, 0)');

      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x1 + nx * baseWidth, y1 + ny * baseWidth);
      ctx.lineTo(x2 + nx * tipWidth, y2 + ny * tipWidth);
      ctx.lineTo(x2 - nx * tipWidth, y2 - ny * tipWidth);
      ctx.lineTo(x1 - nx * baseWidth, y1 - ny * baseWidth);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (!width || !height || now - lastFrame < 14) return;
      const delta = Math.min((now - lastFrame) / 1000, .045);
      lastFrame = now;

      const video = videoRef.current;
      const hasVideo = Boolean(playingRef.current && video && video.videoWidth);
      const sourceW = hasVideo && video ? video.videoWidth : 928;
      const sourceH = hasVideo && video ? video.videoHeight : 1152;
      const fit = Math.max(width / sourceW, height / sourceH);
      const videoW = sourceW * fit;
      const videoH = sourceH * fit;
      // Matches object-fit: cover and object-position: center 24% on the reader.
      const offsetX = (width - videoW) / 2;
      const offsetY = (height - videoH) * .24;

      const [lx, ly, rx, ry] = hasVideo && video
        ? trackedPalms(video.currentTime)
        : [.222, .760, .778, .756];

      const recent = burstRef.current ? Math.max(0, 1 - (now - burstRef.current) / 1200) : 0;
      const palms: [number, number][] = [
        [offsetX + lx * videoW, offsetY + ly * videoH],
        [offsetX + rx * videoW, offsetY + ry * videoH],
      ];
      const u = Math.max(.65, width / 570);

      // Smoothly interpolate hover intensity per card for silky interactive light beams
      const smooth = hoverSmoothRef.current;
      for (let i = 0; i < 3; i++) {
        const target = hoveredRef.current === i ? 1 : 0;
        smooth[i] += (target - smooth[i]) * Math.min(1, delta * 9);
      }

      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      // 1. Volumetric descending golden candlelight beams from palms toward the 3 cards
      const breatheAll = .88 + .12 * Math.sin(now / 420);
      for (let cardIdx = 0; cardIdx < 3; cardIdx++) {
        const [cxNorm, cyNorm] = cardAnchors[cardIdx];
        const cx = cxNorm * width;
        const cy = cyNorm * height;
        const hoverAmt = smooth[cardIdx];

        // Ambient connection (left palm -> left/center, right palm -> right/center)
        const leftWeight = cardIdx === 0 ? 1 : cardIdx === 1 ? 0.55 : 0.18;
        const rightWeight = cardIdx === 2 ? 1 : cardIdx === 1 ? 0.55 : 0.18;

        const leftIntensity = (0.048 * leftWeight + hoverAmt * 0.12 * (cardIdx === 2 ? 0.55 : 1) + recent * 0.08) * breatheAll;
        const rightIntensity = (0.048 * rightWeight + hoverAmt * 0.12 * (cardIdx === 0 ? 0.55 : 1) + recent * 0.08) * breatheAll;

        if (leftIntensity > 0.015) {
          drawLightBeam(
            palms[0][0],
            palms[0][1] + 6 * u,
            cx,
            cy,
            (11 + hoverAmt * 5) * u,
            (36 + hoverAmt * 14) * u,
            leftIntensity
          );
        }
        if (rightIntensity > 0.015) {
          drawLightBeam(
            palms[1][0],
            palms[1][1] + 6 * u,
            cx,
            cy,
            (11 + hoverAmt * 5) * u,
            (36 + hoverAmt * 14) * u,
            rightIntensity
          );
        }

        // Soft warm golden light pool kissing the card surface when hovered or revealed
        const poolAlpha = (0.065 + hoverAmt * 0.16 + recent * 0.1) * breatheAll;
        const poolRx = (54 + hoverAmt * 18) * u;
        const poolRy = (22 + hoverAmt * 7) * u;
        ctx.save();
        ctx.translate(cx, cy - 4 * u);
        ctx.scale(1, poolRy / poolRx);
        const cardPool = ctx.createRadialGradient(0, 0, 0, 0, 0, poolRx);
        cardPool.addColorStop(0, `rgba(255, 224, 146, ${poolAlpha})`);
        cardPool.addColorStop(0.55, `rgba(238, 162, 62, ${poolAlpha * 0.45})`);
        cardPool.addColorStop(1, 'rgba(218, 118, 30, 0)');
        ctx.fillStyle = cardPool;
        ctx.beginPath();
        ctx.arc(0, 0, poolRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Warm candlelight palm cup aura + drifting golden dust
      const anyHover = Math.max(smooth[0], smooth[1], smooth[2]);
      const spawn = now - lastSpawn > (recent > .1 || anyHover > .3 ? 28 : 50);
      sparks = sparks.filter((spark) => now - spark.born < spark.ttl);

      for (const [hand, [x, y]] of palms.entries()) {
        const breathe = .86 + .14 * Math.sin(now / 260 + hand * 1.9);
        const boost = recent * 0.9 + anyHover * 0.35;
        const radius = (44 + 30 * boost) * u;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, `rgba(255, 234, 178, ${(.34 + .24 * boost) * breathe})`);
        glow.addColorStop(.28, `rgba(255, 186, 80, ${(.22 + .16 * boost) * breathe})`);
        glow.addColorStop(.64, `rgba(226, 134, 44, ${(.08 + .07 * boost) * breathe})`);
        glow.addColorStop(1, 'rgba(215, 108, 28, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

        if (spawn && sparks.length < 185) {
          // Drift half the motes softly toward the cards, half gently upward like warm embers
          const targetIdx = hoveredRef.current ?? (hand === 0 ? 0 : 2);
          const toCard = Math.random() < (hoveredRef.current !== null ? 0.62 : 0.44);
          let vx: number;
          let vy: number;
          if (toCard) {
            const tx = cardAnchors[targetIdx][0] * width + (Math.random() - .5) * 44 * u;
            const ty = cardAnchors[targetIdx][1] * height;
            const dx = tx - x;
            const dy = ty - y;
            const d = Math.hypot(dx, dy) || 1;
            const speed = (28 + Math.random() * 28) * u;
            vx = (dx / d) * speed;
            vy = (dy / d) * speed;
          } else {
            const angle = Math.random() * Math.PI * 2;
            const speed = (6 + Math.random() * (16 + 22 * boost)) * u;
            vx = Math.cos(angle) * speed * .7;
            vy = Math.sin(angle) * speed * .45 - (9 + Math.random() * 10) * u;
          }
          sparks.push({
            x: x + (Math.random() - .5) * 18 * u,
            y: y + (Math.random() - .5) * 14 * u,
            vx,
            vy,
            born: now,
            ttl: 950 + Math.random() * 1150,
            size: (.62 + Math.random() * 1.55) * u,
            phase: Math.random() * Math.PI * 2,
            warmth: Math.random(),
            glint: Math.random() > .78,
          });
        }

        const previous = previousPalms[hand] ?? { x, y };
        const distance = Math.hypot(x - previous.x, y - previous.y);
        const dustCount = Math.min(3, Math.floor(distance / (1.8 * u)));
        if (distance < 52 * u) {
          for (let index = 0; index < dustCount && sparks.length < 185; index++) {
            const progress = (index + .5) / dustCount;
            sparks.push({
              x: previous.x + (x - previous.x) * progress + (Math.random() - .5) * 11 * u,
              y: previous.y + (y - previous.y) * progress + (Math.random() - .5) * 9 * u,
              vx: (Math.random() - .5) * 6 * u,
              vy: -(5 + Math.random() * 6) * u,
              born: now,
              ttl: 1050 + Math.random() * 1050,
              size: (.58 + Math.random() * 1.4) * u,
              phase: Math.random() * Math.PI * 2,
              warmth: Math.random(),
              glint: Math.random() > .86,
            });
          }
        }
        if (!previousPalms[hand] || dustCount > 0) previousPalms[hand] = { x, y };
      }
      if (spawn) lastSpawn = now;

      // 3. Render warm optical bokeh embers
      for (const spark of sparks) {
        const life = (now - spark.born) / spark.ttl;
        const twinkle = .72 + .28 * Math.sin(now / 120 + spark.phase);
        const alpha = Math.min(1, life * 6) * (1 - life) ** 1.7 * twinkle;
        spark.x += (spark.vx + Math.sin(now / 380 + spark.phase) * 3.2 * u) * delta;
        spark.y += spark.vy * delta;
        spark.vy += delta * 4.5 * u;

        const r = spark.size * 2.35;
        const ember = ctx.createRadialGradient(spark.x, spark.y, 0, spark.x, spark.y, r);
        const core = spark.warmth > .5
          ? `rgba(255, 244, 206, ${alpha * .92})`
          : `rgba(255, 224, 152, ${alpha * .88})`;
        const mid = `rgba(255, 178, 72, ${alpha * .45})`;
        ember.addColorStop(0, core);
        ember.addColorStop(.38, mid);
        ember.addColorStop(1, 'rgba(232, 130, 36, 0)');
        ctx.fillStyle = ember;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (spark.glint && alpha > .22) {
          const arm = spark.size * 2.8;
          ctx.save();
          ctx.translate(spark.x, spark.y);
          ctx.strokeStyle = `rgba(255, 240, 198, ${alpha * .52})`;
          ctx.lineWidth = Math.max(.55, spark.size * .34);
          ctx.beginPath();
          ctx.moveTo(-arm, 0);
          ctx.lineTo(arm, 0);
          ctx.moveTo(0, -arm);
          ctx.lineTo(0, arm);
          ctx.stroke();
          ctx.restore();
        }
      }
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [videoRef]);

  return <canvas ref={canvasRef} className="tarot-palm-canvas" aria-hidden="true" />;
}
