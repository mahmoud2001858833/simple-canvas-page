import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Scissors, Type, Merge, Play, Pause, Upload, X, Loader2, Eye, RotateCcw, FileVideo, ArrowLeft,
  Volume2, VolumeX, Maximize, AlertCircle, Undo2, Redo2, SplitSquareHorizontal, Trash2, ArchiveRestore,
  ZoomIn, ZoomOut, ChevronsLeft, ChevronsRight, StepBack, StepForward, Wand2, Keyboard, ArrowLeftToLine,
  ArrowRightToLine, Sparkles, Gauge,
} from 'lucide-react';
import { toast } from 'sonner';
import { processVideo, detectSilenceLog, type TextOverlayOptions } from '@/lib/ffmpeg';
import VideoProcessingProgress from '@/components/dashboard/VideoProcessingProgress';
import { Timeline } from '@/components/video-editor/Timeline';
import {
  formatTimecode, hasCuts, initialSegments, keptDuration, keptRanges, markRange, moveBoundary,
  parseSilenceLog, removeSilences, segmentAt, setRemoved, skipRemoved, splitAt, type Range, type Segment,
} from '@/lib/videoSegments';

const CLOUDFLARE_WORKER_URL = 'https://ancient-king-9e42.mhawish-alaa.workers.dev';
const FRAME = 1 / 30;
const THUMB_COUNT = 24;
const RATES = [0.5, 1, 1.25, 1.5, 2];

interface TextOverlay {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  fontSize: number;
}

interface EditState {
  segments: Segment[];
  textOverlays: TextOverlay[];
}

/** Captures frames of the video for the timeline filmstrip (needs CORS; silently skipped otherwise). */
async function captureThumbnails(url: string, duration: number, count: number, isCancelled: () => boolean): Promise<string[]> {
  const v = document.createElement('video');
  v.crossOrigin = 'anonymous';
  v.muted = true;
  v.preload = 'auto';
  v.src = url;
  await new Promise<void>((res, rej) => {
    v.onloadeddata = () => res();
    v.onerror = () => rej(new Error('load'));
    setTimeout(() => rej(new Error('timeout')), 15000);
  });
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (isCancelled()) break;
    const t = ((i + 0.5) / count) * duration;
    await new Promise<void>((res) => {
      const done = () => { v.removeEventListener('seeked', done); res(); };
      v.addEventListener('seeked', done);
      v.currentTime = t;
      setTimeout(done, 5000);
    });
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    out.push(canvas.toDataURL('image/jpeg', 0.6)); // throws if the video is cross-origin without CORS
  }
  v.removeAttribute('src');
  v.load();
  return out;
}

