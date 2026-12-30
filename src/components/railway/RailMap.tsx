"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { liveDelays, liveStatus, type LiveStatus } from "@/lib/loko";
import { CATEGORIES, category, clock, ist, positionAt, rank, routeOf, runAt, skyAt, splitRoute, stationName, trainName, type RailData, type Sky, type Train } from "@/lib/rail";
import { CoachIcon } from "./CoachIcon";
import { coach } from "./icons";
import { TrainPanel } from "./TrainPanel";

// The 3D engine is only fetched when someone takes a ride.
const Ride = dynamic(() => import("./Ride"), { loading: () => <p className="absolute inset-0 z-20 grid place-items-center bg-ink text-cream/70">Boarding…</p> });

maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const STYLE = (sky: Sky) => `https://tiles.openfreemap.org/styles/${sky === "night" ? "dark" : "liberty"}`;
const HOME = { center: [80, 22.5] as [number, number], zoom: () => (window.innerWidth < 700 ? 3.4 : 4.4) };

/** English names only, and our own colours for the night map. */
function restyle(m: maplibregl.Map, night: boolean) {
  for (const layer of m.getStyle().layers) {
    if (layer.type === "symbol" && JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name")) {
      m.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name_en"], ["get", "name:latin"], ["get", "name"]]);
    }
    if (night && layer.type === "background") m.setPaintProperty(layer.id, "background-color", "#261f4a");
    if (night && layer.type === "fill" && layer.id.includes("water")) m.setPaintProperty(layer.id, "fill-color", "#0a0720");
    if (!night && layer.type === "fill" && layer.id === "water") m.setPaintProperty(layer.id, "fill-color", "#b9d3f5");
  }
}

const SKY_LABEL: Record<Sky, string> = { dawn: "Sunrise", day: "Day", dusk: "Sunset", night: "Night" };
// Light over the map at the ends of the day.
const SKY_TINT: Record<Sky, string> = {
  dawn: "bg-gradient-to-b from-orange-300/40 via-pink-200/20 to-transparent mix-blend-multiply",
  day: "",
  dusk: "bg-gradient-to-b from-violet-500/40 via-orange-300/30 to-transparent mix-blend-multiply",
  night: "",
};

const empty = { type: "FeatureCollection" as const, features: [] };

/** `?at=21:30` previews the page at another India time. */
function startOffset() {
  const at = /^(\d\d):(\d\d)$/.exec(new URLSearchParams(window.location.search).get("at") ?? "");
  if (!at) return 0;
  const now = ist(Date.now());
  return (+at[1] * 60 + +at[2] - now.getUTCHours() * 60 - now.getUTCMinutes()) * 60_000;
}

