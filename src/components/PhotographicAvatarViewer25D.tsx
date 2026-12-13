import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Camera, ChevronLeft, ChevronRight, Info, RotateCcw, X } from 'lucide-react';
import type { DressingRoomGarment, RunwayColorGrade, VestidorSpinSpeed } from '../types/crochet';
import type { StaticModelPose2D } from '../data/pasarelasAltaModaCatalog';
import {
  composeTransparentModelWithRug,
  estimateBottomPadFractionFromSrc,
  isGradeIdentity,
  measureImageBottomPadFraction,
  renderSkinSafeRunwayImage,
  type SkinToneGrade,
  type TransparentModelWithRugResult,
} from '../utils/garmentRunwayRenderer';
import { fitSafeCanvasSize, superRenderImageToCanvas } from '../utils/ultraHdImageEngine';
import {
  STUDIO_LIGHT_PRESETS,
  type BodyMeasurements,
  type GraphicsQualityLevel,
  type StudioLightPresetId,
} from '../utils/atelierMannequin3D';
import {
  collectBundlePhotoUrls,
  loadVestidorManifests,
  normalizeAngleDeg,
  OFFICIAL_MODEL_MANIFEST,
  OUTFIT_PHOTO_MANIFESTS,
  PHOTO_POSES,
  preloadPhotoUrls,
  resolveFittingView,
  yawRadToManifestDeg,
  type VestidorManifestBundle,
} from '../data/vestidorPhotoManifest';
import { audioEngine } from '../utils/audioEngine';
import { CircularCrochetRug } from './ArtisanCrochetDecorations';
import { StageMacrameCurtains, StageVintageSewingMachine } from './VestidorDecorAssets';

export interface PhotographicAvatarViewerHandle {
  captureSnapshot: (options?: { clean?: boolean }) => string | null;
  exportTransparentModelWithRug: (options?: {
    resolution?: 'hd' | '2k';
  }) => Promise<TransparentModelWithRugResult | null>;
  getCurrentFrameInfo: () => { src: string; label: string; angleDeg: number };
  setTargetYaw: (rad: number) => void;
  setTargetAngleDeg: (deg: number) => void;
  stepAngle: (direction: 1 | -1) => void;
  zoomBy: (delta: number) => void;
  resetCamera: () => void;
  loadCustomPhoto: (url: string, fileName?: string) => void;
  clearCustomPhoto: () => void;
}

export interface PhotographicAvatarViewerProps {
  selectedTop: DressingRoomGarment | null;
  selectedBottom: DressingRoomGarment | null;
  overrideTopPalette?: string[] | null;
  overrideBottomPalette?: string[] | null;
  showClothing: boolean;
  knitRelief: boolean;
  poseIndex: number;
  isSpinning360: boolean;
  spinSpeed?: VestidorSpinSpeed;
  isAnimatingPose: boolean;
  lightPreset: StudioLightPresetId;
  qualityLevel: GraphicsQualityLevel;
  measurements: BodyMeasurements;
  manifestBundle?: VestidorManifestBundle;
  hideBottomSpinBadge?: boolean;
  hideDefaultFloorBasket?: boolean;
  cleanStageMode?: boolean;
  reducedMotion?: boolean;
  soundEnabled?: boolean;
  curtainsOpen?: boolean;
  curtainSrc?: string;
  curtainShowDreamcatcher?: boolean;
  skinTone?: SkinToneGrade | null;
  sewingPaused?: boolean;
  static2DMode?: boolean;
  activePose2D?: StaticModelPose2D;
  seasonalModelSrc?: string;
  modelScale?: number;
  onChangeModelScale?: (nextScale: number) => void;
  onToggleSewingPaused?: () => void;
  onToggleSpin360: () => void;
  onStopSpin360: () => void;
  onYawChange?: (deg: number) => void;
  onZoomChange?: (zoom: number) => void;
  onClearTop: () => void;
  onClearBottom: () => void;
  onRestoreFlagshipOutfit?: () => void;
  onResetColors?: () => void;
  onRequestNaturalPose?: () => void;
  onEditActiveGarment?: () => void;
}

interface StudioMoodVisuals {
  radialGlow: string;
  vignette: string;
  imageFilter: string;
  imageFilterFlat: string;
  rimTint: string;
  canvasWallTop: string;
  canvasWallMid: string;
  canvasFloorTop: string;
  canvasFloorBot: string;
}

const STUDIO_MOOD_MAP: Record<StudioLightPresetId, StudioMoodVisuals> = {
  vestidor_lujo: {
    radialGlow:
      'radial-gradient(ellipse 68% 66% at 50% 40%, rgba(255,248,236,0.58) 0%, rgba(247,219,198,0.22) 52%, rgba(214,174,154,0) 80%)',
    vignette:
      'radial-gradient(ellipse 88% 92% at 50% 50%, rgba(0,0,0,0) 64%, rgba(140,86,62,0.14) 100%)',
    imageFilter: 'none',
    imageFilterFlat: 'none',
    rimTint: 'rgba(255, 245, 224, 0.45)',
    canvasWallTop: '#f3d8cc',
    canvasWallMid: '#e6c2b3',
    canvasFloorTop: '#dbb494',
    canvasFloorBot: '#c49674',
  },
  pasarela: {
    radialGlow:
      'radial-gradient(ellipse 66% 68% at 50% 34%, rgba(255,253,248,0.72) 0%, rgba(248,234,224,0.28) 54%, rgba(218,186,170,0) 82%)',
    vignette:
      'radial-gradient(ellipse 88% 92% at 50% 50%, rgba(0,0,0,0) 66%, rgba(132,96,80,0.12) 100%)',
    imageFilter: 'contrast(1.05) saturate(1.02) brightness(1.04)',
    imageFilterFlat: 'contrast(1.01) saturate(1) brightness(1.02)',
    rimTint: 'rgba(255, 252, 245, 0.56)',
    canvasWallTop: '#f8e6dc',
    canvasWallMid: '#ebd0c4',
    canvasFloorTop: '#e0bda0',
    canvasFloorBot: '#ca9e7c',
  },
  claroscuro: {
    radialGlow:
      'radial-gradient(ellipse 58% 60% at 45% 38%, rgba(255,232,196,0.44) 0%, rgba(196,148,120,0.14) 48%, rgba(118,74,52,0) 78%)',
    vignette:
      'radial-gradient(ellipse 76% 80% at 50% 48%, rgba(0,0,0,0) 46%, rgba(88,46,28,0.34) 100%)',
    imageFilter: 'contrast(1.09) saturate(0.98) brightness(0.97)',
    imageFilterFlat: 'contrast(1.03) saturate(0.98) brightness(0.98)',
    rimTint: 'rgba(255, 224, 174, 0.36)',
    canvasWallTop: '#dfb9a7',
    canvasWallMid: '#c69886',
    canvasFloorTop: '#bd9272',
    canvasFloorBot: '#9e7152',
  },
  dorada: {
    radialGlow:
      'radial-gradient(ellipse 72% 68% at 52% 40%, rgba(255,234,174,0.58) 0%, rgba(246,200,136,0.24) 52%, rgba(208,154,104,0) 80%)',
    vignette:
      'radial-gradient(ellipse 86% 88% at 50% 50%, rgba(0,0,0,0) 60%, rgba(148,88,40,0.18) 100%)',
    imageFilter: 'contrast(1.03) saturate(1.06) sepia(0.06) brightness(1.02)',
    imageFilterFlat: 'contrast(1) saturate(1.03) sepia(0.03) brightness(1.01)',
    rimTint: 'rgba(255, 228, 152, 0.48)',
    canvasWallTop: '#f5dac0',
    canvasWallMid: '#e8c2a4',
    canvasFloorTop: '#deb58c',
    canvasFloorBot: '#c29064',
  },
  clasico: {
    radialGlow:
      'radial-gradient(ellipse 68% 64% at 50% 42%, rgba(255,246,232,0.5) 0%, rgba(235,204,186,0.2) 52%, rgba(196,164,144,0) 80%)',
    vignette:
      'radial-gradient(ellipse 88% 90% at 50% 50%, rgba(0,0,0,0) 64%, rgba(128,88,68,0.14) 100%)',
    imageFilter: 'contrast(1.01) saturate(1.0) brightness(1.01)',
    imageFilterFlat: 'contrast(1) saturate(1) brightness(1)',
    rimTint: 'rgba(255, 244, 226, 0.38)',
    canvasWallTop: '#f1dad0',
    canvasWallMid: '#e2c4b6',
    canvasFloorTop: '#d7b498',
    canvasFloorBot: '#be9578',
  },
};

