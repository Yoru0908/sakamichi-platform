import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { Film, Link2, List, ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, Image as ImageIcon, X } from "lucide-react";
import { useReplayMusic } from "./useReplayMusic";
import { replayTranslator } from "./replay-copy";
import { brand, type MiguriGroupId, type LiveRecord, type ReplayEntry } from "./replay-source";
import { buildMiguriReplay } from "./miguri-replay";
import { ReplayDialog } from "./ReplayDialog";
import { type LinkForSnapshot, type ReplayRamp, REPLAY_GROUPS, replayFont, sceneOf } from "./miguri-replay-share";
import { buildDeck, type DeckPage } from "./MiguriReplayPages";
import MiguriReplayShare from "./MiguriReplayShare";
import MiguriReplayVideo, { canExportReplayVideo } from "./MiguriReplayVideo";
import ReplayLedger, { type ReplaySpending } from "./ReplayLedger";
import "./miguri-replay.css";

// ミーグリ Replay (2026-12-06): full-screen stories over the dashboard. Tap right = next, left 30% = back,
// hold = pause, arrows / Esc on a keyboard. Every chapter and online member card can be saved.
type Props = {
  loadSpending?: (year:number) => Promise<ReplaySpending | null>;
  guest?: { pages: DeckPage[]; ramp: ReplayRamp };
  startLink?: boolean;
  linkFor?: LinkForSnapshot; entries: ReplayEntry[]; year: number; onClose: () => void; language: "zh" | "en" | "ja";
  photo: (name: string) => string; loadLives: () => Promise<LiveRecord[] | null>;
};
type Shown = { index: number; origin: { x: string; y: string } | null; n: number };

