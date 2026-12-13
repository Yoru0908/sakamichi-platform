import { useEffect, useMemo, useState } from "react";
import { ReplayDialog } from "./ReplayDialog";
import "./miguri-share-dialog.css";
import { Check, Copy, Download, ImageIcon, Share2, Shuffle, X } from "lucide-react";
import type { MiguriTranslate } from "@/i18n/miguri";
import type { MiguriEntry } from "@/utils/auth-api";
import { loadLiveRecords } from "./miguri-lives";
import { copyText, shareOrDownloadImage } from "../seichi/route-share";
import { buildMiguriRecapCard, miguriRecapText, renderMiguriRecapImage } from "./miguri-recap";
import {
  MIGURI_SHARE_STYLES, themeOf,
  miguriShareText,
  renderMiguriShareImage,
  type MiguriPeriod,
  type MiguriShareCard,
  type MiguriShareStyle,
} from "./miguri-share";

// 共有画像 (2026-10-26): preview, then share / save / copy the post. The dialog follows the UI language; the image is Japanese.
type Props = {
  card: MiguriShareCard;
  /** The picked year's entries before the group / type filters: the recap covers everything. */
  recapEntries: MiguriEntry[];
  empty: boolean;
  years: number[];
  period: MiguriPeriod;
  onPeriod: (period: MiguriPeriod) => void;
  tr: MiguriTranslate;
  onClose: () => void;
};

