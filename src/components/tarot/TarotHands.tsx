import { useEffect, useRef, type RefObject } from 'react';
import reader from './lector.webp';
import readerHands from './lector-manos.webp';
import handMasks from './lector-mascaras.webp';

const tileWidth = 178;
const tileHeight = 160;
const frameWidth = tileWidth * 2;
const atlasColumns = 10;
const videoFrames = 322;
const videoRegions = [[124, 850, 178, 160], [534, 850, 178, 160]] as const;
const stillRegions = [[138, 876, 202, 164], [588, 876, 202, 164]] as const;

type Point = [number, number];

function getCardQuad(card: Element, bounds: DOMRect, width: number, height: number): Point[] {
  const sx = width / bounds.width;
  const sy = height / bounds.height;
  const tl = card.querySelector('.tarot-corner-tl')?.getBoundingClientRect();
  const tr = card.querySelector('.tarot-corner-tr')?.getBoundingClientRect();
  const br = card.querySelector('.tarot-corner-br')?.getBoundingClientRect();
  const bl = card.querySelector('.tarot-corner-bl')?.getBoundingClientRect();
  if (tl && tr && br && bl) {
    return [
      [(tl.left - bounds.left) * sx, (tl.top - bounds.top) * sy],
      [(tr.left - bounds.left) * sx, (tr.top - bounds.top) * sy],
      [(br.left - bounds.left) * sx, (br.top - bounds.top) * sy],
      [(bl.left - bounds.left) * sx, (bl.top - bounds.top) * sy],
    ];
  }
  const box = card.getBoundingClientRect();
  const l = (box.left - bounds.left) * sx;
  const t = (box.top - bounds.top) * sy;
  const r = l + box.width * sx;
  const b = t + box.height * sy;
  return [[l, t], [r, t], [r, b], [l, b]];
}

function expandQuad(quad: Point[], padPx: number): Point[] {
  if (padPx === 0) return quad;
  const cx = (quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) * 0.25;
  const cy = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) * 0.25;
  return quad.map(([px, py]) => {
    const dx = px - cx;
    const dy = py - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [px + (dx / len) * padPx, py + (dy / len) * padPx] as Point;
  });
}

function traceQuads(ctx: CanvasRenderingContext2D, quads: Point[][], padPx: number) {
  ctx.beginPath();
  for (const raw of quads) {
    const q = padPx === 0 ? raw : expandQuad(raw, padPx);
    ctx.moveTo(q[0][0], q[0][1]);
    ctx.lineTo(q[1][0], q[1][1]);
    ctx.lineTo(q[2][0], q[2][1]);
    ctx.lineTo(q[3][0], q[3][1]);
    ctx.closePath();
  }
}

/**
 * Chokes the outer ~0.85px H.264 wood-chroma fringe off the raw alpha mask
 * and applies a smooth cubic anti-aliased falloff so fingers look photographic
 * over the tarot cards with zero dark/jagged halo.
 */
function buildCleanedAlpha(raw: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(frameWidth * tileHeight);
  const w = frameWidth;
  const h = tileHeight;
  for (let py = 1; py < h - 1; py++) {
    const row = py * w;
    for (let px = 1; px < w - 1; px++) {
      // Skip pixels whose entire center & 4-neighbors are 0 for speed.
      const idx = row + px;
      const c = raw[(idx << 2) + 3];
      const l = raw[((idx - 1) << 2) + 3];
      const r = raw[((idx + 1) << 2) + 3];
      const u = raw[((idx - w) << 2) + 3];
      const d = raw[((idx + w) << 2) + 3];
      if ((c | l | r | u | d) === 0) continue;

      const ul = raw[((idx - w - 1) << 2) + 3];
      const ur = raw[((idx - w + 1) << 2) + 3];
      const dl = raw[((idx + w - 1) << 2) + 3];
      const dr = raw[((idx + w + 1) << 2) + 3];

      // 3x3 Gaussian-weighted normalized alpha [0..1]
      const avg = (c * 4 + (l + r + u + d) * 2 + (ul + ur + dl + dr)) / 4080;
      if (avg <= 0.45) continue;
      if (avg >= 0.85) {
        out[idx] = 255;
      } else {
        const t = (avg - 0.45) / 0.40;
        out[idx] = Math.round(255 * t * t * (3 - 2 * t));
      }
    }
  }
  return out;
}

