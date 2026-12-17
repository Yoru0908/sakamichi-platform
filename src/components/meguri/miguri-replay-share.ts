// ミーグリ Replay share images: one canvas template for every page (1080×1350 for posts, 1080×1920 for stories).
// A page hands over a spec; blocks are stacked and centred. Official photos come in already loaded (same-origin proxy),
// so the canvas is never tainted; a photo that failed is drawn as the member's initial.
import type { ReplayPage } from './miguri-replay.ts';
import { brand, type MiguriGroupId } from './replay-source.ts';

/** Each group: a soft ramp (low saturation, user request 2026-12-06) plus an ink for text. Only `deep` carries white text. */
export const REPLAY_GROUPS: Record<MiguriGroupId, { name: string; deep: string; mid: string; light: string; paper: string; ink: string; pop: string; petal: string }> = {
  sakurazaka: { name: '櫻坂46', deep: '#8e5b72', mid: '#eaa5be', light: '#f7d6e1', paper: '#fdf4f7', ink: '#3d2431', pop: '#ffffff', petal: '100% 0 100% 0' },
  nogizaka: { name: '乃木坂46', deep: '#76679a', mid: '#c3b2e0', light: '#e6ddf3', paper: '#f9f6fc', ink: '#2f2640', pop: '#ffffff', petal: '2px' },
  hinatazaka: { name: '日向坂46', deep: '#4f7596', mid: '#a6cfea', light: '#d9edf8', paper: '#f4f9fd', ink: '#1f3447', pop: '#ffe08a', petal: '50%' },
};
export type ReplayRamp = (typeof REPLAY_GROUPS)[MiguriGroupId];
export type SceneName = 'deep' | 'mid' | 'light' | 'paper';
export type Scene = { bg: string; fg: string; acc: string; soft: string; a: string; b: string; tbg: string; stc: string };

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
/** A scene = one step of the ramp as the ground; the two background blobs are mixed close to it so text keeps its contrast. */
export function sceneOf(name: SceneName, g: ReplayRamp): Scene {
  if (name === 'deep') return { bg: g.deep, fg: '#ffffff', acc: g.light, soft: 'rgba(255,255,255,.16)', a: mix(g.deep, g.mid, 0.3), b: mix(g.deep, g.light, 0.14), tbg: g.paper, stc: g.deep };
  if (name === 'mid') return { bg: g.mid, fg: g.ink, acc: g.deep, soft: 'rgba(255,255,255,.38)', a: mix(g.mid, g.light, 0.45), b: mix(g.mid, g.deep, 0.12), tbg: '#ffffff', stc: g.deep };
  if (name === 'light') return { bg: g.light, fg: g.ink, acc: g.deep, soft: 'rgba(255,255,255,.55)', a: mix(g.light, g.paper, 0.6), b: mix(g.light, g.mid, 0.3), tbg: '#ffffff', stc: g.deep };
  return { bg: g.paper, fg: g.ink, acc: g.deep, soft: mix(g.paper, g.light, 0.55), a: mix(g.paper, g.light, 0.6), b: mix(g.paper, g.mid, 0.18), tbg: mix(g.paper, g.light, 0.6), stc: g.deep };
}

export const replayFont = (lang: string) =>
  lang === 'zh'
    ? '"PingFang SC","Hiragino Sans GB","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif'
    : '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif';
const HAND = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
const NUM = '"Avenir Next","Helvetica Neue",Arial,sans-serif';

export type ShareSpec = {
  eyebrow?: string;
  title?: string;
  xl?: boolean;
  /** Member whose round photo heads the image. */
  avatar?: string;
  card?: {
    rank: number;
    details?: { months: number[]; days: string; tickets: string; daysLabel: string; dateLabel: string; range: string };
  };
  big?: { value: number; unit: string; pre?: string };
  sub?: string;
  rows?: Array<{ label: string; value: number }>;
  rank?: boolean;
  /** 枚数を隠す: omit both bar lengths and values. */
  hideValues?: boolean;
  list?: Array<[string, string]>;
  chips?: string[];
  hand?: boolean;
  tiles?: Array<{ label: string; value: number; unit: string }>;
  months?: { bars: Array<{ won: number; color: string }>; legend: Array<{ name: string; color: string }> };
  note?: string;
};
export type LinkForSnapshot = (page: {
  spec: ShareSpec; tall: boolean; scene: SceneName; ramp: ReplayRamp; lang: "zh" | "ja"; year: number;
}, chapters?: { key: ReplayPage; scene: SceneName; spec: ShareSpec }[]) => Promise<{ url: string; qr?: boolean[][] }>;
export type ShareContext = { playback?: boolean; qr?: boolean[][]; scene: Scene; ramp: ReplayRamp; lang: string; year: number; hashtag: string; photos: Map<string, HTMLImageElement | null>; locale: string };

