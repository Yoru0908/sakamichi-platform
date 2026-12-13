import { useCallback, useEffect, useState } from "react";
import type { MiguriEntry } from "@/utils/auth-api";
import { useLanguage } from "@/i18n/use-language";
import type { MemberImagesMap } from "@/utils/member-images";
import { loadMemberImages, memberPhoto } from "./replay-photos";
import { linkForSnapshot } from "./replay-link";
import ReplayPlayer from "./ReplayPlayer";
import { loadLiveRecords } from "./miguri-lives";
type Props = { startLink?: boolean; entries: MiguriEntry[]; year: number; onClose: () => void };
export default function MiguriReplay({ startLink, entries, year, onClose }: Props) {
  const language = useLanguage();
  const [images, setImages] = useState<MemberImagesMap>({});
  useEffect(() => {
    let alive = true;
    loadMemberImages().then((map) => alive && setImages(map));
    return () => { alive = false; };
  }, []);
  const photo = useCallback((name: string) => memberPhoto(images, name), [images]);
  return <ReplayPlayer startLink={startLink} linkFor={linkForSnapshot} entries={entries} year={year} onClose={onClose} language={language} photo={photo} loadLives={loadLiveRecords} />;
}
