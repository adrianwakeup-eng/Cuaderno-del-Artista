import { createWorker, PSM } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';

export type ImageFret = { string: number; fret: number };

function findSystems(image: ImageData) {
  const { width, height, data } = image;
  const centers: number[] = [];
  let start = -1;
  for (let y = 0; y <= height; y++) {
    let dark = 0;
    if (y < height) {
      for (let x = 0; x < width; x += 2) {
        const i = (y * width + x) * 4;
        if (Math.min(data[i], data[i + 1], data[i + 2]) < 194) dark++;
      }
    }
    if (dark > width * .23) {
      if (start < 0) start = y;
    } else if (start >= 0) {
      centers.push((start + y - 1) / 2);
      start = -1;
    }
  }
  const systems: number[][] = [];
  for (let index = 0; index + 5 < centers.length; index++) {
    const rows = centers.slice(index, index + 6);
    const gap = (rows[5] - rows[0]) / 5;
    if (gap >= 6 && rows.every((y, row) => Math.abs(y - rows[0] - gap * row) <= gap * .23)) {
      systems.push(rows);
      index += 5;
    }
  }
  return systems;
}

function cropDigits(source: CanvasRenderingContext2D, rows: number[]) {
  const gap = (rows[5] - rows[0]) / 5;
  const top = Math.max(0, Math.floor(rows[0] - gap * .55));
  const bottom = Math.min(source.canvas.height, Math.ceil(rows[5] + gap * .55));
  const width = source.canvas.width;
  const image = source.getImageData(0, top, width, bottom - top);
  const { data, height } = image;
  const dark = Uint8Array.from({ length: width * height }, (_, i) =>
    (data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) / 3 < 135 ? 1 : 0);
  const horizontal = new Set<number>();
  const vertical = new Set<number>();
  for (const row of rows) {
    for (let y = Math.floor(row - top) - 2; y <= Math.ceil(row - top) + 2; y++) {
      if (y < 0 || y >= height) continue;
      let count = 0;
      for (let x = 0; x < width; x++) count += dark[y * width + x];
      if (count > width * .3) horizontal.add(y);
    }
  }
  for (let x = 0; x < width; x++) {
    let count = 0;
    for (let y = 0; y < height; y++) count += dark[y * width + x];
    if (count > height * .68) vertical.add(x);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const glyph = dark[i - width * 3] && dark[i + width * 3];
      const value = dark[i] && !vertical.has(x) && (!horizontal.has(y) || glyph) ? 0 : 255;
      data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = value;
      data[4 * i + 3] = 255;
    }
  }
  const crop = document.createElement('canvas');
  crop.width = width;
  crop.height = height;
  crop.getContext('2d')!.putImageData(image, 0, 0);
  return { crop, top, gap };
}

export async function readScoreImage(file: File, limit: number): Promise<ImageFret[][]> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8_000_000) {
    throw new Error('Selecciona una imagen PNG, JPG o WebP de hasta 8 MB.');
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    throw new Error('No se pudo preparar la imagen.');
  }
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const systems = findSystems(context.getImageData(0, 0, canvas.width, canvas.height));
  if (!systems.length) throw new Error('No se encontró una tablatura horizontal de seis líneas.');
  if (systems.length > 9) throw new Error('Recorta la imagen a nueve sistemas de tablatura como máximo.');

  const worker = await createWorker('eng', 1, {
    workerPath: new URL(workerPath, location.href).href,
    corePath: new URL(corePath, location.href).href,
    langPath: new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href,
    workerBlobURL: false,
    cacheMethod: 'none',
  });
  try {
    await worker.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: PSM.SINGLE_WORD });
    const result: ImageFret[][] = [];
    for (const rows of systems) {
      const { crop, top, gap } = cropDigits(context, rows);
      const pixels = crop.getContext('2d')!.getImageData(0, 0, crop.width, crop.height).data;
      const notes: { x: number; string: number; fret: number }[] = [];
      for (const [index, row] of rows.entries()) {
        const y0 = Math.max(0, Math.floor(row - top - gap / 2));
        const y1 = Math.min(crop.height, Math.floor(row - top + gap / 2));
        const spans: { start: number; end: number }[] = [];
        for (let x = 0; x < crop.width; x++) {
          let ink = false;
          for (let y = y0; y < y1; y++) {
            if (pixels[(y * crop.width + x) * 4] === 0) {
              ink = true;
              break;
            }
          }
          if (!ink) continue;
          const last = spans.at(-1);
          if (last && x - last.end <= Math.max(2, gap * .24)) last.end = x;
          else spans.push({ start: x, end: x });
        }
        for (const { start, end } of spans) {
          const width = end - start + 1;
          if (width < 2 || width > gap * 1.2) continue;
          const glyph = document.createElement('canvas');
          glyph.width = width * 3 + 36;
          glyph.height = (y1 - y0) * 3 + 36;
          const ctx = glyph.getContext('2d')!;
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, glyph.width, glyph.height);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(crop, start, y0, width, y1 - y0, 18, 18, width * 3, (y1 - y0) * 3);
          const { data } = await worker.recognize(glyph);
          const label = data.text.trim();
          if (/^(?:[0-9]|1[0-9])$/.test(label) && data.confidence >= 35) {
            notes.push({ x: (start + end) / 2, string: index + 1, fret: Number(label) });
          }
        }
      }
      notes.sort((a, b) => a.x - b.x);

      let groupX = -Infinity;
      const groups: ImageFret[][] = [];
      for (const { x, string, fret } of notes) {
        if (x - groupX > gap * .4 || groups.at(-1)?.some((note) => note.string === string)) {
          groups.push([]);
          groupX = x;
        }
        groups.at(-1)?.push({ string, fret });
      }
      result.push(...groups);
    }
    if (!result.length) throw new Error('No se reconocieron números de traste. Prueba una imagen más nítida.');
    if (result.length > limit) throw new Error('La tablatura supera el espacio disponible.');
    return result;
  } finally {
    await worker.terminate();
  }
}
