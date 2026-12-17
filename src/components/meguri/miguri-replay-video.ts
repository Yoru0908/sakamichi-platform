// ミーグリ Replay as one 9:16 MP4 (2026-12-12). Every page is drawn with the share-image template frame by frame,
// encoded on the device through WebCodecs (H.264) and muxed by mediabunny. Only imported when the user exports,
// so the deck itself never downloads the encoder.
import { AudioBufferSource, canEncodeAudio, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo } from 'mediabunny';
import { drawReplayFrame, videoTimeline, type Scene, type ShareContext, type ShareSpec } from './miguri-replay-share';

import { musicWindow, type ReplaySong } from './miguri-replay-music';
import type { ReplayPage } from './miguri-replay';

export type VideoPage = { chapter: ReplayPage; spec: ShareSpec; scene: Scene; dur: number };
type Options = { song: ReplaySong | null; signal: AbortSignal; onProgress: (done: number) => void };

const W = 1080, H = 1920, FPS = 30;

function stage(lang: string) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.lang = lang === 'zh' ? 'zh-CN' : 'ja';
  const x = canvas.getContext('2d');
  if (!x) throw new Error('canvas unavailable');
  return { canvas, x };
}

// Mask the previous frame, keeping both canvases at native resolution.
function reveal(x: CanvasRenderingContext2D, previous: HTMLCanvasElement, chapter: ReplayPage, remaining: number) {
  const t = remaining * remaining * (3 - 2 * remaining);
  x.save();
  x.beginPath();
  if (chapter === 'online' || chapter === 'real' || chapter === 'first') {
    x.rect(0, 0, W * t / 2, H);
    x.rect(W * (1 - t / 2), 0, W * t / 2, H);
    x.clip();
  } else if (chapter === 'months' || chapter === 'slots') {
    x.rect(0, 0, W, H * t);
    x.clip();
  } else if (chapter === 'events' || chapter === 'venues' || chapter === 'sign') {
    const edge = (W + 240) * t;
    x.moveTo(0, 0);
    x.lineTo(edge, 0);
    x.lineTo(edge - 240, H);
    x.lineTo(0, H);
    x.clip();
  } else if (chapter === 'numbers' || chapter === 'crush') {
    x.rect(0, 0, W, H);
    x.moveTo(W / 2 + (1 - t) * 1120, H / 2);
    x.arc(W / 2, H / 2, (1 - t) * 1120, 0, 2 * Math.PI);
    x.clip('evenodd');
  } else {
    x.globalAlpha = remaining;
  }
  x.drawImage(previous, 0, 0);
  x.restore();
}

async function soundtrack(song: ReplaySong, seconds: number, single: boolean, signal: AbortSignal) {
  const sampleRate = 48000;
  if (!(await canEncodeAudio('aac', { sampleRate, numberOfChannels: 2 }))) return null;
  const timeout = new AbortController();
  const cancel = () => timeout.abort();
  const timer = window.setTimeout(cancel, 12000);
  signal.addEventListener('abort', cancel);
  try {
    signal.throwIfAborted();
    const response = await fetch('/audio/replay-v1/' + song.file + '.m4a', { signal: timeout.signal });
    if (!response.ok) return null;
    const ctx = new OfflineAudioContext(2, 1, sampleRate);
    const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
    const start = single ? song.clipStart : 0;
    if (decoded.duration + 0.05 < start + seconds) return null;
    // AAC-LC encoders pad the tail to packet boundaries. Reserve two packets within the fade
    // so the final video frame determines the duration, including for six-second clips.
    const buffer = ctx.createBuffer(2, Math.round(seconds * sampleRate) - 2 * 1024, sampleRate);
    for (let c = 0; c < 2; c++) {
      buffer.copyToChannel(musicWindow(decoded.getChannelData(c), sampleRate, buffer.duration, start), c);
    }
    return buffer;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export async function exportReplayVideo(pages: VideoPage[], base: Omit<ShareContext, 'scene'>, { signal, onProgress, song }: Options): Promise<{ blob: Blob; withMusic: boolean }> {
  if (!(await canEncodeVideo('avc', { width: W, height: H }))) throw new Error('H.264 encoding unsupported');
  if (document.fonts?.ready) await document.fonts.ready;
  const main = stage(base.lang);
  // The previous page's last frame, drawn once and masked during the transition.
  const prev = stage(base.lang);
  const draw = (x: CanvasRenderingContext2D, page: VideoPage, k: number) => drawReplayFrame(x, page.spec, true, { ...base, scene: page.scene }, k);

  const durs = pages.map((p) => p.dur);
  const frames = Math.round(durs.reduce((sum, d) => sum + d, 0) * FPS);
  const music = song && await soundtrack(song, frames / FPS, pages.length === 1, signal).catch(() => null);
  signal.throwIfAborted();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new CanvasSource(main.canvas, { codec: 'avc', quality: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: FPS });
  const audio = music && new AudioBufferSource({ codec: 'aac', quality: QUALITY_HIGH });
  if (audio) output.addAudioTrack(audio);
  let cached = -1;
  try {
    await output.start();
    if (audio && music) {
      try {
        await audio.add(music);
        audio.close();
      } catch {
        // The device passed the capability probe but could not encode audio.
        await output.cancel().catch(() => undefined);
        signal.throwIfAborted();
        return exportReplayVideo(pages, base, { signal, onProgress, song: null });
      }
    }
    for (let f = 0; f < frames; f++) {
      if (signal.aborted) throw new DOMException('export cancelled', 'AbortError');
      const { index, k, prev: over } = videoTimeline(durs, f / FPS, 0.55);
      draw(main.x, pages[index], k);
      if (over > 0) {
        if (cached !== index - 1) { draw(prev.x, pages[index - 1], 1); cached = index - 1; }
        reveal(main.x, prev.canvas, pages[index].chapter, over);
      }
      // Resolves once the encoder queue has room again, so a slow phone isn't flooded with frames.
      await source.add(f / FPS, 1 / FPS);
      if (f % 10 === 0) onProgress(f / frames);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
  const buffer = output.target.buffer;
  if (!buffer) throw new Error('empty video');
  onProgress(1);
  return { blob: new Blob([buffer], { type: 'video/mp4' }), withMusic: Boolean(music) };
}
