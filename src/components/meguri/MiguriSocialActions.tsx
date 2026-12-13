import { useState } from "react";
import { copyText, shareOrDownloadImage } from "../seichi/route-share";
import { useLanguage } from "@/i18n/use-language";
import "./miguri-social.css";

const copy = {
  zh: {
    sites: ["微博", "小红书", "QQ"], picker: "请在系统分享面板选择",
    paste: "链接已带入，请粘贴已复制的图片。",
    saved: "已下载图片，请在发布页添加图片。",
    manual: "请添加下载的图片，再粘贴下方文案和链接。",
    ready: "已下载图片并复制文案和链接，请在发布页添加图片并粘贴。",
    label: "分享文案和链接",
  },
  ja: {
    sites: ["Weibo", "小紅書", "QQ"], picker: "共有シートで選択してください · ",
    paste: "リンクと一緒にコピー済みの画像を貼り付けてください。",
    saved: "保存した画像を投稿画面に追加してください。",
    manual: "保存した画像と下の投稿文・リンクを追加してください。",
    ready: "画像を保存し、投稿文とリンクをコピーしました。画像を追加して貼り付けてください。",
    label: "投稿文とリンク",
  },
  en: {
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

// The system sheet controls app selection. Web composers cannot read a local blob URL.
export default function MiguriSocialActions({ image, link, text, filename, language, onStatus }: Props) {
  const current = useLanguage();
  const labels = copy[language ?? current];
  const [manual, setManual] = useState<string>();
  const caption = [text, link].filter(Boolean).join("\n");
  const post = async (site: Site) => {
    if (!image || !link) return;
    setManual(undefined);
    const title = text.split("\n")[0];
    const download = () => {
      const a = document.createElement("a");
      a.href = image.url;
      a.download = filename;
      a.click();
    };
    const file = new File([image.blob], filename, { type: "image/png" });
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
      if (!matchMedia("(pointer: coarse)").matches) {
        window.open("https://creator.xiaohongshu.com/publish/publish?from=menu&target=image", "_blank", "noopener,noreferrer");
      }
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
      {sites.map((site, index) => <button type="button" key={site} data-share={site} disabled={!image || !link} onClick={() => post(site)}>
        {labels.sites[index]} <span aria-hidden="true">↗</span>
      </button>)}
    </div>
    {manual && manual === caption && <textarea readOnly aria-label={labels.label} value={manual} onFocus={e => e.target.select()} />}
  </>;
}
