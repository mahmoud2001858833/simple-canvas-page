import { describe, expect, it } from 'vitest';
import {
  formatTimecode, hasCuts, initialSegments, keptDuration, keptRanges, markRange, moveBoundary,
  parseSilenceLog, removeSilences, setRemoved, skipRemoved, splitAt,
} from './videoSegments';

describe('video cut list', () => {
  it('splits, removes and restores segments', () => {
    let s = initialSegments(60);
    s = splitAt(s, 10);
    s = splitAt(s, 20);
    expect(s.map((x) => [x.start, x.end])).toEqual([[0, 10], [10, 20], [20, 60]]);
    s = setRemoved(s, s[1].id, true);
    expect(keptRanges(s)).toEqual([{ start: 0, end: 10 }, { start: 20, end: 60 }]);
    expect(keptDuration(s)).toBe(50);
    expect(hasCuts(s)).toBe(true);
    const removed = s.find((x) => x.removed)!;
    s = setRemoved(s, removed.id, false);
    expect(s).toHaveLength(1);
    expect(keptDuration(s)).toBe(60);
  });

  it('never removes the whole video and ignores splits at edges', () => {
    const s = initialSegments(30);
    expect(setRemoved(s, s[0].id, true)).toBe(s);
    expect(splitAt(s, 0.05)).toBe(s);
    expect(markRange(s, { start: 0, end: 30 })).toBe(s);
  });

  it('cuts a marked range in either order and trims ends', () => {
    let s = markRange(initialSegments(100), { start: 70, end: 40 });
    expect(keptRanges(s)).toEqual([{ start: 0, end: 40 }, { start: 70, end: 100 }]);
    s = markRange(s, { start: 0, end: 5 });
    s = markRange(s, { start: 95, end: 100 });
    expect(keptRanges(s)).toEqual([{ start: 5, end: 40 }, { start: 70, end: 95 }]);
    // overlapping cut extends the removed part
    s = markRange(s, { start: 35, end: 75 });
    expect(keptRanges(s)).toEqual([{ start: 5, end: 35 }, { start: 75, end: 95 }]);
  });

  it('moves boundaries within their neighbours', () => {
    let s = splitAt(initialSegments(20), 10);
    s = moveBoundary(s, 0, 12.5);
    expect(s.map((x) => [x.start, x.end])).toEqual([[0, 12.5], [12.5, 20]]);
    s = moveBoundary(s, 0, 50);
    expect(s[0].end).toBeCloseTo(19.9);
  });

  it('skips removed parts during preview', () => {
    const s = markRange(initialSegments(30), { start: 10, end: 20 });
    expect(skipRemoved(s, 5)).toBeUndefined();
    expect(skipRemoved(s, 12)).toBe(20);
    const tail = markRange(initialSegments(30), { start: 25, end: 30 });
    expect(skipRemoved(tail, 26)).toBeNull();
  });

  it('removes detected silences with padding', () => {
    const r = removeSilences(initialSegments(60), [{ start: 10, end: 14 }, { start: 30, end: 30.6 }], 0.25, 0.5);
    expect(r.removedCount).toBe(1);
    expect(r.removedSeconds).toBeCloseTo(3.5);
    expect(keptRanges(r.segments)).toEqual([{ start: 0, end: 10.25 }, { start: 13.75, end: 60 }]);
  });

  it('parses ffmpeg silencedetect output', () => {
    const lines = [
      '[silencedetect @ 0x1] silence_start: 3.2',
      '[silencedetect @ 0x1] silence_end: 6.4 | silence_duration: 3.2',
      '[silencedetect @ 0x1] silence_start: 50',
    ];
    expect(parseSilenceLog(lines, 55)).toEqual([{ start: 3.2, end: 6.4 }, { start: 50, end: 55 }]);
  });

  it('formats timecodes', () => {
    expect(formatTimecode(65.37)).toBe('01:05.3');
    expect(formatTimecode(3725, false)).toBe('1:02:05');
  });
});
