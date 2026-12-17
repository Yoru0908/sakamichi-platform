import { useState } from "react";
import { copyText, shareOrDownloadImage } from "../seichi/route-share";
import { useLanguage } from "@/i18n/use-language";
import { REDNOTE_POST_URL, shareRednotePhoto } from "./rednote-share";
import "./miguri-social.css";

const copy = {
  zh: {
    rednote: "发小红书",
    saveFirst: "请先保存图片",
    shareInstead: "没打开？用系统分享图片",
    pasteInApp: "文案和链接已复制，请在小红书选图并粘贴。",
    choose: "请选择小红书。文案和链接会同时复制，发帖时可粘贴。",
    noteCopied: "已复制文案和链接，可在小红书发布页粘贴。",
    noteManual: "自动复制失败，请手动复制下方文案和链接。",
    cancelled: "已取消分享，文案和链接已复制。",
    sites: ["微博", "小红书", "QQ"], picker: "请在系统分享面板选择",
    paste: "链接已带入，请粘贴已复制的图片。",
    saved: "已下载图片，请在发布页添加图片。",
    manual: "请添加下载的图片，再粘贴下方文案和链接。",
    ready: "已下载图片并复制文案和链接，请在发布页添加图片并粘贴。",
    label: "分享文案和链接",
  },
  ja: {
    rednote: "小紅書に投稿",
    saveFirst: "先に画像を保存",
    shareInstead: "開かない場合は画像を共有",
    pasteInApp: "本文とリンクをコピーしました。小紅書で画像を選び、貼り付けてください。",
    choose: "共有シートで小紅書を選んでください。投稿文とリンクをコピーします。",
    noteCopied: "小紅書の投稿画面でコピーした本文とリンクを貼り付けてください。",
    noteManual: "下の本文とリンクを手動でコピーしてください。",
    cancelled: "共有をキャンセルしました。本文とリンクはコピー済みです。",
    sites: ["Weibo", "小紅書", "QQ"], picker: "共有シートで選択してください · ",
    paste: "リンクと一緒にコピー済みの画像を貼り付けてください。",
    saved: "保存した画像を投稿画面に追加してください。",
    manual: "保存した画像と下の投稿文・リンクを追加してください。",
    ready: "画像を保存し、投稿文とリンクをコピーしました。画像を追加して貼り付けてください。",
    label: "投稿文とリンク",
  },
  en: {
    rednote: "Post to Rednote",
    saveFirst: "Save image first",
    shareInstead: "App didn’t open? Share the image instead",
    pasteInApp: "Caption and link copied. Choose your photo in Rednote and paste.",
    choose: "Choose Rednote. The caption and link will be copied for pasting.",
    noteCopied: "Paste the copied caption and link in Rednote.",
    noteManual: "Copy the caption and link below manually.",
    cancelled: "Sharing cancelled. Caption and link copied.",
    sites: ["Weibo", "Rednote", "QQ"], picker: "Choose this app in the share sheet · ",
    paste: "Paste the copied image alongside the link.",
    saved: "Attach the downloaded image to the post.",
    manual: "Attach the downloaded image and paste the caption and link below.",
    ready: "Image downloaded. Attach it and paste the copied caption and link.",
    label: "Caption and link",
  },
};

export async function copyImage(blob: Blob) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch { return false; }
}

const sites = ["weibo", "rednote", "qq"] as const;
type Site = typeof sites[number];
type Props = {
  image: { blob: Blob; url: string } | null; link?: string; text: string; filename: string;
  language?: "zh" | "ja"; onStatus: (status: string) => void;
};

// The app link opens the composer. Its separate share-sheet fallback can pass the local photo.
export default function MiguriSocialActions({ image, link, text, filename, language, onStatus }: Props) {
  const current = useLanguage();
  const labels = copy[language ?? current];
  const [manual, setManual] = useState<string>();
  const [attempted, setAttempted] = useState<string>();
  const caption = [text, link].filter(Boolean).join("\n");
  const touch = typeof window !== "undefined" && (matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
  const openRednote = () => {
    // Leave native link activation in the tap event, even if copying is slow or denied.
    setAttempted(image?.url);
    setManual(undefined);
    onStatus("");
    void copyText(caption).then(copied => {
      if (!copied) setManual(caption);
      onStatus(copied ? labels.pasteInApp : labels.noteManual);
    });
  };
  const post = async (site: Site) => {
    if (!image || !link) return;
    setManual(undefined);
    if (site !== "rednote") setAttempted(undefined);
    const title = text.split("\n")[0];
    const download = () => {
      const a = document.createElement("a");
      a.href = image.url;
      a.download = filename;
      a.click();
    };
    const file = new File([image.blob], filename, { type: "image/png" });
    if (site === "rednote" && touch) {
      onStatus(labels.choose);
      const { result, copied } = await shareRednotePhoto(file, caption, copyText);
      if (result === "cancelled") { onStatus(copied ? labels.cancelled : ""); return; }
      if (result === "fallback") download();
      if (!copied) setManual(caption);
      onStatus(result === "fallback" ? (copied ? labels.ready : labels.manual) : (copied ? labels.noteCopied : labels.noteManual));
      return;
    }
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      onStatus(labels.picker + labels.sites[sites.indexOf(site)]);
      const result = await shareOrDownloadImage(image.blob, { filename, title, text, url: link });
      if (result !== "downloaded") { onStatus(""); return; }
    } else if (site !== "rednote") {
      const url = site === "weibo"
        ? "https://service.weibo.com/share/share.php?" + new URLSearchParams({ url: link, title: text })
        : "https://connect.qq.com/widget/shareqq/index.html?" + new URLSearchParams({ url: link, title, summary: text });
      const copied = copyImage(image.blob);
      window.open(url, "_blank", "noopener,noreferrer");
      if (await copied) onStatus(labels.paste);
      else { download(); onStatus(labels.saved); }
      return;
    } else {
      // Rednote does not accept prefilled captions. Hand the user the file and text separately.
      const copied = copyText(caption);
      download();
      window.open("https://creator.xiaohongshu.com/publish/publish?from=menu&target=image", "_blank", "noopener,noreferrer");
      if (await copied) { onStatus(labels.ready); return; }
      setManual(caption);
      onStatus(labels.manual);
      return;
    }
    if (await copyText(caption)) onStatus(labels.ready);
    else { setManual(caption); onStatus(labels.manual); }
  };
  return <>
    <div className="mg-social">
      {sites.map((site, index) => site === "rednote" && touch && image && link
        ? <a key={site} data-share={site} href={REDNOTE_POST_URL} data-astro-reload rel="external noreferrer" onClick={openRednote}>
            <strong>{labels.rednote} <span aria-hidden="true">↗</span></strong>
            <small>{labels.saveFirst}</small>
          </a>
        : <button type="button" key={site} data-share={site} disabled={!image || !link} onClick={() => post(site)}>
            {labels.sites[index]} <span aria-hidden="true">↗</span>
          </button>)}
    </div>
    {touch && image && link && attempted === image.url && (
      <button type="button" className="mg-rednote-fallback" onClick={() => post("rednote")}>{labels.shareInstead}</button>
    )}
    {manual && manual === caption && <textarea readOnly aria-label={labels.label} value={manual} onFocus={e => e.target.select()} />}
  </>;
}
