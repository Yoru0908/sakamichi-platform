import { useEffect, useRef, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import type { ReplayTranslate } from "./replay-copy";
import { shareOrDownloadImage } from "./replay-delivery";
import { brand } from "./replay-source";
import { ReplayDialog } from "./ReplayDialog";
import { loadPhoto, renderReplayShare, type ReplayRamp, type Scene, type ShareSpec } from "./miguri-replay-share";
import type { DeckPage } from "./MiguriReplayPages";

// Share one Replay page: 4:5 for the X timeline or 9:16 for stories, optionally without ticket counts.
type Props = { hide: boolean; setHide: (v: boolean) => void; tall: boolean; setTall: (v: boolean) => void; page: DeckPage; scene: Scene; ramp: ReplayRamp; lang: string; locale: string; year: number; t: ReplayTranslate; photo: (name: string) => string; onClose: () => void };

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

export default function MiguriReplayShare({ hide, setHide, tall, setTall, page, scene, ramp, lang, locale, year, t, photo, onClose }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const spec = page.share?.(hide) ?? {};
  const filename = `${brand.tag}-replay-${year}-${lang}-${page.key}${tall ? "-story" : ""}.png`;
  const text = [t("post", { year }), [spec.eyebrow, spec.title?.replace(/\n/g, "")].filter(Boolean).join(" "), `${t("hashtag", { year })} #${brand.tag}`, "https://" + brand.url].join("\n");

  useEffect(() => {
    let alive = true, url = "";
    setStatus("");
    setImage(null);
    setFailed(false);
    const current = page.share?.(hide) ?? {};
    (async () => {
      const names = photosOf(current);
      const loaded = await Promise.all(names.map(async (name) => [name, photo(name) ? await loadPhoto(photo(name)) : null] as const));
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
      setImage({ blob, url });
    })().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [page, hide, tall, scene, ramp, lang, locale, year, t, photo]);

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
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{t("shTitle")}</h2>
          <button type="button" className="mr-btn" onClick={onClose} aria-label={t("close")}><X size={16} /></button>
        </div>
        <div className="mr-ctrl" style={{ justifyContent: "flex-start", marginTop: 12 }} role="group">
          <button type="button" className={chip(!tall)} aria-pressed={!tall} onClick={() => setTall(false)}>{t("sh45")}</button>
          <button type="button" className={chip(tall)} aria-pressed={tall} onClick={() => setTall(true)}>{t("sh916")}</button>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, marginTop: 8, fontSize: 14, fontWeight: 600 }}>
          <input type="checkbox" checked={hide} onChange={(event) => setHide(event.currentTarget.checked)} style={{ width: 18, height: 18 }} />
          {t("shHide")}
        </label>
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
