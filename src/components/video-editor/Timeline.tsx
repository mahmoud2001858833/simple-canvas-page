import { useEffect, useMemo, useRef } from 'react';
import type { Range, Segment } from '@/lib/videoSegments';
import { formatTimecode } from '@/lib/videoSegments';

interface Props {
  duration: number;
  segments: Segment[];
  currentTime: number;
  selectedId: string | null;
  markIn: number | null;
  markOut: number | null;
  thumbnails: string[];
  /** Silences found by the smart tool, shown as hints. */
  silences?: Range[];
  zoom: number;
  isPlaying: boolean;
  onSeek: (t: number) => void;
  onSelect: (id: string | null) => void;
  onMoveBoundary: (index: number, t: number) => void;
  onBoundaryCommit: () => void;
}

const TICK_STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800];

/** Zoomable editing timeline: ruler, filmstrip, segments (kept/removed), draggable cut points and playhead. */
export function Timeline({
  duration, segments, currentTime, selectedId, markIn, markOut, thumbnails, silences = [], zoom, isPlaying,
  onSeek, onSelect, onMoveBoundary, onBoundaryCommit,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ kind: 'seek' } | { kind: 'boundary'; index: number } | null>(null);

  const pct = (t: number) => (duration > 0 ? (t / duration) * 100 : 0);

  const timeFromEvent = (clientX: number) => {
    const el = trackRef.current;
    if (!el || duration <= 0) return 0;
    const r = el.getBoundingClientRect();
    return Math.min(duration, Math.max(0, ((clientX - r.left) / r.width) * duration));
  };

  // Ruler ticks: aim for a label roughly every 90px
  const ticks = useMemo(() => {
    const width = (scrollRef.current?.clientWidth || 800) * zoom;
    if (duration <= 0) return [] as number[];
    const target = (duration / width) * 90;
    const step = TICK_STEPS.find((s) => s >= target) ?? 3600;
    const out: number[] = [];
    for (let t = 0; t <= duration + 1e-6; t += step) out.push(t);
    return out;
  }, [duration, zoom]);

  // Keep the playhead in view while playing or after a jump
  useEffect(() => {
    const sc = scrollRef.current;
    const track = trackRef.current;
    if (!sc || !track || zoom <= 1) return;
    const x = (currentTime / Math.max(duration, 0.001)) * track.scrollWidth;
    if (x < sc.scrollLeft + 40 || x > sc.scrollLeft + sc.clientWidth - 40) {
      sc.scrollTo({ left: Math.max(0, x - sc.clientWidth / 3), behavior: isPlaying ? 'auto' : 'smooth' });
    }
  }, [currentTime, duration, zoom, isPlaying]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { kind: 'seek' };
    const t = timeFromEvent(e.clientX);
    onSeek(t);
    const seg = segments.find((s) => t >= s.start && t < s.end);
    onSelect(seg ? seg.id : null);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const t = timeFromEvent(e.clientX);
    if (d.kind === 'seek') onSeek(t);
    else onMoveBoundary(d.index, t);
  };

  const endDrag = () => {
    if (dragRef.current?.kind === 'boundary') onBoundaryCommit();
    dragRef.current = null;
  };

  const inOut = markIn !== null && markOut !== null
    ? { a: Math.min(markIn, markOut), b: Math.max(markIn, markOut) }
    : null;

  return (
    <div className="select-none" dir="ltr">
      <div ref={scrollRef} className="overflow-x-auto overflow-y-hidden rounded-lg border border-border bg-muted/30 pb-1">
        <div
          ref={trackRef}
          className="relative touch-none"
          style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* Ruler */}
          <div className="relative h-6 border-b border-border/70 text-[10px] text-muted-foreground">
            {ticks.map((t) => (
              <div key={t} className="absolute top-0 h-full" style={{ left: `${pct(t)}%` }}>
                <div className="h-2 w-px bg-border" />
                <span className="absolute left-1 top-1.5 whitespace-nowrap font-mono">{formatTimecode(t, false)}</span>
              </div>
            ))}
          </div>

          {/* Filmstrip + segments */}
          <div className="relative h-16 overflow-hidden">
            {thumbnails.length > 0 ? (
              <div className="absolute inset-0 flex">
                {thumbnails.map((src, i) => (
                  <img key={i} src={src} alt="" draggable={false} className="h-full min-w-0 flex-1 object-cover opacity-80" />
                ))}
              </div>
            ) : (
              <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-primary/10 to-primary/20" />
            )}

            {silences.map((s, i) => (
              <div
                key={`sil-${i}`}
                className="pointer-events-none absolute bottom-0 h-2 bg-sky-400/80"
                style={{ left: `${pct(s.start)}%`, width: `${pct(s.end - s.start)}%` }}
                title="صمت"
              />
            ))}

            {segments.map((s) => (
              <div
                key={s.id}
                className={`absolute inset-y-0 border-x border-black/20 ${
                  s.removed
                    ? 'bg-[repeating-linear-gradient(135deg,hsl(0_70%_45%/0.75)_0_6px,hsl(0_70%_30%/0.75)_6px_12px)]'
                    : 'bg-transparent'
                } ${s.id === selectedId ? 'ring-2 ring-inset ring-amber-400' : ''}`}
                style={{ left: `${pct(s.start)}%`, width: `${pct(s.end - s.start)}%` }}
              >
                {s.removed && pct(s.end - s.start) * zoom > 4 && (
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white drop-shadow">
                    محذوف
                  </span>
                )}
              </div>
            ))}

            {inOut && (
              <div
                className="pointer-events-none absolute inset-y-0 border-x-2 border-amber-400 bg-amber-400/25"
                style={{ left: `${pct(inOut.a)}%`, width: `${pct(inOut.b - inOut.a)}%` }}
              />
            )}

            {/* Cut points between segments: drag to fine-tune */}
            {segments.slice(0, -1).map((s, i) => (
              <div
                key={`b-${s.id}`}
                role="slider"
                aria-label={`نقطة قص ${formatTimecode(s.end)}`}
                aria-valuenow={s.end}
                tabIndex={-1}
                className="group absolute inset-y-0 z-10 w-3 -translate-x-1/2 cursor-ew-resize"
                style={{ left: `${pct(s.end)}%` }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                  dragRef.current = { kind: 'boundary', index: i };
                }}
              >
                <div className="mx-auto h-full w-1 rounded bg-amber-400 shadow group-hover:w-1.5" />
              </div>
            ))}
          </div>

          {/* Playhead */}
          <div
            className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
            style={{ left: `${pct(currentTime)}%` }}
          >
            <div className="absolute -left-[5px] top-0 h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-white" />
          </div>
        </div>
      </div>
    </div>
  );
}
