import { useMemo, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Download, Link2, Share2, X } from "lucide-react";
import type { ReplayTranslate } from "./replay-copy";
import { shareOrDownloadImage } from "./replay-delivery";
import { brand } from "./replay-source";
import MiguriSocialActions, { copyImage } from "./MiguriSocialActions";
import { ReplayDialog } from "./ReplayDialog";
import { loadPhoto, photosOf, renderReplayShare, sceneOf, type LinkForSnapshot, type ReplayRamp, type ShareSpec } from "./miguri-replay-share";
import type { MiguriReplay } from "./miguri-replay";
import type { DeckPage } from "./MiguriReplayPages";

// Only the selected image is rendered. Browsing the album never seeks the story behind it.
type Props = { whole?: boolean; linkFor?: LinkForSnapshot; hide: boolean; setHide: (v: boolean) => void; tall: boolean; setTall: (v: boolean) => void; deck: DeckPage[]; cards: MiguriReplay["onlineCards"]; initial: string; ramp: ReplayRamp; lang: string; locale: string; year: number; t: ReplayTranslate; photo: (name: string) => string; onClose: () => void };


export default function MiguriReplayShare({ whole, linkFor, hide, setHide, tall, setTall, deck, cards, initial, ramp, lang, locale, year, t, photo, onClose }: Props) {
  const [full, setFull] = useState(!!whole);
  const options = useMemo(() => [
    ...deck.map(({ key, share, scene }, i) => ({
      key, share, tone: scene, scene: sceneOf(scene, ramp), label: String(i + 1).padStart(2, "0") + "  ·  " + t(`chapter_${key}`),
    })),
    ...cards.map(({ name, value, days, first, last, months }, i) => ({
      key: "online-" + (i + 1), tone: "light" as const, scene: sceneOf("light", ramp), label: "No. " + (i + 1) + "  ·  " + name,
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
  const [rendered, setImage] = useState<{ blob: Blob; url: string; id: string; link?: string; qr: boolean } | null>(null);
  const id = [page.key, hide, tall, lang, year, full].join("-");
  const image = rendered?.id === id ? rendered : null;
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState(false);
  const spec = page.share(hide);
  const filename = `${brand.tag}-replay-${year}-${lang}-${full ? "full-" : ""}${page.key}${tall ? "-story" : ""}.png`;
  const text = [t("post", { year }), [spec.eyebrow, spec.title?.replace(/\n/g, "")].filter(Boolean).join(" "), `${t("hashtag", { year })} #${brand.tag}`].join("\n");

  useEffect(() => {
    let alive = true, url = "";
    setStatus("");
    setManual(false);
    setImage(null);
    setFailed(false);
    const current = page.share(hide);
    (async () => {
      const names = photosOf(current);
      const chapters = full ? deck.map(p => ({ key: p.key, scene: p.scene, spec: p.share(hide) })) : undefined;
      const [linked, loaded] = await Promise.all([
        linkFor?.({ spec: current, tall, scene: page.tone, ramp, lang: lang === "zh" ? "zh" : "ja", year }, chapters).catch(() => null),
        Promise.all(names.map(async (name) => [name, photo(name) ? await loadPhoto(photo(name)) : null] as const)),
      ]);
      if (!alive) return;
      const blob = await renderReplayShare(current, tall, { qr: linked?.qr, scene, ramp, lang, locale, year, hashtag: t("hashtag", { year }), photos: new Map(loaded) });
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
      setImage({ blob, url, id, link: linked?.url, qr: !!linked?.qr });
    })().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [linkFor, id, full, deck, page, hide, tall, scene, ramp, lang, locale, year, t, photo]);

  const copyLink = async (saved = false) => {
    if (!image?.link) return;
    try {
      await navigator.clipboard.writeText(image.link);
      setManual(false);
      setStatus(t(saved ? "shLinkSaved" : full ? "shFullCopied" : "shLinkCopied"));
    } catch {
      setManual(true);
      setStatus(t("shManual"));
    }
  };
  const caption = full ? [t("post", { year }), t("hashtag", { year }) + " #" + brand.tag].join("\n") : text;
  const share = async () => {
    if (!image) return;
    const options = { filename, title: t("post", { year }), text: caption, url: image.link };
    const result = await shareOrDownloadImage(image.blob, options);
    if (result === "downloaded") {
      if (image.link) await copyLink(true);
      else setStatus(t("shSaved"));
    }
  };
  const save = () => {
    if (!image) return;
    const a = document.createElement("a");
    a.href = image.url;
    a.download = filename;
    a.click();
    setStatus(t("shSaved"));
  };
  const copyCaption = async () => {
    if (!image?.link) return;
    try {
      await navigator.clipboard.writeText(caption + "\n" + image.link);
      setStatus(t("shTextCopied"));
    } catch {
      setManual(true);
      setStatus(t("shManual"));
    }
  };
  const chip = (on: boolean) => `mr-btn${on ? " mr-main" : ""}`;

  return (
    <ReplayDialog className="mr-sheet" onClose={onClose} label={t(full ? "shFullTitle" : "shTitle")}>
      <div className="mr-album">
        <div className="mr-sheet-title">
          <h2>{full ? t("shFullTitle") : index < deck.length ? t("shTitle") : t("collection")} {!full && <small>{index + 1} / {options.length}</small>}</h2>
          <button type="button" className="mr-btn" onClick={onClose} aria-label={t("close")}><X size={16} /></button>
        </div>
        {linkFor && <div className="mr-scope" role="group" aria-label={t("shareLink")}>
          <button type="button" aria-pressed={full} onClick={() => setFull(true)}>{t("shFull", { n: deck.length })}</button>
          <button type="button" aria-pressed={!full} onClick={() => setFull(false)}>{t("shPage")}</button>
        </div>}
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
        {linkFor && <div className="mr-share-caption">
          <p>{caption}</p>
        </div>}
        <div className="mr-preview">
          {brand.canvasPreview && <canvas ref={canvas} role="img" aria-label={text.split("\n").slice(0, 2).join(" ")} hidden={!image} />}
          {failed ? <p role="alert" style={{ color: "#e11d48", fontSize: 14 }}>{t("shFailed")}</p>
            : image ? brand.canvasPreview ? null : <img src={image.url} alt={text.split("\n").slice(0, 2).join(" ")} />
            : <p role="status" style={{ fontSize: 14, opacity: 0.7 }}>{t("shMaking")}</p>}
        </div>
        <div className="mr-share-actions">
          {linkFor && <>
            <div className="mr-link-row">
              <Link2 size={15} />
              <input type="text" readOnly aria-label={t("shareLink")} value={image?.link ?? ""} placeholder={image ? t("shLinkError") : t("loading")} onFocus={e => e.target.select()} />
              {image?.link && <a href={image.link} target="_blank" rel="noopener noreferrer" aria-label={t(full ? "shOpenStory" : "shOpenLink")}>{t("shPreview")} ↗</a>}
            </div>
            <p className="mr-link-note">{image && !image.link ? t("shLinkError") : t(full ? "shFullNote" : "shLinkNote")}
              {image?.link && !image.qr && " " + t("shNoQR")}</p>
          </>}
          <div className="mr-share-main">
            <button type="button" className="mr-btn mr-main" onClick={share} disabled={!image}><Share2 size={16} />{t(image?.link ? "shWithLink" : "shShare")}</button>
            {linkFor && <button type="button" className="mr-btn mr-copy-link" onClick={() => copyLink()} disabled={!image?.link}><Link2 size={17} />{t("shLink")}</button>}
          </div>
          <MiguriSocialActions key={id} image={image} link={image?.link} text={caption} language={lang === "zh" ? "zh" : "ja"}
            filename={filename} onStatus={setStatus} />
          <div className="mr-share-more">
            <button type="button" className="mr-btn" onClick={save} disabled={!image}><Download size={15} />{t("shSave")}</button>
            {typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function" && <button type="button" className="mr-btn" disabled={!image}
              onClick={async () => image && setStatus(await copyImage(image.blob) ? t("copied") : t("shCopyFailed"))}><Copy size={15} />{t("copy")}</button>}
            <button type="button" className="mr-btn" onClick={copyCaption} disabled={!image?.link}>{t("shCaption")}</button>
          </div>
          <p className="mr-link-note" role="status">{status || (hide ? t("shHideNote") : t("shNote"))}</p>
          {manual && image?.link && <textarea aria-label={t("shLink")} readOnly value={caption + "\n" + image.link} onFocus={e => e.target.select()} />}
        </div>
      </div>
    </ReplayDialog>
  );
}
