import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { ReplayTranslate } from "@/i18n/miguri-replay";
import { replayPages, topMemberStreak, type MiguriReplay, type Ranked, type ReplayPage } from "./miguri-replay";
import type { ReplayRamp, SceneName, ShareSpec } from "./miguri-replay-share";

// One entry per Replay page: what the stage shows and what its share image holds. `hide` = 枚数を隠す (ticket and 口
// counts reveal what was spent, so they are dropped; bars keep their proportions, talk minutes stay as an estimate).
export type DeckPage = { key: ReplayPage; scene: SceneName; dur?: number; body: () => ReactNode; share?: (hide: boolean) => ShareSpec };
type Deck = { r: MiguriReplay; t: ReplayTranslate; locale: string; ramp: ReplayRamp; photo: (name: string) => string; onShare: () => void; onAgain: () => void };

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
/** A big title shrinks so its longest line fits the stage (84cqw wide), e.g. 「バランスタイプ」. */
const fitXl = (text: string) => ({ fontSize: `${Math.min(15, 84 / Math.max(1, ...text.split("<br>").map((line) => line.length)))}cqw` });
const lines = (text: string) => text.split("<br>").map((part, i) => <Fragment key={i}>{i ? <br /> : null}{part}</Fragment>);
export const plain = (text: string) => text.replace(/<br>/g, "\n");

function CountUp({ value, locale }: { value: number; locale: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now() + 300;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / 1000));
      el.textContent = Math.round(value * (1 - (1 - k) ** 3)).toLocaleString(locale);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, locale]);
  return <span ref={ref}>{value.toLocaleString(locale)}</span>;
}