/** Loads each photo once through the given URL mapper; gives up after `ms` so one slow photo can't hold the image. */
export function loadPhoto(url: string, ms = 5000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), ms);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

/** Members whose photos a spec draws (avatar, ranked rows, chips). */
export const photosOf = (spec: ShareSpec) => [...new Set([spec.avatar, ...(spec.rows && spec.rank !== false ? spec.rows.map((r) => r.label) : []), ...(spec.chips ?? [])].filter((n): n is string => Boolean(n)))];

// Entrance animation for the video export. k (0..1) = how far a page has run; every block is fully in by k = 0.75,
// so k = 1 is exactly the still share image.
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => 1 - (1 - clamp01(v)) ** 3;
export const stagger = (k: number, i: number) => ease((k - Math.min(i * 0.06, 0.4)) / 0.35);

/** Where a video moment `t` (s) falls: page index, its progress k (still for the last 20%), and the opacity of the
 *  previous page still crossfading on top. */
export function videoTimeline(durs: number[], t: number, fade = 0.4) {
  let start = 0;
  for (let i = 0; i < durs.length; i++) {
    const local = Math.max(0, t - start);
    if (local < durs[i] || i === durs.length - 1) {
      return { index: i, k: Math.min(1, local / (durs[i] * 0.8)), prev: i > 0 ? clamp01(1 - local / fade) : 0 };
    }
    start += durs[i];
  }
  return { index: 0, k: 1, prev: 0 };
}

export async function renderReplayShare(spec: ShareSpec, tall: boolean, c: ShareContext): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = tall ? 1920 : 1350;
  canvas.lang = c.lang === 'zh' ? 'zh-CN' : 'ja';
  const x = canvas.getContext('2d');
  if (!x) throw new Error('canvas unavailable');
  drawReplayFrame(x, spec, tall, c);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png'));
}

