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

export function TarotPalmLights({ videoRef, burst }: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  burst: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstRef = useRef(0);

  useEffect(() => {
    if (burst > 0) burstRef.current = performance.now();
  }, [burst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !video || !ctx) return;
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

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (!video.videoWidth || !width || !height || now - lastFrame < 14) return;
      const delta = Math.min((now - lastFrame) / 1000, .045);
      lastFrame = now;
      const fit = Math.max(width / video.videoWidth, height / video.videoHeight);
      const videoW = video.videoWidth * fit;
      const videoH = video.videoHeight * fit;
      // Matches object-fit: cover and object-position: center 24% on the reader.
      const offsetX = (width - videoW) / 2;
      const offsetY = (height - videoH) * .24;
      const [lx, ly, rx, ry] = trackedPalms(video.currentTime);
      const recent = burstRef.current ? Math.max(0, 1 - (now - burstRef.current) / 1150) : 0;
      const palms = [[lx, ly], [rx, ry]];
      const u = Math.max(.65, width / 570);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      const spawn = now - lastSpawn > (recent > .1 ? 28 : 54);
      sparks = sparks.filter((spark) => now - spark.born < spark.ttl);
      for (const [hand, [px, py]] of palms.entries()) {
        const x = offsetX + px * videoW;
        const y = offsetY + py * videoH;
        const breathe = .86 + .14 * Math.sin(now / 260 + hand * 1.9);

        // Soft warm candlelight aura cupped inside each palm
        const radius = (46 + 34 * recent) * u;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, `rgba(255, 232, 174, ${(.34 + .26 * recent) * breathe})`);
        glow.addColorStop(.28, `rgba(255, 184, 78, ${(.22 + .18 * recent) * breathe})`);
        glow.addColorStop(.64, `rgba(226, 132, 42, ${(.08 + .07 * recent) * breathe})`);
        glow.addColorStop(1, 'rgba(215, 108, 28, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

        // Gentle warm golden light pool reflected downward onto the cards below each palm
        const poolX = x + (hand === 0 ? 18 : -18) * u;
        const poolY = y + 36 * u;
        const poolRx = (58 + 26 * recent) * u;
        const poolRy = (26 + 12 * recent) * u;
        ctx.save();
        ctx.translate(poolX, poolY);
        ctx.scale(1, poolRy / poolRx);
        const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, poolRx);
        pool.addColorStop(0, `rgba(255, 212, 128, ${(.16 + .14 * recent) * breathe})`);
        pool.addColorStop(.5, `rgba(236, 154, 58, ${(.07 + .06 * recent) * breathe})`);
        pool.addColorStop(1, 'rgba(220, 120, 32, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.arc(0, 0, poolRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (spawn && sparks.length < 180) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (6 + Math.random() * (18 + 26 * recent)) * u;
          sparks.push({
            x: x + (Math.random() - .5) * 18 * u,
            y: y + (Math.random() - .5) * 14 * u,
            vx: Math.cos(angle) * speed * .7,
            vy: Math.sin(angle) * speed * .5 - (10 + Math.random() * 10) * u,
            born: now,
            ttl: 950 + Math.random() * 1150,
            size: (.65 + Math.random() * 1.65) * u,
            phase: Math.random() * Math.PI * 2,
            warmth: Math.random(),
            glint: Math.random() > .78,
          });
        }

        const previous = previousPalms[hand] ?? { x, y };
        const distance = Math.hypot(x - previous.x, y - previous.y);
        const dustCount = Math.min(3, Math.floor(distance / (1.8 * u)));
        if (distance < 52 * u) {
          for (let index = 0; index < dustCount && sparks.length < 180; index++) {
            const progress = (index + .5) / dustCount;
            sparks.push({
              x: previous.x + (x - previous.x) * progress + (Math.random() - .5) * 11 * u,
              y: previous.y + (y - previous.y) * progress + (Math.random() - .5) * 9 * u,
              vx: (Math.random() - .5) * 6 * u,
              vy: -(6 + Math.random() * 6) * u,
              born: now,
              ttl: 1100 + Math.random() * 1100,
              size: (.6 + Math.random() * 1.45) * u,
              phase: Math.random() * Math.PI * 2,
              warmth: Math.random(),
              glint: Math.random() > .86,
            });
          }
        }
        if (!previousPalms[hand] || dustCount > 0) previousPalms[hand] = { x, y };
      }
      if (spawn) lastSpawn = now;

      for (const spark of sparks) {
        const life = (now - spark.born) / spark.ttl;
        const twinkle = .72 + .28 * Math.sin(now / 120 + spark.phase);
        const alpha = Math.min(1, life * 6) * (1 - life) ** 1.7 * twinkle;
        spark.x += (spark.vx + Math.sin(now / 380 + spark.phase) * 3.5 * u) * delta;
        spark.y += spark.vy * delta;
        spark.vy += delta * 5.5 * u;

        const r = spark.size * 2.4;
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

        // Delicate optical cross-glint on select embers only
        if (spark.glint && alpha > .22) {
          const arm = spark.size * 2.9;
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
