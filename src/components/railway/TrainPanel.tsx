import { useMemo, useState } from "react";
import type { LiveStatus } from "@/lib/loko";
import { CATEGORIES, category, clock, ist, kilometres, positionAt, runAt, stationName, trainName, type RailData, type Train } from "@/lib/rail";
import { CoachIcon } from "./CoachIcon";

type Props = {
  data: RailData;
  train: Train;
  now: number;
  night: boolean;
  delay: number | undefined;
  /** undefined while being checked, null when there is none. */
  live: LiveStatus | null | undefined;
  follow: boolean;
  onFollow: () => void;
  onRoute: () => void;
  onRide: () => void;
  onClose: () => void;
};

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TABS = ["Stops", "Train", "Stats"] as const;
const span = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h ${Math.round(minutes % 60)}m` : `${Math.round(minutes)}m`);

export function TrainPanel({ data, train, now, night, delay, live, follow, onFollow, onRoute, onRide, onClose }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Stops");
  const [earlier, setEarlier] = useState(false);
  const [copied, setCopied] = useState(false);
  const marks = useMemo(() => kilometres(data, train), [data, train]);

  const stops = train[4];
  const [first, last] = [stops[0], stops[stops.length - 1]];
  const name = (code: string) => stationName(data.stations[code][0]);
  const color = CATEGORIES.find((c) => c.name === category(train[2]))!.color;
  const run = runAt(train, now, delay);
  const at = run ? positionAt(data, train, run.elapsed) : null;
  const total = marks[marks.length - 1];
  const done = at ? marks[at.next - 1] + at.covered : 0;
  const late = delay ?? 0;
  // Standing at a station, or on the way to the next one.
  const standing = !!at && at.halted && run!.elapsed >= stops[at.next][1] ? at.next : at?.halted ? at.next - 1 : -1;
  const coming = at ? (standing === at.next - 1 ? at.next - 1 : at.next) : -1;
  const passed = at ? (standing >= 0 ? standing : at.next) : 0;

  const muted = night ? "text-cream/55" : "text-ink/55";
  const accent = night ? "text-gold" : "text-royal";
  const tile = night ? "border-white/10 bg-white/5" : "border-ink/5 bg-white";
  const button = `flex-1 rounded-2xl border py-2.5 text-sm font-semibold transition hover:border-gold disabled:opacity-50 ${tile}`;

  const stretches = stops.slice(1).map((s, i) => ({ minutes: s[1] - stops[i][2], from: stops[i][0], to: s[0] }));
  const longest = stretches.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const journey = last[1] - first[2];
  const days = WEEK.filter((_, i) => train[3] & (1 << i));

  async function share() {
    await navigator.clipboard.writeText(`${window.location.origin}/railway?train=${train[0]}`).then(() => setCopied(true), () => {});
  }

  const facts = (rows: [string, string][]) => (
    <dl className="grid grid-cols-2 gap-2">
      {rows.map(([label, value]) => (
        <div key={label} className={`rounded-2xl border px-3 py-2.5 ${tile}`}>
          <dt className={`text-[10px] uppercase tracking-widest ${muted}`}>{label}</dt>
          <dd className="mt-1 text-sm font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-4 text-sm">
        <button onClick={onClose} className={`font-semibold ${accent}`}>‹ Back</button>
        <span className="flex items-center gap-4">
          <button onClick={share} className={`text-xs font-semibold ${accent}`}>{copied ? "Link copied ✓" : "Share"}</button>
          <button onClick={onClose} aria-label="Close" className={muted}>✕</button>
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        <div className="flex items-center gap-3">
          <CoachIcon color={color} className="w-20 shrink-0 drop-shadow-lg" />
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs">
              <span className="rounded-md px-1.5 py-0.5 font-bold" style={{ background: `${color}2e` }}>{train[0]}</span>
              <span className={muted}>{ist(now).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })} · {train[2]}</span>
            </p>
            <h2 className="mt-1 text-lg font-bold leading-tight">{trainName(train[1])}</h2>
          </div>
        </div>

        <div className="mt-4">
          <p className="flex justify-between gap-3 text-sm font-semibold">
            <span className="truncate">{name(first[0])}</span>
            <span className="truncate text-right">{name(last[0])}</span>
          </p>
          <div className={`relative my-2 h-1 rounded-full ${night ? "bg-white/15" : "bg-ink/10"}`}>
            <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-royal to-gold transition-all duration-1000" style={{ width: `${(done / total) * 100}%` }} />
            {at && <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-gold" style={{ left: `${(done / total) * 100}%` }} />}
          </div>
          <p className={`flex justify-between text-xs tabular-nums ${muted}`}>
            <span>{clock(first[2])}</span>
            <span>{at ? `≈${Math.round(done)} of ${Math.round(total)} km` : `≈${Math.round(total)} km`}</span>
            <span>{clock(last[1])}</span>
          </p>
        </div>

        {at ? (
          <div className={`mt-3 grid grid-cols-[auto_1fr_auto] items-center divide-x divide-current/10 rounded-3xl border py-3 text-center ${tile}`}>
            <p className="px-4 text-2xl font-bold tabular-nums">
              {at.speed}
              <span className={`block text-[10px] font-medium ${muted}`}>km/h approx.</span>
            </p>
            <p className="min-w-0 px-2">
              <span className={`block text-[11px] ${muted}`}>{standing >= 0 ? "Standing at" : "Next stop"}</span>
              <span className="block truncate text-sm font-bold">{name(stops[coming][0])}</span>
              <span className={`block text-[11px] ${accent}`}>
                {standing >= 0 ? `Leaves ${clock(stops[coming][2] + late)}` : `${clock(stops[coming][1] + late)} · in ${span(Math.max(stops[coming][1] - run!.elapsed, 0))}`}
              </span>
            </p>
            <p className="px-4 text-xl font-bold tabular-nums">
              {Math.max(Math.round(total - done), 0)}
              <span className={`block text-[10px] font-medium ${muted}`}>km left</span>
            </p>
          </div>
        ) : (
          <p className={`mt-3 rounded-2xl border px-3 py-3 text-sm ${tile}`}>Not on the line right now. Runs {days.length === 7 ? "daily" : days.join(", ")}.</p>
        )}

        <div className="mt-3 flex gap-2">
          <button onClick={onRoute} className={button}>Route</button>
          <button onClick={onFollow} disabled={!at} aria-pressed={follow} className={follow ? `${button} !border-gold !bg-gold !text-ink` : button}>{follow ? "Following" : "Follow"}</button>
          <button onClick={onRide} disabled={!at} className="flex-1 rounded-2xl bg-gradient-to-r from-gold-light to-gold py-2.5 text-sm font-semibold text-ink shadow-lg shadow-gold/30 transition hover:-translate-y-0.5 disabled:opacity-50">Ride 3D</button>
        </div>

        <p className={`mt-3 rounded-2xl border px-3 py-2 text-xs ${tile}`}>
          {live
            ? `Live report: ${live.state.replace("_", " ")}${live.station ? ` · near ${data.stations[live.station] ? name(live.station) : live.station}` : ""}`
            : live === null ? "No live report. Estimated from the timetable." : "Checking live status…"}
          {delay !== undefined && <strong className={late > 0 ? " text-red-500" : " text-emerald-500"}>{late > 0 ? ` · ${late} min late` : " · On time"}</strong>}
        </p>

        <div role="tablist" className="mt-4 flex border-b border-current/10">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`flex-1 border-b-2 py-2 text-sm font-semibold transition ${tab === t ? `border-gold ${accent}` : `border-transparent ${muted}`}`}>{t}</button>
          ))}
        </div>

        {tab === "Stops" && (
          <div className="pt-3">
            <p className={`flex justify-between text-[11px] ${muted}`}>
              <span>{stops.length} stations</span>
              <span className="flex gap-4"><span>Schedule</span><span className="w-12 text-right">Expected</span></span>
            </p>
            {passed > 1 && (
              <button onClick={() => setEarlier(!earlier)} className={`w-full py-2 text-xs font-semibold ${accent}`}>
                {earlier ? "Hide earlier stops" : `Show ${passed - 1} earlier stops`}
              </button>
            )}
            <ol>
              {stops.map(([code, arrive, depart], i) => {
                if (!earlier && i < passed - 1) return null;
                const time = i ? arrive : depart;
                const next = i === coming;
                const gone = i < passed;
                return (
                  <li key={`${code}-${i}`} className="relative flex items-center gap-3 pl-6">
                    {i < stops.length - 1 && <span aria-hidden className={`absolute left-[5px] top-1/2 h-full w-0.5 ${gone ? "bg-royal" : "bg-royal/25"}`} />}
                    <span aria-hidden className={`absolute left-0 z-10 h-3 w-3 rounded-full border-2 border-royal ${next ? "bg-gold ring-4 ring-gold/30" : gone ? "bg-royal" : night ? "bg-panel" : "bg-white"}`} />
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3 border-b border-current/10 py-2.5">
                      <span className="min-w-0">
                        <span className={`block truncate text-sm font-semibold ${next ? accent : ""}`}>{name(code)}</span>
                        <span className={`block text-[11px] ${muted}`}>{code}{next ? " · Next" : ""}{depart > arrive && i > 0 && i < stops.length - 1 ? ` · ${depart - arrive} min halt` : ""}</span>
                      </span>
                      <span className="flex gap-4 tabular-nums">
                        <span className={`text-sm ${muted}`}>
                          {clock(time)}
                          <span className="block text-right text-[10px]">{time >= 1440 ? `+${Math.floor(time / 1440)}d` : i ? "Arr" : "Dep"}</span>
                        </span>
                        <span className="w-12 text-right text-sm font-bold">
                          {gone || !at || delay === undefined ? "–" : clock(time + late)}
                          {!gone && !!at && late > 0 && <span className="block text-[10px] font-semibold text-red-500">+{late}m</span>}
                        </span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        {tab === "Train" && (
          <div className="pt-3">{facts([["Type", train[2]], ["Number", train[0]], ["Runs on", days.length === 7 ? "Every day" : days.join(", ")], ["Halts", String(Math.max(stops.length - 2, 0))]])}</div>
        )}
        {tab === "Stats" && (
          <div className="pt-3">
            {facts([["Journey time", span(journey)], ["Distance", `≈${Math.round(total)} km`], ["Average speed", `≈${Math.round((total / journey) * 60)} km/h`], ["Time halted", span(stops.slice(1, -1).reduce((sum, s) => sum + s[2] - s[1], 0))]])}
            <p className={`mt-2 rounded-2xl border px-3 py-3 text-sm ${tile}`}>
              The longest stretch between stops is <strong>{span(longest.minutes)}</strong>, from {name(longest.from)} to {name(longest.to)}.
            </p>
          </div>
        )}
        <p className={`mt-3 text-[11px] ${muted}`}>Position, speed, distance and expected times are estimates.</p>
      </div>
    </>
  );
}
