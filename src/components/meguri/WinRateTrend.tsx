import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TrendingUp } from "lucide-react";
import { pivotWinRate, type WinRateCell, type WinRatePoint, type WinRateTrend as Trend } from "./meguri-helpers";
import { useLanguage } from "@/i18n/use-language";
import { miguriTranslator, type MiguriTranslate } from "@/i18n/miguri";

const membersOf = (cell: WinRateCell) => cell.members ?? [cell.member];

type Cut = "member" | "slot";
type Tab = "releases" | "members" | "schedule";
type Line = { key: string; name: string; color: string; points: Array<WinRatePoint | null>; dashed?: boolean };
type Column = { key: string; label: string; color?: string };
/** `group` heads a block of rows (one single / venue), `subtotal` closes it. */
type Row = {
  key: string;
  label: string;
  sub?: string;
  points: Array<WinRatePoint | null>;
  kind?: "group" | "subtotal";
  active?: boolean;
  onSelect?: () => void;
};

const OVERALL_COLOR = "#64748b";
const NO_SLOT_COLOR = "#94a3b8";
const LINE_COLORS = ["#6366f1", "#ec4899", "#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6"];
const COLUMN_PX = 76;
const DEFAULT_MEMBERS = 3;

const rate = (point: WinRatePoint) => Math.min(1, point.won / point.applied);
const percent = (value: number) => `${Math.round(value * 100)}%`;
const slotLabel = (slot: number, tr: MiguriTranslate) => (slot > 0 ? tr("slotN", { n: slot }) : tr("noSlotTrend"));
/** 日月火… for zh / ja (one character each), Sun,Mon,… for en. */
const weekday = (tr: MiguriTranslate, day: number) => { const names = tr("weekdays"); return (names.includes(",") ? names.split(",") : [...names])[day]; };
const slotColor = (slot: number) => (slot > 0 ? LINE_COLORS[(slot - 1) % LINE_COLORS.length] : NO_SLOT_COLOR);
const bySlot = (left: number, right: number) => (left || 99) - (right || 99);
const byDate = (left: string, right: string) => (left || "9999").localeCompare(right || "9999");

/** 京都パルスプラザ → 京都, 東京ビッグサイト → 東京, 幕張メッセ → 幕張; names without a leading place stay whole. */
const shortVenue = (venue: string) => venue.match(/^\p{Script=Han}{2,}/u)?.[0] ?? venue;

function dateLabel(date: string, tr: MiguriTranslate) {
  const match = date.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!match) return date || tr("unknownDate");
  return `${Number(match[1])}/${Number(match[2])}(${weekday(tr, new Date(`${date}T00:00:00Z`).getUTCDay())})`;
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full self-start overflow-x-auto rounded-xl border border-[var(--border-primary)] p-1">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`min-h-9 shrink-0 rounded-lg px-3 text-[11px] font-semibold ${
            value === key ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300" : "text-[var(--text-secondary)]"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** A small menu for long or many options (venue, single, member) so they don't spread over rows of buttons. */
function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
      <span className="shrink-0">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-9 min-w-0 max-w-[16rem] cursor-pointer truncate rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-2 font-semibold text-[var(--text-primary)]"
      >
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Chip({ on, color, onClick, children }: { on: boolean; color?: string; onClick?: () => void; children: ReactNode }) {
  const className = `inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
    on ? "border-indigo-500/30 bg-indigo-500/10 text-[var(--text-primary)]" : "border-[var(--border-primary)] text-[var(--text-tertiary)]"
  }`;
  const dot = color ? <span className="h-2 w-2 rounded-full" style={{ backgroundColor: on ? color : "var(--border-primary)" }} /> : null;
  if (!onClick) return <span className={className}>{dot}{children}</span>;
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={className}>
      {dot}
      {children}
    </button>
  );
}

function RateCell({ point }: { point: WinRatePoint | null }) {
  if (!point) return <span className="text-[var(--text-tertiary)]">—</span>;
  return (
    <>
      <div className="font-bold text-[var(--text-primary)]">{percent(rate(point))}</div>
      <div className="text-[10px] text-[var(--text-tertiary)]">
        {point.won}/{point.applied}
      </div>
    </>
  );
}

const ROW_TONE: Record<NonNullable<Row["kind"]> | "row" | "active", string> = {
  row: "bg-[var(--bg-primary)]",
  active: "bg-[var(--bg-secondary)]",
  group: "bg-indigo-50 dark:bg-indigo-950",
  subtotal: "bg-[var(--bg-secondary)]",
};

