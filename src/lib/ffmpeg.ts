import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';

let ffmpegInstance: FFmpeg | null = null;
// The progress / log listeners of the operation currently running (the instance is shared).
let progressListener: ((pct: number) => void) | null = null;
let logListener: ((line: string) => void) | null = null;

export type ProgressCallback = (progress: number, message: string) => void;

/**
 * Load and return the singleton FFmpeg instance.
 * Uses CDN-hosted core for Vite compatibility.
 */
export async function getFFmpeg(onProgress?: ProgressCallback): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) return ffmpegInstance;
  onProgress?.(0, 'Loading FFmpeg...');

  const ffmpeg = new FFmpeg();

  ffmpeg.on('log', ({ message }) => {
    logListener?.(message);
  });

  ffmpeg.on('progress', ({ progress }) => {
    progressListener?.(Math.round(Math.max(0, Math.min(1, progress)) * 100));
  });

  // Use ESM builds for Vite - use single-threaded core for broader compatibility
  const baseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';

  await ffmpeg.load({
    coreURL: `${baseURL}/ffmpeg-core.js`,
    wasmURL: `${baseURL}/ffmpeg-core.wasm`,
  });

  ffmpegInstance = ffmpeg;
  return ffmpeg;
}

export interface TrimOptions {
  startTime: number; // seconds
  endTime: number;   // seconds
}

export interface TextOverlayOptions {
  text: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  color: string; // hex color
  fontSize: number;
}

export interface KeepRange {
  start: number; // seconds
  end: number;   // seconds
}

export interface ProcessVideoOptions {
  inputFile: File;
  trim?: TrimOptions;
  /** Parts of the source to keep, in order (the cut list). Overrides `trim`. */
  keep?: KeepRange[];
  /** Re-encode cut points for frame accuracy (slower). Default: fast cuts at keyframes. */
  accurate?: boolean;
  textOverlays?: TextOverlayOptions[];
  mergeFile?: File;
  mergePosition?: 'before' | 'after';
  onProgress?: ProgressCallback;
}

/**
 * Convert hex color to FFmpeg-friendly format (remove # prefix)
 */
function hexToFFmpegColor(hex: string): string {
  return hex.replace('#', '0x');
}

/**
 * Process video with FFmpeg WASM: trim, add text, and/or merge.
 * Returns a Blob of the processed video.
 */
