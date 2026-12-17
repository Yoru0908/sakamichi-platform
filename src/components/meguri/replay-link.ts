// Link v1 contains a single display spec, never entries, the deck, profile or photo URLs.
// The fragment stays in the recipient's browser. It is public to anyone who gets the link.
import { photosOf, REPLAY_GROUPS, type ReplayRamp, type SceneName, type ShareSpec } from "./miguri-replay-share.ts";
import { REPLAY_PAGES, type ReplayPage } from "./miguri-replay.ts";
import { replayTranslator, type ReplayText } from "../../i18n/miguri-replay.ts";

export type ReplaySnapshot = {
  spec: ShareSpec; tall: boolean; scene: SceneName; ramp: ReplayRamp; lang: "zh" | "ja"; year: number;
};
const groups = ["sakurazaka", "nogizaka", "hinatazaka"] as const;
const scenes = ["deep", "mid", "light", "paper"] as const;
const LIMIT = 1800;
const MAX_BYTES = 8192;
const STORY_LIMIT = 12288;

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Invalid Replay link");
}
type Reader = (v: unknown) => unknown;
const string = (v: unknown) => { check(typeof v === "string" && v.length <= 512); return v; };
const number = (v: unknown) => { check(typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e9); return v; };
const bool = (v: unknown) => { check(typeof v === "boolean"); return v; };
const color = (v: unknown) => { check(/^#[a-f0-9]{6}$/i.test(string(v))); return v; };
const array = (read: Reader, max: number, min = 0) => (v: unknown) => {
  check(Array.isArray(v) && v.length <= max && v.length >= min);
  return v.map(read);
};
const optional = (read: Reader) => (v: unknown) => v === undefined ? undefined : read(v);
// Project through the same allowlist on write and read. Future fields require explicit review.
const record = (shape: Record<string, Reader>) => (v: unknown) => {
  check(v && typeof v === "object" && !Array.isArray(v));
  return Object.fromEntries(Object.entries(shape).map(([key, read]) => [key, read((v as Record<string, unknown>)[key])]));
};
const readSpec = record({
  eyebrow: optional(string), title: optional(string), xl: optional(bool), avatar: optional(string),
  card: optional(record({
    rank: (v) => { check(Number.isInteger(v) && number(v) >= 1 && number(v) <= 5); return v; },
    details: optional(record({
      months: array((v) => { check(Number.isInteger(v) && number(v) >= 1 && number(v) <= 12); return v; }, 12),
      days: string, tickets: string, daysLabel: string, dateLabel: string, range: string,
    })),
  })),
  big: optional(record({ value: number, unit: string, pre: optional(string) })),
  sub: optional(string), rows: optional(array(record({ label: string, value: number }), 16)),
  rank: optional(bool), hideValues: optional(bool), list: optional(array(array(string, 2, 2), 4)),
  chips: optional(array(string, 10)), hand: optional(bool),
  tiles: optional(array(record({ label: string, value: number, unit: string }), 6)),
  months: optional(record({
    bars: array(record({ won: number, color }), 12, 12),
    legend: array(record({ name: string, color }), 4),
  })),
  note: optional(string),
});
function displaySpec(value: unknown) {
  const spec = readSpec(value) as ShareSpec;
  check(spec.eyebrow || spec.title);
  if (spec.hideValues && spec.rows) spec.rows.forEach(row => { row.value = 1; });
  return spec;
}

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit = MAX_BYTES) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const output = new Uint8Array(limit);
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return output.slice(0, size);
    if (size + chunk.value.length > limit) {
      await reader.cancel();
      throw new Error("Replay link too large");
    }
    output.set(chunk.value, size);
    size += chunk.value.length;
  }
}

export async function encodeSnapshot({ spec, tall, scene, ramp, lang, year }: ReplaySnapshot) {
  const group = groups.findIndex(id => REPLAY_GROUPS[id].name === ramp.name);
  check(group >= 0 && scenes.includes(scene));
  const fields = [year, lang, group, scenes.indexOf(scene), tall, displaySpec(spec)];
  return pack(fields, 1);
}

async function pack(fields: unknown[], version: 1 | 2) {
  const limit = version === 1 ? MAX_BYTES : STORY_LIMIT;
  let bytes = new TextEncoder().encode(JSON.stringify(fields, version === 2 ? compactText : undefined));
  check(bytes.length <= limit);
  let format = "u";
  if (typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined") {
    const compressed = await transform(bytes, new CompressionStream("deflate"), limit);
    if (compressed.length < bytes.length) { bytes = compressed; format = "z"; }
  }
  const data = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  check(data.length <= (version === 1 ? LIMIT : STORY_LIMIT));
  return "#" + format + version + "." + data;
}

