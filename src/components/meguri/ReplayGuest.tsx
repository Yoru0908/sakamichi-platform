import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import { drawReplayFrame, loadPhoto, photosOf, sceneOf, type ShareContext } from "./miguri-replay-share";
import { loadMemberImages, memberPhoto } from "./replay-photos";
import { decodeStory, type StoryChapter } from "./replay-link";
import { replayTranslator } from "./replay-copy";
import ReplayPlayer from "./ReplayPlayer";

// Guests receive display fields only. Reuse the video frame renderer and the
// player's navigation, transitions and accessibility without calling private APIs.
function Slide({ chapter, context }: { chapter: StoryChapter; context: ShareContext }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState(0);
  useEffect(() => {
    let active = true;
    const names = photosOf(chapter.spec).filter(name => !context.photos.has(name));
    if (names.length) void loadMemberImages().then(map => {
      if (!active) return;
      for (const name of names) {
        const url = memberPhoto(map, name);
        if (!url) continue;
        void loadPhoto(url).then(image => {
          context.photos.set(name, image);
          if (active) setImages(count => count + 1);
        });
      }
    });
    return () => { active = false; };
  }, [chapter, context]);
  const started = useRef<number | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const render = (now: number) => {
      started.current ??= now;
      const k = reduced ? 1 : Math.min(1, (now - started.current) / 1650);
      drawReplayFrame(ctx, chapter.spec, true, context, k);
      if (k < 1) frame = requestAnimationFrame(render);
    };
    render(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [chapter, context, images]);
  const s = chapter.spec;
  const label = [s.eyebrow, s.title, s.big && s.big.value + s.big.unit, s.sub,
    ...s.tiles?.map(t => t.label + t.value + t.unit) ?? [], ...s.chips ?? [],
    ...s.rows?.map(row => row.label + (s.hideValues ? "" : row.value)) ?? [], ...s.list?.flat() ?? [], s.note,
  ].filter(Boolean).join("  ·  ");
  return <canvas className="mr-guest-frame" width={1080} height={1920} ref={ref} role="img" aria-label={label} />;
}

export async function prepareGuest(hash: string) {
  const { year, lang, ramp, chapters } = await decodeStory(hash);
  const t = replayTranslator(lang);
  const locale = lang === "zh" ? "zh-CN" : "ja-JP";
  const photos: ShareContext["photos"] = new Map();
  const pages = chapters.map(chapter => {
    const context = { year, lang, locale, photos, ramp, scene: sceneOf(chapter.scene, ramp), hashtag: t("hashtag", { year }), playback: true };
    return {
      key: chapter.key, scene: chapter.scene, share: () => chapter.spec,
      body: () => <Slide chapter={chapter} context={context} />,
    };
  });
  return (container: HTMLElement) => {
    const root = createRoot(container);
    document.documentElement.lang = locale;
    root.render(<ReplayPlayer guest={{ pages, ramp }} entries={[]} year={year} language={lang}
      loadLives={async () => null} photo={() => ""} onClose={() => { location.hash = ""; }} />);
    return () => root.unmount();
  };
}
