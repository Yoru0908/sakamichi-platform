import { useMemo, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Share2, X } from "lucide-react";
import type { ReplayTranslate } from "./replay-copy";
import { shareOrDownloadImage } from "./replay-delivery";
import { brand } from "./replay-source";
import { ReplayDialog } from "./ReplayDialog";
import { loadPhoto, renderReplayShare, sceneOf, type ReplayRamp, type ShareSpec } from "./miguri-replay-share";
import type { MiguriReplay } from "./miguri-replay";
import type { DeckPage } from "./MiguriReplayPages";

// Only the selected image is rendered. Browsing the album never seeks the story behind it.
type Props = { hide: boolean; setHide: (v: boolean) => void; tall: boolean; setTall: (v: boolean) => void; deck: DeckPage[]; cards: MiguriReplay["onlineCards"]; initial: string; ramp: ReplayRamp; lang: string; locale: string; year: number; t: ReplayTranslate; photo: (name: string) => string; onClose: () => void };

const photosOf = (spec: ShareSpec) => [...new Set([spec.avatar, ...(spec.rows && spec.rank !== false ? spec.rows.map((r) => r.label) : []), ...(spec.chips ?? [])].filter((n): n is string => Boolean(n)))];

/** X web intent can't carry an image: put it on the clipboard so it can be pasted into the composer. */
async function copyImage(blob: Blob) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

