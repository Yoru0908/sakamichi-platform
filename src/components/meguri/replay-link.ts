// Link v1 contains a single display spec, never entries, the deck, profile or photo URLs.
// The fragment stays in the recipient's browser. It is public to anyone who gets the link.
import { REPLAY_GROUPS, type ReplayRamp, type SceneName, type ShareSpec } from "./miguri-replay-share.ts";

export type ReplaySnapshot = {
  spec: ShareSpec; tall: boolean; scene: SceneName; ramp: ReplayRamp; lang: "zh" | "ja"; year: number;
};
const groups = ["sakurazaka", "nogizaka", "hinatazaka"] as const;
const scenes = ["deep", "mid", "light", "paper"] as const;
const LIMIT = 1800;
const MAX_BYTES = 8192;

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

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const output = new Uint8Array(MAX_BYTES);
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return output.slice(0, size);
    if (size + chunk.value.length > MAX_BYTES) {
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
  let bytes = new TextEncoder().encode(JSON.stringify(fields));
  check(bytes.length <= MAX_BYTES);
  let version = "u1";
  if (typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined") {
    const compressed = await transform(bytes, new CompressionStream("deflate"));
    if (compressed.length < bytes.length) { bytes = compressed; version = "z1"; }
  }
  const data = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  check(data.length <= LIMIT);
  return "#" + version + "." + data;
}

export async function decodeSnapshot(hash: string): Promise<ReplaySnapshot> {
  check(hash.length <= LIMIT + 4 && /^#[uz]1\.[a-zA-Z0-9_-]+$/.test(hash));
  const bytes = Uint8Array.from(atob(hash.slice(4).replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
  const raw = hash[1] === "z" ? await transform(bytes, new DecompressionStream("deflate")) : bytes;
  const fields: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  check(Array.isArray(fields) && fields.length === 6);
  const [year, lang, group, scene, tall, spec] = fields;
  check(Number.isInteger(year) && year >= 2000 && year < 2200 && (lang === "ja" || lang === "zh"));
  check(Number.isInteger(group) && groups[group] && Number.isInteger(scene) && scenes[scene]);
  return { spec: displaySpec(spec), tall: bool(tall), lang, year, scene: scenes[scene], ramp: REPLAY_GROUPS[groups[group]] };
}

export const replayLink = (hash: string) => "https://46log.com/miguri/replay/" + hash;
export async function linkForSnapshot(snapshot: ReplaySnapshot) {
  const url = replayLink(await encodeSnapshot(snapshot));
  return { url, qr: await replayQR(url) };
}

export async function replayQR(url: string) {
  const { encode } = await import("uqr");
  return encode(url, { ecc: "M", border: 4 }).data;
}