export const PhotographicAvatarViewer25D = React.forwardRef<
  PhotographicAvatarViewerHandle,
  PhotographicAvatarViewerProps
>(
  (
    {
      selectedTop,
      selectedBottom,
      overrideTopPalette,
      overrideBottomPalette,
      showClothing,
      knitRelief,
      poseIndex,
      isSpinning360,
      spinSpeed = 'normal',
      isAnimatingPose,
      lightPreset,
      qualityLevel,
      measurements,
      manifestBundle: externalBundle,
      hideBottomSpinBadge = false,
      hideDefaultFloorBasket = false,
      cleanStageMode = false,
      reducedMotion = false,
      soundEnabled = false,
      curtainsOpen = true,
      curtainSrc,
      curtainShowDreamcatcher = true,
      skinTone = null,
      sewingPaused = false,
      static2DMode = false,
      activePose2D,
      seasonalModelSrc,
      modelScale,
      onChangeModelScale,
      onToggleSewingPaused,
      onToggleSpin360,
      onStopSpin360,
      onYawChange,
      onZoomChange,
      onClearTop,
      onClearBottom,
      onResetColors,
      onRequestNaturalPose,
      onEditActiveGarment,
    },
    ref
  ) => {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const stageAssemblyRef = useRef<HTMLDivElement | null>(null);
    const activeImgRef = useRef<HTMLImageElement | null>(null);
    const backdropImgRef = useRef<HTMLImageElement | null>(null);
    const rugImgRef = useRef<HTMLImageElement | null>(null);
    const onYawChangeRef = useRef(onYawChange);
    onYawChangeRef.current = onYawChange;
    const onZoomChangeRef = useRef(onZoomChange);
    onZoomChangeRef.current = onZoomChange;
    const playClick = useCallback(() => {
      if (soundEnabled) audioEngine.playStitchClick();
    }, [soundEnabled]);

    // Live measured stage box & model image foot-sole metrics so the circular crochet rug
    // ALWAYS sits flat underneath the model's shoe soles across every viewport, garment & pose.
    const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 520, h: 660 });
    const [modelMetrics, setModelMetrics] = useState<{ aspect: number; bottomPadFrac: number }>({
      aspect: 1280 / 2160,
      bottomPadFrac: 0.0416,
    });

    useEffect(() => {
      const el = stageAssemblyRef.current;
      if (!el) return;
      const updateBox = () => {
        // IMPORTANT: Use clientWidth/clientHeight (layout dimensions), NEVER getBoundingClientRect(),
        // because stageAssemblyRef sits inside a CSS `scale(zoom)` wrapper — getBoundingClientRect()
        // returns CSS-scaled pixels and corrupts modelH/rugW whenever zoom !== 1!
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (w > 40 && h > 40) {
          setStageBox((prev) =>
            Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 ? prev : { w, h }
          );
        }
      };
      updateBox();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(updateBox);
        ro.observe(el);
        return () => ro.disconnect();
      }
      window.addEventListener('resize', updateBox);
      return () => window.removeEventListener('resize', updateBox);
    }, []);

    useEffect(() => {
      const bg = new Image();
      bg.src = '/vestidor/artisan/studio-backdrop.jpg';
      backdropImgRef.current = bg;
      const rug = new Image();
      rug.src = '/vestidor/artisan/crochet-rug.png';
      rugImgRef.current = rug;
    }, []);

    const [internalBundle, setInternalBundle] = useState<VestidorManifestBundle>(() => ({
      model: OFFICIAL_MODEL_MANIFEST,
      poses: PHOTO_POSES,
      outfits: OUTFIT_PHOTO_MANIFESTS,
    }));
    const bundle = externalBundle ?? internalBundle;

    useEffect(() => {
      if (externalBundle) {
        preloadPhotoUrls(collectBundlePhotoUrls(externalBundle));
        return;
      }
      let alive = true;
      void loadVestidorManifests().then((loaded) => {
        if (alive) setInternalBundle(loaded);
      });
      return () => {
        alive = false;
      };
    }, [externalBundle]);

    const [customPhoto, setCustomPhoto] = useState<{ url: string; label: string } | null>(null);

    // Angle, zoom, pan, and 2.5D parallax state
    const [angleDeg, setAngleDeg] = useState<number>(0);
    const [zoom, setZoom] = useState<number>(1.0);
    const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState<boolean>(false);
    const [cameraFloatPhase, setCameraFloatPhase] = useState<number>(0);

    // Smooth dual-layer photographic crossfade state
    const [displayedSrc, setDisplayedSrc] = useState<string>('');
    const [previousSrc, setPreviousSrc] = useState<string | null>(null);
    const [previousFlipX, setPreviousFlipX] = useState<boolean>(false);
    const [isFading, setIsFading] = useState<boolean>(false);
    const fadeTimerRef = useRef<number | null>(null);
    const lastDisplayedFlipXRef = useRef<boolean>(false);

    // Multi-touch pinch-to-zoom pointer tracker
    const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
    const pinchRef = useRef<{
      active: boolean;
      startDist: number;
      startZoom: number;
      lastMidX: number;
      lastMidY: number;
    }>({
      active: false,
      startDist: 0,
      startZoom: 1,
      lastMidX: 0,
      lastMidY: 0,
    });

    const dragRef = useRef<{
      active: boolean;
      mode: 'rotate' | 'pan';
      pointerId: number;
      startX: number;
      startY: number;
      lastX: number;
      lastY: number;
      accumulatedDeg: number;
    }>({
      active: false,
      mode: 'rotate',
      pointerId: -1,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      accumulatedDeg: 0,
    });

    const resolved = useMemo(
      () =>
        resolveFittingView({
          selectedTop,
          selectedBottom,
          overrideTopPalette,
          overrideBottomPalette,
          showClothing,
          poseIndex,
          angleDeg,
          customPhotoUrl: customPhoto?.url ?? null,
          customPhotoLabel: customPhoto?.label ?? null,
          bundle,
        }),
      [
        selectedTop,
        selectedBottom,
        overrideTopPalette,
        overrideBottomPalette,
        showClothing,
        poseIndex,
        angleDeg,
        customPhoto,
        bundle,
      ]
    );

    const activeGarment = showClothing ? (selectedTop ?? selectedBottom) : null;

    // Resolve the raw 2D source respecting dedicated garment multi-angle views & official 2K base poses
    const { effectiveRawModelSrc, isBaseAngleFallback } = useMemo(() => {
      if (customPhoto?.url) {
        return { effectiveRawModelSrc: customPhoto.url, isBaseAngleFallback: false };
      }
      if (seasonalModelSrc && showClothing && !activeGarment && activePose2D?.id === 'frontal-pasarela') {
        return { effectiveRawModelSrc: seasonalModelSrc, isBaseAngleFallback: false };
      }
      if (static2DMode && activePose2D) {
        const angle = activePose2D.viewAngle;
        if (angle && angle !== 'front') {
          const garmentAngleSrc = activeGarment?.modelViews?.[angle];
          if (garmentAngleSrc) {
            return { effectiveRawModelSrc: garmentAngleSrc, isBaseAngleFallback: false };
          }
          if (activePose2D.overrideBaseSrc) {
            return {
              effectiveRawModelSrc: activePose2D.overrideBaseSrc,
              isBaseAngleFallback: Boolean(activeGarment),
            };
          }
        }
        if (!activeGarment && activePose2D.overrideBaseSrc) {
          return { effectiveRawModelSrc: activePose2D.overrideBaseSrc, isBaseAngleFallback: false };
        }
        if (activeGarment && activePose2D.dressedOverrideSrc) {
          return { effectiveRawModelSrc: activePose2D.dressedOverrideSrc, isBaseAngleFallback: false };
        }
      }
      return { effectiveRawModelSrc: resolved.activeFrame.src, isBaseAngleFallback: false };
    }, [customPhoto, seasonalModelSrc, showClothing, static2DMode, activePose2D, activeGarment, resolved.activeFrame.src]);

    // Garment masks share the coordinate system of the front photo.
    const garmentMaskUrl = effectiveRawModelSrc === activeGarment?.modelViews?.front
      ? activeGarment?.garmentMaskUrl
      : undefined;

    // Combine runway couture color grade with EXACT hyperrealistic yarn-ball dyeing (strictly skin-safe!)
    const effectiveColorGrade = useMemo<(RunwayColorGrade & { exactDye?: boolean }) | null>(() => {
      if (!activeGarment || customPhoto?.url || !garmentMaskUrl || isBaseAngleFallback) return null;
      const overrideHex = (activeGarment === selectedTop ? overrideTopPalette : overrideBottomPalette)?.[0];
      if (overrideHex) {
        return {
          tintHex: overrideHex,
          tintStrength: 0.92,
          exactDye: true,
        };
      }
      return activeGarment.runwayColorGrade ?? null;
    }, [activeGarment, customPhoto, isBaseAngleFallback, overrideTopPalette, overrideBottomPalette, garmentMaskUrl, selectedTop]);

    const [gradedState, setGradedState] = useState<{ rawSrc: string; url: string }>({
      rawSrc: '',
      url: '',
    });

    useEffect(() => {
      let alive = true;
      if (!effectiveRawModelSrc) return;
      const hasGarmentChange = Boolean(effectiveColorGrade && !isGradeIdentity(effectiveColorGrade));
      const hasSkinChange = Boolean(skinTone && skinTone.id !== 'natural');
      if (!hasGarmentChange && !hasSkinChange) {
        setGradedState({ rawSrc: effectiveRawModelSrc, url: effectiveRawModelSrc });
        return;
      }
      void renderSkinSafeRunwayImage(
        effectiveRawModelSrc,
        garmentMaskUrl,
        effectiveColorGrade,
        1800,
        skinTone
      )
        .then((outUrl) => {
          if (alive) setGradedState({ rawSrc: effectiveRawModelSrc, url: outUrl });
        })
        .catch(() => {
          if (alive) setGradedState({ rawSrc: effectiveRawModelSrc, url: effectiveRawModelSrc });
        });
      return () => {
        alive = false;
      };
    }, [effectiveRawModelSrc, garmentMaskUrl, effectiveColorGrade, skinTone]);

    // Never display a stale graded image belonging to a different pose/garment
    const targetDisplaySrc =
      gradedState.rawSrc === effectiveRawModelSrc && gradedState.url
        ? gradedState.url
        : effectiveRawModelSrc;

    const poseFlipX = Boolean(static2DMode && activePose2D?.flipX);

    useEffect(() => {
      preloadPhotoUrls(resolved.availableFrames.map((f) => f.src));
    }, [resolved.availableFrames]);

    useEffect(() => {
      const nextSrc = targetDisplaySrc;
      if (!nextSrc) return;
      if (!displayedSrc) {
        setDisplayedSrc(nextSrc);
        lastDisplayedFlipXRef.current = poseFlipX;
        return;
      }
      if (nextSrc === displayedSrc) {
        lastDisplayedFlipXRef.current = poseFlipX;
        return;
      }

      setPreviousSrc(displayedSrc);
      setPreviousFlipX(lastDisplayedFlipXRef.current);
      setDisplayedSrc(nextSrc);
      lastDisplayedFlipXRef.current = poseFlipX;
      setIsFading(true);

      if (fadeTimerRef.current) {
        window.clearTimeout(fadeTimerRef.current);
      }
      fadeTimerRef.current = window.setTimeout(() => {
        setPreviousSrc(null);
        setIsFading(false);
        fadeTimerRef.current = null;
      }, 220);
    }, [targetDisplaySrc, displayedSrc, poseFlipX]);

    useEffect(() => {
      return () => {
        if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      };
    }, []);

    useEffect(() => {
      onYawChangeRef.current?.(Math.round(resolved.resolvedAngleDeg));
    }, [resolved.resolvedAngleDeg]);

    useEffect(() => {
      onZoomChangeRef.current?.(zoom);
    }, [zoom]);

    const stepAngle = useCallback(
      (direction: 1 | -1) => {
        const frames = resolved.availableFrames;
        if (frames.length <= 1) {
          if (onRequestNaturalPose && resolved.poseId !== 'natural') {
            onRequestNaturalPose();
            setAngleDeg((prev) => normalizeAngleDeg(prev + direction * 90));
          } else {
            // Let user inspect next angle even if only 1 view exists so honest missing-angle banner shows cleanly
            setAngleDeg((prev) => normalizeAngleDeg(prev + direction * 90));
          }
          return;
        }
        const sorted = [...frames].sort((a, b) => a.angleDeg - b.angleDeg);
        const currentIdx = Math.max(
          0,
          sorted.findIndex((f) => f.id === resolved.activeFrame.id)
        );
        const nextIdx = (currentIdx + direction + sorted.length) % sorted.length;
        setAngleDeg(sorted[nextIdx].angleDeg);
      },
      [resolved.availableFrames, resolved.activeFrame.id, resolved.poseId, onRequestNaturalPose]
    );

    useEffect(() => {
      if (!isSpinning360) return;

      if (resolved.availableFrames.length <= 1) {
        if (onRequestNaturalPose && resolved.poseId !== 'natural') {
          onRequestNaturalPose();
        } else {
          onStopSpin360();
        }
        return;
      }

      const count = resolved.availableFrames.length;
      const cycleDurationMs =
        spinSpeed === 'lento' ? 8400 : spinSpeed === 'rapido' ? 2400 : 4800;
      const stepMs = Math.max(240, Math.round(cycleDurationMs / count));
      const id = window.setInterval(() => {
        stepAngle(1);
      }, stepMs);

      return () => window.clearInterval(id);
    }, [
      isSpinning360,
      spinSpeed,
      resolved.availableFrames.length,
      resolved.poseId,
      stepAngle,
      onRequestNaturalPose,
      onStopSpin360,
    ]);

    useEffect(() => {
      if (!isAnimatingPose || reducedMotion) {
        setCameraFloatPhase(0);
        return;
      }
      let rafId = 0;
      const start = performance.now();
      const tick = (now: number) => {
        setCameraFloatPhase((now - start) / 1000);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    }, [isAnimatingPose, reducedMotion]);

    // Super-rendered 2K PNG snapshot reproducing the sunlit blush-cream studio, wood floor & circular crochet rug
    const captureSnapshot = useCallback(
      (options?: { clean?: boolean }): string | null => {
        const img = activeImgRef.current;
        if (!img || !img.complete || img.naturalWidth === 0) return null;

        const safe = fitSafeCanvasSize(1806, 2560);
        const W = safe.width;
        const H = safe.height;
        const unit = H / 1360;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const mood = STUDIO_MOOD_MAP[lightPreset] ?? STUDIO_MOOD_MAP.vestidor_lujo;

        // 1. Photorealistic studio room backdrop super-rendered cleanly
        const bgImg = backdropImgRef.current;
        if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
          const bgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
          const drawH = H;
          const drawW = Math.round(drawH * bgAspect);
          const offsetX = (W - drawW) / 2;
          const superBg = superRenderImageToCanvas(bgImg, drawW, drawH, {
            sharpness: 0.55,
            clarity: 0.04,
            vibrance: 0.03,
          });
          ctx.drawImage(superBg, offsetX, 0, drawW, drawH);
        } else {
          const wallGrad = ctx.createRadialGradient(
            W * 0.5,
            H * 0.34,
            40 * unit,
            W * 0.5,
            H * 0.45,
            W * 0.85
          );
          wallGrad.addColorStop(0, '#fff4ea');
          wallGrad.addColorStop(0.45, mood.canvasWallTop);
          wallGrad.addColorStop(1, mood.canvasWallMid);
          ctx.fillStyle = wallGrad;
          ctx.fillRect(0, 0, W, H);
        }

        // 2. Photorealistic 3D circular hand-crocheted rug super-rendered flat beneath the model's feet
        const bottomPadFrac = measureImageBottomPadFraction(img);
        const rugW = Math.round(700 * unit);
        const rugH = Math.round(rugW / 2.85);
        const rugBottomY = H - Math.round(64 * unit);
        const rugTopY = rugBottomY - rugH;
        const soleY = rugBottomY - Math.round(rugH * 0.48);

        ctx.save();
        const rugImg = rugImgRef.current;
        if (rugImg && rugImg.complete && rugImg.naturalWidth > 0) {
          const rugFloorShadow = ctx.createRadialGradient(
            W / 2,
            rugBottomY - rugH * 0.42,
            rugW * 0.18,
            W / 2,
            rugBottomY - rugH * 0.42,
            rugW * 0.54
          );
          rugFloorShadow.addColorStop(0, 'rgba(62, 28, 12, 0.34)');
          rugFloorShadow.addColorStop(0.72, 'rgba(62, 28, 12, 0.14)');
          rugFloorShadow.addColorStop(1, 'rgba(62, 28, 12, 0)');
          ctx.fillStyle = rugFloorShadow;
          ctx.beginPath();
          ctx.ellipse(W / 2, rugBottomY - rugH * 0.42, rugW * 0.53, rugH * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();

          const superRug = superRenderImageToCanvas(rugImg, rugW, rugH, {
            sharpness: 0.78,
            clarity: 0.06,
            vibrance: 0.04,
          });
          ctx.drawImage(superRug, (W - rugW) / 2, rugTopY, rugW, rugH);
        }

        // Grounded foot contact shadows directly under the shoe soles on the rug center medallion
        const footShadow = ctx.createRadialGradient(
          W / 2,
          soleY + 3 * unit,
          16 * unit,
          W / 2,
          soleY + 3 * unit,
          178 * unit
        );
        footShadow.addColorStop(0, 'rgba(54, 24, 10, 0.44)');
        footShadow.addColorStop(0.58, 'rgba(54, 24, 10, 0.18)');
        footShadow.addColorStop(1, 'rgba(54, 24, 10, 0)');
        ctx.fillStyle = footShadow;
        ctx.beginPath();
        ctx.ellipse(W / 2, soleY + 3 * unit, 178 * unit, 25 * unit, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 3. Super-rendered 8K photographic model with shoe soles anchored squarely on the rug center
        const maxDrawH = Math.round((soleY - 64 * unit) / Math.max(0.5, 1 - bottomPadFrac));
        const maxDrawW = W - Math.round(120 * unit);
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        let targetH = maxDrawH;
        let targetW = targetH * aspect;
        if (targetW > maxDrawW) {
          targetW = maxDrawW;
          targetH = targetW / aspect;
        }
        const drawX = (W - targetW) / 2;
        const drawY = soleY - targetH * (1 - bottomPadFrac);

        const superModel = superRenderImageToCanvas(img, Math.round(targetW), Math.round(targetH), {
          sharpness: 0.84,
          clarity: 0.06,
          vibrance: 0.04,
        });

        ctx.save();
        ctx.filter = knitRelief ? mood.imageFilter : mood.imageFilterFlat;
        if (poseFlipX) {
          ctx.translate(drawX + targetW / 2, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(superModel, -targetW / 2, drawY, targetW, targetH);
        } else {
          ctx.drawImage(superModel, drawX, drawY, targetW, targetH);
        }
        ctx.restore();

        // 4. Optional subtle native 8K vector caption omitted in Clean Photo (Sin interfaz) mode
        if (!options?.clean) {
          ctx.save();
          ctx.font = `600 ${Math.round(20 * unit)}px Georgia, serif`;
          ctx.fillStyle = 'rgba(84, 42, 18, 0.82)';
          ctx.textAlign = 'center';
          ctx.fillText(
            `El Vestidor Dorado · ${resolved.outfitName} · ${activePose2D?.title ?? resolved.activeFrame.label}`,
            W / 2,
            H - Math.round(32 * unit)
          );
          ctx.restore();
        }

        return canvas.toDataURL('image/png');
      },
      [lightPreset, knitRelief, poseFlipX, resolved.outfitName, resolved.activeFrame.label, activePose2D?.title]
    );

    const exportTransparentModelWithRug = useCallback(
      async (options?: { resolution?: 'hd' | '2k' }) => {
        const modelSrc = displayedSrc || targetDisplaySrc || resolved.activeFrame.src;
        if (!modelSrc) return null;
        return composeTransparentModelWithRug({
          modelSrc,
          rugSrc: '/vestidor/artisan/crochet-rug.webp',
          flipX: Boolean(static2DMode && activePose2D?.flipX),
          includeRug: true,
          resolution: options?.resolution ?? '2k',
        });
      },
      [displayedSrc, targetDisplaySrc, resolved.activeFrame.src, static2DMode, activePose2D?.flipX]
    );

    useImperativeHandle(
      ref,
      () => ({
        captureSnapshot,
        exportTransparentModelWithRug,
        getCurrentFrameInfo: () => ({
          src: displayedSrc || targetDisplaySrc || resolved.activeFrame.src,
          label: static2DMode && activePose2D ? activePose2D.title : resolved.activeFrame.label,
          angleDeg: Math.round(resolved.resolvedAngleDeg),
        }),
        setTargetYaw: (rad: number) => {
          const targetDeg = yawRadToManifestDeg(rad);
          setAngleDeg(targetDeg);
        },
        setTargetAngleDeg: (deg: number) => {
          setAngleDeg(normalizeAngleDeg(deg));
        },
        stepAngle,
        zoomBy: (delta: number) => {
          setZoom((prev) => {
            const next = Math.max(0.85, Math.min(2.6, Number((prev - delta * 0.24).toFixed(2))));
            if (next <= 1.04) setPan({ x: 0, y: 0 });
            return next;
          });
        },
        resetCamera: () => {
          setZoom(1.0);
          setPan({ x: 0, y: 0 });
          setAngleDeg(0);
          setParallax({ x: 0, y: 0 });
        },
        loadCustomPhoto: (url: string, fileName?: string) => {
          setCustomPhoto({
            url,
            label: fileName || 'Fotografía de estudio cargada',
          });
          setZoom(1.0);
          setPan({ x: 0, y: 0 });
        },
        clearCustomPhoto: () => {
          setCustomPhoto(null);
        },
      }),
      [
        captureSnapshot,
        exportTransparentModelWithRug,
        stepAngle,
        displayedSrc,
        targetDisplaySrc,
        static2DMode,
        activePose2D,
        resolved.activeFrame.src,
        resolved.activeFrame.label,
        resolved.resolvedAngleDeg,
      ]
    );

    const zoomRef = useRef<number>(zoom);
    zoomRef.current = zoom;

    const getPanLimits = useCallback(
      (z: number) => {
        const sh = stageRef.current?.clientHeight || stageBox.h || 600;
        const sw = stageRef.current?.clientWidth || stageBox.w || 520;
        // Generous head-to-toe vertical & horizontal travel so even at 340% zoom
        // the user can freely move the model all the way down (crown of head centered)
        // AND all the way up (shorts, legs, shoes & crochet rug centered).
        const maxPanY = Math.round(Math.max(sh * 0.42, sh * (0.58 * z + 0.14)));
        const maxPanX = Math.round(Math.max(sw * 0.32, sw * (0.44 * z)));
        return { maxPanX, maxPanY };
      },
      [stageBox.h, stageBox.w]
    );

    const updateZoomWithPan = useCallback(
      (nextScale: number, notifyParent: boolean) => {
        const prevZoom = zoomRef.current;
        const clamped = Math.max(0.55, Math.min(3.4, Number(nextScale.toFixed(2))));
        zoomRef.current = clamped;
        setZoom(clamped);
        if (clamped <= 1.02) {
          setPan({ x: 0, y: 0 });
        } else {
          const { maxPanX, maxPanY } = getPanLimits(clamped);
          const scaleRatio = prevZoom > 1.02 ? clamped / prevZoom : 1;
          setPan((prev) => ({
            x: Math.max(-maxPanX, Math.min(maxPanX, Math.round(prev.x * scaleRatio))),
            y: Math.max(-maxPanY, Math.min(maxPanY, Math.round(prev.y * scaleRatio))),
          }));
        }
        if (notifyParent) {
          onChangeModelScale?.(clamped);
        }
      },
      [getPanLimits, onChangeModelScale]
    );

    // Sync controlled external modelScale smoothly (55% - 340% full head-to-toe inspection)
    useEffect(() => {
      if (typeof modelScale === 'number' && Number.isFinite(modelScale)) {
        const clamped = Math.max(0.55, Math.min(3.4, Number(modelScale.toFixed(2))));
        if (Math.abs(clamped - zoomRef.current) > 0.004) {
          updateZoomWithPan(clamped, false);
        }
      }
    }, [modelScale, updateZoomWithPan]);

    const applyScale2D = useCallback(
      (nextScale: number) => {
        updateZoomWithPan(nextScale, true);
      },
      [updateZoomWithPan]
    );

    const focusBodyZone = useCallback(
      (zone: 'full' | 'head' | 'torso' | 'feet') => {
        playClick();
        const sh = stageRef.current?.clientHeight || stageBox.h || 600;
        if (zone === 'full') {
          applyScale2D(1.0);
          setPan({ x: 0, y: 0 });
          return;
        }
        const currentZoom = zoomRef.current;
        const targetZoom =
          currentZoom >= 1.55
            ? currentZoom
            : zone === 'head'
              ? 2.25
              : zone === 'torso'
                ? 2.0
                : 2.15;
        zoomRef.current = targetZoom;
        setZoom(targetZoom);
        onChangeModelScale?.(targetZoom);
        const { maxPanY } = getPanLimits(targetZoom);
        const rawY =
          zone === 'head'
            ? Math.round(sh * 0.34 * targetZoom)
            : zone === 'torso'
              ? Math.round(sh * 0.05 * targetZoom)
              : Math.round(-sh * 0.35 * targetZoom);
        setPan({ x: 0, y: Math.max(-maxPanY, Math.min(maxPanY, rawY)) });
      },
      [playClick, applyScale2D, getPanLimits, onChangeModelScale, stageBox.h]
    );

    // Sync camera zoom & pan cleanly whenever the user switches 2D pose framing
    const lastAppliedPoseIdRef = useRef<string | undefined>(activePose2D?.id);
    useEffect(() => {
      if (!static2DMode || !activePose2D) return;
      if (lastAppliedPoseIdRef.current === activePose2D.id) return;
      lastAppliedPoseIdRef.current = activePose2D.id;

      const sh = stageRef.current?.clientHeight || stageBox.h || 600;
      if (activePose2D.framing === 'mid') {
        const targetZoom = 1.62;
        const { maxPanY } = getPanLimits(targetZoom);
        const targetY = Math.max(-maxPanY, Math.min(maxPanY, Math.round(sh * 0.14 * targetZoom)));
        zoomRef.current = targetZoom;
        setZoom(targetZoom);
        setPan({ x: 0, y: targetY });
        onChangeModelScale?.(targetZoom);
      } else if (activePose2D.framing === 'portrait') {
        const targetZoom = 2.05;
        const { maxPanY } = getPanLimits(targetZoom);
        const targetY = Math.max(-maxPanY, Math.min(maxPanY, Math.round(sh * 0.29 * targetZoom)));
        zoomRef.current = targetZoom;
        setZoom(targetZoom);
        setPan({ x: 0, y: targetY });
        onChangeModelScale?.(targetZoom);
      } else if (activePose2D.framing === 'wide') {
        const targetZoom = 0.88;
        zoomRef.current = targetZoom;
        setZoom(targetZoom);
        setPan({ x: 0, y: 0 });
        onChangeModelScale?.(targetZoom);
      } else {
        zoomRef.current = 1.0;
        setZoom(1.0);
        setPan({ x: 0, y: 0 });
        onChangeModelScale?.(1.0);
      }
    }, [static2DMode, activePose2D, getPanLimits, onChangeModelScale, stageBox.h]);

    const resizeHandleRef = useRef<{
      active: boolean;
      pointerId: number;
      startY: number;
      startX: number;
      startScale: number;
    }>({ active: false, pointerId: -1, startY: 0, startX: 0, startScale: 1 });

    const handleResizeHandleDown = useCallback(
      (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        resizeHandleRef.current = {
          active: true,
          pointerId: e.pointerId,
          startY: e.clientY,
          startX: e.clientX,
          startScale: zoom,
        };
        setIsDragging(true);
      },
      [zoom]
    );

    const handleResizeHandleMove = useCallback(
      (e: React.PointerEvent<HTMLButtonElement>) => {
        if (!resizeHandleRef.current.active || resizeHandleRef.current.pointerId !== e.pointerId) {
          return;
        }
        e.stopPropagation();
        // Dragging up or right makes the model bigger; dragging down or left makes it smaller
        const deltaPx =
          (resizeHandleRef.current.startY - e.clientY) * 0.75 +
          (e.clientX - resizeHandleRef.current.startX) * 0.55;
        applyScale2D(resizeHandleRef.current.startScale + deltaPx / 260);
      },
      [applyScale2D]
    );

    const handleResizeHandleUp = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
      if (resizeHandleRef.current.pointerId === e.pointerId) {
        resizeHandleRef.current.active = false;
        resizeHandleRef.current.pointerId = -1;
        setIsDragging(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    }, []);

    const handlePointerDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (
          (e.target as HTMLElement).closest('button, input, a, label, [data-stage-ui="true"]')
        ) {
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // Two-finger pinch-to-resize & pan on touchscreens
        if (activePointersRef.current.size === 2) {
          const pts = Array.from(activePointersRef.current.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchRef.current = {
            active: true,
            startDist: Math.max(10, dist),
            startZoom: zoom,
            lastMidX: (pts[0].x + pts[1].x) / 2,
            lastMidY: (pts[0].y + pts[1].y) / 2,
          };
          dragRef.current.active = false;
          setIsDragging(true);
          return;
        }

        // In static 2D mode: allow smooth vertical & horizontal head-to-toe panning at any zoom!
        if (static2DMode) {
          dragRef.current = {
            active: true,
            mode: 'pan',
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY,
            accumulatedDeg: angleDeg,
          };
          setIsDragging(true);
          return;
        }

        const mode: 'rotate' | 'pan' = zoom > 1.08 && !e.shiftKey ? 'pan' : 'rotate';
        dragRef.current = {
          active: true,
          mode,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          accumulatedDeg: angleDeg,
        };
        setIsDragging(true);
        if (isSpinning360 && mode === 'rotate') {
          onStopSpin360();
        }
      },
      [static2DMode, zoom, angleDeg, isSpinning360, onStopSpin360]
    );

    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (activePointersRef.current.has(e.pointerId)) {
          activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        // Active two-finger pinch resize + pan
        if (pinchRef.current.active && activePointersRef.current.size >= 2) {
          const pts = Array.from(activePointersRef.current.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const ratio = dist / pinchRef.current.startDist;
          const nextZoom = Math.max(
            0.55,
            Math.min(3.4, Number((pinchRef.current.startZoom * ratio).toFixed(2)))
          );
          applyScale2D(nextZoom);

          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          const dmx = midX - pinchRef.current.lastMidX;
          const dmy = midY - pinchRef.current.lastMidY;
          pinchRef.current.lastMidX = midX;
          pinchRef.current.lastMidY = midY;

          const { maxPanX, maxPanY } = getPanLimits(nextZoom);
          setPan((prev) => ({
            x: Math.max(-maxPanX, Math.min(maxPanX, prev.x + dmx)),
            y: Math.max(-maxPanY, Math.min(maxPanY, prev.y + dmy)),
          }));
          return;
        }

        if (!static2DMode && !reducedMotion) {
          const rect = stageRef.current?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) {
            const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
            const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
            setParallax({
              x: Math.max(-1, Math.min(1, nx)),
              y: Math.max(-1, Math.min(1, ny)),
            });
          }
        }

        if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;

        if (dragRef.current.mode === 'pan') {
          const { maxPanX, maxPanY } = getPanLimits(zoom);
          setPan((prev) => ({
            x: Math.max(-maxPanX, Math.min(maxPanX, prev.x + dx)),
            y: Math.max(-maxPanY, Math.min(maxPanY, prev.y + dy)),
          }));
        } else if (!static2DMode) {
          const degPerPx = 360 / 220;
          dragRef.current.accumulatedDeg = normalizeAngleDeg(
            dragRef.current.accumulatedDeg - dx * degPerPx
          );
          setAngleDeg(dragRef.current.accumulatedDeg);
        }
      },
      [static2DMode, zoom, reducedMotion, applyScale2D, getPanLimits]
    );

    const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) {
        pinchRef.current.active = false;
      }
      if (dragRef.current.pointerId === e.pointerId) {
        dragRef.current.active = false;
        dragRef.current.pointerId = -1;
      }
      if (activePointersRef.current.size === 0) {
        setIsDragging(false);
      }
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }, []);

    const handlePointerLeave = useCallback(() => {
      if (!dragRef.current.active && !pinchRef.current.active) {
        setParallax({ x: 0, y: 0 });
      }
    }, []);

    // Attach a native non-passive wheel listener so e.preventDefault() works reliably in
    // Chromium/Electron/macOS trackpads and vertical/horizontal scrolling smoothly pans the model.
    useEffect(() => {
      const el = stageRef.current;
      if (!el) return;
      const onNativeWheel = (e: WheelEvent) => {
        e.preventDefault();
        const curZoom = zoomRef.current;
        if (static2DMode) {
          if (curZoom > 1.02 && !e.ctrlKey && !e.metaKey) {
            const { maxPanX, maxPanY } = getPanLimits(curZoom);
            setPan((prev) => ({
              x: Math.max(-maxPanX, Math.min(maxPanX, prev.x - e.deltaX * 0.85)),
              y: Math.max(-maxPanY, Math.min(maxPanY, prev.y - e.deltaY * 0.85)),
            }));
            return;
          }
          const delta = e.deltaY > 0 ? -0.12 : 0.12;
          applyScale2D(curZoom + delta);
          return;
        }
        const delta = e.deltaY > 0 ? -0.08 : 0.08;
        const next = Math.max(0.85, Math.min(3.4, Number((curZoom + delta).toFixed(2))));
        zoomRef.current = next;
        setZoom(next);
        if (next <= 1.02) setPan({ x: 0, y: 0 });
      };
      el.addEventListener('wheel', onNativeWheel, { passive: false });
      return () => {
        el.removeEventListener('wheel', onNativeWheel);
      };
    }, [static2DMode, applyScale2D, getPanLimits]);

    const handleDoubleClick = useCallback(() => {
      playClick();
      if (static2DMode) {
        applyScale2D(1.0);
        setPan({ x: 0, y: 0 });
        return;
      }
      setZoom(1.0);
      setPan({ x: 0, y: 0 });
      setParallax({ x: 0, y: 0 });
    }, [playClick, static2DMode, applyScale2D]);

    const mood = STUDIO_MOOD_MAP[lightPreset] ?? STUDIO_MOOD_MAP.vestidor_lujo;

    const framingScale = useMemo(() => {
      if (static2DMode) return 1.0;
      const h = measurements?.height ?? 1.0;
      return Math.max(0.94, Math.min(1.04, 1 + (h - 1) * 0.35));
    }, [measurements?.height, static2DMode]);

    const floatY =
      !static2DMode && isAnimatingPose && !reducedMotion
        ? Math.sin(cameraFloatPhase * 1.45) * 3.5
        : 0;
    const floatX =
      !static2DMode && isAnimatingPose && !reducedMotion
        ? Math.cos(cameraFloatPhase * 0.85) * 3.0
        : 0;
    const floatScale =
      !static2DMode && isAnimatingPose && !reducedMotion
        ? 1 + Math.sin(cameraFloatPhase * 1.45) * 0.006
        : 1;

    const parallaxStrength =
      static2DMode || reducedMotion || qualityLevel === 'medio'
        ? 0
        : qualityLevel === 'ultra'
          ? 0.9
          : 0.65;
    const bgParallaxX = -parallax.x * 6 * parallaxStrength + floatX * -0.4;
    const bgParallaxY = -parallax.y * 4 * parallaxStrength;
    const rugParallaxX = parallax.x * 2.5 * parallaxStrength + floatX * 0.25;
    const modelParallaxX = parallax.x * 4 * parallaxStrength + floatX;
    const modelParallaxY = parallax.y * 1.8 * parallaxStrength + floatY;
    const poseOriginY = '100%';

    const activeFilter = knitRelief && !effectiveColorGrade?.exactDye ? mood.imageFilter : mood.imageFilterFlat;
    const activeShadow = knitRelief
      ? 'drop-shadow(0 10px 14px rgba(72, 34, 14, 0.22))'
      : 'drop-shadow(0 6px 10px rgba(72, 34, 14, 0.14))';
    const combinedImgFilter =
      activeFilter && activeFilter !== 'none'
        ? `${activeFilter} ${activeShadow}`
        : activeShadow;

    const viewCount = resolved.availableFrames.length;
    const shortAngleLabel = resolved.activeFrame.label;
    const activeDisplaySrc = displayedSrc || targetDisplaySrc || resolved.activeFrame.src;

    const syncModelMetricsFromImg = useCallback((img: HTMLImageElement | null) => {
      if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
      const nextAspect = img.naturalWidth / img.naturalHeight;
      const nextPad = measureImageBottomPadFraction(img);
      setModelMetrics((prev) =>
        Math.abs(prev.aspect - nextAspect) < 0.002 && Math.abs(prev.bottomPadFrac - nextPad) < 0.002
          ? prev
          : { aspect: nextAspect, bottomPadFrac: nextPad }
      );
    }, []);

    useEffect(() => {
      const img = activeImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        syncModelMetricsFromImg(img);
      } else {
        const estPad = estimateBottomPadFractionFromSrc(activeDisplaySrc);
        setModelMetrics((prev) =>
          Math.abs(prev.bottomPadFrac - estPad) < 0.002 ? prev : { ...prev, bottomPadFrac: estPad }
        );
      }
    }, [activeDisplaySrc, syncModelMetricsFromImg]);

    // Pixel-locked Rug + Shoe Sole geometry: guarantees the circular crochet rug ALWAYS lies
    // flat directly beneath the model's feet with zero floating and zero Safari filter clipping.
    const stageLayout = useMemo(() => {
      const RUG_ASPECT = 2.85;
      const RUG_WIDTH_RATIO = 0.62;
      const RUG_LANDING_FRAC = 0.48;
      const padTop = 4;
      const rugBottom = 4;
      const availW = Math.max(240, stageBox.w);
      const availH = Math.max(240, stageBox.h - padTop - rugBottom);
      const safeAspect = Math.max(0.28, Math.min(1.6, modelMetrics.aspect));
      const padFrac = Math.max(0, Math.min(0.22, modelMetrics.bottomPadFrac));

      const maxHByHeight =
        availH / Math.max(0.5, 1 + (RUG_WIDTH_RATIO / RUG_ASPECT) * RUG_LANDING_FRAC - padFrac);
      const maxHByWidth = (availW * 0.94) / safeAspect;
      const modelH = Math.max(180, Math.min(maxHByHeight, maxHByWidth));
      const modelW = modelH * safeAspect;

      const rugW = Math.min(availW * 0.9, modelH * RUG_WIDTH_RATIO);
      const rugH = rugW / RUG_ASPECT;
      const soleFromBottom = rugBottom + rugH * RUG_LANDING_FRAC;
      const modelBottom = soleFromBottom - modelH * padFrac;

      return {
        rugW: Math.round(rugW),
        rugH: Math.round(rugH),
        rugBottom,
        modelW: Math.round(modelW),
        modelH: Math.round(modelH),
        modelBottom: Math.round(modelBottom),
      };
    }, [stageBox.w, stageBox.h, modelMetrics.aspect, modelMetrics.bottomPadFrac]);

    const hasStageZoomOrPan =
      Math.abs(pan.x) > 0.25 || Math.abs(pan.y) > 0.25 || Math.abs(zoom - 1) > 0.002;
    const hasUnitTransform =
      Math.abs(framingScale * floatScale - 1) > 0.002 ||
      Math.abs(modelParallaxX) > 0.25 ||
      Math.abs(modelParallaxY) > 0.25;

    const sliderPanLimits = getPanLimits(Math.max(1.2, zoom));
    const nudgeVerticalPan = useCallback(
      (deltaY: number) => {
        const { maxPanY } = getPanLimits(Math.max(1.2, zoomRef.current));
        setPan((prev) => ({
          ...prev,
          y: Math.max(-maxPanY, Math.min(maxPanY, prev.y + deltaY)),
        }));
      },
      [getPanLimits]
    );

    return (
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onDoubleClick={handleDoubleClick}
        className={`group/stage relative w-full h-full min-h-[380px] flex flex-col items-center justify-end overflow-hidden select-none touch-none ${
          static2DMode
            ? isDragging
              ? 'cursor-grabbing'
              : zoom > 1.02
                ? 'cursor-grab'
                : 'cursor-default'
            : isDragging
              ? 'cursor-grabbing'
              : zoom > 1.08
                ? 'cursor-move'
                : 'cursor-grab'
        }`}
      >
        {/* =================================================================
            DECORATIVE STUDIO STAGE (cleanly separated from photo container)
        ================================================================= */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          {/* Sunlit Warm Blush-Cream Studio Glow */}
          <div
            className="absolute inset-0 transition-all duration-500"
            style={{
              background: mood.radialGlow,
              transform:
                bgParallaxX !== 0 || bgParallaxY !== 0
                  ? `translate3d(${bgParallaxX}px, ${bgParallaxY}px, 0)`
                  : undefined,
            }}
          />
          <div
            className="absolute inset-0 transition-opacity duration-500"
            style={{ background: mood.vignette }}
          />

          {/* Soft glowing sunlit studio arch silhouette behind the model */}
          <div
            className="absolute inset-x-[14%] top-[4%] bottom-[16%] rounded-t-[999px] opacity-60 transition-transform duration-300"
            style={{
              background:
                'radial-gradient(ellipse 80% 72% at 50% 34%, rgba(255,252,244,0.68) 0%, rgba(255,241,226,0.22) 56%, rgba(255,241,226,0) 85%)',
              transform:
                bgParallaxX !== 0 || bgParallaxY !== 0
                  ? `translate3d(${bgParallaxX * 0.5}px, ${bgParallaxY * 0.4}px, 0)`
                  : undefined,
            }}
          />

          {/* Right Floor Photorealistic Wicker Yarn Basket (rendered by editable decor layer when active) */}
          {!hideDefaultFloorBasket && (
            <img
              src="/vestidor/artisan/floor-yarn-basket.png"
              alt=""
              draggable={false}
              className="select-none hidden sm:block absolute right-1 bottom-[15%] w-[108px] md:w-[126px] xl:w-[144px] h-auto drop-shadow-[0_10px_16px_rgba(64,32,12,0.32)]"
            />
          )}
        </div>

        {/* Curtains sit above the model and below the stage controls. */}
        <StageMacrameCurtains
          isOpen={curtainsOpen}
          reducedMotion={reducedMotion}
          curtainSrc={curtainSrc}
          showDreamcatcher={curtainShowDreamcatcher}
        />

        {/* Background-depth Animated Vintage Cream & Gold Sewing Machine (with Pause/Play) */}
        {onToggleSewingPaused && (
          <StageVintageSewingMachine
            paused={sewingPaused}
            reducedMotion={reducedMotion}
            onTogglePause={onToggleSewingPaused}
          />
        )}

        {/* =================================================================
            BOUNDED PHOTOGRAPHIC FITTING STAGE (Rug + Contact Shadow + Model)
            Strictly min-h-0 & pixel-locked so the circular crochet rug sits
            flat underneath the model's shoes across all garments, poses & zoom.
        ================================================================= */}
        <div
          className={`relative z-20 w-full flex-1 min-h-0 flex items-end justify-center pointer-events-none px-1.5 sm:px-2 ${
            hideBottomSpinBadge
              ? 'pt-1.5 sm:pt-2 pb-0.5 sm:pb-1'
              : 'pt-2 sm:pt-3 pb-[48px] sm:pb-[52px]'
          }`}
          style={{
            transform: hasStageZoomOrPan
              ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
              : undefined,
            transformOrigin: '50% 50%',
            transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Adaptive Stage Assembly locking Rug, Contact Shadow & Model Feet Anchor */}
          <div
            ref={stageAssemblyRef}
            className="relative w-full h-full min-h-0 max-w-[780px]"
          >
            {/* UNIFIED FIGURE + RUG UNIT: Both rug and model scale together across all poses */}
            <div
              className="relative w-full h-full"
              style={{
                transform: hasUnitTransform
                  ? `translate3d(${modelParallaxX}px, ${modelParallaxY}px, 0) scale(${
                      framingScale * floatScale
                    })`
                  : undefined,
                transformOrigin: `50% ${poseOriginY}`,
                transition: isDragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* LAYER 2: Photorealistic Circular Hand-Crocheted Rug Flat Beneath Model's Feet */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 z-10"
                style={{
                  bottom: `${stageLayout.rugBottom}px`,
                  width: `${stageLayout.rugW}px`,
                  height: `${stageLayout.rugH}px`,
                  marginLeft: `${-Math.round(stageLayout.rugW / 2)}px`,
                  transform:
                    Math.abs(rugParallaxX - modelParallaxX) > 0.25
                      ? `translate3d(${rugParallaxX - modelParallaxX}px, 0, 0)`
                      : undefined,
                  transition: isDragging ? 'none' : 'transform 180ms ease-out',
                }}
              >
                <CircularCrochetRug
                  angleDeg={resolved.resolvedAngleDeg}
                  showAngleMarker={!static2DMode}
                />
              </div>

              {/* LAYER 3: Separated Photographic Character Container
                  Exact bottom offset aligns the measured shoe soles to the rug center medallion. */}
              <div
                className="pointer-events-none absolute left-1/2 z-20"
                style={{
                  bottom: `${stageLayout.modelBottom}px`,
                  width: `${stageLayout.modelW}px`,
                  height: `${stageLayout.modelH}px`,
                  marginLeft: `${-Math.round(stageLayout.modelW / 2)}px`,
                }}
              >
                {knitRelief && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-[12%] top-[6%] bottom-[8%] rounded-full opacity-40 transition-colors duration-500"
                    style={{
                      background: `radial-gradient(ellipse 50% 48% at 50% 48%, ${mood.rimTint} 0%, transparent 74%)`,
                    }}
                  />
                )}

                {previousSrc && (
                  <img
                    src={previousSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-contain object-bottom transition-opacity duration-200 ease-out"
                    style={{
                      opacity: isFading ? 0 : 1,
                      filter: combinedImgFilter,
                      transform: previousFlipX ? 'scaleX(-1)' : undefined,
                    }}
                  />
                )}

                <img
                  ref={activeImgRef}
                  src={activeDisplaySrc}
                  alt={`${resolved.outfitName} — ${activePose2D?.title ?? resolved.activeFrame.label}`}
                  draggable={false}
                  decoding="async"
                  onLoad={(e) => syncModelMetricsFromImg(e.currentTarget)}
                  className="relative block w-full h-full object-contain object-bottom transition-opacity duration-200 ease-out"
                  style={{
                    opacity: 1,
                    filter: combinedImgFilter,
                    transform: poseFlipX ? 'scaleX(-1)' : undefined,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* LAYER 4A-HUD: Pinned Viewport Resize Handle + Head-to-Toe Vertical Navigator
            Lives OUTSIDE the scaled zoom wrapper so it NEVER flies off-screen at 340% zoom. */}
        {static2DMode && !cleanStageMode && (
          <div
            data-stage-ui="true"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute top-3 right-2.5 z-30 flex flex-col items-end gap-1.5 select-none"
          >
            <button
              type="button"
              onPointerDown={handleResizeHandleDown}
              onPointerMove={handleResizeHandleMove}
              onPointerUp={handleResizeHandleUp}
              onPointerCancel={handleResizeHandleUp}
              onDoubleClick={() => {
                playClick();
                applyScale2D(1.0);
                setPan({ x: 0, y: 0 });
              }}
              title="Arrastra para aumentar el cuerpo del modelo (55% – 340%) · Doble clic para 100%"
              aria-label="Arrastra para redimensionar el modelo"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fff6e6]/94 hover:bg-white border-2 border-[#d19a47] text-[#4b240c] text-[10.5px] font-extrabold shadow-md cursor-nesw-resize"
            >
              <span aria-hidden="true" className="text-xs leading-none">
                ⤢
              </span>
              <span className="font-mono-tab">{Math.round(zoom * 100)}%</span>
            </button>

            {/* Quick Body Focus Pills (Head -> Torso -> Feet -> Full Body) + Vertical Elevator */}
            <div className="flex flex-col gap-1 p-1 rounded-2xl bg-[#fff7ea]/92 border border-[#cfa064]/85 shadow-md backdrop-blur-xs">
              {(
                [
                  { id: 'full', label: 'Todo', tip: 'Ver cuerpo completo (100%)' },
                  { id: 'head', label: 'Rostro', tip: 'Acercar a rostro y cuello' },
                  { id: 'torso', label: 'Torso', tip: 'Acercar al tejido del torso' },
                  { id: 'feet', label: 'Pies', tip: 'Acercar a pantalones, calzado y alfombra' },
                ] as const
              ).map((item) => {
                const isZoneActive =
                  item.id === 'full'
                    ? zoom <= 1.12 && Math.abs(pan.y) <= 20
                    : item.id === 'head'
                      ? zoom > 1.12 && pan.y > 120
                      : item.id === 'feet'
                        ? zoom > 1.12 && pan.y < -100
                        : zoom > 1.12 && pan.y >= -100 && pan.y <= 120;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => focusBodyZone(item.id)}
                    title={item.tip}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold transition-all cursor-pointer text-center ${
                      isZoneActive
                        ? 'bg-gradient-to-b from-[#ffe273] to-[#e69e18] text-[#3d1b05] shadow-xs'
                        : 'text-[#52280f] hover:bg-[#f2d6a6]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              {/* Vertical Head-to-Toe Pan Slider + Clickable Up/Down Nudge Buttons */}
              <div className="flex flex-col items-center pt-1 pb-0.5 border-t border-[#d8b07b]/55">
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    nudgeVerticalPan(Math.round((stageBox.h || 560) * 0.24));
                  }}
                  title="Mover vista hacia la cabeza (bajar el modelo)"
                  aria-label="Subir hacia la cabeza"
                  className="w-5 h-4 rounded flex items-center justify-center text-[9px] font-bold text-[#6c3915] hover:bg-[#f2d6a6] cursor-pointer leading-none"
                >
                  ▲
                </button>
                <input
                  type="range"
                  min={-sliderPanLimits.maxPanY}
                  max={sliderPanLimits.maxPanY}
                  step={4}
                  value={Math.max(-sliderPanLimits.maxPanY, Math.min(sliderPanLimits.maxPanY, pan.y))}
                  onChange={(e) => {
                    const nextY = Number(e.target.value);
                    setPan((prev) => ({ ...prev, y: nextY }));
                  }}
                  aria-label="Desplazar modelo de la cabeza hasta los pies"
                  title="Desliza para recorrer el modelo desde la cabeza hasta los pies"
                  style={{
                    writingMode: 'vertical-lr',
                    direction: 'rtl',
                  }}
                  className="h-24 w-4 accent-[#c78016] cursor-ns-resize my-0.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    nudgeVerticalPan(-Math.round((stageBox.h || 560) * 0.24));
                  }}
                  title="Mover vista hacia los pies (subir el modelo)"
                  aria-label="Bajar hacia los pies"
                  className="w-5 h-4 rounded flex items-center justify-center text-[9px] font-bold text-[#6c3915] hover:bg-[#f2d6a6] cursor-pointer leading-none"
                >
                  ▼
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LAYER 4A: Active Garment Chips Top-Left (hidden in Clean Stage Mode) */}
        {!cleanStageMode && (selectedTop || selectedBottom || customPhoto) && (
          <div
            className={`pointer-events-none absolute ${
              static2DMode ? 'top-11 left-2' : 'top-2 left-2.5'
            } right-32 z-30 flex flex-wrap items-center gap-1.5`}
          >
            {isBaseAngleFallback && activeGarment && !customPhoto ? (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onRequestNaturalPose?.();
                }}
                title="Esta prenda solo tiene vista frontal. Haz clic para volver a verla puesta."
                className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fff3d6]/95 hover:bg-white border border-[#c88f44] text-[#4c2811] text-[10.5px] font-bold shadow-sm cursor-pointer transition-colors"
              >
                <span>Vista base ({activePose2D?.title}) · Ver {activeGarment.name}</span>
              </button>
            ) : (
              <>
                {customPhoto && (
                  <span className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#5b3319]/90 border border-[#f2d08b] text-[#fff6e5] text-[10.5px] font-semibold shadow">
                    <span className="truncate max-w-[140px]">{customPhoto.label}</span>
                    <button
                      type="button"
                      onClick={() => setCustomPhoto(null)}
                      title="Quitar fotografía personalizada"
                      className="text-[#f7d99b] hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {showClothing && selectedTop && !customPhoto && (
                  <span className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fff7ea]/95 border border-[#c8965d] text-[#4c2811] text-[10.5px] font-bold shadow-sm">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#7c4d26]/40 shrink-0"
                      style={{ backgroundColor: overrideTopPalette?.[0] || selectedTop.accentColor }}
                    />
                    <span className="truncate max-w-[140px]">{selectedTop.name}</span>
                    <button
                      type="button"
                      onClick={onClearTop}
                      title="Quitar prenda superior"
                      className="text-[#8d552c] hover:text-[#451d07] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {showClothing && selectedBottom && !customPhoto && (
                  <span className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fff7ea]/95 border border-[#c8965d] text-[#4c2811] text-[10.5px] font-bold shadow-sm">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#7c4d26]/40 shrink-0"
                      style={{
                        backgroundColor: overrideBottomPalette?.[0] || selectedBottom.accentColor,
                      }}
                    />
                    <span className="truncate max-w-[140px]">{selectedBottom.name}</span>
                    <button
                      type="button"
                      onClick={onClearBottom}
                      title="Quitar prenda inferior"
                      className="text-[#8d552c] hover:text-[#451d07] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </>
            )}
          </div>
        )}

        {/* LAYER 4B: Subtle Real Angle / Zoom Indicator Top-Right (hidden in Clean Stage Mode or Static 2D Mode) */}
        {!cleanStageMode && !static2DMode && (
          <div className="pointer-events-none absolute top-2 right-2.5 z-30 flex flex-col items-end gap-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fff7ea]/90 border border-[#d6ab77] text-[#593017] text-[10px] font-bold shadow-sm font-mono-tab">
              <span>
                {shortAngleLabel} · {viewCount} {viewCount === 1 ? 'vista' : 'vistas'}
              </span>
            </span>
            {(zoom > 1.05 || zoom < 0.96 || Math.abs(pan.x) > 4 || Math.abs(pan.y) > 4) && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setZoom(1.0);
                  setPan({ x: 0, y: 0 });
                }}
                className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#64391d]/92 hover:bg-[#7d4926] border border-[#f2ca7e] text-[#fff3d6] text-[9.5px] font-bold shadow cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span className="font-mono-tab">{Math.round(zoom * 100)}% · Restablecer</span>
              </button>
            )}
          </div>
        )}

        {/* LAYER 4C: Honest Availability Notice Banner (ONLY when not in Clean Mode or Static 2D Mode) */}
        {!cleanStageMode && !static2DMode && resolved.noticeTitle && resolved.noticeMessage && (
          <div className="pointer-events-auto absolute inset-x-3 sm:inset-x-5 bottom-[54px] z-30 flex justify-center">
            <div className="max-w-md w-full rounded-2xl bg-[#fff8ec]/95 backdrop-blur-md border-2 border-[#dca86a] shadow-[0_12px_28px_rgba(74,36,14,0.28)] px-3.5 py-2.5 text-left">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-[#b86712] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-extrabold text-[#4b250e] leading-snug">
                    {resolved.noticeTitle}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-[#734526] leading-snug">
                    {resolved.noticeMessage}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {resolved.canEditGarment && onEditActiveGarment && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playStitchClick();
                          onEditActiveGarment();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-b from-[#ffe074] to-[#e49d1a] border border-[#a96b08] text-[#3f1e07] text-[10.5px] font-extrabold shadow-sm cursor-pointer hover:brightness-105"
                      >
                        <Camera className="w-3 h-3" />
                        <span>Subir fotos del modelo</span>
                      </button>
                    )}
                    {resolved.status === 'missing-color' && onResetColors && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playStitchClick();
                          onResetColors();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f3dfc0] hover:bg-[#e8cca0] border border-[#c8985f] text-[#4c2710] text-[10.5px] font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restaurar tono original</span>
                      </button>
                    )}
                    {resolved.status === 'missing-pose' && onRequestNaturalPose && (
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playStitchClick();
                          onRequestNaturalPose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#683b1e] hover:bg-[#7d4927] text-[#ffefd0] text-[10.5px] font-bold cursor-pointer"
                      >
                        <span>Volver a pose Natural</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* LAYER 5: Optional Compact Bottom Angle Controls (hidden when external bottom Girar 360° bar is shown) */}
        {!hideBottomSpinBadge && (
          <div className="pointer-events-auto absolute bottom-2 inset-x-0 z-30 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                playClick();
                onStopSpin360();
                stepAngle(-1);
              }}
              title="Ángulo anterior"
              aria-label="Girar a la vista anterior"
              className="w-8 h-8 rounded-full bg-[#64391d] hover:bg-[#7e4a27] border-2 border-[#e4b97c] text-[#ffefd0] flex items-center justify-center shadow cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleSpin360}
              className="px-4 py-1.5 rounded-full bg-gradient-to-b from-[#ffe074] to-[#e49d1a] border-2 border-[#a86a08] text-[#3f1e07] text-xs font-extrabold shadow cursor-pointer"
            >
              {isSpinning360 ? 'Pausar 360°' : 'Girar 360°'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                onStopSpin360();
                stepAngle(1);
              }}
              title="Siguiente ángulo"
              aria-label="Girar a la siguiente vista"
              className="w-8 h-8 rounded-full bg-[#64391d] hover:bg-[#7e4a27] border-2 border-[#e4b97c] text-[#ffefd0] flex items-center justify-center shadow cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <span className="sr-only">
          Iluminación activa: {STUDIO_LIGHT_PRESETS[lightPreset]?.label ?? lightPreset}
        </span>
      </div>
    );
  }
);

PhotographicAvatarViewer25D.displayName = 'PhotographicAvatarViewer25D';
