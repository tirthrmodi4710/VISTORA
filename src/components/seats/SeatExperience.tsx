"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { getSoldSeats } from "@/lib/actions";
import { MAX_SEATS, SEATS } from "@/lib/hall";
import { findCinema, formatDate, formatTime, indiaNow, showTimes } from "@/lib/shows";
import { CameraRig, View } from "./CameraRig";
import { Chairs, SEAT_COLORS } from "./Chairs";
import { Hall } from "./Hall";
import { Screen, TrailerState } from "./Screen";
import { TrackLabel } from "./SeatLabel";

const button = "rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-40";
const ghost = `${button} bg-white/10 hover:bg-white/20`;
const gold = `${button} bg-amber-400 text-black hover:bg-amber-300`;

export default function SeatExperience() {
  const query = useSearchParams();
  // "Change seats" on the summary page brings the earlier choice back.
  const [selected, setSelected] = useState<string[]>(() => {
    const ids = (query.get("seats") ?? "").split(",");
    return SEATS.filter((s) => !s.taken && ids.includes(s.id)).slice(0, MAX_SEATS).map((s) => s.id);
  });
  const [focus, setFocus] = useState<number | null>(() => {
    const index = SEATS.findIndex((s) => selected.includes(s.id));
    return index < 0 ? null : index;
  });
  const label = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [view, setView] = useState<View>("angle");
  const [recentre, setRecentre] = useState(0);
  const [sound, setSound] = useState(false);
  const [notice, setNotice] = useState("");
  const [trailer, setTrailer] = useState<TrailerState>("playing");

  // Set when the visitor arrives from a show time.
  const cinema = findCinema(query.get("cinema"));
  const date = query.get("date");
  const time = query.get("time");
  const show =
    cinema && date && time && !Number.isNaN(Date.parse(date))
      ? `${cinema.name} · ${formatDate(date, { weekday: "short", day: "numeric", month: "short" })}`
      : null;
  const extra = cinema?.extra ?? 0;
  const router = useRouter();
  const movieId = Number(query.get("movie"));
  const [now] = useState(() => indiaNow(Date.now()));
  const times =
    show && cinema && date
      ? showTimes(movieId, cinema.id, date).filter((t) => date !== now.date || t > now.time || t === time)
      : [];

  // Seats booked by others for this show, on top of the sample hall's sold seats.
  const showKey = show && cinema && date && time ? `${movieId}|${cinema.id}|${date}|${time}` : "";
  const [booked, setBooked] = useState<{ key: string; ids: string[] | null }>({ key: "", ids: [] });
  useEffect(() => {
    if (!showKey) return;
    const [movie, cinemaId, date, time] = showKey.split("|");
    let current = true;
    getSoldSeats({ movieId: Number(movie), cinemaId, date, time }).then((ids) => {
      if (!current) return;
      setBooked({ key: showKey, ids });
      if (ids) setSelected((chosen) => chosen.filter((id) => !ids.includes(id)));
    });
    return () => {
      current = false;
    };
  }, [showKey]);
  const loaded = booked.key === showKey;
  const sold = useMemo(
    () => new Set([...SEATS.filter((s) => s.taken).map((s) => s.id), ...(loaded ? (booked.ids ?? []) : [])]),
    [loaded, booked],
  );

  const seat = focus === null ? null : SEATS[focus];
  const labelled = hovered !== null ? SEATS[hovered] : view !== "seat" ? seat : null;
  const chosen = SEATS.filter((s) => selected.includes(s.id));
  const total = chosen.reduce((sum, s) => sum + s.price + extra, 0);
  const isChosen = seat !== null && selected.includes(seat.id);

  function toggle(index: number) {
    const s = SEATS[index];
    if (sold.has(s.id)) return;
    setNotice("");
    if (selected.includes(s.id)) {
      setSelected(selected.filter((id) => id !== s.id));
    } else if (selected.length >= MAX_SEATS) {
      setNotice(`You can book up to ${MAX_SEATS} seats.`);
      return;
    } else {
      setSelected([...selected, s.id]);
    }
    setFocus(index);
  }

  /** Seats belong to one show, so switching time starts the selection again. */
  function changeTime(next: string) {
    if (next === time) return;
    const params = new URLSearchParams(query.toString());
    params.set("time", next);
    params.delete("seats");
    router.replace(`/seats?${params}`, { scroll: false });
    setNotice(selected.length ? "Show time changed. Please select your seats again." : "");
    setSelected([]);
    setFocus(null);
    setHovered(null);
    if (view === "seat") setView("angle");
  }

  function pick(index: number) {
    // In the seat view a click moves you to that seat without booking it.
    if (view !== "seat") toggle(index);
    else if (!sold.has(SEATS[index].id)) setFocus(index);
  }

  function checkout() {
    const params = new URLSearchParams(query.toString());
    params.set("seats", chosen.map((s) => s.id).join(","));
    router.push(`/checkout?${params}`);
  }

  return (
    <main className="fixed inset-0 flex flex-col bg-[#0b0910] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/">
          <Image src="/brand/vistora-logo-header.png" alt="VISTORA home" width={900} height={260} priority className="h-10 w-auto" />
        </Link>
        {show && (
          <div className="order-last w-full text-center sm:order-none sm:w-auto">
            <Link href={`/movie/${movieId}`} className="font-semibold hover:text-amber-300">
              {query.get("title")}
            </Link>
            <p className="text-xs text-white/60">{show}</p>
          </div>
        )}
        <p className="rounded-full border border-amber-400/50 px-3 py-1 text-xs text-amber-300">Demo: not a real booking</p>
      </header>

      {times.length > 0 && (
        <nav aria-label="Show times" className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3 [justify-content:safe_center]">
          {times.map((t) => (
            <button
              key={t}
              onClick={() => changeTime(t)}
              aria-pressed={t === time}
              className={`shrink-0 rounded-xl border px-4 py-2 text-sm transition ${t === time ? "border-amber-400 bg-amber-400 font-semibold text-black" : "border-amber-400/40 text-amber-300 hover:bg-amber-400/15"}`}
            >
              {formatTime(t)}
            </button>
          ))}
        </nav>
      )}

      <div className="relative min-h-0 flex-1 touch-none overflow-hidden">
        <Canvas camera={{ position: [-16, 17, -4], fov: 48, near: 0.05, far: 100 }} dpr={[1, typeof window !== "undefined" && window.innerWidth < 768 ? 1.4 : 1.75]}>
          <color attach="background" args={["#0b0910"]} />
          <hemisphereLight args={["#fff1e0", "#1a1420", 0.9]} />
          <directionalLight position={[3, 12, 4]} intensity={0.9} color="#ffe8cc" />
          {/* Soft panels that give the leather its reflections; rendered once. */}
          <Environment resolution={128} frames={1} environmentIntensity={0.55}>
            <Lightformer position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} intensity={1.2} color="#ffe6c8" />
            <Lightformer position={[0, 2, -6]} scale={[10, 4, 1]} intensity={1} color="#aebfff" />
            <Lightformer position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} intensity={0.8} color="#ffc78a" />
            <Lightformer position={[6, 2, 0]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} intensity={0.8} color="#ffc78a" />
          </Environment>
          {[7, 16].map((z) => (
            <pointLight key={z} position={[0, 7, z]} intensity={30} distance={16} color="#ffd9ae" />
          ))}
          <Hall />
          <Screen sound={sound} onState={setTrailer} />
          <Chairs selected={selected} sold={sold} showMarks={view !== "seat"} hovered={hovered} onHover={setHovered} onPick={pick} />
          <TrackLabel target={label} position={labelled?.position ?? null} />
          <CameraRig view={view} seat={seat} recentre={recentre} />
        </Canvas>

        <div ref={label} className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap rounded-md bg-black/85 px-3 py-1.5 text-center text-xs">
          {labelled && (
            <>
              <strong>Row {labelled.row} · Seat {labelled.number}</strong>
              <br />
              {labelled.tier} · ₹{labelled.price + extra} · {sold.has(labelled.id) ? "Sold" : "Available"}
            </>
          )}
        </div>

        {view !== "seat" && (
          <ul className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-wrap gap-x-4 gap-y-1 rounded-xl bg-black/75 px-3 py-2 text-xs">
            {(
              [
                [SEAT_COLORS.Classic, `Classic ₹${180 + extra}`],
                [SEAT_COLORS.Prime, `Prime ₹${260 + extra}`],
                [SEAT_COLORS.Recliner, `Recliner ₹${450 + extra}`],
                [SEAT_COLORS.selected, "Selected"],
                [SEAT_COLORS.sold, "Sold"],
              ] as const
            ).map(([color, label]) => (
              <li key={label} className="flex items-center gap-1.5">
                <span aria-hidden className="grid h-3.5 w-3.5 place-items-center rounded text-[11px] font-bold leading-none" style={{ background: color }}>
                  {label === "Sold" && "✕"}
                </span>
                {label}
              </li>
            ))}
          </ul>
        )}

        <div className="absolute left-1/2 top-2 flex -translate-x-1/2 gap-1 rounded-full bg-black/60 p-1">
          {(["top", "angle", "seat"] as const).map((v) => (
            <button
              key={v}
              className={`${button} whitespace-nowrap ${view === v ? "bg-white text-black" : "hover:bg-white/10"}`}
              disabled={v === "seat" && !seat}
              onClick={() => {
                setView(v);
                setHovered(null);
              }}
            >
              {{ top: "Top view", angle: "Hall view", seat: "Seat view" }[v]}
            </button>
          ))}
        </div>
      </div>

      {/* The bottom space keeps buttons clear of the host's badge in the lower right corner. */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 pb-16 pt-3">
        <div className="text-sm" aria-live="polite">
          {view === "seat" && seat ? (
            <p>
              <strong>Row {seat.row} · Seat {seat.number}</strong> ({seat.tier}, ₹{seat.price + extra}). Drag to look around.
            </p>
          ) : chosen.length ? (
            <p>
              <strong>{chosen.map((s) => s.id).join(", ")}</strong> · ₹{total}
            </p>
          ) : (
            <p className="text-white/60">Tap a seat to select it, then try the seat view.</p>
          )}
          <p className="text-xs text-amber-300">{loaded && booked.ids === null ? "Live seat availability could not be loaded." : notice}</p>
          <p className="text-[10px] text-white/40">Trailer: Big Buck Bunny © Blender Foundation, CC BY 3.0, bigbuckbunny.org</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {show && chosen.length > 0 && (
            <button className={`${gold} order-last`} onClick={checkout}>Continue · ₹{total}</button>
          )}
          {view === "seat" && seat ? (
            <>
              {/* Any click retries playback, so this button needs no handler. */}
              {trailer === "paused" && <button className={gold}>▶ Play trailer</button>}
              {trailer === "error" && <p className="self-center text-sm text-red-300">This browser could not load the trailer.</p>}
              <button className={ghost} onClick={() => setRecentre(recentre + 1)}>View screen</button>
              <button className={ghost} onClick={() => setSound(!sound)}>{sound ? "Mute" : "Sound on"}</button>
              <button className={ghost} onClick={() => setView("angle")}>Back to hall</button>
              <button className={gold} onClick={() => toggle(focus!)}>{isChosen ? "Remove seat" : "Select this seat"}</button>
            </>
          ) : (
            <button className={gold} disabled={!seat} onClick={() => setView("seat")}>
              {seat ? `See the view from ${seat.id}` : "See the view"}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
