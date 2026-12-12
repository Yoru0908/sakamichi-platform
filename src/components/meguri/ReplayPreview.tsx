// Preview branch only. No account, history API, extension import, or activity beacon.
import { useCallback, useEffect, useState } from "react";
import { Film, Play } from "lucide-react";
import { findMemberImageEntry, getMemberImageUrl, type MemberImagesMap } from "@/utils/member-images";
import { proxyImageUrl } from "@/utils/proxy-image";
import { canExportReplayVideo } from "./MiguriReplayVideo";
import ReplayPlayer from "./ReplayPlayer";
import type { ReplayEntry } from "./replay-source";

const cast = ["山川宇衣", "村井優", "谷口愛季", "山下瞳月", "的野美青"];
function sample(id: string, date: string, member: string, slot: number, won: number, extra: Partial<ReplayEntry> = {}): ReplayEntry {
  return {
    id, date, member, slot, group: "sakurazaka", category: "個別ミーグリ", source: "fortunemusic",
    eventTitle: "ミーグリ · SAMPLE", eventSlug: "sample", tickets: won, appliedTickets: won + 12,
    status: "won", wonTickets: won, ...extra,
  };
}
const entries = [
  ...cast.map((member, i) => sample("sample-" + i, "2026-0" + (i + 1) + "-15", member, 1 + i, [64, 25, 12, 6, 3][i])),
  sample("summer", "2026-06-07", cast[0], 2, 8),
  sample("fall", "2026-09-20", cast[0], 3, 6),
  sample("winter", "2026-12-05", cast[0], 4, 3),
  sample("prior", "2025-11-08", cast[1], 1, 5),
  sample("real", "2026-06-21", cast[0], 4, 15, { category: "リアミ", eventTitle: "リアルミーグリ · SAMPLE", venue: "京都パルスプラザ" }),
  sample("sign", "2026-08-08", cast[2], 0, 1, { category: "サイン会", signLots: 1 }),
];
const loadLives = async () => [{ id: "live", date: "2026-07-01", title: "夏のライブ · SAMPLE" }];

export default function ReplayPreview() {
  const [language, play] = useState<"zh" | "ja" | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [images, setImages] = useState<MemberImagesMap>({});
  useEffect(() => {
    canExportReplayVideo().then(setSupported);
    fetch("/data/member-images.json", { credentials: "omit" }).then(r => r.json())
      .then(data => setImages(data.images ?? data)).catch(() => {});
  }, []);
  const photo = useCallback((name: string) => proxyImageUrl(getMemberImageUrl(findMemberImageEntry(images, name))) ?? "", [images]);
  return <main className="min-h-dvh px-6 py-12 grid place-items-center bg-[#fdf4f7] text-[#3d2431]">
    <section className="max-w-sm">
      <p className="font-bold tracking-widest text-sm">46log　/　SAMPLE</p>
      <h1 className="mt-6 font-black text-3xl">ミーグリ<br/><em className="font-serif text-7xl">Replay</em></h1>
      <p className="mt-7 text-base leading-relaxed">这 14 页使用虚构记录，无需登录。点「生成图片」可以选任意一页。在线上见面榜点名字，还能查看成员收藏卡。</p>
      <p role="status" className="flex items-start gap-3 border-y border-dashed border-[#be90a5] py-5 my-6 leading-relaxed">
        <Film aria-hidden="true" className="shrink-0 mt-1" size={18} />
        {supported === null ? "正在检查视频编码支持…" : supported ? "打开回放，点底部「视频」，选完整回放或仅当前页。生成时请保持页面在前台。" : "当前浏览器未通过视频编码检测。可切换到新版 Safari 或 Chrome 重试，也可以分享单页图片。"}
      </p>
      <div className="flex flex-wrap gap-3">
        <button className="flex items-center justify-center gap-2 font-bold rounded-full bg-[#3d2431] px-5 py-3 text-white" onClick={() => play("zh")}><Play size={16}/>播放中文示例</button>
        <button className="font-bold rounded-full border px-5 py-3" onClick={() => play("ja")}>日本語で再生</button>
      </div>
    </section>
    {language && <ReplayPlayer language={language} entries={entries} year={2026} loadLives={loadLives} photo={photo} onClose={() => play(null)} />}
  </main>;
}