/** Draws one page onto a 1080-wide context (1350 or 1920 tall); k < 1 = a frame of its entrance animation. */
export function drawReplayFrame(x: CanvasRenderingContext2D, spec: ShareSpec, tall: boolean, c: ShareContext, k = 1) {
  const { scene: s, ramp } = c;
  const BODY = replayFont(c.lang);
  const fmt = (n: number) => n.toLocaleString(c.locale);
  const W = 1080, H = tall ? 1920 : 1350, PAD = 88, IN = W - PAD * 2;
  if ('lang' in x) (x as CanvasRenderingContext2D & { lang: string }).lang = c.lang === 'zh' ? 'zh-CN' : 'ja';
  let fade = 1;
  const font = (w: number, px: number, f = BODY) => { x.font = `${w} ${px}px ${f}`; };
  const T = (t: string, X: number, Y: number, o: { w?: number; px?: number; f?: string; c?: string; al?: number; a?: CanvasTextAlign; max?: number } = {}) => {
    font(o.w ?? 700, o.px ?? 36, o.f);
    x.fillStyle = o.c ?? s.fg;
    x.globalAlpha = (o.al ?? 1) * fade;
    x.textAlign = o.a ?? 'left';
    x.fillText(t, X, Y, o.max);
    x.globalAlpha = fade;
  };
  const R = (X: number, Y: number, w: number, h: number, r: number, fill: string) => { x.beginPath(); x.roundRect(X, Y, w, h, r); x.fillStyle = fill; x.fill(); };
  const face = (name: string, cx: number, cy: number, r: number) => {
    x.save();
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fillStyle = s.soft;
    x.fill();
    x.clip();
    const img = c.photos.get(name);
    if (img) {
      const scale = (r * 2) / img.width, h = img.height * scale;
      x.drawImage(img, cx - r, cy - r - (h - r * 2) * 0.14, r * 2, h);
    } else {
      T(name.slice(0, 1), cx, cy + r * 0.36, { px: r, w: 900, a: 'center', al: 0.7 });
    }
    x.restore();
  };
  const wrap = (t: string, px: number, w: number, maxW: number) => {
    font(w, px);
    const out: string[] = [];
    for (const part of t.split('\n')) {
      let line = '';
      for (const ch of part) {
        if (line && x.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch;
      }
      out.push(line);
    }
    return out;
  };
  // A block draws at its y; p (0..1) is its own entrance progress, used to count numbers up and grow bars.
  const blocks: Array<{ h: number; d: (y: number, p: number) => void }> = [];
  const block = (h: number, d: (y: number, p: number) => void) => blocks.push({ h, d });
  const para = (t: string, px: number, w: number, al: number) => {
    const lines = wrap(t, px, w, IN), lh = px * 1.45;
    block(lines.length * lh, (y) => lines.forEach((l, i) => T(l, PAD, y + px + i * lh, { px, w, al })));
  };

  x.fillStyle = s.bg;
  x.fillRect(0, 0, W, H);
  // Reserve quiet space for the link on stills only. The video keeps its existing footer.
  const qr = c.qr;
  // Three pixels per module leave two after social apps resize 1080px to 720px.
  const cell = qr ? Math.max(3, Math.floor(240 / qr.length)) : 0;
  const size = qr ? qr.length * cell : 0;
  const bottom = H - (qr ? Math.max(230, size + 76) : 170);
  const drift = (1 - ease(k)) * 60;
  x.fillStyle = s.a; x.beginPath(); x.arc(W * 0.95 + drift, H * 0.1, W * 0.42, 0, 7); x.fill();
  x.fillStyle = s.b; x.beginPath(); x.arc(W * 0.02 - drift, H * 0.96, W * 0.38, 0, 7); x.fill();
  if (!c.playback) {
    T(brand.name + ' Replay', PAD, 112, { w: 800, px: 32, f: NUM });
    T(String(c.year), W - PAD, 112, { w: 800, px: 32, f: NUM, a: 'right' });
  }

  // A single-member print has its own composition. The private variant receives no dates or counts.
  if (spec.card && spec.avatar) {
    const name = spec.avatar, { rank, details } = spec.card;
    // Scale the whole card if a dense code leaves too little space for the rank above the name.
    const height = Math.max(bottom - 190, details ? 826 : 560);
    block(height, y => {
      const strip = details ? 266 : 0;
      const edge = y + height - strip;
      const pw = tall ? 618 : 530, ph = height - strip - 15, left = W - PAD - pw;
      x.save();
      x.beginPath();
      x.roundRect(left, y, pw, ph, [pw / 2, pw / 2, 42, 42]);
      x.fillStyle = ramp.paper;
      x.fill();
      x.clip();
      const img = c.photos.get(name);
      if (img) {
        const scale = Math.max(pw / img.width, ph / img.height);
        const w = img.width * scale, h = img.height * scale;
        x.drawImage(img, left + (pw - w) / 2, y + (ph - h) * 0.12, w, h);
      } else {
        T(name.slice(0, 1), left + pw / 2, y + ph * 0.55, { px: 225, w: 900, a: 'center', c: ramp.deep });
      }
      x.restore();
      T('ONLINE', PAD, y + 54, { px: 46, f: NUM, w: 900 });
      T('No.', PAD, y + 180, { px: 58, f: NUM, w: 800, c: ramp.deep });
      T(String(rank).padStart(2, '0'), PAD - 10, y + (qr ? Math.min(395, ph - 208) : 395), { px: qr ? Math.max(100, Math.min(270, ph - 400)) : 270, w: 900, max: left - PAD - 16, f: NUM });
      const labelWidth = Math.min(IN, 82 + name.length * 100);
      R(PAD, edge - 190, labelWidth, 156, 28, ramp.deep);
      T(name, PAD + 34, edge - 78, { px: 98, w: 900, c: '#fff', max: labelWidth - 68 });
      if (!details) return;
      const base = edge + 25;
      R(PAD, base, IN, 241, 32, ramp.paper);
      T(details.daysLabel, PAD + 32, base + 54, { px: 30, c: ramp.deep });
      T(details.days, PAD + 32, base + 123, { px: 60, w: 900, max: 184 });
      T(details.tickets, PAD + 234, base + 123, { px: 46, max: 180 });
      T(details.dateLabel, W - PAD - 32, base + 54, { px: 30, c: ramp.deep, a: 'right' });
      T(details.range, W - PAD - 32, base + 120, { px: 52, w: 800, f: NUM, a: 'right', max: 408 });
      for (let i = 0; i < 12; i++) {
        const active = details.months.includes(i + 1), start = PAD + 32 + i * 71;
        R(start, base + 157, 59, 54, 14, active ? ramp.deep : ramp.light);
        T(String(i + 1), start + 30, base + 195, { px: 30, f: NUM, a: 'center', c: active ? '#fff' : ramp.ink });
      }
    });
  } else if (spec.avatar) {
    const name = spec.avatar, radius = tall ? (spec.hideValues ? 225 : 180) : 100;
    block(radius * 2, y => face(name, PAD + radius, y + radius, radius));
  }
  if (!spec.card && spec.eyebrow) para(spec.eyebrow, 38, 700, 0.85);
  if (!spec.card && spec.title) {
    const px = spec.xl ? 132 : 88, lh = px * 1.14, lines = wrap(spec.title, px, 900, IN);
    block(lines.length * lh, (y) => lines.forEach((l, i) => T(l, PAD, y + px * 0.95 + i * lh, { px, w: 900 })));
  }
  if (spec.big) {
    const { value, unit, pre = '' } = spec.big;
    block(236, (y, p) => {
      let X = PAD;
      const base = y + 210, shown = fmt(Math.round(value * p));
      if (pre) { T(pre, X, base, { px: 72, w: 900 }); font(900, 72); X += x.measureText(pre).width + 10; }
      font(900, 72);
      const limit = W - PAD - X - x.measureText(unit).width - 16;
      T(shown, X, base, { px: 240, w: 800, f: NUM, max: limit });
      font(800, 240, NUM);
      X += Math.min(limit, x.measureText(shown).width) + 16;
      T(unit, X, base, { px: 72, w: 900 });
    });
  }
  if (spec.sub) para(spec.sub, 34, 500, 0.88);
  if (spec.rows) {
    const rows = spec.rows, rank = spec.rank !== false;
    const values = rows.map((r) => r.value), mx = Math.max(1, ...values), lead = values.indexOf(Math.max(...values));
    const nx = PAD + (rank ? 56 : 0), photo = rank, lx = nx + (photo ? 58 : 0), bx = PAD + (rank ? 380 : 240);
    const bw = W - PAD - (spec.hideValues ? 0 : 150) - bx;
    if (spec.hideValues && rank) {
      const h = tall ? 126 : 92;
      rows.forEach((r, i) => block(h, y => {
        R(PAD, y, IN, h, h / 2, s.soft);
        T(String(i + 1), PAD + 52, y + h / 2 + 16, { px: 44, w: 900, f: NUM, a: 'center' });
        face(r.label, PAD + 150, y + h / 2, h * 0.4);
        T(r.label, PAD + 235, y + h / 2 + 18, { px: 52, max: IN - 270 });
      }));
    } else rows.forEach((r, i) => block(64, (y, p) => {
      if (rank) { T(String(i + 1), PAD, y + 46, { px: 38, w: 800, f: NUM }); face(r.label, nx + 24, y + 33, 24); }
      T(r.label, lx, y + 46, { px: 36, max: bx - lx - 16 });
      if (spec.hideValues) return;
      R(bx, y + 18, bw, 32, 16, s.soft);
      x.globalAlpha = (i === lead ? 1 : 0.5) * fade;
      R(bx, y + 18, Math.max(32, (bw * r.value * p) / mx), 32, 16, i === lead ? s.acc : s.fg);
      x.globalAlpha = fade;
      T(r.value === 0 ? '<1' : fmt(Math.round(r.value * p)), W - PAD, y + 48, { px: 40, w: 800, f: NUM, a: 'right' });
    }));
  }
  (spec.list ?? []).forEach(([l, v]) => block(132, (y) => {
    R(PAD, y, IN, 132, 28, s.soft);
    T(l, PAD + 36, y + 50, { px: 30, al: 0.75 });
    T(v, PAD + 36, y + 104, { px: 44, w: 900, max: IN - 72 });
  }));
  if (spec.chips) {
    const cw = (IN - 20) / 2, chips = spec.chips;
    for (let i = 0; i < chips.length; i += 2) {
      const pair = chips.slice(i, i + 2);
      block(96, (y) => pair.forEach((n, k) => {
        const X = PAD + k * (cw + 20);
        R(X, y, cw, 96, 48, spec.hand ? '#ffffff' : s.fg);
        face(n, X + 48, y + 48, 36);
        T(n, X + 100, y + 63, { px: 42, w: spec.hand ? 500 : 900, f: spec.hand ? HAND : BODY, c: spec.hand ? ramp.ink : s.bg, max: cw - 130 });
      }));
    }
  }
  if (spec.tiles) {
    const tw = (IN - 24) / 2, tiles = spec.tiles;
    for (let i = 0; i < tiles.length; i += 2) {
      const pair = tiles.slice(i, i + 2);
      block(200, (y, p) => pair.forEach(({ label, value, unit }, k) => {
        const X = PAD + k * (tw + 24), val = fmt(Math.round(value * p));
        R(X, y, tw, 200, 36, s.soft);
        T(label, X + 36, y + 62, { px: 32, al: 0.85 });
        T(val, X + 36, y + 160, { px: 100, w: 800, f: NUM, max: tw - 150 });
        font(800, 100, NUM);
        T(unit, X + 36 + Math.min(x.measureText(val).width, tw - 150) + 10, y + 160, { px: 40, w: 900 });
      }));
    }
  }
  if (spec.months) {
    const { bars, legend } = spec.months;
    block(470, (y, p) => {
      const gw = 14, bw = (IN - gw * 11) / 12, mx = Math.max(1, ...bars.map((b) => b.won)), base = y + 360;
      x.strokeStyle = s.fg;
      x.lineWidth = 4;
      bars.forEach((b, i) => {
        const h = Math.max(8, (b.won / mx) * 340 * p), X = PAD + i * (bw + gw);
        R(X, base - h, bw, h, 12, b.color);
        x.stroke();
        T(String(i + 1), X + bw / 2, base + 44, { px: 28, w: 800, f: NUM, a: 'center', al: 0.8 });
      });
      let X = PAD;
      legend.forEach(({ name, color }) => {
        R(X, y + 432, 30, 30, 8, color);
        x.stroke();
        T(name, X + 42, y + 458, { px: 30, max: IN / legend.length - 62 });
        font(700, 30);
        X += IN / legend.length;
      });
    });
  }
  if (spec.note) para(spec.note, 34, 500, 0.85);

  const top = c.playback ? 255 : 190, gap = 26;
  const used = blocks.reduce((sum, b) => sum + b.h, 0) + gap * (blocks.length - 1);
  // Long titles, many signatures and TOP5 can exceed the shorter 4:5 canvas.
  // Fit the full composition inside the reserved footer and keep both watermarks fixed.
  const scale = Math.min(1, (bottom - top) / used);
  x.save();
  x.translate((qr ? W / 2 : PAD) * (1 - scale), top * (1 - scale));
  x.scale(scale, scale);
  let y = top + Math.max(0, (bottom - top - used) * (tall ? 0.5 : 0.35));
  blocks.forEach((b, i) => {
    fade = stagger(k, i);
    x.globalAlpha = fade;
    b.d(y + (1 - fade) * 48, fade);
    y += b.h + gap;
  });
  fade = 1;
  x.restore();
  x.globalAlpha = 0.3;
  x.fillStyle = s.fg;
  if (qr) {
    // Align dense codes to the resize grid so module edges stay sharp.
    const grid = cell === 3 ? 3 : 1;
    const left = Math.round((W - PAD - size) / grid) * grid;
    const by = Math.round((H + bottom - size) / (2 * grid)) * grid;
    x.fillRect(PAD, bottom + 24, left - PAD - 36, 2);
    x.globalAlpha = 1;
    T(c.hashtag, PAD, by + size / 2 - 10, { px: 40, w: 800, max: left - PAD - 42 });
    T(brand.url + '/replay', PAD, by + size / 2 + 46, { px: 33, w: 700, f: NUM, al: .84, max: left - PAD - 42 });
    x.fillStyle = '#fff';
    x.fillRect(left, by, size, size);
    x.fillStyle = '#16131b';
    qr.forEach((row, j) => row.forEach((on, i) => {
      if (on) x.fillRect(left + i * cell, by + j * cell, cell, cell);
    }));
    return;
  }
  x.fillRect(PAD, H - 128, IN, 2);
  x.globalAlpha = 1;
  T(c.playback ? brand.url + '/replay' : brand.url, PAD, H - 72, { px: 32, w: 800, f: NUM });
  T(c.hashtag, W - PAD, H - 72, { px: 30, w: 700, a: 'right', al: 0.85 });
}
