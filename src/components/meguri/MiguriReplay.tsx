import { useCallback, useEffect, useState } from "react";
import { ledgerTotals, type MiguriEntry } from "@/utils/auth-api";
import { useLanguage } from "@/i18n/use-language";
import type { MemberImagesMap } from "@/utils/member-images";
import { loadMemberImages, memberPhoto } from "./replay-photos";
import { linkForSnapshot } from "./replay-link";
import ReplayPlayer from "./ReplayPlayer";
import { loadLiveRecords } from "./miguri-lives";
import { summarizeLedger } from '../events/ledger';

async function loadSpending(year: number) {
  const res = await ledgerTotals();
  if (!res.success || !res.data) return null;
  const summary = summarizeLedger(res.data.totals, String(year));
  return summary.count ? summary : null;
}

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
  return <ReplayPlayer startLink={startLink} linkFor={linkForSnapshot} entries={entries} year={year} onClose={onClose} language={language} photo={photo} loadLives={loadLiveRecords} loadSpending={loadSpending} />;
}
