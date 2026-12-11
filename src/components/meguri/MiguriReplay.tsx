import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight, Film, Pause, Play, Share2, X } from "lucide-react";
import type { MiguriEntry } from "@/utils/auth-api";
import { replayTranslator } from "@/i18n/miguri-replay";
import { useLanguage } from "@/i18n/use-language";
import { findMemberImageEntry, getMemberImageUrl, type MemberImagesMap } from "@/utils/member-images";
import { proxyImageUrl } from "@/utils/proxy-image";
import { buildMiguriReplay } from "./miguri-replay";
import { loadLiveRecords } from "./miguri-lives";
import type { LiveRecord } from "./miguri-recap";
import { REPLAY_GROUPS, replayFont, sceneOf } from "./miguri-replay-share";
import { buildDeck } from "./MiguriReplayPages";
import MiguriReplayShare from "./MiguriReplayShare";
import MiguriReplayVideo, { canExportReplayVideo } from "./MiguriReplayVideo";
import "./miguri-replay.css";

// ミーグリ Replay (2026-12-06): full-screen stories over the dashboard. Tap right = next, left 30% = back,
// hold = pause, arrows / Esc on a keyboard. Every page except the opening one can be shared as an image, and the
// whole deck can be exported as one MP4 where the browser can encode it.
type Props = { entries: MiguriEntry[]; year: number; onClose: () => void };
type Shown = { index: number; origin: { x: string; y: string } | null; n: number };

let memberImages: Promise<MemberImagesMap> | null = null;
const loadMemberImages = () =>
  (memberImages ??= fetch("/data/member-images.json")
    .then((response) => (response.ok ? response.json() : {}))
    .then((data: { images?: MemberImagesMap } | MemberImagesMap) => (("images" in data && data.images ? data.images : data) as MemberImagesMap))
    .catch(() => ({})));

