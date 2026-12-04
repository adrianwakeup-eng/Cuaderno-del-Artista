import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FlipHorizontal2,
  Layers,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MANNEQUIN_CATEGORIES,
  MANNEQUIN_FINISHES,
  MANNEQUINS_CATALOG,
  type MannequinCategory,
  type MannequinFinish,
  type MannequinFinishId,
  type MannequinItem,
} from '../data/mannequinsCatalog';
import {
  onMannequinModelsLoaded,
  renderMannequinToDataUrl,
} from '../utils/mannequin3DWoodRenderer';
import { audioEngine } from '../utils/audioEngine';

interface MannequinsGalleryViewProps {
  onInsertMannequin: (dataUrl: string, title: string, widthPx: number) => void;
  onNotify: (msg: string) => void;
  onReturnToNotebook: () => void;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Renders any photorealistic mannequin (studio WebP cutout or 3D sculpted render)
 * onto a crisp transparent HD PNG with optional luxury finish grading (preserving
 * gleaming 24K gold hardware on Obsidiana & Oro!), mirror flip, and trace mode.
 */
async function renderMannequinAssetToPng(
  item: MannequinItem,
  finish: MannequinFinish,
  flipped: boolean,
  traceMode: boolean,
  outW = 960,
  outH = 1490
): Promise<string> {
  let srcUrl = item.imageSrc;
  if (!srcUrl && item.model3D) {
    srcUrl =
      renderMannequinToDataUrl({
        gender: item.model3D.gender,
        yawDeg: item.model3D.yawDeg,
        color: finish.model3DColor,
        width: 560,
        height: 1280,
      }) ?? undefined;
  }
  if (!srcUrl) {
    throw new Error('Mannequin source unavailable');
  }

  const img = await loadImg(srcUrl);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, outW, outH);

  // Fit preserving aspect ratio cleanly inside output canvas
  const pad = 0.94;
  const scale = Math.min((outW * pad) / img.naturalWidth, (outH * pad) / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const dx = (outW - drawW) / 2;
  const dy = (outH - drawH) / 2;

  ctx.save();
  if (traceMode || finish.isSketch) {
    ctx.globalAlpha = traceMode ? 0.36 : 0.48;
  }
  if (item.imageSrc && finish.id === 'nogal-laton') {
    ctx.filter = finish.previewFilter;
  } else if (item.imageSrc && finish.id === 'boceto-oro') {
    ctx.filter = finish.previewFilter;
  }
  if (flipped) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  // For Obsidiana & Oro on studio photos: grade ivory/wood body to velvet obsidian while
  // keeping 24K gold hardware, seams, crowns, and brass pedestals gleaming gold!
  if (item.imageSrc && finish.id === 'obsidiana-oro') {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const chroma = mx - mn;
      // Detect warm metallic gold/brass pixels (high yellow-gold chroma & r > g > b)
      const goldScore =
        r > b + 28 && g > b + 14 && chroma > 34
          ? Math.min(1, ((r - b - 28) / 38) * ((chroma - 34) / 32))
          : 0;
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      // Velvet obsidian reflectance curve (deep charcoal shadows + crisp satin studio highlights)
      const obsLum = Math.pow(lum, 1.55) * 0.34 + 0.035;
      const or = Math.min(255, Math.round(obsLum * 255 * 1.04));
      const og = Math.min(255, Math.round(obsLum * 255 * 0.99));
      const ob = Math.min(255, Math.round(obsLum * 255 * 0.95));
      // Boost gold warmth subtly so 24K joints gleam like jewelry against obsidian
      const gr = Math.min(255, Math.round(r * 1.07));
      const gg = Math.min(255, Math.round(g * 1.03));
      const gb = Math.max(0, Math.round(b * 0.88));
      d[i] = Math.round(or * (1 - goldScore) + gr * goldScore);
      d[i + 1] = Math.round(og * (1 - goldScore) + gg * goldScore);
      d[i + 2] = Math.round(ob * (1 - goldScore) + gb * goldScore);
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas.toDataURL('image/png');
}

/** Renders either a photorealistic WebP studio mannequin or a live sculpted 3D PBR mannequin */
const MannequinVisual: React.FC<{
  item: MannequinItem;
  finish: MannequinFinish;
  flipped: boolean;
  traceMode: boolean;
  highRes?: boolean;
  model3DVersion: number;
  className?: string;
}> = ({ item, finish, flipped, traceMode, highRes = false, model3DVersion, className = '' }) => {
  const [rendered3DUrl, setRendered3DUrl] = useState<string | null>(null);
  const [obsidianPhotoUrl, setObsidianPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item.model3D) {
      setRendered3DUrl(null);
      return;
    }
    const url = renderMannequinToDataUrl({
      gender: item.model3D.gender,
      yawDeg: item.model3D.yawDeg,
      color: finish.model3DColor,
      width: highRes ? 420 : 260,
      height: highRes ? 960 : 590,
    });
    setRendered3DUrl(url);
  }, [item.model3D, finish.model3DColor, highRes, model3DVersion]);

