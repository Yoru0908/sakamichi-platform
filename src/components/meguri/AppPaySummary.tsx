import { useEffect, useState } from "react";
import { appPayTotals, clearAppPay, type AppPayLedger } from "@/utils/auth-api";
import type { MiguriTranslate } from "@/i18n/miguri";

const titles: Record<string, string> = {
  sakukoi: "サクコイ", hinakoi: "ひなこい", unisonair: "UNI’S ON AIR",
  nogikoi: "乃木恋", nogifes: "乃木フェス", nogifra: "乃木坂的フラクタル",
};
const yen = (amount: number) => "¥" + amount.toLocaleString("ja-JP");

// Keep purchases out of Miguri entries, public shares and Replay projections.
export default function AppPaySummary({ tr, revision }: { tr: MiguriTranslate; revision: number }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<AppPayLedger>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [year, setYear] = useState("");
  useEffect(() => {
    if (!open) return;
    let live = true;
    setData(undefined);
    setFailed(false);
    setBusy(true);
    appPayTotals().then(result => {
      if (!live) return;
      setBusy(false);
      if (result.success && Array.isArray(result.data?.totals)) setData(result.data);
      else setFailed(true);
    });
    return () => { live = false; };
  }, [open, revision]);
  const clear = async () => {
    if (!data || busy || !window.confirm(tr("payClearConfirm"))) return;
    setBusy(true);
    const result = await clearAppPay(data.owner);
    setBusy(false);
    setFailed(!result.success);
    if (result.success) { setData({ ...data, totals: [] }); setYear(""); }
  };
  const rows = data?.totals || [];
  const years = Array.from(new Set(rows.map(item => item.year)));
  const games = new Map<string, {count: number; yen: number}>();
  let total = 0;
  for (const row of rows) {
    if (year && year !== row.year) continue;
    const item = games.get(row.game) || {count: 0, yen: 0};
    item.count += row.count;
    item.yen += row.yen;
    games.set(row.game, item);
    total += row.yen;
  }
  return <>
    <button type="button" className="mg-text-action" aria-expanded={open} aria-controls="mg-pay-details"
      onClick={() => { setOpen(!open); setYear(""); }}>
      {open ? tr("payHide") : tr("payView")}{!open && revision > 0 && " ✓"}
    </button>
    <div id="mg-pay-details" hidden={!open} aria-live="polite">
      {busy && tr("checking")}
      {failed && tr("payError")}
      {data && !rows.length && tr("payEmpty")}
      {data && rows.length > 0 && <>
        <div className="mg-pay-line">
          <select className="mg-picker" value={year} onChange={e => setYear(e.target.value)} aria-label={tr("periodLabel")}>
            <option value="">{tr("payAll")}</option>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <strong>{yen(total)}</strong>
        </div>
        {[...games].sort((a,b) => b[1].yen - a[1].yen).map(([id, item]) =>
          <div className="mg-pay-line" key={id}>
            <span>{titles[id]} · {tr("payCount", { n: item.count })}</span><b>{yen(item.yen)}</b>
          </div>)}
        <p>{tr("payNote")}</p>
        <button type="button" className="mg-text-action" disabled={busy} onClick={clear}>{tr("payClear")}</button>
      </>}
    </div>
  </>;
}