export function buildDeck({ r, t, locale, ramp, photo, onShare, onAgain }: Deck): DeckPage[] {
  const y = { year: r.year };
  const fmt = (n: number) => n.toLocaleString(locale);
  const img = (name: string) => (photo(name) ? <img src={photo(name)} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} /> : null);
  const Av = ({ name, lg }: { name: string; lg?: boolean }) => <span className={`mr-av${lg ? " mr-lg" : ""}`} data-i={name.slice(0, 1)} aria-hidden="true">{img(name)}</span>;
  const Big = ({ value, unit, pre }: { value: number; unit: string; pre?: string }) => (
    <p className="mr-big">{pre ? <small className="mr-pre">{pre}</small> : null}<CountUp value={value} locale={locale} /><small>{unit}</small></p>
  );
  const Head = ({ eyebrow, title, xl, avatar }: { eyebrow: string; title?: string; xl?: boolean; avatar?: string }) => (
    <div className="mr-head">{avatar ? <Av name={avatar} lg /> : null}<p className="mr-eyebrow">{lines(eyebrow)}</p>{title ? <h2 className={`mr-title${xl ? " mr-xl" : ""}`}>{lines(title)}</h2> : null}</div>
  );
  const Note = ({ children }: { children: string }) => <p className="mr-note">{lines(children)}</p>;
  const Rows = ({ list, rank = true }: { list: Ranked[]; rank?: boolean }) => {
    const max = Math.max(1, ...list.map((row) => row.value));
    const lead = list.findIndex((row) => row.value === max);
    return (
      <div className="mr-rows">
        {list.map((row, i) => (
          <div key={row.name} className={`mr-row${rank ? "" : " mr-norank"}${i === lead ? " mr-lead" : ""}`} style={css({ "--d": `${450 + i * 90}ms` })}>
            {rank ? <span className="mr-rk">{i + 1}</span> : null}
            <span className="mr-who">{rank ? <Av name={row.name} /> : null}<span>{rank ? row.name : t("slotLabel", { n: row.name })}</span></span>
            <span className="mr-bar"><b style={{ width: `${Math.max(4, (row.value / max) * 100).toFixed(1)}%` }} /></span>
            <span className="mr-v">{fmt(row.value)}</span>
          </div>
        ))}
      </div>
    );
  };
  const Tiles = ({ list }: { list: Array<{ label: string; value: number; unit: string }> }) => (
    <div className="mr-tiles">{list.map((tile) => <div key={tile.label} className="mr-tile"><p>{tile.label}</p><strong><CountUp value={tile.value} locale={locale} /><small>{tile.unit}</small></strong></div>)}</div>
  );
  const Ticket = ({ kind, name, meta, i, stamp }: { kind: string; name: string; meta: string; i: number; stamp: string }) => (
    <div className="mr-ticket" style={css({ "--d": `${300 + i * 170}ms`, "--sd": `${850 + i * 170}ms` })}><p>{kind}</p><strong>{name}</strong><p>{meta}</p><span className="mr-stamp">{stamp}</span></div>
  );
  const Spot = ({ name, value }: { name: string; value: number }) => (
    <div className="mr-spot"><span className="mr-portrait" data-i={name.slice(0, 1)} aria-hidden="true">{img(name)}</span><div className="mr-spot-n"><Big value={value} unit={t("tixU")} /></div></div>
  );
  const seeded = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const Petals = ({ n }: { n: number }) => (
    <div className="mr-fx" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const size = 2.4 + seeded() * 3;
        return <span key={i} style={css({ left: `${(seeded() * 100).toFixed(1)}%`, width: `${size.toFixed(1)}cqw`, height: `${(size * 0.8).toFixed(1)}cqw`, background: [ramp.mid, ramp.light, ramp.pop][i % 3], "--t": `${(7 + seeded() * 6).toFixed(1)}s`, "--dl": `${(-seeded() * 12).toFixed(1)}s`, "--dx": `${((seeded() - 0.5) * 40).toFixed(1)}cqw` })} />;
      })}
    </div>
  );

  const top = r.topMember ?? "";
  const tiles = (hide: boolean) => [
    { label: t("lMiguri"), value: r.days, unit: t("dayU") },
    ...(hide ? [] : [{ label: t("lWon"), value: r.won, unit: t("tixU") }]),
    ...(r.lives === null ? [] : [{ label: t("lLive"), value: r.lives, unit: t("liveU") }]),
    { label: t("lSign"), value: r.signEvents, unit: t("timesU") },
  ];
  const rate = Math.round((r.rate ?? 0) * 100);
  const talk = r.talk[0];
  const venue = r.venues[0];
  const order = [...new Set(r.months.map((m) => m.top).filter((name): name is string => Boolean(name)))]
    .sort((a, b) => r.months.filter((m) => m.top === b).length - r.months.filter((m) => m.top === a).length);
  const colorOf = (name: string | null) => [ramp.deep, ramp.mid, ramp.light, "#ffffff"][Math.min(3, order.indexOf(name ?? ""))] ?? ramp.paper;
  const streak = topMemberStreak(r);
  const monthsTitle = streak.from ? t("monthsStreak", { from: streak.from, name: top }) : t("monthsCount", { n: streak.months, name: top });
  const topSlot = [...r.slots].sort((a, b) => b.value - a.value || Number(a.name) - Number(b.name))[0];
  const slotTitle = topSlot && r.type ? t("slotsTitle", { n: topSlot.name, label: t(`slot_${r.type.time}`) }) : topSlot ? t("slotLabel", { n: topSlot.name }) : "";
  const typeTitle = r.type ? `${t(`time_${r.type.time}`)}<br>${t(`style_${r.type.style}`)}` : "";
  const typeNote = r.type ? t("typeNote", { share: Math.round(r.type.share * 100), name: top, slot: r.type.topSlot }) : "";
  const crushRate = r.crush ? Math.round((r.crush.won / r.crush.applied) * 100) : 0;
  const crushNote = r.crush?.rescued ? t("crushRescue", { rate: crushRate, n: r.crush.rescued }) : t("crushNote", { rate: crushRate });
  const outroTiles = (hide: boolean) => [
    { label: t("lTalk"), value: r.totalMinutes, unit: t("minU") },
    ...(hide ? [] : [{ label: t("lWon"), value: r.won, unit: t("tixU") }]),
    { label: t("lSigned"), value: r.signed.length, unit: t("peopleU") },
    ...(r.lives === null ? [] : [{ label: t("lLive"), value: r.lives, unit: t("liveU") }]),
  ];
  const hm = (m: number) => (m >= 60 ? t("hours", { h: Math.floor(m / 60), m: m % 60 }) : t("minutes", { m }));

  const PAGES: Record<ReplayPage, Omit<DeckPage, "key">> = {
    intro: { scene: "deep", dur: 4500, body: () => <><Petals n={28} /><Head eyebrow={t("introEyebrow", y)} /><div className="mr-hero"><h2 className="mr-title mr-xl" style={fitXl(t("introTitle"))}>{lines(t("introTitle"))}</h2></div><div className="mr-foot"><Note>{t("introNote", { group: ramp.name })}</Note></div></> },
    numbers: {
      scene: "paper",
      body: () => <><Head eyebrow={t("numbersEyebrow", y)} title={t("numbersTitle")} /><div className="mr-hero"><Tiles list={tiles(false)} /></div><div className="mr-foot"><Note>{t("numbersNote", { rate, applied: fmt(r.applied) })}</Note></div></>,
      share: (hide) => ({ eyebrow: t("numbersEyebrow", y), title: t("numbersTitle"), tiles: tiles(hide), note: hide ? t("crushNote", { rate }) : t("numbersNote", { rate, applied: fmt(r.applied) }) }),
    },
    events: {
      scene: "mid",
      body: () => <><Head eyebrow={t("eventsEyebrow")} /><div className="mr-hero">
        {r.topEvent ? <Ticket i={0} kind={t("lMiguri")} name={r.topEvent.title} meta={t("eventsMeta", { days: r.topEvent.days, tix: r.topEvent.tickets })} stamp={t("stamp")} /> : null}
        {r.topLive ? <Ticket i={1} kind={t("lLive")} name={r.topLive.title} meta={t("eventsLiveMeta", { n: r.topLive.count })} stamp={t("stamp")} /> : null}
      </div><div className="mr-foot">{r.secondEvent ? <Note>{t("eventsSecond", r.secondEvent)}</Note> : null}</div></>,
      share: () => ({
        eyebrow: t("eventsEyebrow"),
        title: r.topEvent?.title ?? r.topLive?.title,
        big: r.topEvent ? { value: r.topEvent.days, unit: t("dayU") } : { value: r.topLive?.count ?? 0, unit: t("showU") },
        list: [
          ...(r.topEvent && r.topLive ? [[t("lLive"), `${r.topLive.title}・${t("eventsLiveMeta", { n: r.topLive.count })}`] as [string, string]] : []),
          ...(r.secondEvent ? [[t("second"), `${r.secondEvent.title}・${r.secondEvent.days}${t("dayU")}`] as [string, string]] : []),
        ],
      }),
    },
    online: {
      scene: "light",
      body: () => <><Head eyebrow={t("onlineEyebrow")} title={r.online[0]?.name} /><div className="mr-hero"><Spot name={r.online[0]?.name ?? ""} value={r.online[0]?.value ?? 0} /></div><div className="mr-foot"><Rows list={r.online.slice(0, 5)} /></div></>,
      share: (hide) => ({ avatar: r.online[0]?.name, eyebrow: t("onlineEyebrow"), title: r.online[0]?.name, big: hide ? undefined : { value: r.online[0]?.value ?? 0, unit: t("tixU") }, rows: r.online.slice(0, 5).map((x) => ({ label: x.name, value: x.value })), hideValues: hide }),
    },
    talk: {
      scene: "deep",
      body: () => <><Head avatar={talk?.name} eyebrow={t("talkEyebrow", { name: talk?.name ?? "" })} /><div className="mr-hero">
        <div className="mr-wave" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={css({ height: `${Math.round(28 + 72 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45)))}%`, "--d": `${-((i * 137) % 1000)}ms` })} />)}</div>
        <Big value={talk?.value ?? 0} unit={t("minU")} pre={t("about")} /><Note>{t("talkNote", { cups: Math.floor((talk?.value ?? 0) / 3), total: hm(r.totalMinutes) })}</Note>
      </div><div className="mr-foot"><Rows list={r.talk.slice(0, 5)} /></div></>,
      share: () => ({ avatar: talk?.name, eyebrow: t("talkEyebrow", { name: talk?.name ?? "" }), big: { value: talk?.value ?? 0, unit: t("minU"), pre: t("about") }, sub: t("talkNote", { cups: Math.floor((talk?.value ?? 0) / 3), total: hm(r.totalMinutes) }), rows: r.talk.slice(0, 5).map((x) => ({ label: x.name, value: x.value })) }),
    },
    real: {
      scene: "paper",
      body: () => <><Head eyebrow={t("realEyebrow")} title={r.real[0]?.name} /><div className="mr-hero"><Spot name={r.real[0]?.name ?? ""} value={r.real[0]?.value ?? 0} /></div>
        <div className="mr-foot">{venue ? <Ticket i={0} kind={t("realVenue")} name={venue.name} meta={t("realVenueMeta", { days: venue.days, tix: venue.tickets })} stamp={t("realStamp")} /> : null}</div></>,
      share: (hide) => ({ avatar: r.real[0]?.name, eyebrow: t("realEyebrow"), title: r.real[0]?.name, big: hide ? undefined : { value: r.real[0]?.value ?? 0, unit: t("tixU") }, list: venue ? [[t("realVenue"), `${venue.name}・${venue.days}${t("dayU")}`]] : [] }),
    },
    sign: {
      scene: "mid",
      body: () => <><Head eyebrow={t("signEyebrow")} /><div className="mr-hero"><Big value={r.signed.length} unit={t("peopleU")} />
        <div className="mr-sigs">{r.signed.map((name, i) => <span key={name} className="mr-sig" style={css({ "--r": `${[-4, 3, -2, 4, -3, 2, -1][i % 7]}deg`, "--d": `${550 + i * 120}ms` })}><Av name={name} /><span>{name}</span></span>)}</div>
      </div><div className="mr-foot"><Note>{t("signNote", { n: r.signEvents })}</Note></div></>,
      share: () => ({ eyebrow: t("signEyebrow"), big: { value: r.signed.length, unit: t("peopleU") }, chips: r.signed, hand: true, note: t("signNote", { n: r.signEvents }) }),
    },
    first: {
      scene: "light",
      body: () => <><Head eyebrow={t("firstEyebrow")} /><div className="mr-hero"><Big value={r.firsts.length} unit={t("peopleU")} />
        <div className="mr-chips">{r.firsts.map((name, i) => <span key={name} className="mr-chip" style={css({ "--d": `${500 + i * 110}ms` })}><Av name={name} /><span>{name}</span></span>)}</div>
      </div><div className="mr-foot"><Note>{t("firstNote")}</Note></div></>,
      share: () => ({ eyebrow: t("firstEyebrow"), big: { value: r.firsts.length, unit: t("peopleU") }, chips: r.firsts }),
    },
    months: {
      scene: "paper",
      body: () => {
        const max = Math.max(1, ...r.months.map((m) => m.won));
        return <><Head eyebrow={t("monthsEyebrow")} title={monthsTitle} /><div className="mr-hero">
          <div><div className="mr-months">{r.months.map((m, i) => <i key={i} style={css({ height: `${((m.won / max) * 100).toFixed(1)}%`, background: colorOf(m.top), "--d": `${250 + i * 60}ms` })} />)}</div>
            <div className="mr-mlab">{r.months.map((_, i) => <span key={i}>{i + 1}</span>)}</div></div>
        </div><div className="mr-foot"><div className="mr-key">{order.slice(0, 4).map((name) => <span key={name} style={css({ "--c": colorOf(name) })}><Av name={name} />{name}</span>)}</div></div></>;
      },
      share: () => ({ eyebrow: t("monthsEyebrow"), title: plain(monthsTitle), months: { bars: r.months.map((m) => ({ won: m.won, color: colorOf(m.top) })), legend: order.slice(0, 4).map((name) => ({ name, color: colorOf(name) })) } }),
    },
    slots: {
      scene: "mid",
      body: () => <><Head eyebrow={t("slotsEyebrow")} title={slotTitle} /><div className="mr-hero"><Rows list={r.slots} rank={false} /></div><div className="mr-foot"><Note>{t("slotsNote")}</Note></div></>,
      share: (hide) => ({ eyebrow: t("slotsEyebrow"), title: plain(slotTitle), rows: r.slots.map((x) => ({ label: t("slotLabel", { n: x.name }), value: x.value })), rank: false, hideValues: hide, note: t("slotsNote") }),
    },
    crush: {
      scene: "light",
      body: () => <><Head eyebrow={t("crushEyebrow")} title={r.crush?.name} /><div className="mr-hero"><Tiles list={[{ label: t("lApplied"), value: r.crush?.applied ?? 0, unit: t("kouU") }, { label: t("lWon"), value: r.crush?.won ?? 0, unit: t("tixU") }]} /></div><div className="mr-foot"><Note>{crushNote}</Note></div></>,
      share: (hide) => ({ avatar: r.crush?.name, eyebrow: t("crushEyebrow"), title: r.crush?.name, tiles: hide ? undefined : [{ label: t("lApplied"), value: r.crush?.applied ?? 0, unit: t("kouU") }, { label: t("lWon"), value: r.crush?.won ?? 0, unit: t("tixU") }], note: hide ? t("crushNote", { rate: crushRate }) : crushNote }),
    },
    venues: {
      scene: "paper",
      body: () => <><Head eyebrow={t("venuesEyebrow")} /><div className="mr-hero"><Big value={r.venues.length} unit={t("venueU")} />
        <div className="mr-route">{r.venues.slice(0, 4).map((v, i) => <div key={v.name} className="mr-stop" style={css({ "--d": `${600 + i * 260}ms` })}><strong>{v.name}</strong><p>{v.days}{t("dayU")}</p></div>)}</div>
      </div><div className="mr-foot"><Note>{t("venuesNote")}</Note></div></>,
      share: () => ({ eyebrow: t("venuesEyebrow"), big: { value: r.venues.length, unit: t("venueU") }, list: r.venues.slice(0, 4).map((v) => [v.name, `${v.days}${t("dayU")}`] as [string, string]) }),
    },
    type: {
      scene: "mid",
      body: () => {
        const word = plain(typeTitle).replace("\n", "");
        return <><div className="mr-marq" style={{ top: "8%" }} aria-hidden="true">{`${word}　`.repeat(4)}</div><div className="mr-marq mr-rev" style={{ top: "74%" }} aria-hidden="true">{`${word}　`.repeat(4)}</div>
          <Head eyebrow={t("typeEyebrow", y)} /><div className="mr-hero"><h2 className="mr-title mr-xl" style={fitXl(typeTitle)}>{lines(typeTitle)}</h2></div><div className="mr-foot"><Note>{typeNote}</Note></div></>;
      },
      share: () => ({ eyebrow: t("typeEyebrow", y), title: plain(typeTitle), xl: true, note: typeNote }),
    },
    outro: {
      scene: "deep",
      body: () => <><Petals n={16} /><Head avatar={top || undefined} eyebrow={t("outroEyebrow", y)} title={top ? t("outroTitle", { name: top }) : undefined} /><div className="mr-hero"><Tiles list={outroTiles(false)} /></div>
        <div className="mr-foot"><div className="mr-cta"><button type="button" onClick={onShare}>{t("outroShare")}</button><button type="button" className="mr-ghost" onClick={onAgain}>{t("outroAgain")}</button></div></div></>,
      share: (hide) => ({ avatar: top || undefined, eyebrow: t("outroEyebrow", y), title: top ? plain(t("outroTitle", { name: top })) : undefined, tiles: outroTiles(hide) }),
    },
  };
  return replayPages(r).map((key) => ({ key, ...PAGES[key] }));
}
