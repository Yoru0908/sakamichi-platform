// Public Capa publishing link. Never append a personal Replay URL, file or draft options.
export const REDNOTE_POST_URL = "xhsdiscover://post";

// Keep text and URLs out of the native payload so photo-only targets remain eligible.
// Start both operations in the tap handler. Waiting for clipboard permission first
// can lose the user activation required to open the share sheet on mobile.
export async function shareRednotePhoto(
  file: File, caption: string, copy: (text: string) => Promise<boolean>,
  web: Pick<Navigator, "share" | "canShare"> = navigator,
) {
  const payload = { files: [file] };
  const copied = copy(caption).catch(() => false);
  let result: "shared" | "cancelled" | "fallback" = "fallback";
  try {
    if (web.share && web.canShare?.(payload)) {
      await web.share(payload);
      result = "shared";
    }
  } catch (error) {
    if ((error as DOMException)?.name === "AbortError") result = "cancelled";
  }
  return { result, copied: await copied };
}