export default function MiguriReplay({ entries, year, onClose }: Props) {
  const language = useLanguage();
  const lang = language === "zh" ? "zh" : "ja";
  const t = useMemo(() => replayTranslator(language), [language]);
  const locale = lang === "zh" ? "zh-CN" : "ja-JP";
  const [lives, setLives] = useState<{ records: LiveRecord[] | null } | null>(null);
  const [images, setImages] = useState<MemberImagesMap>({});
  const [shown, setShown] = useState<Shown>({ index: 0, origin: null, n: 0 });
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [sharing, setSharing] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [videoOk, setVideoOk] = useState(false);
  const held = useRef(false);
  const elapsed = useRef(0);
  const bars = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    loadLiveRecords().then((records) => alive && setLives({ records }));
    loadMemberImages().then((map) => alive && setImages(map));
    canExportReplayVideo().then((ok) => alive && setVideoOk(ok));
    return () => { alive = false; };
  }, []);

  const r = useMemo(() => (lives ? buildMiguriReplay({ entries, year, lives: lives.records }) : null), [entries, year, lives]);
  const ramp = REPLAY_GROUPS[r?.group ?? "sakurazaka"];
  const photo = useCallback((name: string) => proxyImageUrl(getMemberImageUrl(findMemberImageEntry(images, name))) ?? "", [images]);
  const show = useCallback((index: number, origin: Shown["origin"] = null) => {
    elapsed.current = 0;
    setShown((prev) => {
      if (prev.index === index) return prev;
      if (origin && !matchMedia("(prefers-reduced-motion: reduce)").matches) setLeaving(prev);
      return { index, origin, n: prev.n + 1 };
    });
  }, []);
  const current = useRef(0);
  current.current = shown.index;
  const deck = useMemo(
    () => (r ? buildDeck({ r, t, locale, ramp, photo, onShare: () => setSharing(current.current), onAgain: () => show(0) }) : []),
    [r, t, locale, ramp, photo, show],
  );
  const count = deck.length;
  const go = useCallback((step: number, origin: Shown["origin"] = null) => {
    const next = shown.index + step;
    if (next < 0 || next >= count) { elapsed.current = 0; return; }
    show(next, origin ?? { x: step > 0 ? "82%" : "18%", y: "55%" });
  }, [shown.index, count, show]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), 800);
    return () => clearTimeout(timer);
  }, [leaving]);

  // Progress: one frame loop writes the bar transforms directly, so the deck is not re-rendered 60 times a second.
  useEffect(() => {
    if (!count) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      const stop = paused || held.current || sharing !== null || exporting || document.hidden;
      if (!stop) elapsed.current += dt;
      const page = deck[shown.index];
      const k = Math.min(1, elapsed.current / (page?.dur ?? 6500));
      bars.current?.querySelectorAll<HTMLElement>("b").forEach((bar, i) => {
        bar.style.transform = `scaleX(${i < shown.index ? 1 : i === shown.index ? k : 0})`;
      });
      if (k >= 1 && !stop && shown.index < count - 1) show(shown.index + 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [count, deck, paused, sharing, exporting, shown.index, show]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (sharing !== null || exporting) return;
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === " " && event.target === stage.current) { event.preventDefault(); setPaused((v) => !v); }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [go, onClose, sharing, exporting]);
  useEffect(() => stage.current?.focus(), [r]);

  const press = useRef<{ timer: number; long: boolean } | null>(null);
  const onDown = (event: ReactPointerEvent) => {
    if ((event.target as HTMLElement).closest("button,a")) return;
    const p = { timer: 0, long: false };
    p.timer = window.setTimeout(() => { p.long = true; held.current = true; }, 280);
    press.current = p;
  };
  const onUp = (event: ReactPointerEvent) => {
    const p = press.current;
    press.current = null;
    held.current = false;
    if (!p) return;
    clearTimeout(p.timer);
    if (p.long || event.type !== "pointerup") return;
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    go(x < box.width * 0.3 ? -1 : 1, { x: `${x}px`, y: `${y}px` });
  };

  const page = deck[shown.index];
  const scene = page ? sceneOf(page.scene, ramp) : sceneOf("deep", ramp);
  const vars = { "--deep": ramp.deep, "--mid": ramp.mid, "--light": ramp.light, "--paper": ramp.paper, "--ink": ramp.ink, "--shape": ramp.petal, "--cfg": scene.fg, "--f": replayFont(lang) } as CSSProperties;
  const renderPage = (s: Shown, live: boolean) => {
    const p = deck[s.index];
    if (!p) return null;
    const sc = sceneOf(p.scene, ramp);
    const style = { "--pbg": sc.bg, "--pfg": sc.fg, "--acc": sc.acc, "--soft": sc.soft, "--tbg": sc.tbg, "--stc": sc.stc, "--ox": s.origin?.x ?? "82%", "--oy": s.origin?.y ?? "55%" } as CSSProperties;
    const blob = (i: number, color: string, delay = "0s") => {
      const [x, y, size] = [[62, -14, 70], [-24, 72, 64], [58, 70, 58], [-30, -8, 66]][i % 4];
      return <i className="mr-blob" style={{ left: `${x}%`, top: `${y}%`, width: `${size}cqw`, background: color, animationDelay: delay }} />;
    };
    return (
      <section key={`${s.n}-${language}`} className={`mr-page${live ? " mr-live" : ""}${live && s.origin && leaving ? " mr-wipe" : ""}`} style={style} aria-hidden={!live}>
        {blob(s.index, sc.a)}{blob(s.index + 2, sc.b, "-4s")}
        {p.body()}
      </section>
    );
  };

  return (
    <div className="mr-overlay" role="dialog" aria-modal="true" aria-label={t("open", { year })}>
      <div className="mr-player">
        <div ref={stage} className="mr-stage" style={vars} tabIndex={0} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp} onContextMenu={(e) => e.preventDefault()}
          aria-roledescription="slides" aria-label={`${shown.index + 1} / ${count || 1}`}>
          {r ? <>{leaving ? renderPage(leaving, false) : null}{renderPage(shown, true)}</> : <p className="mr-note" style={{ position: "absolute", inset: "45% 0 auto", textAlign: "center", color: "#fff" }}>{t("loading")}</p>}
          <div className="mr-chrome">
            <div ref={bars} className="mr-bars">{deck.map((p) => <i key={p.key}><b /></i>)}</div>
            <div className="mr-brand">
              <span>46log Replay {year}</span>
              <span style={{ display: "flex", gap: 6 }}>
                {page?.share ? <button type="button" className="mr-chip-btn" onClick={() => setSharing(shown.index)}>{t("share")}</button> : null}
                <button type="button" className="mr-chip-btn" onClick={onClose} aria-label={t("close")}><X size={16} /></button>
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="mr-ctrl">
        <button type="button" className="mr-btn" onClick={() => go(-1)} disabled={shown.index === 0} aria-label={t("prev")}><ChevronLeft size={18} /></button>
        <button type="button" className="mr-btn" onClick={() => setPaused((v) => !v)} aria-pressed={paused}>{paused ? <Play size={15} /> : <Pause size={15} />}{paused ? t("play") : t("pause")}</button>
        <button type="button" className="mr-btn" onClick={() => go(1)} disabled={shown.index >= count - 1} aria-label={t("next")}><ChevronRight size={18} /></button>
        {page?.share ? <button type="button" className="mr-btn mr-main" onClick={() => setSharing(shown.index)}><Share2 size={15} />{t("share")}</button> : null}
        {videoOk && r ? <button type="button" className="mr-btn" onClick={() => setExporting(true)}><Film size={15} />{t("video")}</button> : null}
      </div>
      {sharing !== null && r && deck[sharing]?.share ? (
        <MiguriReplayShare page={deck[sharing]} scene={sceneOf(deck[sharing].scene, ramp)} ramp={ramp} lang={lang} locale={locale} year={year} t={t} photo={photo} onClose={() => setSharing(null)} />
      ) : null}
      {exporting && r ? <MiguriReplayVideo deck={deck} ramp={ramp} lang={lang} locale={locale} year={year} t={t} photo={photo} onClose={() => setExporting(false)} /> : null}
    </div>
  );
}
