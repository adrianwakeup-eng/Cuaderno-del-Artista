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

// Fallback normalized card centers inside .tarot-table if DOM rects are temporarily unavailable
const fallbackCardAnchors: readonly [number, number][] = [
  [.33, .90],
  [.50, .90],
  [.67, .90],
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

function quadPoint(
  x0: number, y0: number,
  cx: number, cy: number,
  x1: number, y1: number,
  t: number
): [number, number] {
  const inv = 1 - t;
  return [
    inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
    inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
  ];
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
  /** If >= 0, spark rides along an active palm->card energy stream */
  stream?: {
    hand: number;
    card: number;
    t: number;
    speed: number;
    lateral: number;
    freq: number;
  };
}

interface CardTarget {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export function TarotPalmLights({
  videoRef,
  cardRefs,
  playing,
  burst,
  burstCard,
  hoveredCard,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cardRefs: React.RefObject<(HTMLSpanElement | null)[]>;
  playing: boolean;
  burst: number;
  burstCard: number | null;
  hoveredCard: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstRef = useRef<{ time: number; card: number | null }>({ time: 0, card: null });
  const hoveredRef = useRef<number | null>(hoveredCard);
  const playingRef = useRef(playing);
  const hoverSmoothRef = useRef<[number, number, number]>([0, 0, 0]);

  hoveredRef.current = hoveredCard;
  playingRef.current = playing;

  useEffect(() => {
    if (burst > 0) {
      burstRef.current = { time: performance.now(), card: burstCard };
    }
  }, [burst, burstCard]);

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
      scale = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      sparks = [];
      previousPalms = [];
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const getControlPoint = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      handIdx: number,
      now: number,
      u: number
    ): [number, number] => {
      const midX = (x1 + x2) * 0.5;
      const midY = (y1 + y2) * 0.5;
      const sway = Math.sin(now * 0.0022 + handIdx * 2.1) * 9 * u;
      // Gentle magical downward-outward arc from open palm down onto the card
      const archLift = -Math.max(18, Math.abs(x2 - x1) * 0.16) - 10 * u;
      const sideBias = (handIdx === 0 ? -1 : 1) * 8 * u;
      return [midX + sideBias + sway, midY + archLift];
    };

    const drawMysticStream = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      handIdx: number,
      intensity: number,
      now: number,
      u: number
    ) => {
      if (intensity <= 0.01) return;
      const [cpx, cpy] = getControlPoint(x1, y1, x2, y2, handIdx, now, u);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      // 1. Wide soft volumetric golden aura veil along the curved path
      const veilGrad = ctx.createLinearGradient(x1, y1, x2, y2);
      veilGrad.addColorStop(0, `rgba(255, 238, 186, ${intensity * 0.55})`);
      veilGrad.addColorStop(0.35, `rgba(255, 206, 108, ${intensity * 0.36})`);
      veilGrad.addColorStop(0.75, `rgba(255, 192, 92, ${intensity * 0.34})`);
      veilGrad.addColorStop(1, `rgba(255, 232, 165, ${intensity * 0.42})`);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer wide atmospheric beam
      ctx.strokeStyle = veilGrad;
      ctx.lineWidth = (22 + intensity * 14) * u;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
      ctx.stroke();

      // Middle warm golden ribbon
      const midGrad = ctx.createLinearGradient(x1, y1, x2, y2);
      midGrad.addColorStop(0, `rgba(255, 248, 218, ${intensity * 0.78})`);
      midGrad.addColorStop(0.5, `rgba(255, 212, 118, ${intensity * 0.62})`);
      midGrad.addColorStop(1, `rgba(255, 244, 200, ${intensity * 0.75})`);
      ctx.strokeStyle = midGrad;
      ctx.lineWidth = (7.5 + intensity * 5.5) * u;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
      ctx.stroke();

      // 2. Twin undulating silk energy filaments visibly flowing from palm -> card
      const steps = 26;
      for (let strand = 0; strand < 2; strand++) {
        const phaseOffset = strand * Math.PI + handIdx * 1.4;
        const ampBase = (strand === 0 ? 5.2 : 3.6) * u * (0.65 + intensity * 0.55);
        const strandGrad = ctx.createLinearGradient(x1, y1, x2, y2);
        strandGrad.addColorStop(0, `rgba(255, 252, 232, ${intensity * (strand === 0 ? 0.92 : 0.68)})`);
        strandGrad.addColorStop(0.5, `rgba(255, 224, 140, ${intensity * (strand === 0 ? 0.82 : 0.56)})`);
        strandGrad.addColorStop(1, `rgba(255, 248, 214, ${intensity * (strand === 0 ? 0.88 : 0.62)})`);

        ctx.strokeStyle = strandGrad;
        ctx.lineWidth = (strand === 0 ? 2.1 : 1.35) * u;
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const [px, py] = quadPoint(x1, y1, cpx, cpy, x2, y2, t);
          // Taper wave smoothly to 0 at both palm and card endpoints
          const envelope = Math.sin(t * Math.PI);
          const wave = Math.sin(t * 9.5 - now * 0.0068 + phaseOffset) * ampBase * envelope;
          const sx = px + nx * wave;
          const sy = py + ny * wave;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // 3. Traveling luminous pulse orbs gliding down the stream (palm -> card)
      for (let orb = 0; orb < 3; orb++) {
        const travelT = ((now * 0.00085 + orb / 3 + handIdx * 0.17) % 1);
        const [ox, oy] = quadPoint(x1, y1, cpx, cpy, x2, y2, travelT);
        const orbAlpha = Math.sin(travelT * Math.PI) * intensity * 0.85;
        const orbR = (5.5 + intensity * 4) * u;
        const orbGrad = ctx.createRadialGradient(ox, oy, 0, ox, oy, orbR);
        orbGrad.addColorStop(0, `rgba(255, 254, 240, ${orbAlpha})`);
        orbGrad.addColorStop(0.42, `rgba(255, 216, 124, ${orbAlpha * 0.58})`);
        orbGrad.addColorStop(1, 'rgba(255, 178, 68, 0)');
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const measureCardTargets = (): CardTarget[] => {
      const canvasRect = canvas.getBoundingClientRect();
      const refs = cardRefs.current ?? [];
      return [0, 1, 2].map((idx) => {
        const el = refs[idx];
        if (el && canvasRect.width > 0 && canvasRect.height > 0) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 4 && rect.height > 4) {
            return {
              x: rect.left - canvasRect.left + rect.width * 0.5,
              y: rect.top - canvasRect.top + rect.height * 0.46,
              rx: rect.width * 0.68,
              ry: Math.max(16, rect.height * 0.48),
            };
          }
        }
        const [fx, fy] = fallbackCardAnchors[idx];
        return {
          x: fx * width,
          y: fy * height,
          rx: 56 * Math.max(0.65, width / 570),
          ry: 24 * Math.max(0.65, width / 570),
        };
      });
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

      const burstAge = burstRef.current.time ? now - burstRef.current.time : 9999;
      const recent = burstAge < 1100 ? Math.max(0, 1 - burstAge / 1100) : 0;
      const recentCard = recent > 0 ? burstRef.current.card : null;

      const palms: [number, number][] = [
        [offsetX + lx * videoW, offsetY + ly * videoH],
        [offsetX + rx * videoW, offsetY + ry * videoH],
      ];
      const cards = measureCardTargets();
      const u = Math.max(.65, width / 570);

      // Smoothly interpolate hover/selection intensity per card
      const smooth = hoverSmoothRef.current;
      for (let i = 0; i < 3; i++) {
        const isHovered = hoveredRef.current === i;
        const isBursting = recentCard === i && recent > 0.1;
        const target = isHovered ? 1 : isBursting ? recent : 0;
        smooth[i] += (target - smooth[i]) * Math.min(1, delta * (target > smooth[i] ? 11 : 7));
      }

      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      const breatheAll = .90 + .10 * Math.sin(now / 380);
      const anyActive = Math.max(smooth[0], smooth[1], smooth[2]);

      // 1. Hand-to-card magical golden energy streams & card surface illumination
      for (let cardIdx = 0; cardIdx < 3; cardIdx++) {
        const card = cards[cardIdx];
        const active = smooth[cardIdx];
        const burstBoost = recentCard === cardIdx ? recent * 0.55 : 0;

        // Ambient whisper when idle; rich unmistakable flowing stream when hovering/selecting!
        const leftReach = cardIdx === 0 ? 1.0 : cardIdx === 1 ? 0.86 : 0.28;
        const rightReach = cardIdx === 2 ? 1.0 : cardIdx === 1 ? 0.86 : 0.28;

        const idleFactor = (1 - anyActive * 0.72) * 0.09;
        const leftIntensity =
          (idleFactor * (cardIdx === 0 ? 1 : 0.35) + (active * 0.72 + burstBoost) * leftReach) * breatheAll;
        const rightIntensity =
          (idleFactor * (cardIdx === 2 ? 1 : 0.35) + (active * 0.72 + burstBoost) * rightReach) * breatheAll;

        if (leftIntensity > 0.025) {
          drawMysticStream(palms[0][0], palms[0][1], card.x, card.y, 0, Math.min(1, leftIntensity), now, u);
        }
        if (rightIntensity > 0.025) {
          drawMysticStream(palms[1][0], palms[1][1], card.x, card.y, 1, Math.min(1, rightIntensity), now, u);
        }

        // Radiant golden halo kissing the exact card surface when hovered/selected
        const poolAlpha = (0.045 * (1 - anyActive * 0.5) + active * 0.42 + burstBoost * 0.45) * breatheAll;
        if (poolAlpha > 0.02) {
          const rxPool = card.rx * (1.05 + active * 0.28);
          const ryPool = card.ry * (0.95 + active * 0.28);
          ctx.save();
          ctx.translate(card.x, card.y);
          ctx.scale(1, ryPool / Math.max(1, rxPool));
          const cardPool = ctx.createRadialGradient(0, 0, 0, 0, 0, rxPool);
          cardPool.addColorStop(0, `rgba(255, 246, 206, ${Math.min(0.88, poolAlpha)})`);
          cardPool.addColorStop(0.45, `rgba(255, 204, 102, ${poolAlpha * 0.55})`);
          cardPool.addColorStop(0.82, `rgba(235, 152, 48, ${poolAlpha * 0.18})`);
          cardPool.addColorStop(1, 'rgba(218, 118, 30, 0)');
          ctx.fillStyle = cardPool;
          ctx.beginPath();
          ctx.arc(0, 0, rxPool, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Warm candlelight palm cup aura + directed golden stardust streams
      const spawn = now - lastSpawn > (recent > .1 || anyActive > .2 ? 20 : 46);
      sparks = sparks.filter((spark) => now - spark.born < spark.ttl);

      for (const [hand, [x, y]] of palms.entries()) {
        const breathe = .88 + .12 * Math.sin(now / 260 + hand * 1.9);
        const handFocus =
          hand === 0
            ? Math.max(smooth[0], smooth[1] * 0.9, smooth[2] * 0.35)
            : Math.max(smooth[2], smooth[1] * 0.9, smooth[0] * 0.35);
        const boost = recent * 0.85 + handFocus * 0.72;
        const radius = (44 + 34 * boost) * u;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, `rgba(255, 246, 208, ${Math.min(0.92, (.36 + .40 * boost) * breathe)})`);
        glow.addColorStop(.28, `rgba(255, 198, 92, ${(.24 + .26 * boost) * breathe})`);
        glow.addColorStop(.64, `rgba(232, 144, 48, ${(.09 + .11 * boost) * breathe})`);
        glow.addColorStop(1, 'rgba(215, 108, 28, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

        if (spawn && sparks.length < 220) {
          const activeTarget = hoveredRef.current ?? recentCard;
          const shouldStream =
            activeTarget !== null &&
            ((hand === 0 && activeTarget !== 2) ||
              (hand === 1 && activeTarget !== 0) ||
              Math.random() < 0.35);

          if (shouldStream && activeTarget !== null) {
            // Spawn 2 shimmering motes riding directly along the Bézier light stream into the card!
            const count = 2;
            for (let k = 0; k < count && sparks.length < 220; k++) {
              sparks.push({
                x,
                y,
                vx: 0,
                vy: 0,
                born: now,
                ttl: 680 + Math.random() * 540,
                size: (.78 + Math.random() * 1.65) * u,
                phase: Math.random() * Math.PI * 2,
                warmth: Math.random(),
                glint: Math.random() > .62,
                stream: {
                  hand,
                  card: activeTarget,
                  t: Math.random() * 0.14,
                  speed: 0.95 + Math.random() * 0.75,
                  lateral: (Math.random() - 0.5) * 14 * u,
                  freq: 6 + Math.random() * 4,
                },
              });
            }
          } else {
            // Gentle ambient palm embers drifting softly upward
            const angle = Math.random() * Math.PI * 2;
            const speed = (6 + Math.random() * (14 + 18 * boost)) * u;
            sparks.push({
              x: x + (Math.random() - .5) * 18 * u,
              y: y + (Math.random() - .5) * 14 * u,
              vx: Math.cos(angle) * speed * .65,
              vy: Math.sin(angle) * speed * .4 - (9 + Math.random() * 10) * u,
              born: now,
              ttl: 950 + Math.random() * 1100,
              size: (.62 + Math.random() * 1.45) * u,
              phase: Math.random() * Math.PI * 2,
              warmth: Math.random(),
              glint: Math.random() > .78,
            });
          }
        }

        const previous = previousPalms[hand] ?? { x, y };
        const distance = Math.hypot(x - previous.x, y - previous.y);
        const dustCount = Math.min(3, Math.floor(distance / (1.8 * u)));
        if (distance < 52 * u) {
          for (let index = 0; index < dustCount && sparks.length < 220; index++) {
            const progress = (index + .5) / dustCount;
            sparks.push({
              x: previous.x + (x - previous.x) * progress + (Math.random() - .5) * 11 * u,
              y: previous.y + (y - previous.y) * progress + (Math.random() - .5) * 9 * u,
              vx: (Math.random() - .5) * 6 * u,
              vy: -(5 + Math.random() * 6) * u,
              born: now,
              ttl: 1050 + Math.random() * 1050,
              size: (.58 + Math.random() * 1.35) * u,
              phase: Math.random() * Math.PI * 2,
              warmth: Math.random(),
              glint: Math.random() > .86,
            });
          }
        }
        if (!previousPalms[hand] || dustCount > 0) previousPalms[hand] = { x, y };
      }
      if (spawn) lastSpawn = now;

      // 3. Render warm optical bokeh embers & stream-riding stardust
      for (const spark of sparks) {
        const life = (now - spark.born) / spark.ttl;
        const twinkle = .74 + .26 * Math.sin(now / 110 + spark.phase);
        let alpha = Math.min(1, life * 6) * (1 - life) ** 1.55 * twinkle;

        if (spark.stream) {
          spark.stream.t = Math.min(1, spark.stream.t + delta * spark.stream.speed);
          const p = palms[spark.stream.hand];
          const c = cards[spark.stream.card];
          const [cpx, cpy] = getControlPoint(p[0], p[1], c.x, c.y, spark.stream.hand, now, u);
          const [bx, by] = quadPoint(p[0], p[1], cpx, cpy, c.x, c.y, spark.stream.t);
          const dx = c.x - p[0];
          const dy = c.y - p[1];
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;
          const env = Math.sin(spark.stream.t * Math.PI);
          const swirl =
            spark.stream.lateral * env +
            Math.sin(spark.stream.t * spark.stream.freq - now * 0.008 + spark.phase) * 5.5 * u * env;
          spark.x = bx + nx * swirl;
          spark.y = by + ny * swirl;
          alpha = Math.min(1, spark.stream.t * 5) * Math.max(0, 1 - Math.pow(spark.stream.t, 2.6)) * twinkle;
        } else {
          spark.x += (spark.vx + Math.sin(now / 380 + spark.phase) * 3.2 * u) * delta;
          spark.y += spark.vy * delta;
          spark.vy += delta * 4.2 * u;
        }

        if (alpha <= 0.01) continue;
        const r = spark.size * 2.4;
        const ember = ctx.createRadialGradient(spark.x, spark.y, 0, spark.x, spark.y, r);
        const core = spark.warmth > .45
          ? `rgba(255, 249, 222, ${alpha * .96})`
          : `rgba(255, 228, 162, ${alpha * .92})`;
        const mid = `rgba(255, 184, 78, ${alpha * .52})`;
        ember.addColorStop(0, core);
        ember.addColorStop(.38, mid);
        ember.addColorStop(1, 'rgba(232, 130, 36, 0)');
        ctx.fillStyle = ember;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (spark.glint && alpha > .22) {
          const arm = spark.size * 3.1;
          ctx.save();
          ctx.translate(spark.x, spark.y);
          ctx.strokeStyle = `rgba(255, 246, 212, ${alpha * .65})`;
          ctx.lineWidth = Math.max(.6, spark.size * .36);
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
  }, [videoRef, cardRefs]);

  return <canvas ref={canvasRef} className="tarot-palm-canvas" aria-hidden="true" />;
}