async function unpack(hash: string, version: 1 | 2) {
  const card = version === 1;
  check(hash.length <= (card ? LIMIT : STORY_LIMIT) + 4 && hash[2] === String(version) && /^#[uz][12]\.[a-zA-Z0-9_-]+$/.test(hash));
  const bytes = Uint8Array.from(atob(hash.slice(4).replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
  const raw = hash[1] === "z" ? await transform(bytes, new DecompressionStream("deflate"), card ? MAX_BYTES : STORY_LIMIT) : bytes;
  const json = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  const fields: unknown = JSON.parse(json, card ? undefined : expandText);
  check(Array.isArray(fields) && fields.length === (card ? 6 : 4));
  const [year, lang, group] = fields;
  check(Number.isInteger(year) && year >= 2000 && year < 2200 && (lang === "ja" || lang === "zh"));
  check(Number.isInteger(group) && groups[group]);
  return fields;
}

export async function decodeSnapshot(hash: string): Promise<ReplaySnapshot> {
  const fields = await unpack(hash, 1);
  const [year, lang, group, scene, tall, spec] = fields;
  check(Number.isInteger(scene) && scenes[scene]);
  return { spec: displaySpec(spec), tall: bool(tall), lang, year, scene: scenes[scene], ramp: REPLAY_GROUPS[groups[group]] };
}

export const replayLink = (hash: string) => "https://46log.com/miguri/replay/" + hash;
export async function linkForSnapshot(snapshot: ReplaySnapshot, chapters?: StoryChapter[]) {
  const url = replayLink(chapters ? await encodeStory({ ...snapshot, chapters }) : await encodeSnapshot(snapshot));
  // Preserve the clickable URL for a very large story, even if a readable QR cannot fit.
  return { url, qr: url.length <= 1800 ? await replayQR(url).catch(() => undefined) : undefined };
}

export async function replayQR(url: string) {
  const { encode } = await import("uqr");
  return encode(url, { ecc: "M", border: 4 }).data;
}

// v2 is a playable sequence of the same public projections as v1. It never takes a
// MiguriReplay record. Fixed field order and copy references keep the shared URL compact.
export type StoryChapter = { key: ReplayPage; scene: SceneName; spec: ShareSpec };
type Story = Pick<ReplaySnapshot, "year" | "lang" | "ramp"> & { chapters: StoryChapter[] };
const fieldsV2 = [
  "eyebrow", "title", "xl", "avatar", "big", "sub", "rows", "rank", "hideValues",
  "list", "chips", "hand", "tiles", "months", "note",
] as const;
const wordsV2: ReplayText[] = [
  "introEyebrow", "introTitle", "numbersEyebrow", "numbersTitle", "eventsEyebrow",
  "onlineEyebrow", "talkRank", "realEyebrow", "signEyebrow", "firstEyebrow", "chapter_months",
  "monthly", "slotsEyebrow", "slotsNote", "crushEyebrow", "venuesEyebrow", "typeEyebrow", "outroEyebrow",
];
const words = (lang: Story["lang"], year: number) => {
  const t = replayTranslator(lang);
  return wordsV2.map(key => t(key, { year }).replaceAll("<br>", "\n"));
};

// Append-only dictionary for recurring text inside event names, units and captions.
// Substitute string values only. A doubled tilde represents a literal tilde.
const phrases = [
  "発売記念 オンラインミート＆グリート（個別トーク会）", "シングル", "全国ツアー", "リアルミーグリ", "ミーグリ",
  "櫻坂46", "乃木坂46", "日向坂46", "ライブ", "   /   ", " — ", "中签率 ", "%（应募 ", "够泡 ",
  " 碗泡面。所有人加起来约 ", " 的持有票是", "，最常去第", " 个月排第一", "今年见得最多的是", "早场派",
  "专一型", "分钟", "中签", "签名会", "应募", "说话时间", "个会场", "去得最多的会场", "第 2 名", "其他",
  "当選率 ", "口応募）", "カップ麺 ", "杯ぶん。全員あわせて約", "保有枚数の", "、いちばん多いのは第",
  "か月いちばんは", "今年いちばんは", "サイン会", "話した時間", "いちばん多かった会場", "当選", "応募",
  "ほか", "第", "月", "部", "场", "张", "日", "天", "分", "人", "約", "枚",
];
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
function compactText(_: string, value: unknown) {
  if (typeof value !== "string") return value;
  return phrases.reduce((s, term, i) => s.replaceAll(term, "~" + alphabet[i]), value.replaceAll("~", "~~"));
}
function expandText(_: string, value: unknown) {
  if (typeof value !== "string") return value;
  return value.replace(/~([a-zA-Z0-9~])/g, (_, token) => {
    if (token === "~") return "~";
    const term = phrases[alphabet.indexOf(token)];
    check(term);
    return term;
  });
}

const palette = (r: ReplayRamp) => [r.deep, r.mid, r.light, "#ffffff", r.paper];

function compactFields(view: ShareSpec, ramp: ReplayRamp) {
  const colors = palette(ramp);
  return {
    ...view,
    big: view.big && [view.big.value, view.big.unit, view.big.pre],
    rows: view.rows?.map(row => [row.label, row.value]),
    tiles: view.tiles?.map(tile => [tile.label, tile.value, tile.unit]),
    months: view.months && [
      view.months.bars.map(bar => [bar.won, colors.indexOf(bar.color)]),
      view.months.legend.map(item => [item.name, colors.indexOf(item.color)]),
    ],
  };
}

function expandFields(view: Record<string, unknown>, ramp: ReplayRamp) {
  const colors = palette(ramp);
  const tuple = (v: unknown, n: number) => { check(Array.isArray(v) && v.length === n); return v; };
  if (view.big !== undefined) {
    const [value, unit, pre] = tuple(view.big, 3);
    view.big = { value, unit, pre: pre ?? undefined };
  }
  if (view.rows !== undefined) view.rows = array(v => {
    const [label, value] = tuple(v, 2);
    return { label, value };
  }, 16)(view.rows);
  if (view.tiles !== undefined) view.tiles = array(v => {
    const [label, value, unit] = tuple(v, 3);
    return { label, value, unit };
  }, 6)(view.tiles);
  if (view.months !== undefined) {
    const [bars, legend] = tuple(view.months, 2);
    view.months = {
      bars: array(v => { const [won, c] = tuple(v, 2); return { won, color: colors[number(c)] }; }, 12, 12)(bars),
      legend: array(v => { const [name, c] = tuple(v, 2); return { name, color: colors[number(c)] }; }, 4)(legend),
    };
  }
  return displaySpec(view);
}

export function encodeStory({ year, lang, ramp, chapters }: Story) {
  const group = groups.findIndex(id => REPLAY_GROUPS[id].name === ramp.name);
  check(group >= 0 && chapters.length >= 2 && chapters.length <= 14);
  const copy = words(lang, year);
  const pages = chapters.map(({ key, scene, spec }) => {
    const view = displaySpec(spec);
    check(REPLAY_PAGES.includes(key) && scenes.includes(scene) && !view.card);
    const compact = compactFields(view, ramp);
    const values = fieldsV2.map(field => {
      const value = compact[field];
      const index = typeof value === "string" ? copy.indexOf(value) : -1;
      return index >= 0 ? index : value;
    });
    while (values.at(-1) === undefined) values.pop();
    return [REPLAY_PAGES.indexOf(key), scenes.indexOf(scene), ...values];
  });
  return pack([year, lang, group, pages], 2);
}

export async function decodeStory(hash: string): Promise<Story> {
  const [year, lang, group, pages] = await unpack(hash, 2);
  check(Array.isArray(pages) && pages.length >= 2 && pages.length <= 14);
  const copy = words(lang, year);
  let previous = -1;
  const chapters = pages.map(page => {
    check(Array.isArray(page) && page.length >= 3 && page.length <= fieldsV2.length + 2);
    const [index, scene, ...values] = page;
    check(Number.isInteger(index) && index > previous && REPLAY_PAGES[index] && Number.isInteger(scene) && scenes[scene]);
    previous = index;
    const view = Object.fromEntries(values.map((value, i) => {
      if (typeof value === "number") {
        check(Number.isInteger(value) && copy[value]);
        value = copy[value];
      }
      return [fieldsV2[i], value ?? undefined];
    }));
    return { key: REPLAY_PAGES[index], scene: scenes[scene], spec: expandFields(view, REPLAY_GROUPS[groups[group]]) };
  });
  check(chapters[0].key === "intro" && chapters.at(-1)?.key === "outro");
  check(new Set(chapters.flatMap(page => photosOf(page.spec))).size <= 48);
  return { year, lang, ramp: REPLAY_GROUPS[groups[group]], chapters };
}
