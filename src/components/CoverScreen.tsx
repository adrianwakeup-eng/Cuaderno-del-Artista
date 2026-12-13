import React, { Suspense, lazy, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Edit3,
  Feather,
  Plus,
  Trash2,
} from 'lucide-react';
import crochetArtistDeskImg from '../assets/images/desk_turntable_tarot.webp';
import coverStar from './tarot/cartas/2.webp';
import coverSun from './tarot/cartas/0.webp';
import coverMoon from './tarot/cartas/1.webp';
import coverYarnBall from '../assets/images/cover-yarn-ball.webp';
import coverTarotUnderlay from '../assets/images/cover-tarot-underlay.webp';
import './coverTarot.css';
import type { DeskNoteItem } from '../types/crochet';
import { audioEngine } from '../utils/audioEngine';
import { requestConfirm } from '../utils/confirmDialog';
import { CoverMagicFairy } from './CoverMagicFairy';
import { CoverTurntable } from './CoverTurntable';

const TarotView = lazy(() =>
  import('./tarot/TarotView').then((m) => ({ default: m.TarotView }))
);

interface CoverScreenProps {
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  deskNotes: DeskNoteItem[];
  onChangeDeskNotes: (notes: DeskNoteItem[]) => void;
  onOpenBook: () => void;
}

const NOTE_TONE_STYLES: Record<
  DeskNoteItem['tone'],
  { bg: string; border: string; ink: string; tape: string }
> = {
  cream: {
    bg: 'linear-gradient(145deg, #fffaf0 0%, #f8ebd0 58%, #eedab4 100%)',
    border: 'border-[#c89f5c]',
    ink: 'text-[#3a1d0c]',
    tape: 'bg-[#e6c588]/85 border-[#b1853e]/65',
  },
  ochre: {
    bg: 'linear-gradient(145deg, #fff6df 0%, #f6dfaa 58%, #e9c983 100%)',
    border: 'border-[#be8c3b]',
    ink: 'text-[#391b09]',
    tape: 'bg-[#d9b06a]/85 border-[#9c6f2c]/65',
  },
  sage: {
    bg: 'linear-gradient(145deg, #f5f9ef 0%, #e4eed8 58%, #d1dfc0 100%)',
    border: 'border-[#8fa576]',
    ink: 'text-[#23331a]',
    tape: 'bg-[#c4d5ae]/85 border-[#768c5e]/65',
  },
  rose: {
    bg: 'linear-gradient(145deg, #fff5f6 0%, #f8dfe2 58%, #ecc6cb 100%)',
    border: 'border-[#c6888e]',
    ink: 'text-[#481820]',
    tape: 'bg-[#e4b3b8]/85 border-[#a86a70]/65',
  },
  linen: {
    bg: 'linear-gradient(145deg, #fbf6ec 0%, #efe3cc 58%, #e2cfb0 100%)',
    border: 'border-[#bd9f71]',
    ink: 'text-[#382010]',
    tape: 'bg-[#d8c098]/85 border-[#987849]/65',
  },
};

const NOTE_TONE_SWATCH: Record<DeskNoteItem['tone'], { label: string; dot: string }> = {
  cream: { label: 'Crema', dot: '#f5e2ba' },
  ochre: { label: 'Ocre', dot: '#e9c273' },
  sage: { label: 'Salvia', dot: '#bfd4a7' },
  rose: { label: 'Rosa', dot: '#eab6bd' },
  linen: { label: 'Lino', dot: '#dfcca9' },
};

const NOTE_TONE_LIST: DeskNoteItem['tone'][] = ['cream', 'ochre', 'sage', 'rose', 'linen'];

