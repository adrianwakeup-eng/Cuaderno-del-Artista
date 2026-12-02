import React, { useMemo, useRef, useState } from 'react';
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
  type MannequinFinishId,
  type MannequinItem,
} from '../data/mannequinsCatalog';
import { MannequinArtSvg, renderMannequinSvgToPng } from './MannequinArtSvg';
import { audioEngine } from '../utils/audioEngine';

interface MannequinsGalleryViewProps {
  onInsertMannequin: (dataUrl: string, title: string, widthPx: number) => void;
  onNotify: (msg: string) => void;
  onReturnToNotebook: () => void;
}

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

  const svgRefs = useRef<Record<string, SVGSVGElement | null>>({});
  const previewSvgRef = useRef<SVGSVGElement | null>(null);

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

  const handleInsert = async (item: MannequinItem, fromPreview = false) => {
    const svgEl = fromPreview ? previewSvgRef.current : svgRefs.current[item.id];
    if (!svgEl || busyId) return;
    setBusyId(item.id);
    try {
      audioEngine.playYarnPluck(5);
      const dataUrl = await renderMannequinSvgToPng(svgEl, 960, 1680);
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

  const handleDownload = async (item: MannequinItem, fromPreview = false) => {
    const svgEl = fromPreview ? previewSvgRef.current : svgRefs.current[item.id];
    if (!svgEl || busyId) return;
    setBusyId(item.id);
    try {
      audioEngine.playStitchClick();
      const dataUrl = await renderMannequinSvgToPng(svgEl, 1200, 2100);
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
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#f5cb73]" />
                <h2 className="font-display text-xl sm:text-2xl text-[#ffebc2] tracking-wide">
                  Colección de Maniquíes de Alta Costura
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f5cb73]/15 border border-[#f5cb73]/40 text-[#ffe3a3]">
                  {MANNEQUINS_CATALOG.length} poses · {MANNEQUINS_CATALOG.length * MANNEQUIN_FINISHES.length} variantes
                </span>
              </div>
              <p className="text-xs text-[#dfc397] mt-1">
                Siluetas elegantes con costuras, articulaciones y herrajes dorados listas para
                insertar sin fondo sobre tu cuaderno y diseñar prendas crochet encima.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                audioEngine.playStitchClick();
                onReturnToNotebook();
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-b from-[#e0a344] to-[#a06118] border border-[#ffe29b]/65 text-xs font-bold text-[#fffaf0] cursor-pointer shrink-0 shadow hover:brightness-110"
            >
              Volver al Cuaderno
            </button>
          </div>

          {/* Finishes + Atelier Options + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1 border-t border-[#b98241]/25">
            {/* 4 Luxury Gold Finishes */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#e6c896] mr-1">Acabado:</span>
              {MANNEQUIN_FINISHES.map((fin) => {
                const selected = activeFinish === fin.id;
                return (
                  <button
                    key={fin.id}
                    type="button"
                    title={fin.subtitle}
                    onClick={() => {
                      audioEngine.playStitchClick();
                      setActiveFinish(fin.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#6b3818] border-[#ffe19b] text-[#fff6df] shadow-[0_0_12px_rgba(245,203,115,0.35)]'
                        : 'bg-[#1d0f07]/85 border-[#9e6e36]/45 text-[#e6cca0] hover:border-[#dfb062]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border-2 shrink-0"
                      style={{
                        backgroundColor: fin.swatchBody,
                        borderColor: fin.swatchGold,
                      }}
                    />
                    <span>{fin.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Mirror Flip, Trace Mode & Search */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playToggleChime(!flipped);
                  setFlipped((v) => !v);
                }}
                title="Voltear horizontalmente todas las poses"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  flipped
                    ? 'bg-gradient-to-b from-[#d99d45] to-[#985c1d] border-[#ffe3a3] text-white'
                    : 'bg-[#1d0f07]/85 border-[#9e6e36]/45 text-[#e6cca0] hover:border-[#dfb062]'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Espejo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playToggleChime(!traceMode);
                  setTraceMode((v) => !v);
                }}
                title="Inserta el maniquí al 48% de opacidad para calcar prendas encima"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  traceMode
                    ? 'bg-gradient-to-b from-[#d99d45] to-[#985c1d] border-[#ffe3a3] text-white'
                    : 'bg-[#1d0f07]/85 border-[#9e6e36]/45 text-[#e6cca0] hover:border-[#dfb062]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Modo calco</span>
              </button>

              <div className="relative flex-1 sm:flex-none sm:w-48">
                <Search className="w-3.5 h-3.5 text-[#c89e64] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar pose o modelo..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#180c05]/90 border border-[#9e6e36]/45 text-xs text-[#ffefd2] placeholder:text-[#a88454] focus:outline-none focus:border-[#f0c26b]"
                />
              </div>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {MANNEQUIN_CATEGORIES.map((cat) => {
              const count =
                cat.id === 'todos'
                  ? MANNEQUINS_CATALOG.length
                  : MANNEQUINS_CATALOG.filter((m) => m.category === cat.id).length;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playStitchClick();
                    setActiveCategory(cat.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-b from-[#e0a344] to-[#9c5d19] border-[#ffe3a3] text-white shadow'
                      : 'bg-[#211107]/85 border-[#9e6e36]/40 text-[#e4c89b] hover:border-[#dfb062] hover:text-[#fff2d6]'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Mannequin Showcase Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl leather-panel p-10 text-center text-sm text-[#dfc397]">
            No se encontraron maniquíes con «{search}». Prueba otra búsqueda o categoría.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {filtered.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="group rounded-2xl border border-[#b98241]/45 bg-[linear-gradient(165deg,rgba(46,24,11,0.92)_0%,rgba(22,11,5,0.96)_100%)] overflow-hidden shadow-[0_12px_28px_rgba(0,0,0,0.45)] hover:border-[#f2c464] transition-all flex flex-col"
                >
                  {/* Atelier Stage Preview */}
                  <div
                    onClick={() => setPreviewItem(item)}
                    className="relative aspect-[3/4] p-3 flex items-center justify-center cursor-pointer overflow-hidden bg-[radial-gradient(ellipse_at_50%_38%,rgba(255,232,188,0.16)_0%,rgba(44,24,11,0.55)_65%,rgba(16,8,3,0.9)_100%)]"
                  >
                    {/* Subtle golden atelier backdrop grid */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-20"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(235,193,108,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(235,193,108,0.22) 1px, transparent 1px)',
                        backgroundSize: '24px 24px',
                      }}
                    />
                    <div
                      ref={(node) => {
                        svgRefs.current[item.id] = node?.querySelector('svg') ?? null;
                      }}
                      className="relative z-10 w-full h-full flex items-center justify-center transition-transform duration-300 group-hover:scale-[1.04]"
                    >
                      <MannequinArtSvg
                        mannequinId={item.id}
                        finishId={activeFinish}
                        flipped={flipped}
                        traceOpacity={traceMode ? 0.48 : 1}
                        className="w-full h-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewItem(item);
                      }}
                      title="Ampliar vista"
                      className="absolute top-2 right-2 z-20 p-1.5 rounded-full bg-[#1a0d06]/75 hover:bg-[#492510] border border-[#e3b561]/45 text-[#fae2b0] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Card Info & Actions */}
                  <div className="p-3 flex flex-col gap-2 flex-1 justify-between border-t border-[#b98241]/25">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#ffebc2] leading-tight">
                        {item.name}
                      </h3>
                      <p className="text-[11px] text-[#e6c281] mt-0.5 leading-snug">{item.pose}</p>
                      <p className="text-[10px] text-[#bfa072] mt-1 line-clamp-1">
                        Ideal: {item.idealFor}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleInsert(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-xl bg-gradient-to-b from-[#e0a344] to-[#9b5b17] hover:brightness-110 border border-[#ffe29b]/65 text-[11px] font-bold text-[#fffaf0] shadow cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Insertando...' : 'Usar en hoja'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDownload(item)}
                        title="Descargar PNG transparente HD"
                        className="p-1.5 rounded-xl bg-[#271409] hover:bg-[#3f200e] border border-[#b98241]/50 text-[#f3cf88] cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* High-Resolution Preview Modal */}
      {previewItem && (
        <div
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border-2 border-[#d49e52] bg-[#211107] text-[#ffefd0] shadow-[0_24px_64px_rgba(0,0,0,0.8)] overflow-hidden grid grid-cols-1 sm:grid-cols-2"
          >
            <div className="relative p-6 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(255,235,190,0.18)_0%,rgba(24,12,5,0.95)_80%)] min-h-[340px]">
              <div
                ref={(node) => {
                  previewSvgRef.current = node?.querySelector('svg') ?? null;
                }}
                className="w-full max-w-[240px] aspect-[320/560]"
              >
                <MannequinArtSvg
                  mannequinId={previewItem.id}
                  finishId={activeFinish}
                  flipped={flipped}
                  traceOpacity={traceMode ? 0.48 : 1}
                  className="w-full h-full drop-shadow-[0_14px_26px_rgba(0,0,0,0.65)]"
                />
              </div>
            </div>

            <div className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-[#e2b25a] font-bold">
                      Alta Costura · {activeFinishMeta.name}
                    </p>
                    <h3 className="font-display text-xl text-[#ffebc2] mt-0.5">
                      {previewItem.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="p-1 rounded-lg hover:bg-white/10 text-[#e7c587] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-[#e5c999]">{previewItem.pose}</p>
                <p className="text-xs text-[#c7a778]">
                  <strong className="text-[#f7d894]">Ideal para:</strong> {previewItem.idealFor}
                </p>

                <div className="space-y-2 pt-2 border-t border-[#b98241]/30">
                  <p className="text-[11px] font-semibold text-[#e6c896]">Acabado dorado:</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MANNEQUIN_FINISHES.map((fin) => (
                      <button
                        key={fin.id}
                        type="button"
                        onClick={() => setActiveFinish(fin.id)}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          activeFinish === fin.id
                            ? 'bg-[#6b3818] border-[#ffe19b] text-white'
                            : 'bg-[#170b05] border-[#9e6e36]/40 text-[#dec296] hover:border-[#dfb062]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border shrink-0"
                          style={{ backgroundColor: fin.swatchBody, borderColor: fin.swatchGold }}
                        />
                        <span className="truncate">{fin.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#b98241]/30">
                <button
                  type="button"
                  disabled={busyId === previewItem.id}
                  onClick={() => void handleInsert(previewItem, true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-[#e4a849] to-[#9b5b17] hover:brightness-110 border border-[#ffe29b]/70 text-xs font-bold text-[#fffaf0] shadow inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Insertar en la hoja actual</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === previewItem.id}
                  onClick={() => void handleDownload(previewItem, true)}
                  className="w-full py-2 px-4 rounded-xl bg-[#2a1509] hover:bg-[#3f200e] border border-[#b98241]/55 text-xs font-semibold text-[#f3cf88] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar PNG transparente HD</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