const VideoEditor = () => {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const isRTL = language === 'ar';
  const L = (ar: string, en: string) => (isRTL ? ar : en);

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Player
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [videoError, setVideoError] = useState(false);
  const [isVideoLoaded, setIsVideoLoaded] = useState(false);

  // Edit state with undo/redo
  const [edit, setEdit] = useState<EditState>({ segments: [], textOverlays: [] });
  const [past, setPast] = useState<EditState[]>([]);
  const [future, setFuture] = useState<EditState[]>([]);
  const { segments, textOverlays } = edit;

  // Cutting tools
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [markIn, setMarkIn] = useState<number | null>(null);
  const [markOut, setMarkOut] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [previewCuts, setPreviewCuts] = useState(true);
  const [accurate, setAccurate] = useState(false);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Smart silence removal
  const [noiseDb, setNoiseDb] = useState(-35);
  const [minSilence, setMinSilence] = useState(1.5);
  const [silences, setSilences] = useState<Range[]>([]);
  const [detecting, setDetecting] = useState(false);

  // Text & merge
  const [newText, setNewText] = useState('');
  const [textColor, setTextColor] = useState('#ffffff');
  const [textSize, setTextSize] = useState(28);
  const [textX, setTextX] = useState(50);
  const [textY, setTextY] = useState(85);
  const [mergeFile, setMergeFile] = useState<File | null>(null);
  const [mergePosition, setMergePosition] = useState<'before' | 'after'>('after');

  // Processing / upload
  const [activeTab, setActiveTab] = useState('cut');
  const [isSaving, setIsSaving] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [processingMessage, setProcessingMessage] = useState('');
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const { data: lesson, isLoading: isLessonLoading } = useQuery({
    queryKey: ['video-editor-lesson', lessonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lessons')
        .select('*, courses(title, title_ar)')
        .eq('id', lessonId as string)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!lessonId,
  });

  const videoUrl = useMemo(() => {
    const key = lesson?.video_url;
    if (!key) return null;
    if (key.startsWith('http')) return key;
    if (key.startsWith('videos/')) return `${CLOUDFLARE_WORKER_URL}/video/${key}`;
    return `${CLOUDFLARE_WORKER_URL}/video/videos/${key}`;
  }, [lesson?.video_url]);

  // ---- edit history ----
  const commit = useCallback((next: Partial<EditState>) => {
    setEdit((cur) => {
      const merged = { ...cur, ...next };
      if (merged.segments === cur.segments && merged.textOverlays === cur.textOverlays) return cur;
      setPast((p) => [...p.slice(-79), cur]);
      setFuture([]);
      return merged;
    });
  }, []);

  // Dragging a cut point updates live and records one history step at the end
  const dragStartRef = useRef<EditState | null>(null);
  const liveMoveBoundary = useCallback((index: number, t: number) => {
    setEdit((cur) => {
      if (!dragStartRef.current) dragStartRef.current = cur;
      return { ...cur, segments: moveBoundary(cur.segments, index, t) };
    });
  }, []);
  const commitBoundary = useCallback(() => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (start) {
      setPast((p) => [...p.slice(-79), start]);
      setFuture([]);
    }
  }, []);

  const undo = useCallback(() => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture((f) => [edit, ...f]);
    setEdit(prev);
  }, [past, edit]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const next = future[0];
    setFuture(future.slice(1));
    setPast((p) => [...p, edit]);
    setEdit(next);
  }, [future, edit]);

  // ---- player ----
  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration);
    setIsVideoLoaded(true);
    setVideoError(false);
    setEdit((cur) => (cur.segments.length ? cur : { ...cur, segments: initialSegments(v.duration) }));
  };

  const seekTo = useCallback((time: number) => {
    const v = videoRef.current;
    if (!v) return;
    const t = Math.max(0, Math.min(duration || 0, time));
    v.currentTime = t;
    setCurrentTime(t);
  }, [duration]);

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (previewCuts && !v.paused) {
      const jump = skipRemoved(segments, v.currentTime);
      if (jump === null) {
        v.pause();
        const lastKept = [...segments].reverse().find((s) => !s.removed);
        if (lastKept) v.currentTime = lastKept.end - 0.05;
      } else if (typeof jump === 'number') {
        v.currentTime = jump;
      }
    }
    setCurrentTime(v.currentTime);
  };

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      // Starting inside a removed part while previewing cuts: start at the next kept part
      const jump = previewCuts ? skipRemoved(segments, v.currentTime) : undefined;
      if (typeof jump === 'number') v.currentTime = jump;
      v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  }, [previewCuts, segments]);

  const step = useCallback((seconds: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    seekTo(v.currentTime + seconds);
  }, [seekTo]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) await containerRef.current.requestFullscreen();
      else await document.exitFullscreen();
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = rate;
  }, [rate]);

  // Filmstrip
  useEffect(() => {
    if (!videoUrl || !duration) return;
    let cancelled = false;
    captureThumbnails(videoUrl, duration, THUMB_COUNT, () => cancelled)
      .then((list) => { if (!cancelled) setThumbnails(list); })
      .catch(() => { /* no CORS for canvas: keep the plain track */ });
    return () => { cancelled = true; };
  }, [videoUrl, duration]);

  // ---- cutting actions ----
  const currentSegment = segmentAt(segments, currentTime);
  const selected = segments.find((s) => s.id === selectedId) || null;
  const target = selected || currentSegment || null;

  const splitHere = useCallback(() => {
    const next = splitAt(segments, currentTime);
    if (next === segments) {
      toast.info(L('حرّك المؤشر بعيداً عن نقطة قص موجودة', 'Move away from an existing cut point'));
      return;
    }
    commit({ segments: next });
    const right = segmentAt(next, currentTime + 0.001);
    setSelectedId(right?.id || null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments, currentTime, commit, isRTL]);

  const removeTarget = useCallback(() => {
    if (!target || target.removed) return;
    const next = setRemoved(segments, target.id, true);
    if (next === segments) {
      toast.error(L('لا يمكن حذف الفيديو كله', 'You cannot remove the whole video'));
      return;
    }
    commit({ segments: next });
    setSelectedId(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, segments, commit, isRTL]);

  const restoreTarget = useCallback(() => {
    if (!target || !target.removed) return;
    commit({ segments: setRemoved(segments, target.id, false) });
    setSelectedId(null);
  }, [target, segments, commit]);

  const cutMarked = useCallback(() => {
    if (markIn === null || markOut === null) {
      toast.info(L('حدد البداية (I) والنهاية (O) أولاً', 'Set In (I) and Out (O) first'));
      return;
    }
    const next = markRange(segments, { start: markIn, end: markOut }, true);
    if (next === segments) {
      toast.error(L('المقطع المحدد قصير جداً أو يشمل الفيديو كله', 'Range too short or covers the whole video'));
      return;
    }
    commit({ segments: next });
    toast.success(L(`تم حذف ${formatTimecode(Math.abs(markOut - markIn))}`, `Removed ${formatTimecode(Math.abs(markOut - markIn))}`));
    setMarkIn(null);
    setMarkOut(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markIn, markOut, segments, commit, isRTL]);

  const trimHead = () => {
    if (currentTime < 0.1) return;
    commit({ segments: markRange(segments, { start: 0, end: currentTime }, true) });
  };
  const trimTail = () => {
    if (duration - currentTime < 0.1) return;
    commit({ segments: markRange(segments, { start: currentTime, end: duration }, true) });
  };

  const resetAll = () => {
    commit({ segments: initialSegments(duration), textOverlays: [] });
    setMergeFile(null);
    setSilences([]);
    setMarkIn(null);
    setMarkOut(null);
    setSelectedId(null);
  };

  // ---- source file (downloaded once, used by silence detection and export) ----
  const getSourceFile = useCallback(async (onProgress?: (pct: number) => void): Promise<File> => {
    if (originalFile) return originalFile;
    if (!videoUrl) throw new Error('No video');
    const res = await fetch(videoUrl);
    if (!res.ok || !res.body) throw new Error(L('تعذّر تحميل الفيديو', 'Could not download the video'));
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total) onProgress?.(Math.round((got / total) * 100));
    }
    const file = new File(chunks as BlobPart[], 'input.mp4', { type: 'video/mp4' });
    setOriginalFile(file);
    return file;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalFile, videoUrl, isRTL]);

  const detectSilences = async () => {
    setDetecting(true);
    setIsSaving(true);
    setProcessingProgress(0);
    setProcessingMessage(L('جاري تحميل الفيديو للتحليل...', 'Downloading video for analysis...'));
    try {
      const file = await getSourceFile((p) => setProcessingProgress(Math.round(p * 0.4)));
      setProcessingMessage(L('جاري الاستماع للصوت وكشف فترات الصمت...', 'Listening for silent parts...'));
      const lines = await detectSilenceLog(file, {
        noiseDb,
        minSilence,
        onProgress: (p) => setProcessingProgress(40 + Math.round(p * 0.6)),
      });
      const found = parseSilenceLog(lines, duration).filter((s) => s.end - s.start >= minSilence);
      setSilences(found);
      toast.success(found.length
        ? L(`وجدنا ${found.length} فترة صمت (${formatTimecode(found.reduce((a, s) => a + s.end - s.start, 0), false)})`, `Found ${found.length} silent parts`)
        : L('ما في فترات صمت بهذه الإعدادات', 'No silent parts with these settings'));
    } catch (e) {
      toast.error((e as Error).message || L('تعذّر تحليل الصوت', 'Analysis failed'));
    } finally {
      setDetecting(false);
      setIsSaving(false);
      setProcessingProgress(0);
      setProcessingMessage('');
    }
  };

  const applySilences = () => {
    const r = removeSilences(segments, silences, 0.25, 0.5);
    if (!r.removedCount) {
      toast.info(L('ما في إشي يتحذف', 'Nothing to remove'));
      return;
    }
    commit({ segments: r.segments });
    setSilences([]);
    toast.success(L(`حذفنا ${r.removedCount} فترة صمت ووفّرنا ${formatTimecode(r.removedSeconds, false)}`, `Removed ${r.removedCount} silent parts`));
  };

  // ---- text overlays ----
  const addTextOverlay = () => {
    if (!newText.trim()) return;
    commit({
      textOverlays: [...textOverlays, { id: Date.now().toString(), text: newText.trim(), x: textX, y: textY, color: textColor, fontSize: textSize }],
    });
    setNewText('');
  };
  const removeTextOverlay = (id: string) => commit({ textOverlays: textOverlays.filter((o) => o.id !== id) });

  // ---- export ----
  const cuts = hasCuts(segments);
  const hasChanges = cuts || textOverlays.length > 0 || mergeFile !== null;
  const finalDuration = keptDuration(segments);

  const handleProcess = async () => {
    if (!hasChanges) {
      toast.info(L('لم تقم بأي تعديلات', 'No changes to apply'));
      return;
    }
    videoRef.current?.pause();
    setIsSaving(true);
    setProcessingProgress(0);
    setProcessingMessage(L('جاري تحميل الفيديو للمعالجة...', 'Downloading video...'));
    try {
      const inputFile = await getSourceFile((p) => setProcessingProgress(Math.round(p * 0.1)));
      setProcessingMessage(L('جاري تحميل محرك المعالجة...', 'Loading engine...'));
      const textOptions: TextOverlayOptions[] | undefined = textOverlays.length
        ? textOverlays.map((o) => ({ text: o.text, x: o.x, y: o.y, color: o.color, fontSize: o.fontSize }))
        : undefined;
      const blob = await processVideo({
        inputFile,
        keep: cuts ? keptRanges(segments) : undefined,
        accurate,
        textOverlays: textOptions,
        mergeFile: mergeFile || undefined,
        mergePosition,
        onProgress: (p, msg) => {
          setProcessingProgress(10 + Math.round(p * 0.88));
          setProcessingMessage(msg);
        },
      });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewBlob(blob);
      setPreviewUrl(URL.createObjectURL(blob));
      setShowPreview(true);
      toast.success(L('تمت المعالجة! راجع الفيديو قبل الرفع.', 'Done! Review before uploading.'));
    } catch (e) {
      console.error(e);
      toast.error((e as Error).message || L('فشل في معالجة الفيديو', 'Processing failed'));
    } finally {
      setIsSaving(false);
      setProcessingProgress(0);
      setProcessingMessage('');
    }
  };

  const handleDiscardPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewBlob(null);
    setPreviewUrl(null);
    setShowPreview(false);
  };

  const handleConfirmUpload = async () => {
    if (!previewBlob || !lessonId) return;
    setShowPreview(false);
    setIsSaving(true);
    setProcessingProgress(80);
    setProcessingMessage(L('جاري رفع الفيديو المعدل...', 'Uploading edited video...'));
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/upload-video-cloudflare`;
      const startRes = await fetch(`${base}?action=start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: 'edited_video.mp4', contentType: 'video/mp4' }),
      });
      if (!startRes.ok) throw new Error('Failed to start upload');
      const { uploadId, key } = await startRes.json();

      const CHUNK_SIZE = 5 * 1024 * 1024;
      const totalParts = Math.ceil(previewBlob.size / CHUNK_SIZE);
      const parts: { partNumber: number; etag: string }[] = [];
      for (let i = 0; i < totalParts; i++) {
        const chunk = previewBlob.slice(i * CHUNK_SIZE, Math.min((i + 1) * CHUNK_SIZE, previewBlob.size));
        const fd = new FormData();
        fd.append('file', chunk);
        fd.append('uploadId', uploadId);
        fd.append('key', key);
        fd.append('partNumber', String(i + 1));
        const partRes = await fetch(`${base}?action=part`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: fd,
        });
        if (!partRes.ok) throw new Error(`Failed to upload part ${i + 1}`);
        const { etag } = await partRes.json();
        parts.push({ partNumber: i + 1, etag });
        setProcessingProgress(80 + Math.round(((i + 1) / totalParts) * 15));
      }
      const completeRes = await fetch(`${base}?action=complete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId, key, parts }),
      });
      if (!completeRes.ok) throw new Error('Failed to complete upload');

      setProcessingProgress(97);
      const { error: updateError } = await supabase
        .from('lessons')
        .update({ video_url: key, duration_minutes: Math.max(1, Math.round(finalDuration / 60)) })
        .eq('id', lessonId);
      if (updateError) throw updateError;

      setProcessingProgress(100);
      toast.success(L('تم حفظ التعديلات بنجاح', 'Saved'));
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewBlob(null);
      setPreviewUrl(null);
      setPast([]);
      setFuture([]);
      setTimeout(() => window.location.reload(), 1500);
    } catch (e) {
      console.error(e);
      toast.error((e as Error).message || L('فشل في رفع الفيديو', 'Upload failed'));
      setShowPreview(true);
    } finally {
      setIsSaving(false);
      setProcessingProgress(0);
      setProcessingMessage('');
    }
  };

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  // Warn before leaving with unsaved edits
  useEffect(() => {
    if (!hasChanges) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasChanges]);

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el?.isContentEditable) return;
      if (showPreview || isSaving) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (mod && ((k === 'z' && e.shiftKey) || k === 'y')) { e.preventDefault(); redo(); return; }
      if (mod) return;
      switch (k) {
        case ' ': case 'k': e.preventDefault(); togglePlay(); break;
        case 'arrowleft': e.preventDefault(); step(e.shiftKey ? -5 : -1); break;
        case 'arrowright': e.preventDefault(); step(e.shiftKey ? 5 : 1); break;
        case ',': step(-FRAME); break;
        case '.': step(FRAME); break;
        case 's': e.preventDefault(); splitHere(); break;
        case 'delete': case 'backspace': e.preventDefault(); removeTarget(); break;
        case 'r': restoreTarget(); break;
        case 'i': setMarkIn(videoRef.current?.currentTime ?? currentTime); break;
        case 'o': setMarkOut(videoRef.current?.currentTime ?? currentTime); break;
        case 'x': cutMarked(); break;
        case 'escape': setMarkIn(null); setMarkOut(null); setSelectedId(null); break;
        case '+': case '=': setZoom((z) => Math.min(40, z * 1.5)); break;
        case '-': case '_': setZoom((z) => Math.max(1, z / 1.5)); break;
        case 'm': toggleMute(); break;
        case 'f': toggleFullscreen(); break;
        case '?': setShowShortcuts((v) => !v); break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, togglePlay, step, splitHere, removeTarget, restoreTarget, cutMarked, toggleMute, toggleFullscreen, currentTime, showPreview, isSaving]);

  if (isLessonLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-destructive mx-auto" />
          <p className="text-lg">{L('الدرس غير موجود', 'Lesson not found')}</p>
          <Button onClick={() => navigate(-1)}>{L('العودة', 'Back')}</Button>
        </div>
      </div>
    );
  }

  const lessonTitle = isRTL ? lesson.title_ar : lesson.title;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const courseTitle = isRTL ? (lesson as any).courses?.title_ar : (lesson as any).courses?.title;
  const removedSeconds = Math.max(0, duration - finalDuration);
  const silenceTotal = silences.reduce((a, s) => a + s.end - s.start, 0);

  const toolButton = (key: string, onClick: () => void, Icon: React.ElementType, label: string, opts: {
    shortcut?: string; disabled?: boolean; variant?: 'ghost' | 'outline' | 'default';
  } = {}) => (
    <Tooltip key={key}>
      <TooltipTrigger asChild>
        <Button variant={opts.variant || 'ghost'} size="sm" className="h-9 gap-1.5 px-2.5" onClick={onClick} disabled={opts.disabled} aria-label={label}>
          <Icon className="h-4 w-4" />
          <span className="hidden xl:inline text-xs">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}{opts.shortcut ? ` (${opts.shortcut})` : ''}</TooltipContent>
    </Tooltip>
  );

  return (
    <TooltipProvider delayDuration={250}>
      <div className="min-h-screen bg-background" dir={isRTL ? 'rtl' : 'ltr'}>
        {/* Header */}
        <div className="bg-card border-b sticky top-0 z-50 shadow-sm">
          <div className="max-w-[1500px] mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="gap-1.5">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
              {L('العودة', 'Back')}
            </Button>
            <Separator orientation="vertical" className="h-6" />
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-bold truncate flex items-center gap-2">
                <FileVideo className="w-5 h-5 text-primary shrink-0" />
                {L('محرر الفيديو', 'Video editor')}
              </h1>
              <p className="text-xs text-muted-foreground truncate">{courseTitle} ← {lessonTitle}</p>
            </div>
            {hasChanges && (
              <Badge variant="secondary" className="text-xs">{L('تعديلات غير محفوظة', 'Unsaved changes')}</Badge>
            )}
            <div className="flex items-center gap-1">
              {toolButton('undo', undo, Undo2, L('تراجع', 'Undo'), { shortcut: 'Ctrl+Z', disabled: !past.length })}
              {toolButton('redo', redo, Redo2, L('إعادة', 'Redo'), { shortcut: 'Ctrl+Shift+Z', disabled: !future.length })}
              {toolButton('keys', () => setShowShortcuts((v) => !v), Keyboard, L('الاختصارات', 'Shortcuts'), { shortcut: '?' })}
            </div>
            <Button variant="outline" size="sm" onClick={resetAll} disabled={!hasChanges}>
              <RotateCcw className="w-4 h-4 me-1" />
              {L('إعادة تعيين', 'Reset')}
            </Button>
            <Button size="sm" onClick={handleProcess} disabled={isSaving || !hasChanges} className="min-w-[140px]">
              {isSaving ? <Loader2 className="w-4 h-4 me-1 animate-spin" /> : <Eye className="w-4 h-4 me-1" />}
              {L('معاينة وتصدير', 'Preview & export')}
            </Button>
          </div>
        </div>

        {/* Processing overlay */}
        {isSaving && (
          <div className="fixed inset-0 bg-background/80 backdrop-blur-md z-[100] flex items-center justify-center">
            <div className="w-full max-w-lg mx-4">
              <VideoProcessingProgress progress={processingProgress} message={processingMessage} isActive={isSaving} language={language} />
              <p className="text-xs text-muted-foreground text-center mt-3">
                {L('يرجى عدم إغلاق الصفحة أثناء المعالجة', 'Please keep this page open')}
              </p>
            </div>
          </div>
        )}

        {/* Preview modal */}
        {showPreview && previewUrl && (
          <div className="fixed inset-0 bg-background/95 backdrop-blur-md z-[100] flex items-center justify-center p-4">
            <Card className="w-full max-w-5xl mx-auto shadow-2xl border-primary/20">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{L('معاينة الفيديو بعد التعديل', 'Preview')}</CardTitle>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {L('راجع النتيجة قبل استبدال فيديو الدرس', 'Review before replacing the lesson video')}
                      {previewBlob && ` · ${(previewBlob.size / (1024 * 1024)).toFixed(1)} MB`}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={handleDiscardPreview}><X className="w-5 h-5" /></Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-black rounded-xl overflow-hidden aspect-video">
                  <video src={previewUrl} className="w-full h-full object-contain" controls autoPlay playsInline />
                </div>
                <div className="flex flex-wrap gap-3 justify-end pt-2">
                  <Button variant="outline" size="lg" onClick={handleDiscardPreview}>
                    <RotateCcw className="w-4 h-4 me-2" />
                    {L('رجوع للتعديل', 'Back to editing')}
                  </Button>
                  <Button size="lg" onClick={handleConfirmUpload} className="min-w-[180px]">
                    <Upload className="w-4 h-4 me-2" />
                    {L('اعتماد ورفع الفيديو', 'Approve & upload')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="max-w-[1500px] mx-auto p-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            {/* Player */}
            <Card className="overflow-hidden">
              <div ref={containerRef} className="relative bg-black aspect-video">
                {!videoUrl ? (
                  <div className="absolute inset-0 flex items-center justify-center text-center text-muted-foreground">
                    <div><AlertCircle className="w-10 h-10 mx-auto mb-2" />{L('لا يوجد فيديو مرفق بهذا الدرس', 'No video on this lesson')}</div>
                  </div>
                ) : videoError ? (
                  <div className="absolute inset-0 flex items-center justify-center text-center text-destructive">
                    <div><AlertCircle className="w-10 h-10 mx-auto mb-2" />{L('فشل في تحميل الفيديو', 'Failed to load video')}</div>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      className="w-full h-full object-contain"
                      onLoadedMetadata={handleLoadedMetadata}
                      onTimeUpdate={handleTimeUpdate}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onEnded={() => setIsPlaying(false)}
                      onError={() => { setVideoError(true); setIsVideoLoaded(false); }}
                      onClick={togglePlay}
                      playsInline
                      crossOrigin="anonymous"
                    />
                    {textOverlays.map((o) => (
                      <div
                        key={o.id}
                        className="absolute pointer-events-none select-none font-bold whitespace-nowrap"
                        style={{ left: `${o.x}%`, top: `${o.y}%`, transform: 'translate(-50%, -50%)', color: o.color, fontSize: `${o.fontSize}px`, textShadow: '2px 2px 6px rgba(0,0,0,0.7)' }}
                      >
                        {o.text}
                      </div>
                    ))}
                    {currentSegment?.removed && (
                      <div className="absolute top-3 start-3 rounded-md bg-destructive px-2 py-1 text-xs font-semibold text-destructive-foreground">
                        {L('هذا الجزء محذوف', 'This part is removed')}
                      </div>
                    )}
                  </>
                )}
              </div>

              {videoUrl && !videoError && (
                <div className="flex flex-wrap items-center gap-1.5 border-t bg-card p-2">
                  {toolButton('start', () => seekTo(0), ChevronsLeft, L('البداية', 'Start'))}
                  {toolButton('fback', () => step(-FRAME), StepBack, L('إطار للخلف', 'Frame back'), { shortcut: ',' })}
                  <Button size="icon" className="h-10 w-10 rounded-full" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
                    {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  </Button>
                  {toolButton('ffwd', () => step(FRAME), StepForward, L('إطار للأمام', 'Frame forward'), { shortcut: '.' })}
                  {toolButton('end', () => seekTo(duration), ChevronsRight, L('النهاية', 'End'))}
                  <span className="font-mono text-xs tabular-nums text-muted-foreground px-1" dir="ltr">
                    {formatTimecode(currentTime)} / {formatTimecode(duration)}
                  </span>
                  <div className="flex-1" />
                  <div className="flex items-center gap-1 text-xs">
                    <Gauge className="h-4 w-4 text-muted-foreground" />
                    {RATES.map((r) => (
                      <button key={r} type="button" onClick={() => setRate(r)} className={`rounded px-1.5 py-0.5 ${rate === r ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
                        {r}x
                      </button>
                    ))}
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleMute} aria-label="mute">
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </Button>
                  <div className="w-20">
                    <Slider value={[isMuted ? 0 : volume]} max={1} step={0.05} onValueChange={([v]) => {
                      setVolume(v);
                      if (videoRef.current) { videoRef.current.volume = v; videoRef.current.muted = v === 0; }
                      setIsMuted(v === 0);
                    }} />
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleFullscreen} aria-label="fullscreen">
                    <Maximize className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </Card>

            {/* Side panel */}
            <div className="space-y-4">
              <Card>
                <CardContent className="grid grid-cols-3 gap-2 p-3 text-center">
                  <div>
                    <div className="text-[11px] text-muted-foreground">{L('الأصلي', 'Original')}</div>
                    <div className="font-mono text-sm font-semibold tabular-nums" dir="ltr">{formatTimecode(duration, false)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">{L('بعد القص', 'Final')}</div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-primary" dir="ltr">{formatTimecode(finalDuration, false)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">{L('محذوف', 'Removed')}</div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-destructive" dir="ltr">{formatTimecode(removedSeconds, false)}</div>
                  </div>
                </CardContent>
              </Card>

              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid grid-cols-4 w-full">
                  <TabsTrigger value="cut" className="text-xs"><Scissors className="w-3.5 h-3.5 me-1" />{L('قص', 'Cut')}</TabsTrigger>
                  <TabsTrigger value="smart" className="text-xs"><Sparkles className="w-3.5 h-3.5 me-1" />{L('ذكي', 'Smart')}</TabsTrigger>
                  <TabsTrigger value="text" className="text-xs"><Type className="w-3.5 h-3.5 me-1" />{L('نص', 'Text')}</TabsTrigger>
                  <TabsTrigger value="merge" className="text-xs"><Merge className="w-3.5 h-3.5 me-1" />{L('دمج', 'Merge')}</TabsTrigger>
                </TabsList>

                {/* Cut: segment list */}
                <TabsContent value="cut" className="mt-3 space-y-3">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {L(
                      'قسّم الفيديو عند المؤشر (S) ثم احذف أي جزء (Delete). أو حدّد بداية (I) ونهاية (O) واضغط X لحذف ما بينهما. اسحب الخطوط الذهبية بالخط الزمني لضبط نقاط القص بدقة.',
                      'Split at the playhead (S), then delete any part (Delete). Or mark In (I) and Out (O) and press X. Drag the gold lines on the timeline to fine-tune.',
                    )}
                  </p>
                  <div className="max-h-[340px] space-y-1.5 overflow-y-auto pe-1">
                    {segments.map((s, i) => (
                      <div
                        key={s.id}
                        onClick={() => { setSelectedId(s.id); seekTo(s.start + 0.001); }}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-xs transition-colors ${
                          s.id === selectedId ? 'border-amber-400 bg-amber-400/10' : 'border-border hover:bg-muted/50'
                        } ${s.removed ? 'opacity-70' : ''}`}
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${s.removed ? 'bg-destructive/15 text-destructive' : 'bg-primary/15 text-primary'}`}>
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className={`font-mono tabular-nums ${s.removed ? 'line-through' : ''}`} dir="ltr">
                            {formatTimecode(s.start)} → {formatTimecode(s.end)}
                          </div>
                          <div className="text-muted-foreground">
                            {s.removed ? L('محذوف', 'Removed') : L('محفوظ', 'Kept')} · {formatTimecode(s.end - s.start, false)}
                          </div>
                        </div>
                        {s.removed ? (
                          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={L('استرجاع', 'Restore')}
                            onClick={(e) => { e.stopPropagation(); commit({ segments: setRemoved(segments, s.id, false) }); }}>
                            <ArchiveRestore className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label={L('حذف', 'Remove')}
                            disabled={segments.filter((x) => !x.removed).length <= 1}
                            onClick={(e) => { e.stopPropagation(); commit({ segments: setRemoved(segments, s.id, true) }); }}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                    <div>
                      <p className="text-sm font-medium">{L('قص دقيق على مستوى الإطار', 'Frame-accurate cuts')}</p>
                      <p className="text-[11px] text-muted-foreground">{L('أبطأ بكثير. بدونه يكون القص عند أقرب إطار رئيسي (فرق جزء من الثانية).', 'Much slower. Without it cuts snap to the nearest keyframe.')}</p>
                    </div>
                    <Switch checked={accurate} onCheckedChange={setAccurate} />
                  </div>
                </TabsContent>

                {/* Smart tools */}
                <TabsContent value="smart" className="mt-3 space-y-4">
                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <p className="flex items-center gap-1.5 text-sm font-semibold"><Wand2 className="h-4 w-4 text-primary" />{L('حذف فترات الصمت تلقائياً', 'Remove silences automatically')}</p>
                    <p className="text-xs text-muted-foreground">
                      {L('يحلّل صوت الدرس ويحدد الأوقات اللي ما فيها كلام (مثل التحضير أو التوقف)، وتقدر تحذفها كلها بضغطة.', 'Finds parts with no speech so you can remove them in one click.')}
                    </p>
                    <div className="space-y-1">
                      <Label className="text-xs">{L('أقل مدة صمت', 'Minimum silence')}: {minSilence.toFixed(1)} {L('ث', 's')}</Label>
                      <Slider value={[minSilence]} min={0.5} max={6} step={0.5} onValueChange={([v]) => setMinSilence(v)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{L('الحساسية', 'Sensitivity')}: {noiseDb} dB {noiseDb <= -40 ? L('(الهدوء التام فقط)', '(only true silence)') : noiseDb >= -28 ? L('(يشمل الضجيج الخفيف)', '(includes light noise)') : ''}</Label>
                      <Slider value={[noiseDb]} min={-50} max={-20} step={1} onValueChange={([v]) => setNoiseDb(v)} />
                    </div>
                    <Button size="sm" className="w-full" onClick={detectSilences} disabled={detecting || !videoUrl}>
                      {detecting ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="me-1.5 h-4 w-4" />}
                      {L('اكتشف فترات الصمت', 'Detect silences')}
                    </Button>
                    {silences.length > 0 && (
                      <div className="space-y-2 rounded-md bg-sky-500/10 p-2 text-xs">
                        <p>{L(`${silences.length} فترة صمت بمجموع ${formatTimecode(silenceTotal, false)} (باللون الأزرق على الخط الزمني).`, `${silences.length} silent parts, ${formatTimecode(silenceTotal, false)} total (blue on the timeline).`)}</p>
                        <div className="flex gap-2">
                          <Button size="sm" className="flex-1" onClick={applySilences}><Trash2 className="me-1 h-3.5 w-3.5" />{L('احذفها كلها', 'Remove all')}</Button>
                          <Button size="sm" variant="outline" onClick={() => setSilences([])}>{L('تجاهل', 'Dismiss')}</Button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={trimHead} disabled={currentTime < 0.1}>
                      <ArrowLeftToLine className="me-1 h-4 w-4" />{L('احذف ما قبل المؤشر', 'Cut before playhead')}
                    </Button>
                    <Button variant="outline" size="sm" onClick={trimTail} disabled={duration - currentTime < 0.1}>
                      <ArrowRightToLine className="me-1 h-4 w-4" />{L('احذف ما بعد المؤشر', 'Cut after playhead')}
                    </Button>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                    <div>
                      <p className="text-sm font-medium">{L('معاينة القص أثناء التشغيل', 'Preview cuts while playing')}</p>
                      <p className="text-[11px] text-muted-foreground">{L('يتخطى الأجزاء المحذوفة كأن الفيديو جاهز', 'Skips removed parts as if exported')}</p>
                    </div>
                    <Switch checked={previewCuts} onCheckedChange={setPreviewCuts} />
                  </div>
                </TabsContent>

                {/* Text */}
                <TabsContent value="text" className="mt-3 space-y-3">
                  <p className="text-xs text-muted-foreground">{L('أضف نصاً يظهر فوق الفيديو طوال مدته.', 'Add text shown over the whole video.')}</p>
                  <Input value={newText} onChange={(e) => setNewText(e.target.value)} placeholder={L('أدخل النص هنا...', 'Enter text...')} />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">{L('اللون', 'Color')}</Label>
                      <div className="mt-1 flex items-center gap-2">
                        <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="h-8 w-8 cursor-pointer rounded border" />
                        <span className="font-mono text-xs">{textColor}</span>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">{L('الحجم', 'Size')}: {textSize}px</Label>
                      <Slider value={[textSize]} min={12} max={72} step={2} onValueChange={([v]) => setTextSize(v)} className="mt-2" />
                    </div>
                    <div>
                      <Label className="text-xs">{L('أفقي', 'X')}: {textX}%</Label>
                      <Slider value={[textX]} max={100} onValueChange={([v]) => setTextX(v)} className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-xs">{L('عمودي', 'Y')}: {textY}%</Label>
                      <Slider value={[textY]} max={100} onValueChange={([v]) => setTextY(v)} className="mt-1" />
                    </div>
                  </div>
                  <Button onClick={addTextOverlay} disabled={!newText.trim()} size="sm" className="w-full">
                    <Type className="me-1 h-4 w-4" />{L('إضافة النص', 'Add text')}
                  </Button>
                  {textOverlays.map((o) => (
                    <div key={o.id} className="flex items-center gap-2 rounded-lg border bg-card p-2">
                      <div className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />
                      <span className="flex-1 truncate text-sm">{o.text}</span>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeTextOverlay(o.id)}><X className="h-3 w-3" /></Button>
                    </div>
                  ))}
                </TabsContent>

                {/* Merge */}
                <TabsContent value="merge" className="mt-3 space-y-3">
                  <p className="text-xs text-muted-foreground">{L('ارفع فيديو آخر (مقدمة أو خاتمة) لدمجه قبل الفيديو أو بعده.', 'Add an intro or outro before or after the video.')}</p>
                  <div className="flex gap-2">
                    <Button variant={mergePosition === 'before' ? 'default' : 'outline'} size="sm" className="flex-1" onClick={() => setMergePosition('before')}>{L('قبل الفيديو', 'Before')}</Button>
                    <Button variant={mergePosition === 'after' ? 'default' : 'outline'} size="sm" className="flex-1" onClick={() => setMergePosition('after')}>{L('بعد الفيديو', 'After')}</Button>
                  </div>
                  {mergeFile ? (
                    <div className="flex items-center gap-2 rounded-lg bg-muted p-3">
                      <FileVideo className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{mergeFile.name}</p>
                        <p className="text-xs text-muted-foreground">{(mergeFile.size / (1024 * 1024)).toFixed(1)} MB</p>
                      </div>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMergeFile(null)}><X className="h-3 w-3" /></Button>
                    </div>
                  ) : (
                    <label className="flex h-28 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors hover:bg-muted/50">
                      <Upload className="mb-1 h-6 w-6 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">{L('رفع فيديو للدمج', 'Upload video')}</p>
                      <p className="mt-1 text-xs text-muted-foreground">MP4, WebM, MOV</p>
                      <input type="file" className="hidden" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => setMergeFile(e.target.files?.[0] || null)} />
                    </label>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          </div>

          {/* Cutting toolbar + timeline */}
          {isVideoLoaded && duration > 0 && (
            <Card>
              <CardContent className="space-y-3 p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {toolButton('split', splitHere, SplitSquareHorizontal, L('تقسيم عند المؤشر', 'Split at playhead'), { shortcut: 'S', variant: 'outline' })}
                  {target?.removed
                    ? toolButton('restore', restoreTarget, ArchiveRestore, L('استرجاع المقطع', 'Restore part'), { shortcut: 'R', variant: 'outline' })
                    : toolButton('delete', removeTarget, Trash2, L('حذف المقطع', 'Delete part'), { shortcut: 'Delete', variant: 'outline' })}
                  <Separator orientation="vertical" className="mx-1 h-6" />
                  {toolButton('in', () => setMarkIn(currentTime), ArrowLeftToLine, L('بداية التحديد', 'Mark in'), { shortcut: 'I' })}
                  {toolButton('out', () => setMarkOut(currentTime), ArrowRightToLine, L('نهاية التحديد', 'Mark out'), { shortcut: 'O' })}
                  {toolButton('cut', cutMarked, Scissors, L('احذف المحدد', 'Cut marked range'), {
                    shortcut: 'X',
                    variant: markIn !== null && markOut !== null ? 'default' : 'ghost',
                    disabled: markIn === null || markOut === null,
                  })}
                  {(markIn !== null || markOut !== null) && (
                    <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400" dir="ltr">
                      {markIn !== null ? formatTimecode(markIn) : '--'} → {markOut !== null ? formatTimecode(markOut) : '--'}
                    </span>
                  )}
                  <div className="flex-1" />
                  {toolButton('zout', () => setZoom((z) => Math.max(1, z / 1.5)), ZoomOut, L('تصغير', 'Zoom out'), { shortcut: '-', disabled: zoom <= 1 })}
                  <div className="w-28"><Slider value={[zoom]} min={1} max={40} step={0.5} onValueChange={([v]) => setZoom(v)} /></div>
                  {toolButton('zin', () => setZoom((z) => Math.min(40, z * 1.5)), ZoomIn, L('تكبير', 'Zoom in'), { shortcut: '+' })}
                </div>
                <Timeline
                  duration={duration}
                  segments={segments}
                  currentTime={currentTime}
                  selectedId={selectedId}
                  markIn={markIn}
                  markOut={markOut}
                  thumbnails={thumbnails}
                  silences={silences}
                  zoom={zoom}
                  isPlaying={isPlaying}
                  onSeek={seekTo}
                  onSelect={setSelectedId}
                  onMoveBoundary={liveMoveBoundary}
                  onBoundaryCommit={commitBoundary}
                />
                {showShortcuts && (
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-muted/50 p-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
                    {[
                      ['Space / K', L('تشغيل / إيقاف', 'Play / pause')],
                      ['← →', L('ثانية (Shift: 5 ثوانٍ)', '1s (Shift: 5s)')],
                      [', .', L('إطار واحد', 'One frame')],
                      ['S', L('تقسيم عند المؤشر', 'Split')],
                      ['Delete', L('حذف المقطع', 'Delete part')],
                      ['R', L('استرجاع المقطع', 'Restore part')],
                      ['I / O', L('بداية / نهاية التحديد', 'Mark in / out')],
                      ['X', L('حذف المحدد', 'Cut marked')],
                      ['Esc', L('إلغاء التحديد', 'Clear marks')],
                      ['+ / -', L('تكبير / تصغير الخط الزمني', 'Zoom timeline')],
                      ['Ctrl+Z', L('تراجع', 'Undo')],
                      ['Ctrl+Shift+Z', L('إعادة', 'Redo')],
                    ].map(([k, v]) => (
                      <div key={k} className="flex items-center gap-2">
                        <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]" dir="ltr">{k}</kbd>
                        <span className="text-muted-foreground">{v}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
};

export default VideoEditor;