  // Gold-preserving Obsidiana & Oro live preview for studio photos
  useEffect(() => {
    let alive = true;
    if (!item.imageSrc || finish.id !== 'obsidiana-oro') {
      setObsidianPhotoUrl(null);
      return;
    }
    void renderMannequinAssetToPng(
      item,
      finish,
      false,
      false,
      highRes ? 560 : 320,
      highRes ? 870 : 500
    )
      .then((url) => {
        if (alive) setObsidianPhotoUrl(url);
      })
      .catch(() => {
        if (alive) setObsidianPhotoUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [item, finish, highRes]);

  const src = item.imageSrc
    ? finish.id === 'obsidiana-oro' && obsidianPhotoUrl
      ? obsidianPhotoUrl
      : item.imageSrc
    : rendered3DUrl;

  const opacity = traceMode ? 0.36 : finish.isSketch ? 0.48 : 1;
  const cssFilter =
    item.imageSrc && finish.id !== 'obsidiana-oro' ? finish.previewFilter : 'none';

  if (!src) {
    return (
      <div className={`flex items-center justify-center text-[11px] text-[#c9ab7e]/70 ${className}`}>
        Esculpiendo 3D…
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={item.name}
      loading="lazy"
      draggable={false}
      style={{
        opacity,
        filter: cssFilter !== 'none' ? cssFilter : undefined,
        transform: flipped ? 'scaleX(-1)' : undefined,
      }}
      className={`object-contain select-none transition-all duration-300 drop-shadow-[0_12px_22px_rgba(0,0,0,0.62)] ${className}`}
    />
  );
};

export const MannequinsGalleryView: React.FC<MannequinsGalleryViewProps> = ({
  onInsertMannequin,
  onNotify,
  onReturnToNotebook,
}) => {
  const [activeCategory, setActiveCategory] = useState<'todos' | MannequinCategory>('todos');
  const [activeFinish, setActiveFinish] = useState<MannequinFinishId>('marfil-oro');
  const [flipped, setFlipped] = useState(false);
  const [traceMode, setTraceMode] = useState(false);
  const [search, setSearch] = useState('');
  const [previewItem, setPreviewItem] = useState<MannequinItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [model3DVersion, setModel3DVersion] = useState(0);

  useEffect(() => {
    return onMannequinModelsLoaded(() => {
      setModel3DVersion((v) => v + 1);
    });
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MANNEQUINS_CATALOG.filter((item) => {
      if (activeCategory !== 'todos' && item.category !== activeCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.pose.toLowerCase().includes(q) ||
        item.idealFor.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, search]);

  const activeFinishMeta =
    MANNEQUIN_FINISHES.find((f) => f.id === activeFinish) ?? MANNEQUIN_FINISHES[0];

  const handleInsert = async (item: MannequinItem) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      audioEngine.playYarnPluck(5);
      const dataUrl = await renderMannequinAssetToPng(
        item,
        activeFinishMeta,
        flipped,
        traceMode,
        960,
        1490
      );
      const suffix = traceMode ? ' · Calco' : '';
      onInsertMannequin(
        dataUrl,
        `${item.name} (${activeFinishMeta.name}${suffix})`,
        item.defaultWidthPx
      );
      setPreviewItem(null);
      onReturnToNotebook();
    } catch {
      onNotify('No se pudo preparar el maniquí en alta definición.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (item: MannequinItem) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      audioEngine.playStitchClick();
      const dataUrl = await renderMannequinAssetToPng(
        item,
        activeFinishMeta,
        flipped,
        traceMode,
        1200,
        1860
      );
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `Maniqui-${item.id}-${activeFinish}.png`;
      a.click();
      onNotify(`Maniquí «${item.name}» descargado en PNG transparente HD`);
    } catch {
      onNotify('No se pudo exportar el PNG del maniquí.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-6 bg-[radial-gradient(circle_at_center,rgba(68,36,16,0.48)_0%,rgba(20,10,4,0.97)_85%)]">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Luxury Atelier Header */}
        <div className="rounded-2xl leather-panel p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Sparkles className="w-5 h-5 text-[#f5cb73]" />
                <h2 className="font-display text-xl sm:text-2xl text-[#ffebc2] tracking-wide">
                  Colección de Maniquíes de Alta Costura
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f5cb73]/15 border border-[#f5cb73]/40 text-[#ffe3a3]">
                  {MANNEQUINS_CATALOG.length} poses reales · {MANNEQUINS_CATALOG.length * MANNEQUIN_FINISHES.length} variantes
                </span>
              </div>
              <p className="text-xs text-[#dfc397] mt-1">
                Maniquíes fotorealistas de atelier en lino marfil, porcelana, madera tallada y herrajes de oro 24k, sin fondo y listos para diseñar tus prendas encima.
              </p>
            </div>
            <button
              type="button"
              onClick={onReturnToNotebook}
              className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#d8a14c] to-[#9b6126] hover:brightness-110 text-xs font-semibold text-[#fff9eb] cursor-pointer shadow whitespace-nowrap self-start sm:self-auto"
            >
              Volver al Cuaderno
            </button>
          </div>

          {/* Finishes + Quick Modifiers + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#c99552]/25">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#cfa974] mr-1">Acabado:</span>
              {MANNEQUIN_FINISHES.map((fin) => {
                const active = activeFinish === fin.id;
                return (
                  <button
                    key={fin.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playStitchClick();
                      setActiveFinish(fin.id);
                    }}
                    title={fin.subtitle}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#6b3c1d] border-[#f3c66c] text-[#fff6df] shadow-sm'
                        : 'bg-[#211108]/90 border-[#b98241]/30 text-[#d7bc95] hover:border-[#e6b96c]/65'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border shrink-0"
                      style={{
                        backgroundColor: fin.swatchBody,
                        borderColor: fin.swatchGold,
                        boxShadow: `0 0 0 1px ${fin.swatchGold}`,
                      }}
                    />
                    <span>{fin.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playStitchClick();
                  setFlipped((v) => !v);
                }}
                title="Voltear poses horizontalmente (efecto espejo)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                  flipped
                    ? 'bg-[#7a4520] border-[#f3c66c] text-[#fff6df]'
                    : 'bg-[#211108]/90 border-[#b98241]/30 text-[#d7bc95] hover:border-[#e6b96c]/65'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Espejo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playStitchClick();
                  setTraceMode((v) => !v);
                }}
                title="Inserta el maniquí semitransparente para calcar y dibujar prendas encima"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                  traceMode
                    ? 'bg-[#7a4520] border-[#f3c66c] text-[#fff6df]'
                    : 'bg-[#211108]/90 border-[#b98241]/30 text-[#d7bc95] hover:border-[#e6b96c]/65'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Modo calco</span>
              </button>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#c7a16d] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar pose o modelo..."
                  className="pl-8 pr-3 py-1.5 w-44 sm:w-52 rounded-lg bg-[#1c0e06] border border-[#b98241]/35 text-[11px] text-[#f7e5c5] placeholder:text-[#9c7d55] focus:outline-none focus:border-[#f0c06d]"
                />
              </div>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {MANNEQUIN_CATEGORIES.map((cat) => {
              const count =
                cat.id === 'todos'
                  ? MANNEQUINS_CATALOG.length
                  : MANNEQUINS_CATALOG.filter((m) => m.category === cat.id).length;
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playStitchClick();
                    setActiveCategory(cat.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-[#d89e4b] to-[#9b6123] border-[#ffdf99] text-[#fff8e7] shadow'
                      : 'bg-[#241309]/85 border-[#b98241]/30 text-[#dec299] hover:border-[#e6b96c]/60'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Photorealistic Mannequins Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl leather-panel p-10 text-center text-sm text-[#d9bc92]">
            No hay maniquíes que coincidan con «{search}».
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-6">
            {filtered.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className="group rounded-2xl border border-[#cfa05b]/45 ring-1 ring-inset ring-[#f5d287]/12 bg-gradient-to-b from-[#331a0c]/96 via-[#231107]/96 to-[#160a03]/99 shadow-[0_14px_32px_rgba(0,0,0,0.48)] overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-0.5 hover:border-[#f5cd78]/85 hover:shadow-[0_18px_40px_rgba(0,0,0,0.62),0_0_24px_rgba(243,198,108,0.14)]"
                >
                  {/* Luxury Parisian Atelier Spotlight Stage */}
                  <div
                    onClick={() => setPreviewItem(item)}
                    className="relative h-80 flex items-center justify-center px-4 py-4 cursor-pointer overflow-hidden"
                    style={{
                      backgroundImage:
                        'radial-gradient(ellipse 62% 54% at 50% 34%, rgba(255, 224, 158, 0.24) 0%, rgba(168, 108, 48, 0.14) 38%, rgba(34, 16, 7, 0.65) 74%, rgba(15, 7, 3, 0.94) 100%), radial-gradient(ellipse 46% 10% at 50% 91%, rgba(246, 206, 128, 0.22) 0%, rgba(0, 0, 0, 0) 76%), linear-gradient(rgba(232,188,112,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(232,188,112,0.04) 1px, transparent 1px)',
                      backgroundSize: '100% 100%, 100% 100%, 24px 24px, 24px 24px',
                    }}
                  >
                    {/* Subtle couture arch hairline framing the mannequin */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-3 bottom-3 rounded-t-[999px] rounded-b-xl border border-[#f2ca78]/14 group-hover:border-[#f5d287]/28 transition-colors duration-300"
                    />
                    {item.badge && (
                      <span className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[9.5px] font-semibold tracking-wider uppercase bg-[#1a0c04]/88 border border-[#e7bc6c]/55 text-[#fae1ab] shadow-sm backdrop-blur-xs">
                        {item.badge}
                      </span>
                    )}

                    <MannequinVisual
                      item={item}
                      finish={activeFinishMeta}
                      flipped={flipped}
                      traceMode={traceMode}
                      model3DVersion={model3DVersion}
                      className="relative z-[1] h-full w-full max-h-[288px] group-hover:scale-[1.045]"
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewItem(item);
                      }}
                      title="Ampliar maniquí"
                      className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[#1d0f07]/85 border border-[#d6a35a]/45 text-[#f6dfb7] opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#3a200f] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Card Details & Actions */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5 border-t border-[#c99552]/20">
                    <div>
                      <h3 className="font-display text-sm text-[#ffebc2] leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-[11px] text-[#e1be83] mt-0.5">{item.pose}</p>
                      <p className="text-[10.5px] text-[#bfa077] mt-1 leading-snug">
                        Ideal: {item.idealFor}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleInsert(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-b from-[#d8a14c] to-[#9a6024] hover:brightness-110 disabled:opacity-60 text-[11px] font-semibold text-[#fff9eb] shadow cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Preparando…' : 'Usar en hoja'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDownload(item)}
                        title="Descargar maniquí en PNG transparente HD"
                        className="p-2 rounded-xl bg-[#2a160a] hover:bg-[#412310] border border-[#c99552]/40 text-[#f3d8a7] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* High-Resolution Atelier Lightbox Preview */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/78 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl leather-panel border border-[#e3b366]/60 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2"
          >
            <div
              className="relative min-h-[380px] flex items-center justify-center p-6"
              style={{
                backgroundImage:
                  'radial-gradient(ellipse 68% 60% at 50% 45%, rgba(246, 204, 122, 0.2) 0%, rgba(28, 14, 6, 0.92) 78%)',
              }}
            >
              <MannequinVisual
                item={previewItem}
                finish={activeFinishMeta}
                flipped={flipped}
                traceMode={traceMode}
                highRes
                model3DVersion={model3DVersion}
                className="max-h-[430px] w-full"
              />
            </div>

            <div className="p-5 flex flex-col justify-between gap-4 bg-[#201007]">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-[#e6bc6b]">
                      Atelier Alta Costura · {activeFinishMeta.name}
                    </p>
                    <h3 className="font-display text-lg text-[#ffebc2] mt-0.5">
                      {previewItem.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="p-1 rounded-lg text-[#d7b98f] hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-[#e3c699]">{previewItem.pose}</p>
                <p className="text-xs text-[#c7a97f] leading-relaxed">
                  <strong className="text-[#f5ddb2]">Recomendado para:</strong>{' '}
                  {previewItem.idealFor}.
                </p>

                <div className="space-y-1.5 pt-2 border-t border-[#c99552]/25">
                  <span className="text-[11px] text-[#cfa974]">Cambiar acabado:</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MANNEQUIN_FINISHES.map((fin) => (
                      <button
                        key={fin.id}
                        type="button"
                        onClick={() => setActiveFinish(fin.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                          activeFinish === fin.id
                            ? 'bg-[#6b3c1d] border-[#f3c66c] text-white'
                            : 'bg-[#170b04] border-[#b98241]/30 text-[#d7bc95] hover:border-[#e6b96c]/60'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border shrink-0"
                          style={{
                            backgroundColor: fin.swatchBody,
                            borderColor: fin.swatchGold,
                          }}
                        />
                        <span className="truncate">{fin.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setFlipped((v) => !v)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                      flipped
                        ? 'bg-[#7a4520] border-[#f3c66c] text-white'
                        : 'bg-[#170b04] border-[#b98241]/30 text-[#d7bc95]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Espejo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTraceMode((v) => !v)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                      traceMode
                        ? 'bg-[#7a4520] border-[#f3c66c] text-white'
                        : 'bg-[#170b04] border-[#b98241]/30 text-[#d7bc95]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Modo calco</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[#c99552]/25">
                <button
                  type="button"
                  disabled={busyId === previewItem.id}
                  onClick={() => void handleInsert(previewItem)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#d8a14c] to-[#9a6024] hover:brightness-110 text-xs font-semibold text-[#fff9eb] shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Insertar en mi hoja</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === previewItem.id}
                  onClick={() => void handleDownload(previewItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#2a160a] hover:bg-[#412310] border border-[#c99552]/40 text-xs text-[#f3d8a7] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>PNG</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
