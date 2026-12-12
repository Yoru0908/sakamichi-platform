import { useCallback, useEffect, useState } from "react";
import type { MiguriEntry } from "@/utils/auth-api";
import { useLanguage } from "@/i18n/use-language";
import { findMemberImageEntry, getMemberImageUrl, type MemberImagesMap } from "@/utils/member-images";
import { proxyImageUrl } from "@/utils/proxy-image";
import ReplayPlayer from "./ReplayPlayer";
import { loadLiveRecords } from "./miguri-lives";
type Props = { entries: MiguriEntry[]; year: number; onClose: () => void };
let memberImages: Promise<MemberImagesMap> | null = null;
const loadMemberImages = () =>
  (memberImages ??= fetch("/data/member-images.json")
    .then((response) => (response.ok ? response.json() : {}))
    .then((data: { images?: MemberImagesMap } | MemberImagesMap) => (("images" in data && data.images ? data.images : data) as MemberImagesMap))
    .catch(() => { memberImages = null; return {}; }));

export default function MiguriReplay({ entries, year, onClose }: Props) {
  const language = useLanguage();
  const [images, setImages] = useState<MemberImagesMap>({});
  useEffect(() => {
    let alive = true;
    loadMemberImages().then((map) => alive && setImages(map));
    return () => { alive = false; };
  }, []);
  const photo = useCallback((name: string) => proxyImageUrl(getMemberImageUrl(findMemberImageEntry(images, name))) ?? "", [images]);
  return <ReplayPlayer entries={entries} year={year} onClose={onClose} language={language} photo={photo} loadLives={loadLiveRecords} />;
}
