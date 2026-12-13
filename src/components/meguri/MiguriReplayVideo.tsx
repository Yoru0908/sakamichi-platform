import { useEffect, useRef, useState } from "react";
import { Download, Film, Share2, X } from "lucide-react";
import type { ReplayTranslate } from "@/i18n/miguri-replay";
import { shareOrDownloadImage } from "../seichi/route-share";
import { loadPhoto, photosOf, sceneOf, type ReplayRamp } from "./miguri-replay-share";
import type { MiguriGroupId } from "./replay-source";
import { pickReplaySong } from "./miguri-replay-music";
import type { VideoPage } from "./miguri-replay-video";
import { ReplayDialog } from "./ReplayDialog";
import type { DeckPage } from "./MiguriReplayPages";

// Export one chapter or the whole Replay as one 9:16 MP4 (including the opening page). Made on the device;
// 枚数を隠す works the same as for the images.
type Props = { group: MiguriGroupId; current: number; hide: boolean; setHide: (v: boolean) => void; deck: DeckPage[]; ramp: ReplayRamp; lang: string; locale: string; year: number; t: ReplayTranslate; photo: (name: string) => string; onClose: () => void };
type Phase = { kind: "idle" } | { kind: "making"; done: number } | { kind: "done"; blob: Blob; url: string; track: string | null } | { kind: "failed" };

const PAGE_S = 3.2, INTRO_S = 2.6, OUTRO_S = 4.5;

/** Hide the button where the browser can't encode H.264 at 1080×1920 (no WebCodecs, old iOS). */
export async function canExportReplayVideo() {
  if (typeof VideoEncoder === "undefined") return false;
  try {
    return (await VideoEncoder.isConfigSupported({ codec: "avc1.640028", width: 1080, height: 1920 })).supported === true;
  } catch {
    return false;
  }
}

function videoPages(deck: DeckPage[], ramp: ReplayRamp, hide: boolean, only: number | null): VideoPage[] {
  return (only === null ? deck : [deck[only]]).map(page => ({
    chapter: page.key, spec: page.share(hide), scene: sceneOf(page.scene, ramp),
    dur: only !== null ? 6 : page.key === "intro" ? INTRO_S : page.key === "outro" ? OUTRO_S : PAGE_S,
  }));
}

