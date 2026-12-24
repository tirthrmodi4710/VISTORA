"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { CINEMAS, formatDate, formatTime, indiaNow, showTimes } from "@/lib/shows";
import { useCity } from "./city";

const BASE = { min: 180, max: 450 };
const never = () => () => {};

export function ShowTimes({ movieId, title }: { movieId: number; title: string }) {
  const [city] = useCity();
  // The current minute is only known in the browser.
  const minute = useSyncExternalStore(never, () => Math.floor(Date.now() / 60_000), () => 0);
  const [picked, setPicked] = useState<string | null>(null);
  if (!minute) return <p className="text-cream/50">Loading show times…</p>;
  if (!city) return <p className="rounded-2xl border border-white/10 bg-panel p-6">Choose your city at the top of the page to see show times.</p>;
  const cinemas = CINEMAS[city];
  if (!cinemas) return <p className="rounded-2xl border border-white/10 bg-panel p-6">Cinemas in {city} are coming soon. Try Ahmedabad, Mumbai or Bengaluru.</p>;

  const now = indiaNow(minute * 60_000);
  const dates = Array.from({ length: 7 }, (_, i) => indiaNow(minute * 60_000 + i * 86_400_000).date);
  const date = picked && dates.includes(picked) ? picked : dates[0];

  return (
    <div>
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {dates.map((d) => (
          <button key={d} onClick={() => setPicked(d)} aria-pressed={d === date} className={`w-16 shrink-0 rounded-2xl py-3 text-center transition ${d === date ? "bg-royal text-white" : "bg-panel text-cream/70 hover:bg-white/10"}`}>
            <span className="block text-xs">{formatDate(d, { weekday: "short" })}</span>
            <span className="block text-xl font-semibold">{formatDate(d, { day: "numeric" })}</span>
            <span className="block text-xs">{formatDate(d, { month: "short" })}</span>
          </button>
        ))}
      </div>
      <ul className="space-y-4">
        {cinemas.map((cinema) => {
          const times = showTimes(movieId, cinema.id, date).filter((t) => date !== now.date || t > now.time);
          return (
            <li key={cinema.id} className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-panel p-5 md:flex-row md:items-center">
              <div className="md:w-80">
                <p className="font-semibold">{cinema.name}</p>
                <p className="text-xs text-cream/50">{cinema.area}, {city} · ₹{BASE.min + cinema.extra} to ₹{BASE.max + cinema.extra}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {times.length ? (
                  times.map((time) => (
                    <Link key={time} href={{ pathname: "/seats", query: { movie: movieId, title, cinema: cinema.id, date, time } }} className="rounded-xl border border-gold/40 px-4 py-2 text-sm text-gold transition hover:bg-gold hover:text-ink">
                      {formatTime(time)}
                    </Link>
                  ))
                ) : (
                  <p className="text-sm text-cream/50">No more shows today.</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
