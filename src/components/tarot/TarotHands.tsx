import { useEffect, useRef, type RefObject } from 'react';
import reader from './lector.webp';
import readerHands from './lector-manos.webp';
import handMasks from './lector-mascaras.webp';

const tileWidth = 178;
const tileHeight = 160;
const frameWidth = tileWidth * 2;
const atlasColumns = 10;
const videoFrames = 322;
const videoRegions = [[124, 850, 178, 160], [534, 850, 178, 160]];
const stillRegions = [[138, 876, 202, 164], [588, 876, 202, 164]];

export function TarotHands({ videoRef, playing, revealed }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  playing: boolean;
  revealed: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const cutout = document.createElement('canvas');
    cutout.width = frameWidth;
    cutout.height = tileHeight;
    const cutoutContext = cutout.getContext('2d');
    if (!canvas || !ctx || !cutoutContext) return;
    const video = playing ? videoRef.current : null;
    const still = new Image();
    const masks = new Image();
    let frame = 0;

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
      const scale = Math.max(width / sourceWidth, height / sourceHeight);
      const x = (width - sourceWidth * scale) / 2;
      const y = (height - sourceHeight * scale) * .24;
      const regions = video ? videoRegions : stillRegions;
      const index = video
        ? Math.min(videoFrames - 1, Math.max(0, Math.round((mediaTime ?? video.currentTime) * 30)))
        : videoFrames + Number(revealed);

      cutoutContext.globalCompositeOperation = 'source-over';
      cutoutContext.clearRect(0, 0, frameWidth, tileHeight);
      regions.forEach(([left, top, regionWidth, regionHeight], hand) => {
        cutoutContext.drawImage(source, left, top, regionWidth, regionHeight,
          hand * tileWidth, 0, tileWidth, tileHeight);
      });
      cutoutContext.globalCompositeOperation = 'destination-in';
      cutoutContext.drawImage(masks, index % atlasColumns * frameWidth, Math.floor(index / atlasColumns) * tileHeight,
        frameWidth, tileHeight, 0, 0, frameWidth, tileHeight);

      // Only the portions crossing the cards need a foreground copy.
      ctx.save();
      ctx.beginPath();
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        ctx.rect((box.left - bounds.left) * width / bounds.width - 2,
          (box.top - bounds.top) * height / bounds.height - 2,
          box.width * width / bounds.width + 4, box.height * height / bounds.height + 4);
      }
      ctx.clip();
      regions.forEach(([left, top, regionWidth, regionHeight], hand) => {
        ctx.drawImage(cutout, hand * tileWidth, 0, tileWidth, tileHeight,
          x + left * scale, y + top * scale, regionWidth * scale, regionHeight * scale);
      });
      ctx.globalCompositeOperation = 'source-atop';
      const shade = ctx.createLinearGradient(0, 0, 0, height);
      shade.addColorStop(.52, '#1e130900');
      shade.addColorStop(.69, '#1e130960');
      shade.addColorStop(1, '#1e1309ed');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, height);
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
      if (video?.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frame);
      else cancelAnimationFrame(frame);
    };
  }, [videoRef, playing, revealed]);

  return <canvas ref={canvasRef} className="tarot-foreground-hands" aria-hidden="true" />;
}
