import { findMemberImageEntry, getMemberImageUrl, type MemberImagesMap } from "@/utils/member-images";
import { proxyImageUrl } from "@/utils/proxy-image";
let memberImages: Promise<MemberImagesMap> | null = null;
export const loadMemberImages = () =>
  (memberImages ??= fetch("/data/member-images.json")
    .then((response) => (response.ok ? response.json() : {}))
    .then((data: { images?: MemberImagesMap } | MemberImagesMap) => (("images" in data && data.images ? data.images : data) as MemberImagesMap))
    .catch(() => { memberImages = null; return {}; }));

export const memberPhoto = (images: MemberImagesMap, name: string) =>
  proxyImageUrl(getMemberImageUrl(findMemberImageEntry(images, name))) ?? "";