export default function MiguriReplayShare({ hide, setHide, tall, setTall, deck, cards, initial, ramp, lang, locale, year, t, photo, onClose }: Props) {
  const options = useMemo(() => [
    ...deck.map(({ key, share, scene }, i) => ({
      key, share, scene: sceneOf(scene, ramp), label: String(i + 1).padStart(2, "0") + "  ·  " + t(`chapter_${key}`),
    })),
    ...cards.map(({ name, value, days, first, last, months }, i) => ({
      key: "online-" + (i + 1), scene: sceneOf("light", ramp), label: "No. " + (i + 1) + "  ·  " + name,
      share: (hidden: boolean): ShareSpec => ({
        avatar: name, title: name, eyebrow: t("chapter_online") + "  /  No. " + (i + 1),
        card: {
          rank: i + 1,
          details: hidden ? undefined : {
            months, days: days + t("dayU"), tickets: value.toLocaleString(locale) + t("tixU"),
            daysLabel: t("cardDays"), dateLabel: t("cardDates"),
            range: [...new Set([first, last])].map(date => date.slice(5).replace("-", ".")).join(" — "),
          },
        },
      }),
    })),
  ], [deck, cards, ramp, t, locale]);
  const [index, setIndex] = useState(() => Math.max(0, options.findIndex(x => x.key === initial)));
  const page = options[index], scene = page.scene;
  const move = (by: number) => setIndex(i => (i + by + options.length) % options.length);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [rendered, setImage] = useState<{ blob: Blob; url: string; id: string } | null>(null);
  const id = [page.key, hide, tall].join("-");
  const image = rendered?.id === id ? rendered : null;
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const spec = page.share(hide);
  const filename = `${brand.tag}-replay-${year}-${lang}-${page.key}${tall ? "-story" : ""}.png`;
  const text = [t("post", { year }), [spec.eyebrow, spec.title?.replace(/\n/g, "")].filter(Boolean).join(" "), `${t("hashtag", { year })} #${brand.tag}`, "https://" + brand.url].join("\n");

  useEffect(() => {
    let alive = true, url = "";
    setStatus("");
    setImage(null);
    setFailed(false);
    const current = page.share(hide);
    (async () => {
      const names = photosOf(current);
      const loaded = await Promise.all(names.map(async (name) => [name, photo(name) ? await loadPhoto(photo(name)) : null] as const));
      if (!alive) return;
      const blob = await renderReplayShare(current, tall, { scene, ramp, lang, locale, year, hashtag: t("hashtag", { year }), photos: new Map(loaded) });
      if (!alive) return;
      // 坂ログ permits only same-origin <img> sources on /my. Decode directly to a canvas there.
      if (brand.canvasPreview) {
        const bitmap = await createImageBitmap(blob);
        const target = canvas.current;
        if (!alive || !target) { bitmap.close(); return; }
        target.width = bitmap.width;
        target.height = bitmap.height;
        target.getContext("2d")!.drawImage(bitmap, 0, 0);
        bitmap.close();
      }
      url = URL.createObjectURL(blob);
      setImage({ blob, url, id });
    })().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, page, hide, tall, scene, ramp, lang, locale, year, t, photo]);

  const share = async () => {
    if (!image) return;
    const result = await shareOrDownloadImage(image.blob, { filename, title: t("post", { year }), text });
    if (result === "downloaded") setStatus(t("shSaved"));
  };
  const save = () => {
    if (!image) return;
    const a = document.createElement("a");
    a.href = image.url;
    a.download = filename;
    a.click();
    setStatus(t("shSaved"));
  };
  const post = async () => {
    if (!image) return;
    const copied = copyImage(image.blob);
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    setStatus((await copied) ? t("shPaste") : t("shCopyFailed"));
  };
  const chip = (on: boolean) => `mr-btn${on ? " mr-main" : ""}`;

  return (
    <ReplayDialog className="mr-sheet" onClose={onClose} label={t("shTitle")}>
      <div className="mr-album">
        <div className="mr-sheet-title">
          <h2>{index < deck.length ? t("shTitle") : t("collection")} <small>{index + 1} / {options.length}</small></h2>
          <button type="button" className="mr-btn" onClick={onClose} aria-label={t("close")}><X size={16} /></button>
        </div>
        <div className="mr-picker">
          <button type="button" className="mr-btn" aria-label={t("prev")} onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <select aria-label={t("gallery")} value={page.key} onChange={e => setIndex(e.target.selectedIndex)}>
            <optgroup label={t("chapters")}>{options.slice(0, deck.length).map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>
            {!!cards.length && <optgroup label={t("collection")}>{options.slice(deck.length).map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>}
          </select>
          <button type="button" className="mr-btn" aria-label={t("next")} onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
        <div className="mr-ctrl mr-formats" role="group">
          <button type="button" className={chip(!tall)} aria-pressed={!tall} onClick={() => setTall(false)}>{t("sh45")}</button>
          <button type="button" className={chip(tall)} aria-pressed={tall} onClick={() => setTall(true)}>{t("sh916")}</button>
          <label>
            <input type="checkbox" checked={hide} onChange={(event) => setHide(event.currentTarget.checked)} style={{ width: 18, height: 18 }} />
            {t("shHide")}
          </label>
        </div>
        {hide ? <p style={{ margin: 0, fontSize: 12, opacity: 0.7 }}>{t("shHideNote")}</p> : null}
        <div className="mr-preview">
          {brand.canvasPreview && <canvas ref={canvas} role="img" aria-label={text.split("\n").slice(0, 2).join(" ")} hidden={!image} />}
          {failed ? <p role="alert" style={{ color: "#e11d48", fontSize: 14 }}>{t("shFailed")}</p>
            : image ? brand.canvasPreview ? null : <img src={image.url} alt={text.split("\n").slice(0, 2).join(" ")} />
            : <p role="status" style={{ fontSize: 14, opacity: 0.7 }}>{t("shMaking")}</p>}
        </div>
        <div className="mr-ctrl" style={{ marginTop: 12 }}>
          <button type="button" className="mr-btn mr-main" onClick={share} disabled={!image}><Share2 size={15} />{t("shShare")}</button>
          <button type="button" className="mr-btn" onClick={save} disabled={!image}><Download size={15} />{t("shSave")}</button>
          {typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function" && <button type="button" className="mr-btn" disabled={!image}
            onClick={async () => image && setStatus(await copyImage(image.blob) ? t("copied") : t("shCopyFailed"))}>{t("copy")}</button>}
          <button type="button" className="mr-btn" onClick={post} disabled={!image}>{t("shX")}</button>
        </div>
        {status ? <p role="status" style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 700, color: "#059669" }}>{status}</p> : null}
        <p style={{ margin: "10px 0 0", fontSize: 12, opacity: 0.7 }}>{t("shNote")}</p>
      </div>
    </ReplayDialog>
  );
}