function download(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** Images can't be attached through a web post link, so the PNG goes on the clipboard for pasting into the composer. */
async function copyImage(blob: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

/** 'auto' (follows the group with the most wins) is part of the pool, so the default look stays one tap away. */
const nextStyle = (except: MiguriShareStyle): MiguriShareStyle => {
  const pool = (["auto", ...MIGURI_SHARE_STYLES] as MiguriShareStyle[]).filter((id) => id !== except);
  return pool[Math.floor(Math.random() * pool.length)];
};

export default function MiguriShareDialog({ card, recapEntries, empty, years, period, onPeriod, tr, onClose }: Props) {
  const [showSpend, setShowSpend] = useState(false);
  const [style, setStyle] = useState<MiguriShareStyle>("auto");
  const [mode, setMode] = useState<"summary" | "recap">("summary");
  const [lives, setLives] = useState<{ records: Array<{ id: string; date: string; title: string }> | null } | null>(null);
  const year = typeof period === "number" ? period : null;
  const recap = mode === "recap" && year !== null;
  const recapCard = useMemo(
    () => (year !== null && lives ? buildMiguriRecapCard({ entries: recapEntries, year, lives: lives.records }) : null),
    [recapEntries, year, lives],
  );
  const source = recap ? recapCard : card;
  const variant = [showSpend, style, recap, period].join("-");
  const [rendered, setImage] = useState<{ blob: Blob; url: string; source: typeof source; variant: string } | null>(null);
  const image = rendered?.source === source && rendered.variant === variant ? rendered : null;
  const unavailable = recap ? !recapEntries.length : empty;
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const text = recap ? (recapCard ? miguriRecapText(recapCard) : "") : miguriShareText(card, showSpend);
  const filename = `46log-miguri-${recap ? "recap-" : ""}${period}.png`;

  // The recap needs the attendance log for its ライブ count: read it once, only when the recap is opened.
  useEffect(() => {
    if (!recap || lives) return;
    let alive = true;
    loadLiveRecords().then((records) => alive && setLives({ records }));
    return () => {
      alive = false;
    };
  }, [recap, lives]);

  useEffect(() => {
    setImage(null);
    setFailed(false);
    setStatus("");
    if (unavailable || (recap && !recapCard)) return;
    let alive = true;
    let url = "";
    (recap && recapCard ? renderMiguriRecapImage(recapCard, style) : renderMiguriShareImage(card, showSpend, style))
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url, source, variant });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [card, showSpend, style, source, variant, unavailable, recap, recapCard]);

  const share = async () => {
    if (!image) return;
    const result = await shareOrDownloadImage(image.blob, { filename, title: recap && year !== null ? `${year}年の振り返り` : card.title.join(""), text });
    if (result === "downloaded") setStatus(tr("shareSaved"));
  };
  const copy = async () => setStatus((await copyText(text)) ? tr("shareCopied") : "");
  const copyPicture = async () => {
    if (image) setStatus((await copyImage(image.blob)) ? tr("shareImageCopied") : tr("shareImageCopyFailed"));
  };
  // Open the composer first (needs the click), then put the picture on the clipboard: paste it into the post box.
  const post = async (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
    if (image) setStatus((await copyImage(image.blob)) ? tr("sharePasteHint") : tr("shareImageCopyFailed"));
  };

  return (
    <ReplayDialog className="ms-dialog" label={tr("shareTitle")} onClose={onClose}>
      <div className="ms-studio">
        <header>
          <h2>{tr("shareTitle")}</h2>
          <select value={period} aria-label={tr("sharePeriod")}
            onChange={e => onPeriod(e.target.value === "all" ? "all" : Number(e.target.value))}>
            <option value="all">{tr("periodAll")}</option>
            {years.map(y => <option key={y} value={y}>{tr("periodYear", { year: y })}</option>)}
          </select>
          <button type="button" onClick={onClose} aria-label={tr("close")}><X size={19} /></button>
        </header>
        <div className="ms-print">
          {unavailable ? <p>{tr("shareEmpty")}</p>
            : failed ? <p role="alert">{tr("shareFailed")}</p>
            : image ? <img src={image.url} alt={text.split("\n").slice(0, 2).join(" ")} />
            : <p role="status">{tr("shareMaking")}</p>}
        </div>
        <div className="ms-settings">
          {year !== null ? (
            <div className="ms-modes" role="group" aria-label={tr("shareTitle")}>
              <button type="button" aria-pressed={!recap} onClick={() => setMode("summary")}>{tr("shareModeSummary")}</button>
              <button type="button" aria-pressed={recap} onClick={() => setMode("recap")}>{tr("shareModeRecap")}</button>
            </div>
          ) : <p>{tr("shareYearHint")}</p>}
          <div className="ms-theme">
            <strong>{tr("shareTheme")} · {style === "auto" ? tr("shareAuto") : style}</strong>
            <button type="button" onClick={() => setStyle(nextStyle)}><Shuffle size={15} />{tr("shareReroll")}</button>
          </div>
          <div className="ms-swatches" role="group" aria-label={tr("shareTheme")}>
            {(["auto", ...MIGURI_SHARE_STYLES] as const).map(id => {
              const theme = themeOf(id, card);
              const label = id === "auto" ? tr("shareAuto") : id;
              const background = id === "auto" ? "conic-gradient(#eaa5be,#a6cfea,#b39bd0,#eaa5be)" : theme.acc;
              return <button type="button" key={id} title={label} aria-label={label} aria-pressed={style === id} onClick={() => setStyle(id)}>
                <span style={{ background, color: id === "auto" ? "#321431" : theme.onAcc }}>
                  {style === id && <Check size={15} strokeWidth={3} />}
                </span>
              </button>;
            })}
          </div>
          {recap ? <details><summary>{tr("shareRecapScope")}</summary><p>{tr("shareRecapNote")}</p></details>
            : <label><input type="checkbox" checked={showSpend} onChange={e => setShowSpend(e.currentTarget.checked)} />{tr("shareShowSpend")}</label>}
          {recap && lives && lives.records === null && <p role="status">{tr("shareRecapLiveFailed")}</p>}
        </div>
        <div className="ms-share">
          <div className="ms-primary">
            <button type="button" onClick={share} disabled={!image}><Share2 size={16} />{tr("shareImage")}</button>
            <button type="button" onClick={() => image && (download(image.blob, filename), setStatus(tr("shareSaved")))} disabled={!image}>
              <Download size={16} />{tr("shareSave")}
            </button>
          </div>
          <div className="ms-actions">
            <button type="button" onClick={copyPicture} disabled={!image || typeof ClipboardItem === "undefined"}>
              <ImageIcon size={15} />{tr("shareCopyImage")}
            </button>
            <button type="button" onClick={copy} disabled={unavailable || !text}><Copy size={15} />{tr("shareCopy")}</button>
            <button type="button" onClick={() => post(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`)} disabled={!image} aria-label={tr("shareX")}>X ↗</button>
            <button type="button" onClick={() => post(`https://service.weibo.com/share/share.php?title=${encodeURIComponent(text)}`)} disabled={!image} aria-label={tr("shareWeibo")}>Weibo ↗</button>
          </div>
          <p role="status">{status || tr("shareHint")}</p>
        </div>
      </div>
    </ReplayDialog>
  );
}
