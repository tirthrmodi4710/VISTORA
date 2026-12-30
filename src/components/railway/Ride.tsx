import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { clock, ist, kilometres, positionAt, routeOf, runAt, skyAt, stationName, trainName, type RailData, type Train } from "@/lib/rail";
import { liveRoute } from "@/lib/loko";
import { LOOKS, RideScene, VIEWS, type Motion, type Turned, type View } from "./RideScene";
import type { Halt } from "./station";
import { makeTrack, stationsAlong } from "./track";
import { CREDITS } from "./world";

/** City terminals that few trains in the timetable call at. */
const TERMINI = ["CSMT", "MMCT", "BDTS", "LTT", "NDLS", "DLI", "NZM", "HWH", "SDAH", "MAS", "MS", "SBC", "SC", "HYB", "ADI", "PUNE", "JP", "LKO", "PNBE", "RKMP"];

type Props = { data: RailData; train: Train; now: number; delay: number | undefined; onClose: () => void };

export default function Ride({ data, train, now, delay, onClose }: Props) {
  const [view, setView] = useState<View>("Chase");
  const turned = useRef<Turned>({ yaw: 0, zoom: 1 });
  const drag = useRef<number>(undefined);
  // Picture sharpness, traded for smoothness on slower machines.
  const [sharp, setSharp] = useState(1.5);
  // The mapped line, if Loko has it and it passes the train's stations; ours until then.
  const [mapped, setMapped] = useState<number[][]>();
  useEffect(() => {
    let current = true;
    liveRoute(train[0]).then((points) => current && setMapped(points), () => {});
    return () => {
      current = false;
    };
  }, [train]);
  const marks = useMemo(() => kilometres(data, train), [data, train]);
  const line = useMemo(() => {
    const stations = train[4].map((s) => data.stations[s[0]]);
    const fit = (points: number[][], round: number) => {
      const track = makeTrack(points, round);
      const east = 111_320 * Math.cos((points[0][1] * Math.PI) / 180);
      const along = stationsAlong(track, stations.map(([, lng, lat]) => [(lng - points[0][0]) * east, -(lat - points[0][1]) * 111_000]));
      return { points, track, along };
    };
    if (mapped && mapped.length > 20 && mapped.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) {
      const made = fit(mapped, 14);
      const missed = made.along.filter((a) => a.off > 4000).length;
      if (missed <= stations.length * 0.1) return { ...made, mapped: true };
    }
    return { ...fit(routeOf(data, train), 110), mapped: false };
  }, [data, train, mapped]);
  const track = line.track;
  const halts = useMemo<Halt[]>(() => {
    // A big station is one where many trains call, or a city's own terminus.
    const calls = (code: string) => data.trains.filter((t) => t[4].some((s) => s[0] === code)).length;
    return train[4].map((s, i) => ({ at: line.along[i].at, name: stationName(data.stations[s[0]][0]), big: TERMINI.includes(s[0]) || calls(s[0]) >= 70 }));
  }, [data, train, line]);

  const run = runAt(train, now, delay);
  const at = run ? positionAt(data, train, run.elapsed) : null;
  // The same share of the way between two halts, measured on the line being drawn.
  const share = at ? at.covered / (marks[at.next] - marks[at.next - 1] || 1) : 0;
  const target = at ? halts[at.next - 1].at + (halts[at.next].at - halts[at.next - 1].at) * share : 0;
  const speed = at?.speed ?? 0;

  const motion = useRef<Motion>({
    at: target,
    speed: speed / 3.6,
    roll(seconds) {
      this.at += this.speed * seconds;
    },
  });
  // The scene rolls it on every frame; here it is only steered, jumping if the estimate moves a long way.
  useEffect(() => {
    const m = motion.current;
    const gap = target - m.at;
    if (Math.abs(gap) > 600 || !speed) m.at = target;
    m.speed = speed ? speed / 3.6 + gap / 20 : 0;
  }, [target, speed]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const done = at ? Math.round(((marks[at.next - 1] + at.covered) / marks[marks.length - 1]) * 100) : 0;
  const date = ist(now);
  const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
  const sky = skyAt(minute);
  const glass = "rounded-3xl border border-white/15 bg-ink/60 text-cream shadow-2xl backdrop-blur-xl";

  return (
    <div role="dialog" aria-label={`3D ride on ${trainName(train[1])}`} className="absolute inset-0 z-20 bg-ink">
      <Canvas
        camera={{ fov: 55, near: 0.8, far: 9000 }}
        dpr={Math.min(sharp, window.devicePixelRatio || 1)}
        gl={{ antialias: true }}
        className="cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          drag.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current === undefined) return;
          turned.current.yaw -= (e.clientX - drag.current) * 0.006;
          drag.current = e.clientX;
        }}
        onPointerUp={() => (drag.current = undefined)}
        onPointerCancel={() => (drag.current = undefined)}
        onWheel={(e) => (turned.current.zoom = Math.min(Math.max(turned.current.zoom * Math.exp(e.deltaY * 0.001), 0.4), 2.5))}
      >
        <RideScene key={line.mapped ? "mapped" : "drawn"} origin={line.points[0]} track={track} motion={motion} look={LOOKS[sky]} view={view} type={train[2]} halts={halts} turned={turned} onPace={(fps) => setSharp((now) => (fps < 40 ? Math.max(now - 0.25, 0.75) : fps > 56 ? Math.min(now + 0.25, 1.75) : now))} />
      </Canvas>

      <div className={`absolute left-3 top-3 flex items-center gap-3 py-2 pl-2 pr-5 md:left-4 md:top-4 ${glass}`}>
        <button onClick={onClose} className="rounded-2xl bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">‹ Map</button>
        <div>
          <p className="text-[11px] font-semibold text-gold">{train[0]} · {train[2]}</p>
          <p className="max-w-40 truncate text-sm font-bold sm:max-w-xs">{trainName(train[1])}</p>
        </div>
      </div>
      <p className={`absolute right-3 top-20 px-4 py-2 text-sm font-semibold tabular-nums sm:top-3 md:right-4 md:top-4 ${glass}`}>
        {clock(minute)} <span className="text-xs text-cream/60">IST</span>
      </p>

      <div className="absolute inset-x-3 bottom-3 flex flex-col items-center gap-2">
        <div className={`overflow-hidden ${glass}`}>
        <div role="progressbar" aria-label="Journey covered" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} className="h-1 bg-white/10">
          <div className="h-full bg-gradient-to-r from-royal to-gold transition-[width] duration-1000" style={{ width: `${done}%` }} />
        </div>
        <div className="flex items-center gap-5 px-6 py-3 text-center">
          {at ? (
            <>
              <p className="text-3xl font-bold tabular-nums">{speed}<span className="ml-1 text-[11px] font-medium text-cream/60">km/h</span></p>
              <p className="border-l border-white/15 pl-5">
                <span className="block text-[11px] text-cream/60">{at.halted ? `At station · leaves ${clock(train[4][at.next - (at.covered ? 0 : 1)][2])}` : `Next stop · ${clock(train[4][at.next][1] + (delay ?? 0))}`}</span>
                <span className="block max-w-44 truncate text-sm font-bold">{halts[at.halted && !at.covered ? at.next - 1 : at.next].name}</span>
              </p>
              <p className="border-l border-white/15 pl-5">
                <span className="block text-[11px] text-cream/60">To go</span>
                <span className="text-sm font-bold tabular-nums">{Math.max(Math.round(marks[at.next] - marks[at.next - 1] - at.covered), 0)} km</span>
              </p>
            </>
          ) : (
            <p className="text-sm">This train is not on the line right now.</p>
          )}
        </div>
        </div>
        <div role="group" aria-label="Camera view" className={`flex max-w-full gap-1 overflow-x-auto p-1.5 ${glass}`}>
          {VIEWS.map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => {
              turned.current = { yaw: 0, zoom: 1 };
              setView(v);
            }} className={`whitespace-nowrap rounded-2xl px-4 py-2 text-xs font-semibold transition ${view === v ? "bg-gradient-to-r from-gold-light to-gold text-ink" : "hover:bg-white/10"}`}>
              {v}
            </button>
          ))}
        </div>
        <p className="text-center text-[11px] text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
          {line.mapped ? "Mapped track" : "Approximate track"} · speed and position are estimates ·{" "}
          <a href="https://loko.devh.in" target="_blank" rel="noreferrer" className="font-semibold underline">Train data by Loko</a>
        </p>
        <p className="max-w-3xl text-center text-[10px] leading-tight text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">{CREDITS}</p>
      </div>
    </div>
  );
}