export const CoverScreen: React.FC<CoverScreenProps> = ({
  deskNotes,
  onChangeDeskNotes,
  onOpenBook,
}) => {
  const tarotDialog = useRef<HTMLDialogElement>(null);
  const [tarotOpen, setTarotOpen] = useState(false);
  const coverTarotGesture = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [coverTarotDrag, setCoverTarotDrag] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const [dragProgress, setDragProgress] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const dragStartX = useRef<number | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const notesZoneRef = useRef<HTMLDivElement>(null);
  const suppressEditClickRef = useRef(false);
  const draggingNoteRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    noteWidth: number;
    noteHeight: number;
    moved: boolean;
  } | null>(null);

  const triggerOpen = () => {
    if (isOpening) return;
    if (editingNoteId) {
      saveEditingNote(editingNoteId);
    }
    setIsOpening(true);
    onOpenBook();
  };

  const handleBookPointerDown = (e: React.PointerEvent) => {
    dragStartX.current = e.clientX;
  };

  const beginNoteDrag = (
    e: React.PointerEvent,
    note: DeskNoteItem,
    cardEl: HTMLElement | null
  ) => {
    if (editingNoteId === note.id) return;
    e.stopPropagation();
    const cardRect = cardEl?.getBoundingClientRect();
    suppressEditClickRef.current = false;
    draggingNoteRef.current = {
      id: note.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: note.x,
      origY: note.y,
      noteWidth: cardRect?.width ?? 172,
      noteHeight: cardRect?.height ?? 96,
      moved: false,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (draggingNoteRef.current && notesZoneRef.current) {
      const drag = draggingNoteRef.current;
      const dxPx = e.clientX - drag.startX;
      const dyPx = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dxPx, dyPx) > 4) {
        drag.moved = true;
        suppressEditClickRef.current = true;
        setDraggingNoteId(drag.id);
      }
      if (!drag.moved) return;

      const zoneRect = notesZoneRef.current.getBoundingClientRect();
      const dxPct = (dxPx / Math.max(1, zoneRect.width)) * 100;
      const dyPct = (dyPx / Math.max(1, zoneRect.height)) * 100;

      const padXPct = (6 / Math.max(1, zoneRect.width)) * 100;
      const padTopPct = (12 / Math.max(1, zoneRect.height)) * 100;
      const padBotPct = (8 / Math.max(1, zoneRect.height)) * 100;
      const noteWPct = (drag.noteWidth / Math.max(1, zoneRect.width)) * 100;
      const noteHPct = (drag.noteHeight / Math.max(1, zoneRect.height)) * 100;

      const maxX = Math.max(padXPct, 100 - noteWPct - padXPct);
      const maxY = Math.max(padTopPct, 100 - noteHPct - padBotPct);

      const nextX = Math.max(padXPct, Math.min(maxX, drag.origX + dxPct));
      const nextY = Math.max(padTopPct, Math.min(maxY, drag.origY + dyPct));
      const targetId = drag.id;

      onChangeDeskNotes(
        deskNotes.map((n) => (n.id === targetId ? { ...n, x: nextX, y: nextY } : n))
      );
      return;
    }

    if (dragStartX.current === null || isOpening) return;
    const deltaX = dragStartX.current - e.clientX;
    if (deltaX > 0) {
      const progress = Math.min(1, deltaX / 180);
      setDragProgress(progress);
      if (progress >= 0.72) {
        dragStartX.current = null;
        triggerOpen();
      }
    }
  };

  const handleStagePointerUp = () => {
    dragStartX.current = null;
    if (draggingNoteRef.current) {
      const wasMoved = draggingNoteRef.current.moved;
      draggingNoteRef.current = null;
      setDraggingNoteId(null);
      if (wasMoved) {
        window.setTimeout(() => {
          suppressEditClickRef.current = false;
        }, 0);
      }
    }
    if (!isOpening) {
      setDragProgress(0);
    }
  };

  const startEditingNote = (note: DeskNoteItem) => {
    if (suppressEditClickRef.current) return;
    audioEngine.playStitchClick();
    setEditingNoteId(note.id);
    setDraftText(note.text);
  };

  const saveEditingNote = (noteId: string) => {
    const trimmed = draftText.trim();
    if (trimmed) {
      audioEngine.playSaveChime();
      onChangeDeskNotes(
        deskNotes.map((n) => (n.id === noteId ? { ...n, text: trimmed } : n))
      );
    } else {
      const existing = deskNotes.find((n) => n.id === noteId);
      if (existing && !existing.text.trim()) {
        onChangeDeskNotes(deskNotes.filter((n) => n.id !== noteId));
      }
    }
    setEditingNoteId(null);
  };

  const handleAddDeskNote = (atPct?: { x: number; y: number }) => {
    if (editingNoteId) {
      saveEditingNote(editingNoteId);
    }
    audioEngine.playRetroPop(2);
    const newId = `desk-note-${Date.now()}`;

    // Pick a smart non-overlapping spot on the wooden desk unless exact double-click coords were provided
    let targetX = 16 + ((deskNotes.length * 18) % 52);
    let targetY = 12 + ((deskNotes.length * 16) % 58);
    if (atPct) {
      targetX = Math.max(3, Math.min(72, atPct.x));
      targetY = Math.max(6, Math.min(76, atPct.y));
    } else if (deskNotes.length > 0) {
      const candidates: Array<[number, number]> = [
        [18, 10],
        [44, 14],
        [14, 34],
        [42, 36],
        [24, 54],
        [52, 24],
        [8, 56],
        [46, 56],
      ];
      let bestScore = -1;
      for (const [cx, cy] of candidates) {
        const minDist = deskNotes.reduce(
          (best, n) => Math.min(best, Math.hypot(n.x - cx, n.y - cy)),
          999
        );
        if (minDist > bestScore) {
          bestScore = minDist;
          targetX = cx;
          targetY = cy;
        }
      }
    }

    const randomRot = ((deskNotes.length % 5) - 2) * 2.5;
    const newNote: DeskNoteItem = {
      id: newId,
      text: '',
      x: targetX,
      y: targetY,
      rotation: randomRot,
      tone: NOTE_TONE_LIST[deskNotes.length % NOTE_TONE_LIST.length],
    };
    onChangeDeskNotes([...deskNotes, newNote]);
    setEditingNoteId(newId);
    setDraftText('');
  };

  const handleSetNoteTone = (noteId: string, tone: DeskNoteItem['tone']) => {
    audioEngine.playStitchClick();
    onChangeDeskNotes(deskNotes.map((n) => (n.id === noteId ? { ...n, tone } : n)));
  };

  const handleDeskDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    // Only pin a new note when double-clicking empty wood inside the left desk zone
    if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.deskBackdrop) return;
    const zone = notesZoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right) return;
    const xPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100 - 11;
    const yPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100 - 7;
    handleAddDeskNote({ x: xPct, y: yPct });
  };

  const handleDeleteDeskNote = async (id: string) => {
    const target = deskNotes.find((n) => n.id === id);
    const preview = target?.text.trim().slice(0, 48) || 'Nota del escritorio';
    const ok = await requestConfirm({
      title: '¿Eliminar esta nota del escritorio?',
      itemName: preview,
      message: 'Esta nota se quitará permanentemente de tu mesa de portada.',
      confirmLabel: 'Sí, eliminar nota',
    });
    if (!ok) return;
    audioEngine.playEraseBrush();
    if (editingNoteId === id) setEditingNoteId(null);
    onChangeDeskNotes(deskNotes.filter((n) => n.id !== id));
  };

  const coverRotateY = isOpening ? -160 : -dragProgress * 55;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#1a0f08] flex flex-col"
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
    >
      {/* Main Full-Bleed Cover Stage: Crochet Artist Workshop Desk + Unchanged Leather Book */}
      <main
        ref={stageRef}
        onPointerDown={() => {
          if (editingNoteId) {
            saveEditingNote(editingNoteId);
          }
        }}
        onDoubleClick={handleDeskDoubleClick}
        className="relative z-10 flex-1 min-h-0 w-full overflow-hidden book-stage [container-type:size]"
      >
        {/* Crochet Artist Desk Background Photo with Clean Wood Surface for the Luxury Gold Turntable */}
        <img
          src={crochetArtistDeskImg}
          alt="Escritorio de artista del crochet con ovillos, agujas, tijeras, tocadiscos dorado, cartas de tarot y cuaderno de cuero"
          data-desk-backdrop="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover select-none"
          draggable={false}
        />

        {/* Luxury 24k Gold Interactive Turntable + Classical Sheet Music Voice-Notes & MP3 Player */}
        <CoverTurntable stageRef={stageRef} />
        <div className="pointer-events-none absolute inset-0 z-[29] [container-type:size]">
          <button
            type="button"
            aria-label="Abrir Tarot del Día"
            aria-haspopup="dialog"
            title="Tarot del Día"
            data-dragging={coverTarotDrag}
            onPointerDown={(event) => {
              coverTarotGesture.current = null;
              if (!event.isPrimary || event.pointerType === 'mouse') return;
              coverTarotGesture.current = { x: event.clientX, y: event.clientY, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const start = coverTarotGesture.current;
              if (!event.isPrimary || !start || start.moved) return;
              if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
              start.moved = true;
              setCoverTarotDrag(true);
            }}
            onPointerUp={() => setCoverTarotDrag(false)}
            onPointerCancel={() => {
              coverTarotGesture.current = null;
              setCoverTarotDrag(false);
            }}
            onClick={(event) => {
              const dragged = coverTarotGesture.current?.moved;
              coverTarotGesture.current = null;
              if ((dragged && event.detail > 0) || isOpening || !tarotDialog.current) return;
              tarotDialog.current.showModal();
              setTarotOpen(true);
            }}
            className="cover-tarot group pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#ffe0a3]"
          >
            <img src={coverTarotUnderlay} alt="" draggable={false} className="cover-tarot-underlay pointer-events-none absolute inset-0 h-full w-full" />
            {[coverStar, coverSun, coverMoon].map((art) => (
              <img key={art} src={art} alt="" draggable={false} className="cover-tarot-card pointer-events-none" />
            ))}
            <span className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#d7ad62] bg-[#241208]/95 px-2 py-1 text-xs text-[#ffe8b9] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              Tarot del Día
            </span>
          </button>
        </div>

        {/* Living Atelier Atmosphere: Warm Brass Lamp Radiance, Volumetric Sunbeams & Drifting Golden Dust */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 42% 38% at 28% 4%, rgba(255, 224, 148, 0.28) 0%, rgba(255, 198, 98, 0.09) 48%, rgba(0, 0, 0, 0) 78%)',
          }}
        />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.32, 0.56, 0.32] }}
          transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-[8%] left-[12%] w-[46%] h-[58%] rounded-full blur-3xl mix-blend-screen"
          style={{
            background:
              'radial-gradient(circle, rgba(255, 218, 132, 0.34) 0%, rgba(244, 178, 72, 0.12) 48%, rgba(0, 0, 0, 0) 76%)',
          }}
        />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.14, 0.28, 0.14], x: ['-2%', '2%', '-2%'] }}
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute inset-0 mix-blend-screen"
          style={{
            background:
              'linear-gradient(122deg, rgba(255, 232, 168, 0.16) 0%, rgba(255, 220, 140, 0.04) 26%, transparent 45%, rgba(255, 226, 152, 0.11) 64%, transparent 82%)',
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#160b05]/45 via-transparent to-[#160b05]/14" />
        {[
          { left: '14%', top: '22%', size: 'w-2 h-2', delay: '0s' },
          { left: '26%', top: '44%', size: 'w-1.5 h-1.5', delay: '1.1s' },
          { left: '34%', top: '62%', size: 'w-2.5 h-2.5', delay: '1.8s' },
          { left: '46%', top: '28%', size: 'w-1.5 h-1.5', delay: '3.1s' },
          { left: '53%', top: '50%', size: 'w-2 h-2', delay: '2.5s' },
          { left: '66%', top: '18%', size: 'w-2 h-2', delay: '0.6s' },
          { left: '74%', top: '36%', size: 'w-1.5 h-1.5', delay: '2.2s' },
          { left: '84%', top: '64%', size: 'w-2.5 h-2.5', delay: '0.9s' },
          { left: '91%', top: '26%', size: 'w-1.5 h-1.5', delay: '3.7s' },
        ].map((mote, i) => (
          <span
            key={i}
            style={{ left: mote.left, top: mote.top, animationDelay: mote.delay }}
            className={`pointer-events-none absolute ${mote.size} rounded-full bg-[#ffebb5]/80 shadow-[0_0_8px_rgba(255,220,126,0.75)] blur-[0.6px] animate-mote`}
          />
        ))}

        {/* Free-Drag Editable Motivational Notes across the Entire Left Desk Area (up to book spine) */}
        <div
          ref={notesZoneRef}
          className="absolute inset-y-0 left-0 w-[56.5%] z-20 pointer-events-none"
        >
          {/* Organic Tactile Parchment Notepad Stack resting on the top-left corner of the wooden desk */}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              handleAddDeskNote();
            }}
            aria-label="Despegar una nueva nota de pergamino en el escritorio"
            title="Clic para despegar una nota nueva (o doble clic en cualquier lugar de la mesa)"
            className="group pointer-events-auto absolute top-3.5 left-3.5 z-30 select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f5d598] rounded-md"
          >
            {/* Bottom stacked sheets giving real tactile paper-block depth */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-md border border-[#b48947]/80 bg-[#e6cf9f] translate-x-[4px] translate-y-[4px] rotate-[-4.5deg] shadow-[0_8px_18px_rgba(12,5,2,0.58)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-md border border-[#be9350]/85 bg-[#f0ddB4] translate-x-[2px] translate-y-[2px] rotate-[-2deg]"
            />
            {/* Top peelable parchment note sheet */}
            <span className="relative flex flex-col items-center justify-center gap-0.5 w-[66px] h-[64px] rounded-md border border-[#c89e58] bg-[linear-gradient(145deg,#fffbf0_0%,#f7e8c9_62%,#ebd4a5_100%)] text-[#4b270e] shadow-[0_6px_14px_rgba(18,8,2,0.45),inset_0_1px_0_rgba(255,255,255,0.75)] transition-transform duration-200 -rotate-[2.5deg] group-hover:rotate-0 group-hover:-translate-y-1 group-hover:scale-[1.05] group-active:scale-[0.97]">
              {/* Top craft tape binding strip */}
              <span
                aria-hidden="true"
                className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-7 h-2.5 rounded-xs border border-[#b0833d]/65 bg-[#e5c282]/90"
              />
              <span className="inline-flex items-center gap-0.5 text-[#7a3f15]">
                <Feather className="w-3.5 h-3.5" />
                <Plus className="w-3 h-3" strokeWidth={2.8} />
              </span>
              <span className="font-hand text-[13px] leading-none font-semibold text-[#47240d]">
                Nota
              </span>
              {/* Subtle lifted bottom-right paper curl */}
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 w-3 h-3 rounded-tl-sm bg-gradient-to-tl from-[#c79a52]/55 to-transparent"
              />
            </span>
          </button>

          {deskNotes.map((note) => {
            const style = NOTE_TONE_STYLES[note.tone] || NOTE_TONE_STYLES.cream;
            const isEditing = editingNoteId === note.id;
            const isDragging = draggingNoteId === note.id;

            return (
              <div
                key={note.id}
                style={{
                  left: `${note.x}%`,
                  top: `${note.y}%`,
                  background: style.bg,
                  colorScheme: 'light',
                  boxShadow: isDragging
                    ? '0 18px 34px rgba(10,4,1,0.72), inset 0 1px 0 rgba(255,255,255,0.65)'
                    : '0 10px 22px rgba(12,5,2,0.58), inset 0 1px 0 rgba(255,255,255,0.6)',
                  transform: isEditing
                    ? 'rotate(0deg) scale(1.06)'
                    : isDragging
                      ? `rotate(${note.rotation * 0.5}deg) scale(1.04)`
                      : `rotate(${note.rotation}deg)`,
                }}
                onPointerDown={(e) => {
                  beginNoteDrag(e, note, e.currentTarget);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                }}
                className={`pointer-events-auto absolute w-[148px] sm:w-[178px] rounded-md border px-2.5 pt-3 pb-2 select-none touch-none ${
                  isDragging
                    ? 'z-40 cursor-grabbing ring-1 ring-[#f3c66f]/85'
                    : isEditing
                      ? 'z-40 ring-2 ring-[#f3c66f] transition-transform duration-150'
                      : 'z-20 cursor-grab hover:z-30 hover:scale-[1.03] transition-transform duration-150'
                } ${style.border}`}
              >
                {/* Craft paper masking-tape / visual drag handle */}
                <div
                  title="Arrastra para mover la nota libremente por el escritorio"
                  className={`absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-3.5 rounded-xs border cursor-grab active:cursor-grabbing ${style.tape}`}
                />

                {isEditing ? (
                  <div className="space-y-1.5" onPointerDown={(e) => e.stopPropagation()}>
                    <textarea
                      autoFocus
                      rows={3}
                      placeholder="Escribe tu nota o frase..."
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingNoteId(null);
                        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          saveEditingNote(note.id);
                        }
                      }}
                      className={`w-full resize-none rounded bg-white/60 border border-[#b98d4b]/45 px-1.5 py-1 font-hand text-sm sm:text-base leading-snug focus:outline-none focus:border-[#7a202a] ${style.ink}`}
                    />
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        {NOTE_TONE_LIST.map((toneKey) => (
                          <button
                            key={toneKey}
                            type="button"
                            onClick={() => handleSetNoteTone(note.id, toneKey)}
                            title={`Papel ${NOTE_TONE_SWATCH[toneKey].label}`}
                            style={{ backgroundColor: NOTE_TONE_SWATCH[toneKey].dot }}
                            className={`h-3.5 w-3.5 rounded-full border transition-transform cursor-pointer ${
                              note.tone === toneKey
                                ? 'border-[#5a2b0c] scale-115 ring-1 ring-[#7a3f15]/50'
                                : 'border-[#8f6a37]/60 hover:scale-110'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDeleteDeskNote(note.id)}
                          title="Eliminar nota"
                          className="p-1 rounded text-[#7a202a] hover:bg-[#7a202a]/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEditingNote(note.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#6b3a1c] hover:bg-[#824722] text-[11px] font-medium text-[#fff6e3] cursor-pointer shadow-xs"
                        >
                          <Check className="w-3 h-3" />
                          <span>Guardar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startEditingNote(note)}
                    title="Arrastra para mover o haz clic para editar esta nota"
                    className={`group w-full text-left focus:outline-none ${
                      isDragging ? 'cursor-grabbing' : 'cursor-grab'
                    } ${style.ink}`}
                  >
                    <p className="font-hand text-sm sm:text-[15px] leading-snug break-words">
                      “{note.text}”
                    </p>
                    <span className="mt-1 flex items-center justify-end gap-1 text-[9px] font-sans uppercase tracking-wider opacity-0 group-hover:opacity-75 transition-opacity">
                      <Edit3 className="w-2.5 h-2.5" />
                      <span>Editar</span>
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Interactive 3D Book Flap Overlay aligned over the right-hand leather book (book left completely unchanged) */}
        <motion.div
          animate={{ rotateY: coverRotateY }}
          transition={{ duration: isOpening ? 0.95 : 0.12, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: 'left center' }}
          onPointerDown={handleBookPointerDown}
          onClick={triggerOpen}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerOpen();
            }
          }}
          aria-label="Abrir Cuaderno del Artista"
          className="cover-book-hit absolute z-30 cursor-pointer preserve-3d group focus-visible:outline-2 focus-visible:outline-[#f5d598] rounded-r-xl"
        >
          <img src={coverYarnBall} alt="" draggable={false} className="cover-book-yarn pointer-events-none absolute select-none" />
          <div className="cover-book-logo pointer-events-none absolute aspect-square">
            <div className="relative w-full h-full rounded-full overflow-hidden border-[2.5px] border-[#d9a75c]/80 ring-2 ring-[#2a1408]/80 shadow-[0_10px_26px_rgba(0,0,0,0.75),inset_0_0_10px_rgba(0,0,0,0.45)] group-hover:scale-[1.03] group-hover:border-[#f5d598] transition-all duration-300">
              <img
                src="/assets/aistudio/Crochet_Fuentes-Nazco_logo_62cf79df.jpg"
                alt="Logo Crochet Fuentes-Nazco"
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover scale-[1.13] select-none"
              />
            </div>
          </div>
        </motion.div>

        {/* Playful Forest Fairy always frolicking across the Cover Desk */}
        <CoverMagicFairy isFlying={!tarotOpen && !isOpening} />
      </main>
      <dialog
        ref={tarotDialog}
        aria-label="Tarot del Día"
        onClose={() => setTarotOpen(false)}
        className="m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-[#1a130e] p-0 text-[#f9e8c6]"
      >
        {tarotOpen && (
          <Suspense
            fallback={
              <div className="flex h-full min-h-[320px] items-center justify-center text-sm font-display tracking-wide text-[#f5d598]">
                Cargando Tarot y Estudio de Guitarra…
              </div>
            }
          >
            <TarotView onBack={() => tarotDialog.current?.close()} />
          </Suspense>
        )}
      </dialog>
    </div>
  );
};