export default function MiguriReplayVideo({ group, current, hide, setHide, deck, ramp, lang, locale, year, t, photo, onClose }: Props) {
  const [music, setMusic] = useState(true);
  const [single, setSingle] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [status, setStatus] = useState("");
  const abort = useRef<AbortController | null>(null);
  const url = useRef("");
  const pages = videoPages(deck, ramp, hide, single ? current : null);
  const seconds = Math.round(pages.reduce((sum, p) => sum + p.dur, 0));
  const filename = `46log-replay-${year}-${lang}${single ? "-" + deck[current].key : ""}.mp4`;
  const text = [t("post", { year }), `${t("hashtag", { year })} #46log`, "https://46log.com/miguri"].join("\n");

  const close = () => { abort.current?.abort(); onClose(); };
  useEffect(() => () => { abort.current?.abort(); if (url.current) URL.revokeObjectURL(url.current); }, []);
  const make = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
    setStatus("");
    setPhase({ kind: "making", done: 0 });
    try {
      const names = [...new Set(pages.flatMap((p) => photosOf(p.spec)))];
      const photos = new Map(await Promise.all(names.map(async (name) => [name, photo(name) ? await loadPhoto(photo(name)) : null] as const)));
      if (ctrl.signal.aborted) return setPhase({ kind: "idle" });
      const { exportReplayVideo } = await import("./miguri-replay-video");
      const song = music ? pickReplaySong(group) : null;
      const { blob, withMusic } = await exportReplayVideo(pages, { ramp, lang, locale, year, hashtag: t("hashtag", { year }), photos }, {
        song, signal: ctrl.signal,
        onProgress: (done) => !ctrl.signal.aborted && setPhase({ kind: "making", done }),
      });
      if (ctrl.signal.aborted) return setPhase({ kind: "idle" });
      url.current = URL.createObjectURL(blob);
      setPhase({ kind: "done", blob, url: url.current, track: withMusic && song ? song.title : null });
    } catch (error) {
      if (ctrl.signal.aborted) return setPhase({ kind: "idle" });
      console.error("Replay video export failed", error);
      setPhase({ kind: "failed" });
    }
  };
  const share = async () => {
    if (phase.kind !== "done") return;
    const result = await shareOrDownloadImage(phase.blob, { filename, title: t("post", { year }), text, type: "video/mp4" });
    if (result === "downloaded") setStatus(t("vdSaved"));
  };
  const save = () => {
    if (phase.kind !== "done") return;
    const a = document.createElement("a");
    a.href = phase.url;
    a.download = filename;
    a.click();
    setStatus(t("vdSaved"));
  };
  const making = phase.kind === "making";
  const reset = () => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
    setStatus("");
    setPhase({ kind: "idle" });
  };

  return (
    <ReplayDialog className="mr-sheet" label={t("vdTitle")} onClose={close} dismissOutside={!making}>
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{t("vdTitle")}</h2>
          <button type="button" className="mr-btn" onClick={close} aria-label={t("close")}><X size={16} /></button>
        </div>
        <div className="mr-ctrl" style={{ justifyContent: "flex-start", marginTop: 8 }}>
          {[false, true].map(clip => <button type="button" key={String(clip)} className="mr-btn" aria-pressed={single === clip} disabled={making}
            onClick={() => { if (clip !== single) { reset(); setSingle(clip); } }}>{t(clip ? "vdOne" : "vdAll")}</button>)}
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 13, opacity: 0.8 }}>
          {single ? t("vdClip", { sec: seconds, chapter: t(`chapter_${deck[current].key}`) }) : t("vdNote", { sec: seconds })}
        </p>
        <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, marginTop: 8, fontSize: 14, fontWeight: 600 }}>
          <input type="checkbox" checked={hide} disabled={making} onChange={(event) => { reset(); setHide(event.currentTarget.checked); }} style={{ width: 18, height: 18 }} />
          {t("shHide")}
        </label>
        {hide ? <p style={{ margin: 0, fontSize: 12, opacity: 0.7 }}>{t("shHideNote")}</p> : null}
        <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 36, fontSize: 14 }}>
          <input type="checkbox" checked={music} disabled={making} onChange={(event) => { reset(); setMusic(event.currentTarget.checked); }} style={{ width: 18, height: 18 }} />
          {t("vdMusic")}
        </label>
        {phase.kind === "done" && music && <p role="status" style={{ margin: "0 0 6px", fontSize: 13 }}>
          {phase.track ? "♫ " + phase.track : t("vdSilent")}
        </p>}
        <div className="mr-preview">
          {phase.kind === "done" ? <video src={phase.url} controls playsInline loop autoPlay={!phase.track} muted={!phase.track} />
            : phase.kind === "making" ? <div role="status" style={{ width: "100%", textAlign: "center", fontSize: 14 }}>
                <p style={{ margin: "0 0 10px" }}>{t("vdMaking", { pct: Math.round(phase.done * 100) })}</p>
                <progress max={1} value={phase.done} style={{ width: "80%" }} />
              </div>
            : phase.kind === "failed" ? <p role="alert" style={{ color: "#e11d48", fontSize: 14 }}>{t("vdFailed")}</p>
            : <Film size={40} aria-hidden="true" style={{ opacity: 0.35 }} />}
        </div>
        <div className="mr-ctrl" style={{ marginTop: 12 }}>
          {phase.kind === "done" ? <>
            <button type="button" className="mr-btn mr-main" onClick={share}><Share2 size={15} />{t("shShare")}</button>
            <button type="button" className="mr-btn" onClick={save}><Download size={15} />{t("vdSave")}</button>
            {music && <button type="button" className="mr-btn" onClick={make}>{t("vdAgain")}</button>}
          </> : making ? <button type="button" className="mr-btn" onClick={() => abort.current?.abort()}>{t("vdCancel")}</button>
            : <button type="button" className="mr-btn mr-main" onClick={make}><Film size={15} />{t("vdMake")}</button>}
        </div>
        {status ? <p role="status" style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 700, color: "#059669" }}>{status}</p> : null}
        <p style={{ margin: "10px 0 0", fontSize: 12, opacity: 0.7 }}>{t("shNote")}</p>
      </div>
    </ReplayDialog>
  );
}