export function TarotHands({ videoRef, playing, revealed }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  playing: boolean;
  revealed: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');

    // 2x supersampled cutout for crisp, smooth retina fingers
    const superScale = 2;
    const cutout = document.createElement('canvas');
    cutout.width = frameWidth * superScale;
    cutout.height = tileHeight * superScale;
    const cutoutContext = cutout.getContext('2d');

    // Cleaned alpha mask tile (native 356 x 160)
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = frameWidth;
    maskCanvas.height = tileHeight;
    const maskContext = maskCanvas.getContext('2d', { willReadFrequently: true });

    // Solid warm-umber silhouette derived from cleaned mask for realistic 3D cast shadows
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = frameWidth;
    shadowCanvas.height = tileHeight;
    const shadowContext = shadowCanvas.getContext('2d');

    if (!canvas || !ctx || !cutoutContext || !maskContext || !shadowContext) return;

    cutoutContext.imageSmoothingEnabled = true;
    cutoutContext.imageSmoothingQuality = 'high';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const cleanedAlphaCache = new Map<number, Uint8Array>();
    const maskImageData = maskContext.createImageData(frameWidth, tileHeight);
    for (let i = 0; i < maskImageData.data.length; i += 4) {
      maskImageData.data[i] = 255;
      maskImageData.data[i + 1] = 255;
      maskImageData.data[i + 2] = 255;
    }
    let lastMaskIndex = -1;

    const video = playing ? videoRef.current : null;
    const still = new Image();
    const masks = new Image();
    let frame = 0;

    function updateCleanedMask(index: number) {
      if (!maskContext || !shadowContext || index === lastMaskIndex) return;
      let cleaned = cleanedAlphaCache.get(index);
      if (!cleaned) {
        maskContext.clearRect(0, 0, frameWidth, tileHeight);
        maskContext.drawImage(
          masks,
          (index % atlasColumns) * frameWidth,
          Math.floor(index / atlasColumns) * tileHeight,
          frameWidth,
          tileHeight,
          0,
          0,
          frameWidth,
          tileHeight
        );
        const raw = maskContext.getImageData(0, 0, frameWidth, tileHeight).data;
        cleaned = buildCleanedAlpha(raw);
        cleanedAlphaCache.set(index, cleaned);
      }

      const dst = maskImageData.data;
      for (let i = 0, p = 3; i < cleaned.length; i++, p += 4) {
        dst[p] = cleaned[i];
      }
      maskContext.putImageData(maskImageData, 0, 0);

      // Refresh pure warm-dark shadow silhouette from cleaned mask
      shadowContext.globalCompositeOperation = 'source-over';
      shadowContext.clearRect(0, 0, frameWidth, tileHeight);
      shadowContext.drawImage(maskCanvas, 0, 0);
      shadowContext.globalCompositeOperation = 'source-in';
      shadowContext.fillStyle = '#120803';
      shadowContext.fillRect(0, 0, frameWidth, tileHeight);

      lastMaskIndex = index;
    }

    function draw(mediaTime?: number) {
      if (!canvas || !ctx || !cutoutContext || !masks.naturalWidth) return;
      const source = video ?? still;
      const sourceWidth = video ? video.videoWidth : still.naturalWidth;
      const sourceHeight = video ? video.videoHeight : still.naturalHeight;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!sourceWidth || !width || !height || (video && video.readyState < 2)) return;

      const pixelRatio = Math.min(devicePixelRatio || 1, 2);
      const canvasWidth = Math.round(width * pixelRatio);
      const canvasHeight = Math.round(height * pixelRatio);
      if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
      }
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const bounds = canvas.getBoundingClientRect();
      const cards = canvas.parentElement?.querySelectorAll('.tarot-card:not([data-lifted="true"])');
      if (!cards?.length || !bounds.width || !bounds.height) return;

      const quads: Point[][] = [];
      for (const card of cards) {
        quads.push(getCardQuad(card, bounds, width, height));
      }

      const scale = Math.max(width / sourceWidth, height / sourceHeight);
      const x = (width - sourceWidth * scale) / 2;
      const y = (height - sourceHeight * scale) * .24;
      const regions = video ? videoRegions : stillRegions;
      const index = video
        ? Math.min(videoFrames - 1, Math.max(0, Math.round((mediaTime ?? video.currentTime) * 30)))
        : videoFrames + Number(revealed);

      updateCleanedMask(index);

      // 1. Build 2x supersampled, matte-cleaned, exact-table-shaded foreground hands offscreen.
      const cutW = frameWidth * superScale;
      const cutH = tileHeight * superScale;
      const tileW2 = tileWidth * superScale;

      cutoutContext.globalCompositeOperation = 'source-over';
      cutoutContext.clearRect(0, 0, cutW, cutH);
      regions.forEach(([left, top, regionWidth, regionHeight], hand) => {
        cutoutContext.drawImage(
          source,
          left,
          top,
          regionWidth,
          regionHeight,
          hand * tileW2,
          0,
          tileW2,
          cutH
        );
      });

      // Apply matte-cleaned smooth alpha mask
      cutoutContext.globalCompositeOperation = 'destination-in';
      cutoutContext.drawImage(maskCanvas, 0, 0, frameWidth, tileHeight, 0, 0, cutW, cutH);

      // Apply the exact same table vignette gradient as .tarot-table::after onto the hands
      // BEFORE compositing, eliminating any brightness step across the card border.
      const destY = y + regions[0][1] * scale;
      const destH = regions[0][3] * scale;
      const toCutoutY = (tableY: number) => ((tableY - destY) / destH) * cutH;
      cutoutContext.globalCompositeOperation = 'source-atop';
      const shade = cutoutContext.createLinearGradient(0, toCutoutY(0), 0, toCutoutY(height));
      shade.addColorStop(.52, '#1e130900');
      shade.addColorStop(.69, '#1e130960');
      shade.addColorStop(1, '#1e1309ed');
      cutoutContext.fillStyle = shade;
      cutoutContext.fillRect(0, 0, cutW, cutH);

      // 2. Cast realistic dual-layer warm shadows from hovering fingers STRICTLY onto card surfaces.
      ctx.save();
      traceQuads(ctx, quads, 0);
      ctx.clip();

      // Wide ambient hover shadow
      ctx.save();
      ctx.filter = `blur(${Math.max(4, 9.5 * scale).toFixed(1)}px)`;
      ctx.globalAlpha = 0.44;
      regions.forEach(([left, top, regionWidth, regionHeight], hand) => {
        const dx = (hand === 0 ? 4.5 : -4.5) * scale;
        const dy = 11 * scale;
        ctx.drawImage(
          shadowCanvas,
          hand * tileWidth,
          0,
          tileWidth,
          tileHeight,
          x + left * scale + dx,
          y + top * scale + dy,
          regionWidth * scale,
          regionHeight * scale
        );
      });
      ctx.restore();

      // Closer soft contact shadow directly beneath fingertips
      ctx.save();
      ctx.filter = `blur(${Math.max(2, 4.2 * scale).toFixed(1)}px)`;
      ctx.globalAlpha = 0.34;
      regions.forEach(([left, top, regionWidth, regionHeight], hand) => {
        const dx = (hand === 0 ? 1.6 : -1.6) * scale;
        const dy = 4.6 * scale;
        ctx.drawImage(
          shadowCanvas,
          hand * tileWidth,
          0,
          tileWidth,
          tileHeight,
          x + left * scale + dx,
          y + top * scale + dy,
          regionWidth * scale,
          regionHeight * scale
        );
      });
      ctx.restore();
      ctx.restore();

      // 3. Composite the clean, halo-free, pre-shaded foreground fingers over the exact card quads
      //    (padded by 1.4px so the gold card border is covered cleanly without touching the table).
      ctx.save();
      traceQuads(ctx, quads, 1.4);
      ctx.clip();
      regions.forEach(([left, top, regionWidth, regionHeight], hand) => {
        ctx.drawImage(
          cutout,
          hand * tileW2,
          0,
          tileW2,
          cutH,
          x + left * scale,
          y + top * scale,
          regionWidth * scale,
          regionHeight * scale
        );
      });
      ctx.restore();
    }

    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    masks.onload = () => draw();
    masks.src = handMasks;
    const tick = (_now?: number, metadata?: VideoFrameCallbackMetadata) => {
      draw(metadata?.mediaTime);
      frame = video?.requestVideoFrameCallback
        ? video.requestVideoFrameCallback(tick)
        : requestAnimationFrame(tick);
    };
    if (video) tick();
    else {
      still.onload = () => draw();
      still.src = revealed ? readerHands : reader;
    }
    return () => {
      observer.disconnect();
      masks.onload = null;
      still.onload = null;
      cleanedAlphaCache.clear();
      if (video?.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
    };
  }, [videoRef, playing, revealed]);

  return <canvas ref={canvasRef} className="tarot-foreground-hands" aria-hidden="true" />;
}