/** The one table behind 单曲一览, 成员×部 and 全日程: sticky header and first column, optional row groups, a totals footer. */
function Matrix({ corner, columns, rows, footer, focus }: { corner: string; columns: Column[]; rows: Row[]; footer: Row; focus?: string }) {
  const box = useRef<HTMLDivElement>(null);

  // Clicking a single on the chart brings its block under the header.
  useEffect(() => {
    const container = box.current;
    const target = focus ? container?.querySelector<HTMLElement>(`[data-row="${CSS.escape(focus)}"]`) : null;
    if (!container || !target) return;
    const header = container.querySelector("thead")?.getBoundingClientRect().height ?? 0;
    container.scrollTop += target.getBoundingClientRect().top - container.getBoundingClientRect().top - header;
  }, [focus]);

  const rowHead = (row: Row, background: string) => {
    const tone = row.active ? "text-indigo-700 dark:text-indigo-300" : "text-[var(--text-primary)]";
    const body = (
      <>
        <span className={`block truncate ${row.kind === "subtotal" ? "font-semibold" : "font-bold"}`}>{row.label}</span>
        {row.sub ? <span className="block truncate text-[10px] font-normal text-[var(--text-tertiary)]">{row.sub}</span> : null}
      </>
    );
    return (
      <th scope="row" className={`sticky left-0 z-10 px-3 py-2 text-left font-normal ${background}`}>
        {row.onSelect ? (
          <button
            type="button"
            onClick={row.onSelect}
            title={row.label}
            className={`block max-w-[8rem] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:max-w-[14rem] ${tone}`}
          >
            {body}
          </button>
        ) : (
          <span title={row.sub ? `${row.label} ${row.sub}` : row.label} className={`block max-w-[8rem] sm:max-w-[14rem] ${tone}`}>
            {body}
          </span>
        )}
      </th>
    );
  };
  return (
    <div ref={box} className="max-h-[75vh] overflow-auto rounded-2xl border border-[var(--border-primary)]">
      <table className="w-full min-w-max border-collapse text-xs tabular-nums">
        <thead className="sticky top-0 z-20 bg-[var(--bg-secondary)]">
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-[var(--bg-secondary)] px-3 py-2 text-left font-semibold text-[var(--text-secondary)]">
              {corner}
            </th>
            {columns.map((column) => (
              <th key={column.key} scope="col" className="px-3 py-2 text-right font-semibold text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  {column.color ? <span className="h-2 w-2 rounded-full" style={{ backgroundColor: column.color }} /> : null}
                  {column.label}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const background = ROW_TONE[row.kind ?? (row.active ? "active" : "row")];
            return (
              <tr
                key={row.key}
                data-row={row.key}
                className={`${row.kind === "group" ? "border-t-2" : "border-t"} border-[var(--border-primary)] ${background}`}
              >
                {rowHead(row, background)}
                {columns.map((column, index) => (
                  <td key={column.key} className="px-3 py-2 text-right">
                    {row.kind === "group" ? null : <RateCell point={row.points[index] ?? null} />}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[var(--border-primary)] bg-[var(--bg-secondary)]">
            {rowHead(footer, "bg-[var(--bg-secondary)]")}
            {footer.points.map((point, index) => (
              <td key={columns[index]?.key ?? index} className="px-3 py-2 text-right">
                <RateCell point={point} />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function TrendChart({
  releases,
  lines,
  active,
  onSelect,
}: {
  releases: Trend["releases"];
  lines: Line[];
  active: number;
  onSelect: (index: number) => void;
}) {
  const tr = miguriTranslator(useLanguage());
  const scroller = useRef<HTMLDivElement>(null);
  const count = releases.length;
  const x = (index: number) => ((index + 0.5) / count) * 100;
  const y = (point: WinRatePoint) => (1 - rate(point)) * 100;
  const columns = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` };

  // Open on the latest single when the chart is wider than the card.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [count]);

  return (
    <div className="mt-4 flex gap-2">
      <div className="relative h-44 w-9 shrink-0 text-right text-[10px] tabular-nums text-[var(--text-tertiary)]">
        {[1, 0.5, 0].map((value) => (
          <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: `calc(${(1 - value) * 100}% * 0.9 + 5%)` }}>
            {percent(value)}
          </span>
        ))}
      </div>
      <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
        <div className="relative" style={{ minWidth: count * COLUMN_PX }}>
          <div className="relative h-44">
            <div className="pointer-events-none absolute inset-x-0 top-[5%] bottom-[5%]">
              {[0, 50, 100].map((top) => (
                <div key={top} className="absolute inset-x-0 border-t border-dashed border-[var(--border-primary)]" style={{ top: `${top}%` }} />
              ))}
              <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {lines.map((line) => (
                  <polyline
                    key={line.key}
                    points={line.points
                      .map((point, index) => (point ? `${x(index)},${y(point)}` : ""))
                      .filter(Boolean)
                      .join(" ")}
                    fill="none"
                    stroke={line.color}
                    strokeWidth={line.dashed ? 1.5 : 2}
                    strokeDasharray={line.dashed ? "5 4" : undefined}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
              {lines.map((line) =>
                line.points.map((point, index) =>
                  point ? (
                    <span
                      key={`${line.key}-${index}`}
                      className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-primary)]"
                      style={{ left: `${x(index)}%`, top: `${y(point)}%`, backgroundColor: line.color }}
                    />
                  ) : null,
                ),
              )}
            </div>
          </div>
          <div className="grid" style={columns}>
            {releases.map((item, index) => (
              <span
                key={item.key}
                title={item.venue ? `${item.label} · ${item.venue}` : item.label}
                className={`min-w-0 px-1 pt-2 text-center text-[11px] leading-4 ${
                  index === active ? "font-bold text-indigo-700 dark:text-indigo-300" : "text-[var(--text-tertiary)]"
                }`}
              >
                <span className="block truncate">{item.label}</span>
                {item.venue ? <span className="block truncate text-[10px] font-normal">{shortVenue(item.venue)}</span> : null}
              </span>
            ))}
          </div>
          <div className="absolute inset-0 grid" style={columns}>
            {releases.map((item, index) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={index === active}
                aria-label={tr("pointRate", { title: item.title })}
                onClick={() => onSelect(index)}
                className={`rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  index === active ? "bg-indigo-500/[0.06]" : ""
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 中签率推移: one category at a time (部 never cross 個別 / リアミ), real-meet venues as their own points, by member or by 部, with three tables. */
export default function WinRateTrend({ trend }: { trend: Trend }) {
  const tr = miguriTranslator(useLanguage());
  const defaultSection = [...trend.sections].sort((left, right) => right.applied - left.applied)[0]?.key ?? "";
  const [sectionKey, setSectionKey] = useState(defaultSection);
  const [cut, setCut] = useState<Cut>("member");
  const [tab, setTab] = useState<Tab>("releases");
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [releaseKey, setReleaseKey] = useState<string | null>(null);
  const [memberFilter, setMemberFilter] = useState("");

  const section = trend.sections.find((item) => item.key === sectionKey) ?? trend.sections.find((item) => item.key === defaultSection);
  const sectionCells = useMemo(() => trend.cells.filter((cell) => cell.section === section?.key), [trend.cells, section?.key]);
  // One member filter for the whole card: chart lines (按部 = that member's 部), 单曲一览, 成员×部 and 全日程.
  const members = useMemo(() => {
    const applied = new Map<string, number>();
    for (const cell of sectionCells) {
      for (const name of membersOf(cell)) applied.set(name, (applied.get(name) ?? 0) + cell.applied);
    }
    return Array.from(applied.keys()).sort((left, right) => (applied.get(right) ?? 0) - (applied.get(left) ?? 0) || left.localeCompare(right, "ja"));
  }, [sectionCells]);
  const member = members.includes(memberFilter) ? memberFilter : "";
  const cells = useMemo(() => (member ? sectionCells.filter((cell) => membersOf(cell).includes(member)) : sectionCells), [sectionCells, member]);
  const overallName = member ? tr("total") : tr("all");
  const byRelease = useMemo(
    () => pivotWinRate(cells, (cell) => (cut === "member" ? member || membersOf(cell) : String(cell.slot)), (cell) => cell.release),
    [cells, cut, member],
  );
  const releases = trend.releases.filter((release) => byRelease.columns.includes(release.key));
  const selectedIndex = releases.findIndex((item) => item.key === releaseKey);
  const activeIndex = selectedIndex >= 0 ? selectedIndex : releases.length - 1;
  const release = releases[activeIndex];

  // Series of the current cut: members by volume, 部 in order. Only the first colours get a line; tables show all.
  const series = byRelease.rows
    .slice()
    .sort((left, right) =>
      cut === "member"
        ? (byRelease.rowTotal(right)?.applied ?? 0) - (byRelease.rowTotal(left)?.applied ?? 0) || left.localeCompare(right, "ja")
        : bySlot(Number(left), Number(right)),
    )
    .map((key, index) => ({
      key,
      name: cut === "member" ? key : slotLabel(Number(key), tr),
      color: cut === "member" ? LINE_COLORS[index] : slotColor(Number(key)),
      points: releases.map((item) => byRelease.at(key, item.key)),
    }));
  const lineable = series.filter((item) => item.color);
  const pickKey = `${section?.key}|${cut}|${member}`;
  const shown = picked[pickKey] ?? (cut === "member" ? lineable.slice(0, DEFAULT_MEMBERS) : lineable).map((item) => item.key);
  const lines: Line[] = [
    { key: "all", name: overallName, color: OVERALL_COLOR, dashed: true, points: releases.map((item) => byRelease.columnTotal(item.key)) },
    ...lineable.filter((item) => shown.includes(item.key)),
  ];
  const toggle = (key: string) =>
    setPicked({ ...picked, [pickKey]: shown.includes(key) ? shown.filter((item) => item !== key) : [...shown, key] });

  // 成员×部 and 全日程 list every single at once, newest first, so they can be compared without picking one.
  const newest = releases.slice().reverse();
  const slots = Array.from(new Set(cells.map((cell) => cell.slot))).sort(bySlot);
  const slotColumns: Column[] = slots.map((slot) => ({ key: String(slot), label: slotLabel(slot, tr), color: slotColor(slot) }));
  const pointName = (item: (typeof releases)[number]) => (item.venue ? `${item.label} · ${shortVenue(item.venue)}` : item.label);
  const singleName = (item: (typeof releases)[number]) =>
    item.title.startsWith(`${item.label}『`) ? item.title.slice(item.label.length) : item.date ? dateLabel(item.date, tr) : undefined;
  const table = (() => {
    if (tab === "releases") {
      const columns: Column[] = [{ key: "all", label: overallName, color: OVERALL_COLOR }, ...series.map((item) => ({ key: item.key, label: item.name, color: item.color }))];
      return {
        corner: tr("cornerSingle"),
        columns,
        rows: releases.map((item, index) => ({
          key: item.key,
          label: item.label,
          sub: item.venue ? `${shortVenue(item.venue)} · ${dateLabel(item.date, tr)}` : singleName(item),
          points: [byRelease.columnTotal(item.key), ...series.map((line) => line.points[index])],
          active: index === activeIndex,
          onSelect: () => setReleaseKey(item.key),
        })),
        footer: { key: "total", label: tr("total"), points: [byRelease.total, ...series.map((line) => byRelease.rowTotal(line.key))] },
      };
    }
    if (tab === "members") {
      // One block per point: a real-meet venue is its own block, so 京都 and 東京 部 stay apart.
      const grid = pivotWinRate(cells, (cell) =>
        (member ? [member] : membersOf(cell)).map((name) => `${cell.release}\u0000${name}`), (cell) => cell.slot);
      const totals = pivotWinRate(cells, (cell) => cell.member, (cell) => cell.slot);
      const rows: Row[] = newest.flatMap((item) => {
        const names = members
          .filter((name) => grid.rowTotal(`${item.key}\u0000${name}`))
          .sort((left, right) => (grid.rowTotal(`${item.key}\u0000${right}`)?.applied ?? 0) - (grid.rowTotal(`${item.key}\u0000${left}`)?.applied ?? 0));
        return [
          { key: item.key, kind: "group" as const, label: pointName(item), sub: singleName(item), points: [], active: item.key === release.key },
          ...names.map((name) => {
            const key = `${item.key}\u0000${name}`;
            return { key, label: name, points: [...slots.map((slot) => grid.at(key, slot)), grid.rowTotal(key)] };
          }),
        ];
      });
      return {
        corner: tr("cornerSingleMember"),
        columns: [...slotColumns, { key: "total", label: tr("total") }],
        rows,
        footer: { key: "total", label: tr("allSingles"), points: [...slots.map((slot) => totals.columnTotal(slot)), totals.total] },
      };
    }
    // 全日程: one block per single; a real-meet single lists each venue day, so 京都 / 東京 sit next to each other.
    const days = pivotWinRate(cells, (cell) => `${cell.release}\u0000${cell.date}`, (cell) => cell.slot);
    const pointOf = new Map(releases.map((item) => [item.key, item]));
    const singleOf = (key: string) => pointOf.get(key)?.single ?? key;
    const perSingle = pivotWinRate(cells, (cell) => singleOf(cell.release), (cell) => cell.slot);
    const singles = Array.from(new Map(newest.map((item) => [item.single, item])).values());
    const rows: Row[] = singles.flatMap((item) => {
      const dayKeys = days.rows
        .filter((key) => singleOf(key.split("\u0000")[0]) === item.single)
        .sort((left, right) => byDate(left.split("\u0000")[1], right.split("\u0000")[1]));
      if (!dayKeys.length) return [];
      const dayRows: Row[] = dayKeys.map((key) => {
        const [point, date] = key.split("\u0000");
        const venue = pointOf.get(point)?.venue;
        return {
          key,
          label: venue ? `${dateLabel(date, tr)} · ${shortVenue(venue)}` : dateLabel(date, tr),
          points: [...slots.map((slot) => days.at(key, slot)), days.rowTotal(key)],
        };
      });
      // A subtotal adds days up; days at different venues are different lotteries, so those singles get none.
      const onePlace = new Set(dayKeys.map((key) => key.split("\u0000")[0])).size === 1;
      const subtotal: Row[] = dayRows.length > 1 && onePlace
        ? [{ key: `${item.single}-total`, kind: "subtotal", label: tr("singleTotal"), points: [...slots.map((slot) => perSingle.at(item.single, slot)), perSingle.rowTotal(item.single)] }]
        : [];
      return [
        { key: item.single, kind: "group" as const, label: item.label, sub: singleName(item), points: [], active: item.single === release.single },
        ...dayRows,
        ...subtotal,
      ];
    });
    return {
      corner: tr("cornerSingleDate"),
      columns: [...slotColumns, { key: "day", label: tr("day") }],
      rows,
      footer: { key: "total", label: tr("slotTotal"), points: [...slots.map((slot) => days.columnTotal(slot)), days.total] },
    };
  })();
  const focus = tab === "members" ? release?.key : tab === "schedule" ? release?.single : undefined;

  if (!section || !release) return null;

  return (
    <section className="rounded-3xl border border-[var(--border-primary)] bg-[var(--bg-primary)] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} className="text-indigo-500" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{tr("trendTitle")}</h3>
        </div>
        <Segmented label={tr("trendLines")} value={cut} options={[["member", tr("byMember")], ["slot", tr("bySlot")]]} onChange={setCut} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        {trend.sections.length > 1 ? (
          <Segmented
            label={tr("trendCategory")}
            value={section.key}
            options={trend.sections.map((item) => [item.key, item.key === "その他" ? tr("sectionOther") : item.label] as [string, string])}
            onChange={setSectionKey}
          />
        ) : null}
        <Picker
          label={tr("member")}
          value={member}
          options={[["", tr("allMembers")], ...members.map((name) => [name, name] as [string, string])]}
          onChange={setMemberFilter}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Chip on={false}>
          <span className="h-0.5 w-3 border-t-2 border-dashed" style={{ borderColor: OVERALL_COLOR }} />
          {member ? tr("memberTotal", { member }) : tr("all")}
        </Chip>
        {lineable.map((item) => (
          <Chip key={item.key} on={shown.includes(item.key)} color={item.color} onClick={() => toggle(item.key)}>
            {item.name}
          </Chip>
        ))}
      </div>

      <TrendChart releases={releases} lines={lines} active={activeIndex} onSelect={(index) => setReleaseKey(releases[index].key)} />

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Segmented
          label={tr("table")}
          value={tab}
          options={[["releases", tr("tableReleases")], ["members", tr("tableMembers")], ["schedule", tr("tableSchedule")]]}
          onChange={setTab}
        />
        {tab === "releases" ? null : <span className="text-xs text-[var(--text-tertiary)]">{tr("tableHint")}</span>}
      </div>

      <div className="mt-3">
        <Matrix corner={table.corner} columns={table.columns} rows={table.rows} footer={table.footer} focus={focus} />
      </div>

      <p className="mt-3 text-xs leading-5 text-[var(--text-tertiary)]">
        {tr("trendNote")}
      </p>
    </section>
  );
}
