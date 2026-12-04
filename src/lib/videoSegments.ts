// Non-destructive cut list for the video editor.
// The source video is split into consecutive segments covering [0, duration]; each segment is
// either kept or removed. Export joins the kept segments in order.

export interface Segment {
  id: string;
  start: number;
  end: number;
  removed: boolean;
}

export interface Range { start: number; end: number }

/** Segments shorter than this are merged away (avoids zero-length slivers from double clicks). */
export const MIN_SEGMENT = 0.1;

let counter = 0;
const newId = () => `s${Date.now().toString(36)}${(counter++).toString(36)}`;

const round = (t: number) => Math.round(t * 1000) / 1000;

export function initialSegments(duration: number): Segment[] {
  return duration > 0 ? [{ id: newId(), start: 0, end: round(duration), removed: false }] : [];
}

/** Merges neighbours with the same state and drops slivers. */
export function normalize(segments: Segment[]): Segment[] {
  const list = segments.filter((s) => s.end - s.start > 1e-6).map((s) => ({ ...s }));
  // Absorb slivers into the previous segment (or the next one at the very start)
  const solid: Segment[] = [];
  for (const s of list) {
    if (s.end - s.start < MIN_SEGMENT && solid.length) {
      solid[solid.length - 1].end = s.end;
      continue;
    }
    solid.push(s);
  }
  if (solid.length > 1 && solid[0].end - solid[0].start < MIN_SEGMENT) {
    solid[1].start = solid[0].start;
    solid.shift();
  }
  // Merge neighbours with the same state
  const out: Segment[] = [];
  for (const s of solid) {
    const prev = out[out.length - 1];
    if (prev && prev.removed === s.removed) prev.end = s.end;
    else out.push(s);
  }
  return out;
}

export function segmentAt(segments: Segment[], t: number): Segment | undefined {
  return segments.find((s) => t >= s.start && t < s.end) ?? (segments.length && t >= segments[segments.length - 1].end ? segments[segments.length - 1] : undefined);
}

/** Splits the segment under `t` in two. No-op too close to an existing edge. */
export function splitAt(segments: Segment[], t: number): Segment[] {
  const time = round(t);
  const seg = segmentAt(segments, time);
  if (!seg || time - seg.start < MIN_SEGMENT || seg.end - time < MIN_SEGMENT) return segments;
  return segments.flatMap((s) =>
    s.id === seg.id
      ? [
          { ...s, end: time },
          { id: newId(), start: time, end: s.end, removed: s.removed },
        ]
      : [s],
  );
}

export function setRemoved(segments: Segment[], id: string, removed: boolean): Segment[] {
  const next = segments.map((s) => (s.id === id ? { ...s, removed } : s));
  // Never remove everything
  if (next.every((s) => s.removed)) return segments;
  return normalize(next);
}

/** Marks [start, end) as removed (or kept), splitting segments at the edges. */
export function markRange(segments: Segment[], range: Range, removed = true): Segment[] {
  const a = round(Math.max(0, Math.min(range.start, range.end)));
  const total = segments.length ? segments[segments.length - 1].end : 0;
  const b = round(Math.min(total, Math.max(range.start, range.end)));
  if (b - a < MIN_SEGMENT) return segments;
  let next = splitAt(splitAt(segments, a), b);
  next = next.map((s) => (s.start >= a - 1e-6 && s.end <= b + 1e-6 ? { ...s, removed } : s));
  if (next.every((s) => s.removed)) return segments;
  return normalize(next);
}

/** Moves the boundary between a segment and the next one (drag on the timeline). */
export function moveBoundary(segments: Segment[], index: number, t: number): Segment[] {
  if (index < 0 || index >= segments.length - 1) return segments;
  const left = segments[index];
  const right = segments[index + 1];
  const time = round(Math.min(right.end - MIN_SEGMENT, Math.max(left.start + MIN_SEGMENT, t)));
  return segments.map((s, i) => (i === index ? { ...s, end: time } : i === index + 1 ? { ...s, start: time } : s));
}

export function keptRanges(segments: Segment[]): Range[] {
  return normalize(segments).filter((s) => !s.removed).map(({ start, end }) => ({ start, end }));
}

export function keptDuration(segments: Segment[]): number {
  return keptRanges(segments).reduce((sum, r) => sum + (r.end - r.start), 0);
}

export function hasCuts(segments: Segment[]): boolean {
  return segments.some((s) => s.removed);
}

/**
 * During preview playback: where to continue if `t` falls in a removed segment
 * (start of the next kept segment, or null at the end of the video).
 */
export function skipRemoved(segments: Segment[], t: number): number | null | undefined {
  const seg = segmentAt(segments, t);
  if (!seg || !seg.removed) return undefined;
  const next = segments.find((s) => s.start >= seg.end - 1e-6 && !s.removed);
  return next ? next.start : null;
}

/**
 * Removes the given silent stretches, keeping `pad` seconds of each side so speech is not clipped.
 * Stretches that become shorter than `minLength` after padding are ignored.
 */
export function removeSilences(segments: Segment[], silences: Range[], pad = 0.25, minLength = 0.5): { segments: Segment[]; removedCount: number; removedSeconds: number } {
  let next = segments;
  let removedCount = 0;
  let removedSeconds = 0;
  for (const s of silences) {
    const a = s.start + pad;
    const b = s.end - pad;
    if (b - a < minLength) continue;
    const before = keptDuration(next);
    next = markRange(next, { start: a, end: b }, true);
    const diff = before - keptDuration(next);
    if (diff > 0) {
      removedCount += 1;
      removedSeconds += diff;
    }
  }
  return { segments: next, removedCount, removedSeconds };
}

/** "mm:ss.d" (or "h:mm:ss") for the editor. */
export function formatTimecode(seconds: number, withTenths = true): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const d = Math.floor((seconds * 10) % 10);
  const base = `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return withTenths ? `${base}.${d}` : base;
}

/** Parses ffmpeg `silencedetect` log lines into ranges. */
export function parseSilenceLog(lines: string[], duration: number): Range[] {
  const out: Range[] = [];
  let start: number | null = null;
  for (const line of lines) {
    const a = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (a) start = Math.max(0, Number(a[1]));
    const b = line.match(/silence_end:\s*([\d.]+)/);
    if (b && start !== null) {
      out.push({ start, end: Number(b[1]) });
      start = null;
    }
  }
  if (start !== null && duration > start) out.push({ start, end: duration });
  return out;
}
