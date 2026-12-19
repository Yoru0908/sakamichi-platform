import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useLanguage } from "@/i18n/use-language";
import { miguriTranslator } from "@/i18n/miguri";
import {
  openMiguriExtensionOptions,
  orderCheckNotice,
  pingMiguriExtension,
  subscribeMiguriExtension,
  type MiguriOrderCheck,
} from "./miguri-extension";

/**
 * Unverified Music wins, with the way out. The extension reports whether its order check is on;
 * an extension that cannot (or none) keeps the earlier plain text.
 */
export default function OrderCheckNotice({ count, legacy }: { count: number; legacy: number }) {
  const tr = miguriTranslator(useLanguage());
  const [orderCheck, setOrderCheck] = useState<MiguriOrderCheck | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeMiguriExtension((event) => {
      if (event.type === "ORDER_CHECK") setOrderCheck(event.orderCheck);
    });
    // The setting changes on the extension's options page, in another tab: ask again on return.
    const refresh = () => { if (document.visibilityState === "visible") pingMiguriExtension(); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  if (count <= 0) return null;
  const legacyLine = legacy > 0 && (
    <span className="block">{tr("musicLegacy", { n: legacy, yen: (legacy * 1200).toLocaleString("ja-JP") })}</span>
  );
  const notice = orderCheckNotice(orderCheck);
  if (notice === "legacy") {
    return (
      <p className="text-xs leading-5 text-[var(--text-secondary)]">
        {tr("musicUnverified", { n: count })}
        {legacyLine}
      </p>
    );
  }

  return (
    <div role="status" className="flex flex-col gap-3 rounded-xl border border-amber-500 bg-amber-50 p-4 text-amber-900 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100">
      <div className="flex items-start gap-3">
        <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
        <div className="flex flex-col gap-1">
          <strong className="text-sm">{tr("orderCheckTitle", { n: count })}</strong>
          <span className="text-xs leading-5">
            {tr("orderCheckExcluded")}
            {legacyLine}
          </span>
        </div>
      </div>
      {notice === "off" && (
        <>
          <p className="text-xs leading-5">
            <span className="mr-2 inline-block rounded-full border border-amber-500 bg-[var(--bg-primary)] px-2.5 py-0.5 font-medium">{tr("orderCheckOff")}</span>
            {tr("orderCheckOffBody")}
          </p>
          <div>
            <button
              type="button"
              onClick={openMiguriExtensionOptions}
              className="min-h-11 rounded-lg bg-[var(--color-brand-nogi)] px-4 text-sm font-bold text-white transition-colors hover:bg-[var(--color-brand-nogi-dark)]"
            >
              {tr("orderCheckOpen")}
            </button>
          </div>
        </>
      )}
      {notice === "pending" && <p className="text-xs leading-5">{tr("orderCheckPending")}</p>}
      {notice === "left" && <p className="text-xs leading-5">{tr("orderCheckLeft", { n: count, orders: orderCheck?.last?.orders ?? 0 })}</p>}
    </div>
  );
}