export default function ReplayPlayer({ guest, startLink, linkFor, entries, year, onClose, language, photo, loadLives, loadSpending }: Props) {
  const [lang, setLang] = useState<"zh" | "ja">(language === "zh" ? "zh" : "ja");
  const t = useMemo(() => replayTranslator(lang), [lang]);
  const [videoOk, setVideoOk] = useState(false);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    if (guest) return;
    let alive = true;
    canExportReplayVideo().then((ok) => { if (alive) setVideoOk(ok); });
    return () => { alive = false; };
  }, [guest]);
  const [indexOpen, setIndexOpen] = useState(false);
  const [hide, setHide] = useState(false);
  const [tall, setTall] = useState(false);
  const locale = lang === "zh" ? "zh-CN" : "ja-JP";
  const [spending, setSpending] = useState<ReplaySpending | null>(null);
  const [lives, setLives] = useState<{ records: LiveRecord[] | null } | null>(null);
  const [shown, setShown] = useState<Shown>({ index: 0, origin: null, n: 0 });
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [linkOpen, setLinkOpen] = useState(!!startLink);
  const [sharing, setSharing] = useState<string | null>(null);
  const openCard = useCallback((index: number) => setSharing("online-" + (index + 1)), []);
  const held = useRef(false);
  const elapsed = useRef(0);
  const bars = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (guest) return;
    let alive = true;
    // Freeze the chapter list before playback. A missing ledger cannot block the story.
    let timer: number;
    const deadline = new Promise<null>(resolve => { timer = window.setTimeout(() => resolve(null), 8000); });
    let budget: number;
    const optional = new Promise<null>(resolve => { budget = window.setTimeout(() => resolve(null), 1800); });
    const stop = () => { window.clearTimeout(timer); window.clearTimeout(budget); };
    Promise.all([
      Promise.race([loadLives().catch(() => null), deadline]),
      startLink || !loadSpending ? null : Promise.race([loadSpending(year).catch(() => null), optional]),
    ]).then(([records, summary]) => {
      if (alive) { stop(); setSpending(summary); setLives({ records }); }
    });
    return () => { alive = false; stop(); };
  }, [guest, loadLives, loadSpending, startLink, year]);
  const r = useMemo(() => (lives ? buildMiguriReplay({ entries, year, lives: lives.records }) : null), [entries, year, lives]);
  const ramp = guest?.ramp ?? REPLAY_GROUPS[r?.group ?? "sakurazaka"];
  const modalOpen = linkOpen || exporting || indexOpen || sharing !== null;
  const musicGroup = guest
    ? (Object.keys(REPLAY_GROUPS) as MiguriGroupId[]).find(id => REPLAY_GROUPS[id] === ramp)
    : r?.group;
  const holdTimer = useRef<number | undefined>(undefined);
  const [longPress, setLongPress] = useState(false);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  const current = useRef(0);
  const show = useCallback((index: number, origin: Shown["origin"] = null) => {
    elapsed.current = 0;
    if (current.current === index) return;
    current.current = index;
    setLeaving(origin && !matchMedia("(prefers-reduced-motion: reduce)").matches ? shown : null);
    setShown({ index, origin, n: shown.n + 1 });
  }, [shown]);
  const [replays, setReplays] = useState(0);
  const again = useCallback(() => { setReplays(n => n + 1); show(0); }, [show]);
  const publicDeck = useMemo(
    () => guest?.pages ?? (r ? buildDeck({ r, t, locale, ramp, photo, onCard: openCard, onShare: () => setSharing("outro"), onAgain: again }) : []),
    [guest, r, t, locale, ramp, photo, again, openCard],
  );
  // Only the screen gets this chapter. Every export uses the unmodified public deck.
  const deck = useMemo(() => {
    if (guest || !spending || !publicDeck.length) return publicDeck;
    const privatePage = { key: 'ledger' as const, scene:'paper' as const, dur:9000,
      body: () => <ReplayLedger summary={spending} year={year} lang={lang}/> };
    return [...publicDeck.slice(0,-1), privatePage, ...publicDeck.slice(-1)];
  }, [publicDeck, spending, guest, year, lang]);
  const count = deck.length;
  const { silent, toggle, restart } = useReplayMusic(musicGroup, paused || modalOpen || longPress, shown.index === count - 1);
  useEffect(() => { if (replays) restart(); }, [replays, restart]);
  const soundLabel = silent ? (lang === "zh" ? "开启伴奏" : "BGMをオンにする") : (lang === "zh" ? "伴奏静音" : "BGMをミュートする");
  const go = useCallback((step: number, origin: Shown["origin"] = null) => {
    const next = shown.index + step;
    if (next < 0 || next >= count) return;
    show(next, origin ?? { x: step > 0 ? "82%" : "18%", y: "55%" });
  }, [shown.index, count, show]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), 800);
    return () => clearTimeout(timer);
  }, [leaving]);

  // Only touch the active progress indicator. Paused/finished decks don't poll every frame.
  useEffect(() => {
    if (!count) return;
    const bar = bars.current?.querySelectorAll<HTMLElement>("b")[shown.index];
    const duration = deck[shown.index].dur ?? 6500;
    const lastPage = shown.index === count - 1;
    const paint = () => { if (bar) bar.style.transform = "scaleX(" + (lastPage ? 1 : Math.min(1, elapsed.current / duration)) + ")"; };
    paint();
    if (paused || modalOpen || lastPage) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      if (!held.current && !document.hidden) elapsed.current += Math.min(100, now - last);
      last = now;
      paint();
      if (elapsed.current >= duration) go(1);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [count, deck, paused, modalOpen, shown.index, go]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (modalOpen || event.defaultPrevented) return;
      if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === " " && event.target === stage.current) { event.preventDefault(); setPaused((v) => !v); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go, modalOpen]);
  useEffect(() => { stage.current?.focus({ preventScroll: true }); }, [r, guest]);

  const press = useRef<{ id: number; x: number; y: number; start: number } | null>(null);
  const onDown = (event: ReactPointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest("button,a")) return;
    held.current = true;
    holdTimer.current = window.setTimeout(() => setLongPress(true), 280);
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: performance.now() };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onUp = (event: ReactPointerEvent) => {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    press.current = null;
    held.current = false;
    window.clearTimeout(holdTimer.current);
    setLongPress(false);
    if (event.type !== "pointerup") return;
    const dx = event.clientX - p.x, dy = event.clientY - p.y;
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    const swipe = Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4;
    if (!swipe && (performance.now() - p.start > 280 || Math.hypot(dx, dy) > 16)) return;
    go(swipe ? (dx < 0 ? 1 : -1) : (x < box.width * 0.3 ? -1 : 1), { x: x + "px", y: y + "px" });
  };

  const page = deck[shown.index];
  const isPrivate = page?.key === 'ledger';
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
      <section data-chapter={p.key} data-back={live && !!leaving && s.index < leaving.index} key={`${s.n}-${lang}`} className={`mr-page${live ? " mr-live" : ""}${live && s.origin && leaving ? " mr-wipe" : ""}`} style={style} aria-hidden={!live} inert={!live}>
        {blob(s.index, sc.a)}{blob(s.index + 2, sc.b, "-4s")}
        {p.body()}
      </section>
    );
  };

  return (
    <ReplayDialog className="mr-overlay" label={t("open", { year })} onClose={onClose}>
      <div className="mr-player" lang={locale}>
        <div ref={stage} className="mr-stage" style={vars} tabIndex={0} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp} onContextMenu={(e) => e.preventDefault()}
          aria-roledescription="slides" aria-label={`${shown.index + 1} / ${count || 1}`}>
          {page ? <>{leaving ? renderPage(leaving, false) : null}{renderPage(shown, true)}</> : <p className="mr-note" style={{ position: "absolute", inset: "45% 0 auto", textAlign: "center", color: "#fff" }}>{t("loading")}</p>}
          <div className="mr-chrome">
            <div ref={bars} className="mr-bars">{deck.map((p, i) => <i key={p.key}><b style={{ transform: i < shown.index ? "scaleX(1)" : i === shown.index ? undefined : "scaleX(0)" }} /></i>)}</div>
            <div className="mr-brand">
              <span>{brand.name}{guest && " Replay · " + year}</span>
              <span className="mr-top-actions">
                <button type="button" className="mr-chip-btn mr-sound" disabled={!musicGroup} onClick={toggle} aria-label={soundLabel} title={soundLabel}>
                  {silent ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
                {linkFor && !isPrivate && <button type="button" className="mr-chip-btn mr-share-link" aria-label={t("shareLink")} disabled={!count} onClick={() => setLinkOpen(true)}><Link2 size={16} /><span>{t("shareLink")}</span></button>}
                {!guest && brand.languageSwitch && <button type="button" className="mr-chip-btn" onClick={() => { elapsed.current = 0; setLang(lang === "zh" ? "ja" : "zh"); }}>{lang === "zh" ? "日本語" : "中文"}</button>}
                <button type="button" className="mr-chip-btn" onClick={onClose} aria-label={t("close")}><X size={18} /></button>
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="mr-ctrl mr-dock">
        <button type="button" className="mr-btn mr-index-btn" disabled={!count} aria-label={t("chapters")} onClick={() => setIndexOpen(true)}><List size={18} />{shown.index + 1}/{count || 1}</button>
        <button type="button" className="mr-btn" onClick={() => go(-1)} disabled={shown.index === 0} aria-label={t("prev")}><ChevronLeft size={20} /></button>
        <button type="button" className="mr-btn" aria-label={paused ? t("play") : t("pause")} onClick={() => setPaused((v) => !v)} aria-pressed={paused}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>
        <button type="button" className="mr-btn" onClick={() => guest && shown.index === count - 1 ? again() : go(1)} disabled={!guest && shown.index >= count - 1} aria-label={guest && shown.index === count - 1 ? t("outroAgain") : t("next")}><ChevronRight size={20} /></button>
        {guest && <a className="mr-btn mr-main" href="/miguri/">{t("shCreate")} ↗</a>}
        {page && !guest && !isPrivate && <button type="button" className="mr-btn mr-main" onClick={() => setSharing(page.key)}><ImageIcon size={17} /><span>{t("outroShare")}</span></button>}
        {videoOk && r && !isPrivate && <button type="button" className="mr-btn mr-video" aria-label={t("video")} onClick={() => setExporting(true)}><Film size={17} /><span>{t("video")}</span></button>}
      </div>
      {exporting && r && <MiguriReplayVideo group={r.group} current={publicDeck.findIndex(p=>p.key===page?.key)} hide={hide} setHide={setHide} deck={publicDeck} ramp={ramp} lang={lang} locale={locale} year={year} t={t} photo={photo} onClose={() => setExporting(false)} />}
      {indexOpen && <ReplayDialog className="mr-sheet" label={t("chapters")} onClose={() => setIndexOpen(false)}>
        <div>
          <div className="mr-sheet-title"><h2>{year} · {t("chapters")}</h2>
            <button type="button" className="mr-btn" onClick={() => setIndexOpen(false)} aria-label={t("close")}><X size={18} /></button>
          </div>
          <div className="mr-index">{deck.map(({ key }, i) => (
            <button type="button" key={key} aria-current={shown.index === i ? "step" : undefined}
              onClick={() => { show(i); setIndexOpen(false); }}>
              <span>{String(i + 1).padStart(2, "0")}</span>{key === 'ledger' ? (lang === 'zh' ? '推活账本 · 私人' : '推し活家計簿 · 非公開') : t(`chapter_${key}`)}
            </button>
          ))}</div>
        </div>
      </ReplayDialog>}
      {(linkOpen || sharing !== null) && r && page && !isPrivate ? (
        <MiguriReplayShare linkFor={linkFor} hide={hide} setHide={setHide} tall={tall} setTall={setTall} deck={publicDeck} cards={r.onlineCards} whole={linkOpen} initial={sharing ?? page.key} ramp={ramp} lang={lang} locale={locale} year={year} t={t} photo={photo} onClose={() => { if (startLink) onClose(); else { setLinkOpen(false); setSharing(null); } }} />
      ) : null}
    </ReplayDialog>
  );
}