export default function RailMap() {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>(null);
  const label = useRef<maplibregl.Marker>(null);
  const [offset] = useState(startOffset);
  const [now, setNow] = useState(() => Date.now() + offset);
  const [data, setData] = useState<RailData>();
  const [failed, setFailed] = useState("");
  const [delays, setDelays] = useState<Map<string, number>>(new Map());
  // A shared link names the train to open.
  const [selected, setSelected] = useState<string | undefined>(() => new URLSearchParams(window.location.search).get("train") ?? undefined);
  const [follow, setFollow] = useState(false);
  const [riding, setRiding] = useState(() => new URLSearchParams(window.location.search).has("ride"));
  const [hidden, setHidden] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<{ number: string; live: LiveStatus | null }>();
  const [styled, setStyled] = useState(0);
  // Which style was asked for, read when it has loaded.
  const darkStyle = useRef(false);

  const date = ist(now);
  const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
  const sky = skyAt(minute);
  const night = sky === "night";

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(timer);
  }, [offset]);

  useEffect(() => {
    fetch("/railway/trains.json")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData, () => setFailed("The timetable could not be loaded. Please reload the page."));
  }, []);

  // Live delays: on opening, then every five minutes while the page is being looked at.
  useEffect(() => {
    if (offset) return;
    const load = () => {
      if (document.visibilityState === "visible") liveDelays().then(setDelays, () => setDelays(new Map()));
    };
    load();
    const timer = setInterval(load, 300_000);
    return () => clearInterval(timer);
  }, [offset]);

  const byNumber = useMemo(() => new Map(data?.trains.map((t) => [t[0], t])), [data]);
  const train = selected ? byNumber.get(selected) : undefined;

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, center: HOME.center, zoom: HOME.zoom(), attributionControl: false, fadeDuration: 150 });
    map.current = m;
    const phone = window.innerWidth < 768;
    // On a phone the sheet covers the lower half, so the map centres above it.
    if (phone) m.setPadding({ top: 100, bottom: window.innerHeight * 0.46, left: 0, right: 0 });
    m.addControl(new maplibregl.AttributionControl({ compact: true }), phone ? "top-left" : "bottom-right");
    // The credit starts open; on a phone it would cover the time, so it waits behind its button.
    if (phone) m.once("load", () => box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
    m.on("error", (e) => console.warn(e.error));
    m.on("style.load", () => {
      restyle(m, darkStyle.current);
      for (const { name, color } of CATEGORIES) {
        m.addImage(`${name}-east`, coach(color, "east"), { pixelRatio: 2 });
        m.addImage(`${name}-west`, coach(color, "west"), { pixelRatio: 2 });
      }
      m.addSource("route", { type: "geojson", data: empty });
      m.addSource("halts", { type: "geojson", data: empty });
      m.addSource("trains", { type: "geojson", data: empty });
      m.addSource("chosen", { type: "geojson", data: empty });
      const line = { "line-cap": "round", "line-join": "round" } as const;
      m.addLayer({ id: "route-glow", type: "line", source: "route", layout: line, paint: { "line-color": "#e3b260", "line-width": 14, "line-opacity": 0.35, "line-blur": 6 } });
      m.addLayer({ id: "route", type: "line", source: "route", layout: line, paint: { "line-color": ["case", ["get", "done"], "#9a6cf0", "#f0a92e"], "line-width": 5 } });
      m.addLayer({ id: "halts", type: "circle", source: "halts", paint: { "circle-radius": 5, "circle-color": "#fff", "circle-stroke-color": "#7a1df0", "circle-stroke-width": 2.5 } });
      const layout: maplibregl.SymbolLayerSpecification["layout"] = {
        "icon-image": ["get", "icon"],
        "icon-rotate": ["get", "turn"],
        "icon-rotation-alignment": "map",
        "icon-size": ["interpolate", ["linear"], ["zoom"], 4, 0.72, 7, 0.95, 11, 1.3],
      };
      // Where coaches would pile up, the more important one shows; zooming in reveals the rest.
      m.addLayer({ id: "trains", type: "symbol", source: "trains", layout: { ...layout, "icon-padding": 7, "symbol-sort-key": ["get", "order"] } });
      m.addLayer({ id: "chosen-halo", type: "circle", source: "chosen", paint: { "circle-radius": 30, "circle-color": "#e3b260", "circle-opacity": 0.3, "circle-stroke-color": "#e3b260", "circle-stroke-width": 2 } });
      m.addLayer({ id: "chosen", type: "symbol", source: "chosen", layout: { ...layout, "icon-allow-overlap": true, "icon-ignore-placement": true } });
      setStyled((n) => n + 1);
    });
    m.on("click", "trains", (e) => {
      setSelected(e.features?.[0].properties.number);
      setFollow(false);
    });
    m.on("mouseenter", "trains", () => (m.getCanvas().style.cursor = "pointer"));
    m.on("mouseleave", "trains", () => (m.getCanvas().style.cursor = ""));
    m.on("dragstart", () => setFollow(false));
    return () => m.remove();
  }, []);

  useEffect(() => {
    darkStyle.current = sky === "night";
    map.current?.setStyle(STYLE(sky), { diff: false });
  }, [sky]);

  // Move the trains. `styled` changes after a day or night switch rebuilds the layers.
  const tick = Math.floor(now / 2000);
  const [running, setRunning] = useState(0);
  useEffect(() => {
    const m = map.current;
    const source = m?.getSource<maplibregl.GeoJSONSource>("trains");
    if (!data || !source) return;
    const time = tick * 2000;
    const features = [];
    const chosen = [];
    for (const [index, t] of data.trains.entries()) {
      const kind = category(t[2]);
      if (hidden.includes(kind)) continue;
      const run = runAt(t, time, delays.get(t[0]));
      if (!run) continue;
      const p = positionAt(data, t, run.elapsed);
      const west = p.bearing < 0;
      const feature = { type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] }, properties: { number: t[0], icon: `${kind}-${west ? "west" : "east"}`, turn: west ? p.bearing + 90 : p.bearing - 90, order: rank(t) * 10_000 + index } };
      if (t[0] === selected) chosen.push(feature);
      else features.push(feature);
      if (follow && t[0] === selected) map.current!.easeTo({ center: [p.lng, p.lat], duration: 1800 });
    }
    source.setData({ type: "FeatureCollection", features });
    map.current!.getSource<maplibregl.GeoJSONSource>("chosen")?.setData({ type: "FeatureCollection", features: chosen });
    setRunning(features.length + chosen.length);
  // Everything else steps back while one train is open.
    m!.setPaintProperty("trains", "icon-opacity", selected ? 0.25 : 1);

    const open = data.trains.find((t) => t[0] === selected);
    const openRun = open && runAt(open, time, delays.get(open[0]));
    label.current?.remove();
    const route = m!.getSource<maplibregl.GeoJSONSource>("route")!;
    const line = (coordinates: number[][], done: boolean) => ({ type: "Feature" as const, properties: { done }, geometry: { type: "LineString" as const, coordinates } });
    if (open && openRun) {
      const p = positionAt(data, open, openRun.elapsed);
      const parts = splitRoute(data, open, p);
      route.setData({ type: "FeatureCollection", features: [line(parts.done, true), line(parts.ahead, false)] });
      const tag = document.createElement("div");
      tag.className = "whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-gold-light shadow-xl ring-1 ring-gold";
      tag.textContent = `${open[0]} · ≈${p.speed} km/h`;
      label.current = new maplibregl.Marker({ element: tag, anchor: "bottom", offset: [0, -36] }).setLngLat([p.lng, p.lat]).addTo(m!);
    } else {
      route.setData(open ? line(routeOf(data, open), false) : empty);
    }
  }, [data, tick, delays, hidden, follow, selected, styled]);

  useEffect(() => {
    const halts = map.current?.getSource<maplibregl.GeoJSONSource>("halts");
    if (!data || !halts) return;
    halts.setData(train ? { type: "FeatureCollection", features: train[4].map(([code]) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [data.stations[code][1], data.stations[code][2]] } })) } : empty);
  }, [data, train, styled]);

  function open(t: Train) {
    setSelected(t[0]);
    setFollow(false);
    setQuery("");
    fit(t);
  }

  function fit(t: Train) {
    const points = routeOf(data!, t) as [number, number][];
    const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
    const wide = window.innerWidth >= 768;
    map.current?.fitBounds(bounds, { padding: wide ? { left: 440, top: 110, right: 90, bottom: 110 } : { top: 40, bottom: window.innerHeight * 0.14 + 20, left: 30, right: 30 }, duration: 1500 });
  }

  function showAll() {
    setFollow(false);
    map.current?.flyTo({ center: HOME.center, zoom: HOME.zoom(), bearing: 0, pitch: 0 });
  }

  // A train opened from a shared link is framed once the map and timetable are ready.
  const framed = useRef(false);
  useEffect(() => {
    if (framed.current || !styled || !data) return;
    framed.current = true;
    if (train) fit(train);
  });

  // Ask for this train's own running status when it is opened.
  const run = train && runAt(train, now, delays.get(train[0]));
  const startDate = run?.date;
  useEffect(() => {
    if (!selected || !startDate || offset) return;
    let current = true;
    liveStatus(selected, startDate).then(
      (live) => current && setStatus({ number: selected, live }),
      () => current && setStatus({ number: selected, live: null }),
    );
    return () => {
      current = false;
    };
  }, [selected, startDate, offset]);
  const live = status?.number === selected ? status?.live : undefined;
  const delay = live?.delay ?? (selected ? delays.get(selected) : undefined);

  function toggleFollow() {
    const r = train && runAt(train, now, delay);
    if (!follow && r && data) {
      const p = positionAt(data, train, r.elapsed);
      map.current?.easeTo({ center: [p.lng, p.lat], zoom: 9, duration: 1200 });
    }
    setFollow(!follow);
  }

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!data || q.length < 2) return null;
    return {
      trains: data.trains.filter((t) => t[0].includes(q) || t[1].toLowerCase().includes(q)).slice(0, 8),
      stations: Object.entries(data.stations).filter(([code, s]) => code.toLowerCase() === q || s[0].toLowerCase().includes(q)).slice(0, 5),
    };
  }, [data, query]);

  // Well-known trains that are out on the line, for the sidebar.
  const half = Math.floor(now / 30_000);
  const featured = useMemo(() => {
    if (!data) return [];
    const at = half * 30_000;
    const out = data.trains
      .filter((t) => rank(t) < 6 && !t[0].startsWith("0") && !hidden.includes(category(t[2])) && runAt(t, at, delays.get(t[0])))
      .sort((a, b) => rank(a) - rank(b) || a[0].localeCompare(b[0]));
    // A few of each kind, so one kind does not fill the list.
    const seen: Record<number, number> = {};
    return out.filter((t) => (seen[rank(t)] = (seen[rank(t)] ?? 0) + 1) <= (rank(t) === 0 ? 4 : 3)).slice(0, 12);
  }, [data, half, delays, hidden]);

  const panel = night ? "border-white/10 bg-panel/85 text-cream shadow-black/50" : "border-white bg-cream/90 text-ink shadow-ink/15";
  const muted = night ? "text-cream/60" : "text-ink/60";
  const accent = night ? "text-gold" : "text-royal";
  const hover = night ? "hover:bg-white/10" : "hover:bg-royal/10";
  const name = (code: string) => stationName(data?.stations[code]?.[0] ?? code);
  const surface = `border shadow-2xl backdrop-blur-xl transition-colors duration-700 ${panel}`;
  const tile = night ? "bg-white/5" : "bg-white";

  return (
    <main className="relative h-svh overflow-hidden" style={{ colorScheme: night ? "dark" : "light" }}>
      {/* MapLibre makes its container position: relative, so the size is set directly. */}
      <div ref={box} className="h-full w-full" />
      <div aria-hidden className={`pointer-events-none absolute inset-0 ${SKY_TINT[sky]}`} />

      {/* Time, on its own at the top right. */}
      <div className={`absolute right-3 top-3 flex items-center gap-3 rounded-full py-2 pl-4 pr-2 md:right-4 md:top-4 ${surface}`}>
        <p className="text-base font-semibold tabular-nums">
          {clock(minute)} <span className={`text-xs font-medium ${muted}`}>IST</span>
        </p>
        <span className="rounded-full bg-gradient-to-r from-gold-light to-gold px-3 py-1.5 text-xs font-semibold text-ink">
          {SKY_LABEL[sky]}{offset ? " · preview" : ""}
        </span>
      </div>

      {/* Map buttons */}
      <div className={`absolute bottom-24 right-4 hidden flex-col overflow-hidden rounded-2xl md:flex ${surface}`}>
        <button aria-label="Zoom in" title="Zoom in" onClick={() => map.current?.zoomIn()} className={`h-11 w-11 text-xl ${hover}`}>+</button>
        <button aria-label="Zoom out" title="Zoom out" onClick={() => map.current?.zoomOut()} className={`h-11 w-11 text-xl ${hover}`}>−</button>
        <button aria-label="Show all of India" title="Show all of India" onClick={showAll} className={`h-11 w-11 text-xl ${hover}`}>⌖</button>
      </div>

      {/* Legend and filters, on their own at the bottom. */}
      <div className={`absolute inset-x-3 top-[4.5rem] flex gap-1 overflow-x-auto rounded-full p-1.5 md:inset-x-auto md:bottom-8 md:left-[calc(50%+12rem)] md:top-auto md:-translate-x-1/2 ${surface}`}>
        {CATEGORIES.map(({ name: kind, color }) => (
          <button key={kind} aria-pressed={!hidden.includes(kind)} onClick={() => setHidden(hidden.includes(kind) ? hidden.filter((h) => h !== kind) : [...hidden, kind])} className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition ${hover} ${hidden.includes(kind) ? "opacity-35" : ""}`}>
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
            {kind}
          </button>
        ))}
      </div>

      <aside className={`absolute inset-x-3 bottom-3 flex ${train ? "h-[58svh]" : "h-[46svh]"} flex-col overflow-hidden rounded-3xl md:bottom-4 md:left-4 md:right-auto md:top-4 md:h-auto md:w-[23rem] ${surface}`}>
        {train && data ? (
          <TrainPanel
            key={train[0]}
            data={data}
            train={train}
            now={now}
            night={night}
            delay={delay}
            live={offset || !startDate ? null : live}
            follow={follow}
            onFollow={toggleFollow}
            onRoute={() => { setFollow(false); fit(train); }}
            onRide={() => setRiding(true)}
            onClose={() => { setSelected(undefined); setFollow(false); }}
          />
        ) : (
          <>
        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <Link href="/" aria-label="VISTORA home" className="rounded-xl bg-ink px-3 py-1.5">
            <Image src="/brand/vistora-logo-header.png" alt="VISTORA" width={900} height={260} className="h-7 w-auto" />
          </Link>
          <p className={`text-right text-[10px] font-semibold uppercase tracking-[0.3em] ${accent}`}>Live rail map</p>
        </div>
        <div className="px-5 py-3">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search train number, name or station" aria-label="Search trains and stations" className={`w-full rounded-2xl border px-4 py-3 text-sm outline-none focus:border-gold ${night ? "border-white/10 bg-white/5" : "border-ink/10 bg-white"}`} />
          {failed && <p role="alert" className="mt-2 text-sm text-red-500">{failed}</p>}
        </div>

        <div className="min-h-0 overflow-y-auto px-5 pb-4">
          {found ? (
            <ul className="space-y-1">
              {found.trains.map((t) => (
                <li key={t[0]}>
                  <button onClick={() => open(t)} className={`w-full rounded-xl px-3 py-2 text-left text-sm ${hover}`}>
                    <span className={`font-semibold ${accent}`}>{t[0]}</span> {trainName(t[1])}
                    <span className={`block text-xs ${muted}`}>{name(t[4][0][0])} → {name(t[4][t[4].length - 1][0])}</span>
                  </button>
                </li>
              ))}
              {found.stations.map(([code, s]) => (
                <li key={code}>
                  <button onClick={() => { setQuery(""); setSelected(undefined); map.current?.flyTo({ center: [s[1], s[2]], zoom: 10 }); }} className={`w-full rounded-xl px-3 py-2 text-left text-sm ${hover}`}>
                    {stationName(s[0])} <span className={muted}>({code}) · station</span>
                  </button>
                </li>
              ))}
              {!found.trains.length && !found.stations.length && <li className={`text-sm ${muted}`}>Nothing matches “{query}”.</li>}
            </ul>
          ) : (
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">On the move</h2>
                <button disabled={!featured.length} onClick={() => open(featured[Math.floor(Math.random() * featured.length)])} className={`text-xs font-semibold ${accent}`}>
                  ⤮ Surprise me
                </button>
              </div>
              <ul className="mt-2 space-y-2">
                {featured.map((t) => {
                  const r = runAt(t, now, delays.get(t[0]));
                  if (!r || !data) return null;
                  const p = positionAt(data, t, r.elapsed);
                  const color = CATEGORIES.find((c) => c.name === category(t[2]))!.color;
                  return (
                    <li key={t[0]}>
                      <button onClick={() => open(t)} className={`group flex w-full items-center gap-3 rounded-2xl border border-current/10 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-gold hover:shadow-lg ${tile}`}>
                        <span aria-hidden className="grid h-16 w-16 shrink-0 place-items-center rounded-xl" style={{ background: `linear-gradient(140deg, ${color}40, ${color}12)` }}>
                          <CoachIcon color={color} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-[11px]">
                            <span className="rounded-md px-1.5 py-0.5 font-bold" style={{ background: `${color}26`, color: night ? "#fff" : "#07040f" }}>{t[0]}</span>
                            <span className={muted}>{p.halted ? "Halted" : `≈${p.speed} km/h`}</span>
                            {(delays.get(t[0]) ?? 0) > 0 && <span className="text-red-500">{delays.get(t[0])}m late</span>}
                          </span>
                          <span className="block truncate text-sm font-semibold">{trainName(t[1])}</span>
                          <span className={`block truncate text-xs ${muted}`}>{name(t[4][0][0])} → {name(t[4][t[4].length - 1][0])}</span>
                          <span className={`block truncate text-xs font-medium ${accent}`}>Next · {name(t[4][p.next][0])}</span>
                        </span>
                        <span aria-hidden className={`${muted} transition group-hover:translate-x-0.5`}>›</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
          </>
        )}

        <p className={`border-t border-current/10 px-5 py-2 text-[11px] leading-relaxed ${muted}`}>
          <span className="flex items-center gap-2 text-xs font-semibold">
            <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            {data ? running.toLocaleString("en-IN") : "…"} trains on the line now
          </span>
          {delays.size > 0 ? "Includes live delay reports. " : "Estimated from the timetable. "}
          <a href="https://loko.devh.in" target="_blank" rel="noreferrer" className={`font-semibold underline ${accent}`}>Train data by Loko</a>
          {" · Unofficial, check NTES before travel."}
        </p>
      </aside>

      {riding && train && data && <Ride data={data} train={train} now={now} delay={delay} onClose={() => setRiding(false)} />}
    </main>
  );
}
