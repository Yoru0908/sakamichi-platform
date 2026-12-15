import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useLanguage } from '@/i18n/use-language';
import type { Language } from '@/stores/language';

// One-time popup (2026-10-28): desktop only, marked seen as soon as it shows. Bump the id for the next one.
const STORAGE_KEY = 'feature-announcement-seen';
const ANNOUNCEMENT_ID = 'miguri-sync-1.1.29.5-2026-12-15';
const DESKTOP = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';

const COPY: Record<Language, { title: string; lead: string; points: string[]; note: string; go: string; close: string; x: string }> = {
  zh: {
    title: 'Music 履历已更新：请再同步一次',
    lead: 'Music 的中签数和保有数现在分开统计。',
    points: ['中签率按抽选结果计算。只有已核实付款或保有的券才计入持券和金额。', '官方站点繁忙时扩展会自动等待并重试。请更新到扩展 1.1.29.5，再到「咪咕力管理」同步 Music。'],
    note: '已付款但没使用的券仍计入。Meets 的应募费用计算方式不变。',
    go: '去同步',
    close: '知道了',
    x: '关闭',
  },
  ja: {
    title: 'Music 履歴を修正しました：もう一度同期してください',
    lead: 'Music の当選数と保有数を分けて集計します。',
    points: ['当選率は抽選結果から算出し、保有枚数と金額には入金または保有を確認できた分だけを含めます。', '公式サイトが混み合ったときは自動で待って再試行します。拡張機能を 1.1.29.5 に更新し、「ミーグリ管理」で Music を再同期してください。'],
    note: '支払い済みの未使用券も含みます。Meets の応募費用の計算方法は変わりません。',
    go: '同期する',
    close: 'OK',
    x: '閉じる',
  },
  en: {
    title: 'Music history fixed: please sync again',
    lead: 'Music now separates lottery wins from ticket holdings.',
    points: ['Win rates use the original draw. Only confirmed payments or holdings count toward tickets and spending.', 'The extension now waits and retries when the official site is busy. Update to 1.1.29.5 and sync Music again in Miguri Manager.'],
    note: 'Paid tickets still count if unused. Meets application costs are unchanged.',
    go: 'Go sync',
    close: 'Got it',
    x: 'Close',
  },
};

function claim() {
  try {
    if (localStorage.getItem(STORAGE_KEY) === ANNOUNCEMENT_ID) return false;
    localStorage.setItem(STORAGE_KEY, ANNOUNCEMENT_ID);
    return true;
  } catch {
    return false;
  }
}

export default function FeatureAnnouncement() {
  const lang = useLanguage();
  const [open, setOpen] = useState(false);
  const copy = COPY[lang] || COPY.zh;

  useEffect(() => {
    if (window.matchMedia(DESKTOP).matches && claim()) setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 py-6" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feature-announcement-title"
        className="relative w-full max-w-md rounded-3xl border border-[var(--border-primary)] bg-[var(--bg-primary)] p-7 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-secondary)]"
          aria-label={copy.x}
        >
          <X size={18} />
        </button>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-secondary)] text-[var(--color-brand-nogi)]">
          <RefreshCw size={22} />
        </div>
        <h2 id="feature-announcement-title" className="mt-4 text-xl font-bold text-[var(--text-primary)]">
          {copy.title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{copy.lead}</p>
        <ul className="mt-3 space-y-1.5 text-sm leading-6 text-[var(--text-primary)]">
          {copy.points.map((point) => (
            <li key={point} className="flex gap-2">
              <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-brand-nogi)]" />
              {point}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-5 text-[var(--text-tertiary)]">{copy.note}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-primary)] px-4 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)]"
          >
            {copy.close}
          </button>
          <a
            href="/miguri/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--text-primary)] px-4 text-sm font-bold text-[var(--bg-primary)] transition-opacity hover:opacity-85"
          >
            {copy.go}
          </a>
        </div>
      </div>
    </div>
  );
}
