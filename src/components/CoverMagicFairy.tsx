import React, { useEffect, useRef, useState } from 'react';
import fairyWeaver from '../assets/images/crochet-fairy-front.webp';
import fairyProfile from '../assets/images/crochet-fairy-profile.webp';
import fairyReaching from '../assets/images/crochet-fairy-reach.webp';
import fairyWingImg from '../assets/images/fairy_emerald_wing_1795185391561.jpg';
import { applyDetailSuperResolutionPass } from '../utils/ultraHdImageEngine';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function makeLayerDataUrl(w: number, h: number, data: Uint8ClampedArray): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const imgData = ctx.createImageData(w, h);
  imgData.data.set(data);
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

function extractSplitGossamerWings(
  img: HTMLImageElement
): { foreWingUrl: string; hindWingUrl: string } {
  const maxDim = 880;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { foreWingUrl: img.src, hindWingUrl: '' };

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  // Sharpen fine dragonfly/gossamer wing venation & iridescence
  applyDetailSuperResolutionPass(canvas, {
    sharpness: 0.88,
    clarity: 0.11,
    vibrance: 0.10,
    edgeThreshold: 1.7,
  });

  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let headIdx = 0;
  let tailIdx = 0;

  const tryPush = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    const r = d[p];
    const g = d[p + 1];
    const b = d[p + 2];
    const minC = Math.min(r, g, b);
    const chroma = Math.max(r, g, b) - minC;
    if (minC > 224 && chroma < 24) {
      visited[idx] = 1;
      queue[tailIdx++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (headIdx < tailIdx) {
    const cur = queue[headIdx++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0) tryPush(cx - 1, cy);
    if (cx < w - 1) tryPush(cx + 1, cy);
    if (cy > 0) tryPush(cx, cy - 1);
    if (cy < h - 1) tryPush(cx, cy + 1);
  }

  const foreData = new Uint8ClampedArray(w * h * 4);
  const hindData = new Uint8ClampedArray(w * h * 4);

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const i = y * w + x;
      const p = i * 4;
      if (visited[i]) continue;

      let r = d[p];
      let g = d[p + 1];
      let b = d[p + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      let alpha = 248;
      if (lum > 212 && chroma < 40) {
        const aNorm = clamp((254 - lum) / 48 + chroma / 46, 0.16, 0.90);
        r = clamp(Math.round((r - (1 - aNorm) * 255) / aNorm), 0, 255);
        g = clamp(Math.round((g - (1 - aNorm) * 255) / aNorm), 0, 255);
        b = clamp(Math.round((b - (1 - aNorm) * 255) / aNorm), 0, 255);
        alpha = Math.round(aNorm * 255);
      } else {
        // Stained-glass gossamer translucency: dark emerald veins stay crisp (~248),
        // luminous sunlit membrane cells breathe translucently (182..232) so background shines through
        const membraneFactor = smoothstep(95, 205, lum);
        alpha = Math.round(248 - membraneFactor * 58);
        // Subtle sunlit gold-emerald iridescence on bright translucent wing cells
        if (membraneFactor > 0.35 && g > r) {
          r = clamp(Math.round(r + membraneFactor * 14), 0, 255);
          g = clamp(Math.round(g + membraneFactor * 10), 0, 255);
        }
      }

      // Clean diagonal split right down the hinge & natural gap between forewing and hindwing
      const splitY = 0.576 + Math.max(0, nx - 0.17) * 0.085;
      const feather = nx < 0.28 ? 0.014 : 0.006;
      const separation = smoothstep(.22, .48, nx) * .012;
      const hindWeight = smoothstep(splitY + separation - feather, splitY + separation + feather, ny);
      const foreWeight = 1 - smoothstep(splitY - separation - feather, splitY - separation + feather, ny);

      if (foreWeight > 0.01) {
        foreData[p] = r;
        foreData[p + 1] = g;
        foreData[p + 2] = b;
        foreData[p + 3] = Math.round(alpha * foreWeight);
      }
      if (hindWeight > 0.01) {
        hindData[p] = r;
        hindData[p + 1] = g;
        hindData[p + 2] = b;
        hindData[p + 3] = Math.round(alpha * hindWeight);
      }
    }
  }

  return {
    foreWingUrl: makeLayerDataUrl(w, h, foreData),
    hindWingUrl: makeLayerDataUrl(w, h, hindData),
  };
}

export const ButterflyWingsIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M11.4 11.4C9.4 6.2 4.5 3.6 2.6 5.2C1.1 6.5 2.1 10.6 5.3 12.1C7.4 13.1 9.8 12.6 11.4 11.4Z"
      fill="currentColor"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M12.6 11.4C14.6 6.2 19.5 3.6 21.4 5.2C22.9 6.5 21.9 10.6 18.7 12.1C16.6 13.1 14.2 12.6 12.6 11.4Z"
      fill="currentColor"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M11.3 12.6C8.7 12.8 5.4 14.6 5.4 17.2C5.4 19.1 7.6 19.8 9.4 18.5C10.7 17.5 11.3 15.1 11.3 12.6Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M12.7 12.6C15.3 12.8 18.6 14.6 18.6 17.2C18.6 19.1 16.4 19.8 14.6 18.5C13.3 17.5 12.7 15.1 12.7 12.6Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M12 7.5V17.8M12 7.8C11.4 6.2 10.6 5.1 9.8 4.4M12 7.8C12.6 6.2 13.4 5.1 14.2 4.4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

function easeFlight(start: number, end: number, time: number) {
  const t = clamp((time - start) / (end - start), 0, 1);
  return t * t * t * (10 + t * (-15 + 6 * t));
}

const DESK_WIDTH = 1376;
const DESK_HEIGHT = 768;
const CYCLE_DURATION = 20;
const STITCH_PATHS = [
  'M 758 133 C 743 92 750 52 779 29 C 803 11 830 11 855 15',
  'M 1175 14 C 1214 9 1247 13 1256 42 C 1266 72 1251 95 1263 126',
  'M 757 623 C 746 666 742 711 769 738 C 790 759 825 753 851 754',
  'M 1165 753 C 1192 759 1233 755 1252 732 C 1271 711 1262 678 1270 647',
];
const FAIRY_SCALE = 1.25;
const THREAD_COLORS = ['#f4ce85', '#eab98e', '#dc9da7', '#f7d8a6'];

const WING_SIZE = 116;
const WING_HINGE_X = WING_SIZE * .166;

function wingTransform(index: number, heading: number, lift: number, phase: number, reach: number) {
  const side = index < 2 ? -1 : 1;
  const lower = index % 2 === 1;
  const depth = Math.abs(heading);
  const beat = Math.sin(phase - (lower ? .55 : 0) + side * .12);
  const spread = .86 - depth * .52 + beat * (.09 + lift * .06);
  const sweep = heading * (lower ? -38 : 32);
  const tilt = (lower ? 5 : -6) + beat * (9 + lift * 4);
  const rootX = side * (7 - depth * 5) - 10 * heading - 3 * reach;
  const rootY = (lower ? -42 : -48) + reach * 9;
  return `translate(${rootX} ${rootY}) skewX(${sweep}) rotate(${side * tilt}) scale(${side * spread} 1)`;
}

const POSES = [
  { image: fairyWeaver, mirror: false, shoes: 'M0 0H640V620H406L401 629Q407 645 423 655L443 669Q447 677 444 686Q437 695 419 692L359 690Q350 688 352 676L353 646L359 630L357 620H281L278 628L288 647L295 674Q304 685 303 693Q295 698 268 697Q247 698 245 687L245 653L249 620H0Z' },
  { image: fairyProfile, mirror: true, shoes: 'M0 0H640V620H320L315 630Q329 645 347 658L378 675Q383 680 381 687Q374 697 344 697L267 694Q264 691 265 679L266 654L273 647L277 620H0Z' },
  { image: fairyProfile, mirror: false, shoes: 'M0 0H640V620H320L315 630Q329 645 347 658L378 675Q383 680 381 687Q374 697 344 697L267 694Q264 691 265 679L266 654L273 647L277 620H0Z' },
  { image: fairyReaching, mirror: true, shoes: 'M0 0H640V620H371L366 630Q373 646 393 657L414 674Q420 680 417 688Q407 696 370 694L323 690Q311 688 312 675L313 648L321 636L326 620H218L216 628Q229 638 232 655L242 681Q247 690 241 696Q229 700 198 696Q175 694 173 685L177 655L184 629L185 620H0Z' },
];

function chainPattern(path: SVGPathElement) {
  const length = path.getTotalLength();
  const loops: string[] = [];
  const leaves: string[] = [];
  for (let distance = 3; distance + 9 < length; distance += 7) {
    const start = path.getPointAtLength(distance);
    const end = path.getPointAtLength(distance + 9);
    const x = end.x - start.x;
    const y = end.y - start.y;
    const normalX = -y / 2.5;
    const normalY = x / 2.5;
    loops.push(`M${start.x} ${start.y} C${start.x + normalX} ${start.y + normalY} ${end.x + normalX} ${end.y + normalY} ${end.x} ${end.y} Q${start.x + x / 2 - normalX} ${start.y + y / 2 - normalY} ${start.x} ${start.y}`);
    if (loops.length % 4 === 2) {
      const side = loops.length % 8 === 2 ? -1 : 1;
      const nx = normalX * side;
      const ny = normalY * side;
      leaves.push(`M${start.x} ${start.y} Q${start.x + nx * 2} ${start.y + ny * 2} ${end.x + nx * 3} ${end.y + ny * 3} Q${end.x + nx * .75} ${end.y + ny * .75} ${start.x} ${start.y}`);
    }
  }
  return { loops: loops.join(' '), leaves: leaves.join(' ') };
}
let wingsPromise: Promise<ReturnType<typeof extractSplitGossamerWings>> | undefined;

export function CoverMagicFairy({ isFlying }: { isFlying: boolean }) {
  const stageRef = useRef<SVGSVGElement>(null);
  const fairyRef = useRef<SVGGElement>(null);
  const bodyRef = useRef<SVGGElement>(null);
  const poseRefs = useRef<(SVGGElement | null)[]>([]);
  const legRefs = useRef<(SVGGElement | null)[]>([]);
  const [patterns, setPatterns] = useState<ReturnType<typeof chainPattern>[]>([]);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const threadRef = useRef<SVGPathElement>(null);
  const wingRefs = useRef<(SVGImageElement | null)[]>([]);
  const stitchRefs = useRef<(SVGPathElement | null)[]>([]);
  const clock = useRef(0);
  const wingPhase = useRef(0);
  const [wings, setWings] = useState<ReturnType<typeof extractSplitGossamerWings> | null>(null);

  useEffect(() => {
    setPatterns(stitchRefs.current.flatMap((path) => path ? [chainPattern(path)] : []));
    let mounted = true;
    wingsPromise ??= loadImage(fairyWingImg).then(extractSplitGossamerWings);
    void wingsPromise.then((assets) => {
      if (mounted) setWings(assets);
    }).catch(() => { wingsPromise = undefined; });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !isFlying) return;
    const stitchLengths = stitchRefs.current.map((path) => path?.getTotalLength() ?? 0);
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let last = 0;
    let visibleWidth = DESK_WIDTH;
    const measureViewport = () => {
      visibleWidth = Math.min(DESK_WIDTH, stage.clientWidth * DESK_HEIGHT / Math.max(1, stage.clientHeight));
    };
    measureViewport();
    const resize = new ResizeObserver(measureViewport);
    resize.observe(stage);

    function tick(now: number) {
      const dt = last ? Math.min(.045, (now - last) / 1000) : 0;
      last = now;
      clock.current += dt;
      const sequence = Math.floor(clock.current / CYCLE_DURATION);
      const index = sequence % STITCH_PATHS.length;
      const phase = clock.current % CYCLE_DURATION;
      const weaving = smoothstep(0, .65, phase) * (1 - smoothstep(7.35, 8, phase));
      const outwardLift = smoothstep(8, 9.4, phase) * (1 - smoothstep(11.1, 12.5, phase));
      const inwardLift = smoothstep(15, 16.4, phase) * (1 - smoothstep(18.6, CYCLE_DURATION, phase));
      const lift = outwardLift + inwardLift;
      const leftEdge = (DESK_WIDTH - visibleWidth) / 2;
      const edgePadding = Math.min(108 * FAIRY_SCALE, visibleWidth / 2);
      const keepInView = (x: number) => clamp(x, leftEdge + edgePadding, DESK_WIDTH - leftEdge - edgePadding);
      const stitch = stitchRefs.current[index];
      const progress = smoothstep(.2, 7.7, phase);
      const point = stitch?.getPointAtLength((stitchLengths[index] ?? 0) * progress);
      const workX = keepInView((point?.x ?? 890) - 38);
      const workY = clamp((point?.y ?? 140) + 67, 144, 645);
      const next = stitchRefs.current[(index + 1) % STITCH_PATHS.length]?.getPointAtLength(0);
      const nextX = keepInView((next?.x ?? 890) - 38);
      const nextY = clamp((next?.y ?? 140) + 67, 144, 645);
      const spoolX = keepInView(198);
      let x = workX;
      let y = workY;
      let bank = Math.sin(clock.current * 3.2) * 1.1 * weaving;
      const reach = easeFlight(12.5, 13.15, phase) * (1 - easeFlight(13.75, 14.45, phase));
      const pinch = easeFlight(13.05, 13.46, phase) * (1 - easeFlight(14.08, 14.58, phase));
      const faceLeft = easeFlight(7.2, 8.55, phase) * (1 - easeFlight(13.9, 14.85, phase));
      const faceRight = easeFlight(14.95, 16.15, phase) * (1 - easeFlight(18.9, 19.95, phase));
      const front = 1 - faceLeft - faceRight;
      const heading = faceRight - faceLeft - reach * (1 - faceLeft);

      if (phase >= 8 && phase < 12.5) {
        const flight = easeFlight(8, 12.5, phase);
        x = workX + (spoolX - workX) * flight;
        y = workY + (515 - workY) * flight - Math.sin(flight * Math.PI) * 192;
        bank = -7 * Math.sin(flight * Math.PI);
      } else if (phase >= 12.5) {
        const flight = easeFlight(15, CYCLE_DURATION, phase);
        x = spoolX + (nextX - spoolX) * flight + reach * 14;
        y = 515 + (nextY - 515) * flight - Math.sin(flight * Math.PI) * 175;
        y += reach * 8 - pinch * 14;
        bank = 7 * Math.sin(flight * Math.PI) - reach * 5 + pinch * 2;
      }

      const bob = (1.4 + lift * 2.6) * Math.sin(clock.current * 2.7);
      const stretch = 1 + .012 * Math.sin(clock.current * 3.3) + lift * .012;
      const legDrift = -heading * lift * .1 + Math.sin(clock.current * 5.6) * (.013 + lift * .016);
      const stitchGesture = Math.sin(clock.current * 7.4) * 1.35 * weaving;
      fairyRef.current?.setAttribute('transform', `translate(${x} ${y + bob}) rotate(${bank}) scale(${FAIRY_SCALE})`);
      bodyRef.current?.setAttribute('transform', `scale(1 ${stretch}) rotate(${stitchGesture} 0 -15)`);
      const weights = [front * (1 - reach), faceLeft * (1 - reach), faceRight * (1 - reach), reach];
      poseRefs.current.forEach((group, poseIndex) => {
        group?.setAttribute('opacity', String(weights[poseIndex]));
        const drift = legDrift * (POSES[poseIndex].mirror ? -1 : 1);
        legRefs.current[poseIndex]?.setAttribute('transform', `matrix(1 0 ${drift} 1 ${-drift * 468} 0)`);
      });
      shadowRef.current?.setAttribute('cx', String(x - 5));
      shadowRef.current?.setAttribute('cy', String(Math.min(748, y + 75 * FAIRY_SCALE)));
      shadowRef.current?.setAttribute('opacity', String(clamp(y / 1900, .08, .28)));

      wingPhase.current = (wingPhase.current + dt * (19 + lift * 10)) % (Math.PI * 2);
      wingRefs.current.forEach((wing, wingIndex) => {
        if (!wing) return;
        const side = wingIndex < 2 ? -1 : 1;
        const lower = wingIndex % 2 === 1;
        wing.setAttribute('transform', wingTransform(wingIndex, heading, lift, wingPhase.current, reach));
        // The farther wing is partially hidden behind the nearer wing and torso in profile.
        const farSide = Math.max(0, side * heading);
        wing.setAttribute('opacity', String((lower ? .74 : .9) * (1 - farSide * .62)));
      });

      stitchRefs.current.forEach((path, stitchIndex) => {
        path?.style.setProperty('--stitch-completion', String(stitchIndex === index && sequence < STITCH_PATHS.length
          ? progress
          : Number(sequence >= STITCH_PATHS.length || stitchIndex < index)));
      });
      if (threadRef.current && point && weaving > 0) {
        const handX = x + 13 * FAIRY_SCALE;
        const handY = y - 37 * FAIRY_SCALE + bob;
        const slack = 11 + Math.sin(phase * 9) * 7;
        threadRef.current.setAttribute('d', `M ${x + 10 * FAIRY_SCALE} ${y + 9 * FAIRY_SCALE + bob} Q ${handX + slack} ${handY + 15} ${handX} ${handY} Q ${handX + 12} ${point.y + slack} ${point.x} ${point.y}`);
        threadRef.current.setAttribute('stroke', THREAD_COLORS[index]);
        threadRef.current.setAttribute('opacity', String(weaving));
      } else if (threadRef.current && pinch > 0) {
        // Match the fingertips of the reaching sprite after the flight transforms.
        const angle = bank * Math.PI / 180;
        const gripX = -72 * FAIRY_SCALE;
        const gripY = -29 * stretch * FAIRY_SCALE;
        const handX = x + gripX * Math.cos(angle) - gripY * Math.sin(angle);
        const handY = y + bob + gripX * Math.sin(angle) + gripY * Math.cos(angle);
        const yarnX = keepInView(124);
        const yarnY = 541;
        const slack = (1 - pinch) * 14 + 4;
        threadRef.current.setAttribute('d', `M ${yarnX} ${yarnY} Q ${handX - 14} ${handY + slack} ${handX} ${handY}`);
        threadRef.current.setAttribute('stroke', '#b9586e');
        threadRef.current.setAttribute('opacity', String(pinch * reach));
      } else {
        threadRef.current?.removeAttribute('d');
      }
      raf = requestAnimationFrame(tick);
    }

    function updateMotion() {
      cancelAnimationFrame(raf);
      last = 0;
      if (!preference.matches) raf = requestAnimationFrame(tick);
      else {
        threadRef.current?.removeAttribute('d');
        stitchRefs.current.forEach((path) => path?.style.setProperty('--stitch-completion', '1'));
      }
    }

    updateMotion();
    preference.addEventListener('change', updateMotion);
    return () => {
      cancelAnimationFrame(raf);
      preference.removeEventListener('change', updateMotion);
      resize.disconnect();
      threadRef.current?.removeAttribute('d');
    };
  }, [isFlying]);

  return (
    <svg ref={stageRef} aria-hidden="true" viewBox="0 0 1376 768" preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 z-[35] h-full w-full overflow-hidden select-none">
      <defs>
        <clipPath id="weaver-upper-body"><rect width="640" height="469" /></clipPath>
        <clipPath id="weaver-lower-body"><rect y="468" width="640" height="256" /></clipPath>
        {POSES.map(({ image, shoes }, index) => (
          <React.Fragment key={index}>
            <clipPath id={`weaver-cutout-${index}`}><path d={shoes} /></clipPath>
            <g id={`weaver-pose-${index}`} clipPath={`url(#weaver-cutout-${index})`}>
              <image href={image} width="640" height="724" />
            </g>
          </React.Fragment>
        ))}
        <radialGradient id="weaver-shadow">
          <stop stopColor="#180d07" stopOpacity=".9" />
          <stop offset="1" stopColor="#180d07" stopOpacity="0" />
        </radialGradient>
        {STITCH_PATHS.map((d, index) => (
          <mask id={`weaver-stitches-${index}`} key={d} maskUnits="userSpaceOnUse" x="0" y="0" width={DESK_WIDTH} height={DESK_HEIGHT}>
            <path ref={(node) => { stitchRefs.current[index] = node; }} d={d} pathLength="1"
              stroke="white" strokeWidth="27" strokeDasharray="1" fill="none"
              style={{ strokeDashoffset: 'calc(1 - var(--stitch-completion, 0))' }} />
          </mask>
        ))}
      </defs>
      {patterns.map(({ loops, leaves }, index) => (
        <g key={STITCH_PATHS[index]} mask={`url(#weaver-stitches-${index})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={loops} stroke="#3b1b10" strokeWidth="3.8" transform="translate(0 1)" opacity=".85" />
          <path d={leaves} fill="#6c7147" stroke="#d3bc79" strokeWidth="1.4" />
          <path d={loops} stroke={THREAD_COLORS[index]} strokeWidth="2.2" />
          <path d={loops} stroke="#fff2c3" strokeWidth=".65" opacity=".72" transform="translate(0 -.55)" />
        </g>
      ))}
      <ellipse ref={shadowRef} cx="835" cy="246" rx={49 * FAIRY_SCALE} ry={15 * FAIRY_SCALE} fill="url(#weaver-shadow)" opacity=".18" />
      <g ref={fairyRef} transform={`translate(835 152) scale(${FAIRY_SCALE})`}>
        <g ref={bodyRef}>
          {wings && [wings.foreWingUrl, wings.hindWingUrl, wings.foreWingUrl, wings.hindWingUrl].map((href, index) => (
            <image key={index} ref={(node) => { wingRefs.current[index] = node; }} href={href}
              x={-WING_HINGE_X} y={-WING_SIZE * (index % 2 === 1 ? .606 : .55)}
              width={WING_SIZE} height={WING_SIZE}
              transform={wingTransform(index, 0, 0, 0, 0)} opacity={index % 2 === 0 ? '.9' : '.74'} />
          ))}
          {POSES.map(({ mirror }, index) => (
            <g key={index} ref={(node) => { poseRefs.current[index] = node; }}
              transform={mirror ? 'scale(-1 1)' : undefined} opacity={index === 0 ? 1 : 0}>
              <g transform="translate(-80 -90.5) scale(.25)">
                <use href={`#weaver-pose-${index}`} clipPath="url(#weaver-upper-body)" />
                <g ref={(node) => { legRefs.current[index] = node; }}>
                  <use href={`#weaver-pose-${index}`} clipPath="url(#weaver-lower-body)" />
                </g>
              </g>
            </g>
          ))}
        </g>
      </g>
      <path ref={threadRef} fill="none" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}