export async function processVideo(options: ProcessVideoOptions): Promise<Blob> {
  const { inputFile, trim, textOverlays, mergeFile, mergePosition = 'after', onProgress, accurate = false } = options;
  const keep: KeepRange[] | undefined = options.keep?.length
    ? options.keep
    : trim && (trim.startTime > 0 || trim.endTime < Infinity)
      ? [{ start: trim.startTime, end: trim.endTime }]
      : undefined;

  onProgress?.(0, 'Loading FFmpeg...');
  const ffmpeg = await getFFmpeg(onProgress);

  const inputName = 'input.mp4';
  const outputName = 'output.mp4';
  let currentInput = inputName;
  let stepCount = 0;

  // Write main input file
  onProgress?.(5, 'Loading video file...');
  await ffmpeg.writeFile(inputName, await fetchFile(inputFile));

  // Step 1: Cut — extract every kept range and join them
  if (keep && keep.length) {
    const parts: string[] = [];
    for (let i = 0; i < keep.length; i++) {
      const { start, end } = keep[i];
      const len = Math.max(0.05, end - start);
      const part = `part${i}.ts`;
      const base = 10 + Math.round((i / keep.length) * (accurate ? 55 : 25));
      const span = Math.max(1, Math.round((accurate ? 55 : 25) / keep.length));
      onProgress?.(base, `Cutting part ${i + 1} of ${keep.length}...`);
      progressListener = (pct) => onProgress?.(base + Math.round((pct / 100) * span), `Cutting part ${i + 1} of ${keep.length}...`);
      const codec = accurate
        ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k']
        : ['-c', 'copy', '-avoid_negative_ts', 'make_zero', '-bsf:v', 'h264_mp4toannexb'];
      await ffmpeg.exec(['-ss', start.toFixed(3), '-i', currentInput, '-t', len.toFixed(3), ...codec, '-f', 'mpegts', part]);
      parts.push(part);
    }
    progressListener = null;
    const cutOutput = 'cut.mp4';
    onProgress?.(accurate ? 66 : 36, 'Joining parts...');
    await ffmpeg.exec(['-i', `concat:${parts.join('|')}`, '-c', 'copy', '-bsf:a', 'aac_adtstoasc', '-movflags', '+faststart', cutOutput]);
    for (const part of parts) {
      try { await ffmpeg.deleteFile(part); } catch { /* ignore */ }
    }
    if (currentInput !== inputName) await ffmpeg.deleteFile(currentInput);
    currentInput = cutOutput;
    stepCount++;
  }

  // Step 2: Text overlays
  if (textOverlays && textOverlays.length > 0) {
    const textOutput = 'texted.mp4';
    onProgress?.(40, 'Adding text overlays...');

    // Build filter chain for drawtext
    const filters = textOverlays.map((overlay) => {
      const color = hexToFFmpegColor(overlay.color);
      // Use percentage-based positioning
      const xPos = `(w*${overlay.x / 100})-(tw/2)`;
      const yPos = `(h*${overlay.y / 100})-(th/2)`;
      return `drawtext=text='${overlay.text.replace(/'/g, "\\'")}':fontsize=${overlay.fontSize}:fontcolor=${color}:x=${xPos}:y=${yPos}:shadowcolor=black:shadowx=2:shadowy=2`;
    }).join(',');

    await ffmpeg.exec([
      '-i', currentInput,
      '-vf', filters,
      '-c:a', 'copy',
      '-preset', 'ultrafast',
      '-tune', 'fastdecode',
      '-movflags', '+faststart',
      textOutput,
    ]);

    if (currentInput !== inputName) await ffmpeg.deleteFile(currentInput);
    currentInput = textOutput;
    stepCount++;
  }

  // Step 3: Merge
  if (mergeFile) {
    const mergeName = 'merge_input.mp4';
    const mergeOutput = 'merged.mp4';
    onProgress?.(60, 'Merging videos...');

    await ffmpeg.writeFile(mergeName, await fetchFile(mergeFile));

    // Re-encode both to ensure compatible formats before concat
    const reencA = 'reencode_a.ts';
    const reencB = 'reencode_b.ts';

    const first = mergePosition === 'before' ? mergeName : currentInput;
    const second = mergePosition === 'before' ? currentInput : mergeName;

    await ffmpeg.exec(['-i', first, '-c', 'copy', '-bsf:v', 'h264_mp4toannexb', '-f', 'mpegts', reencA]);
    await ffmpeg.exec(['-i', second, '-c', 'copy', '-bsf:v', 'h264_mp4toannexb', '-f', 'mpegts', reencB]);

    await ffmpeg.exec([
      '-i', `concat:${reencA}|${reencB}`,
      '-c', 'copy',
      '-bsf:a', 'aac_adtstoasc',
      mergeOutput,
    ]);

    // Cleanup intermediates
    await ffmpeg.deleteFile(reencA);
    await ffmpeg.deleteFile(reencB);
    await ffmpeg.deleteFile(mergeName);
    if (currentInput !== inputName) await ffmpeg.deleteFile(currentInput);
    currentInput = mergeOutput;
    stepCount++;
  }

  // If no operations were performed, just copy
  if (stepCount === 0) {
    currentInput = inputName;
  }

  onProgress?.(90, 'Reading output...');
  const data = await ffmpeg.readFile(currentInput);

  // Clean up
  try {
    await ffmpeg.deleteFile(inputName);
    if (currentInput !== inputName) await ffmpeg.deleteFile(currentInput);
  } catch { /* ignore cleanup errors */ }

  onProgress?.(100, 'Done!');

  const uint8 = data instanceof Uint8Array ? data : new TextEncoder().encode(data as string);
  const buffer = new ArrayBuffer(uint8.byteLength);
  new Uint8Array(buffer).set(uint8);
  return new Blob([buffer], { type: 'video/mp4' });
}

export interface SilenceOptions {
  /** Anything quieter than this counts as silence (dB). */
  noiseDb?: number;
  /** Minimum silence length (seconds). */
  minSilence?: number;
  onProgress?: ProgressCallback;
}

/**
 * Runs ffmpeg's silencedetect on the audio track and returns its log lines
 * (parse them with parseSilenceLog from videoSegments).
 */
export async function detectSilenceLog(inputFile: File, options: SilenceOptions = {}): Promise<string[]> {
  const { noiseDb = -35, minSilence = 1.2, onProgress } = options;
  const ffmpeg = await getFFmpeg(onProgress);
  const name = 'silence_input.mp4';
  onProgress?.(10, 'Reading audio...');
  await ffmpeg.writeFile(name, await fetchFile(inputFile));
  const lines: string[] = [];
  logListener = (line) => { if (line.includes('silence_')) lines.push(line); };
  progressListener = (pct) => onProgress?.(15 + Math.round(pct * 0.8), 'Listening for silence...');
  try {
    await ffmpeg.exec(['-i', name, '-vn', '-af', `silencedetect=noise=${noiseDb}dB:d=${minSilence}`, '-f', 'null', '-']);
  } finally {
    logListener = null;
    progressListener = null;
    try { await ffmpeg.deleteFile(name); } catch { /* ignore */ }
  }
  onProgress?.(100, 'Done');
  return lines;
}
