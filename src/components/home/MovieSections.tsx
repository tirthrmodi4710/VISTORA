"use client";

import Link from "next/link";
import { useState } from "react";
import type { Movie } from "@/lib/movies";
import { useCity } from "./city";
import { Art } from "./Poster";

function Card({ movie, upcoming }: { movie: Movie; upcoming?: boolean }) {
  const date = movie.releaseDate
    ? new Date(movie.releaseDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "Coming soon";
  return (
    <article className="group">
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl ring-1 ring-white/10 transition duration-500 group-hover:-translate-y-2 group-hover:shadow-2xl group-hover:shadow-royal/30 group-hover:ring-gold/50">
        <Link href={`/movie/${movie.id}`} aria-label={movie.title} className="absolute inset-0">
          <Art movie={movie} sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw" />
        </Link>
        {movie.rating !== null && <span className="absolute right-2 top-2 rounded-full bg-ink/80 px-2 py-1 text-xs text-gold">★ {movie.rating.toFixed(1)}</span>}
      </div>
      <h3 className="mt-3 truncate font-medium">{movie.title}</h3>
      <p className="text-xs text-cream/50">{movie.language}{upcoming && ` · ${date}`}</p>
      {!upcoming && (
        <Link href={`/movie/${movie.id}`} className="mt-3 block rounded-full border border-gold/40 py-2 text-center text-sm text-gold transition hover:bg-gold hover:text-ink">
          Book
        </Link>
      )}
    </article>
  );
}

const grid = "grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-5";

export function MovieSections({ nowShowing, upcoming }: { nowShowing: Movie[]; upcoming: Movie[] }) {
  const [city] = useCity();
  const [language, setLanguage] = useState("All");
  const [query, setQuery] = useState("");
  const languages = ["All", ...new Set(nowShowing.map((m) => m.language))];
  const shown = nowShowing.filter(
    (m) => (language === "All" || m.language === language) && m.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-8">
      <section id="now-showing" className="scroll-mt-24 py-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl font-semibold sm:text-3xl">Now showing{city && <span className="text-gold"> in {city}</span>}</h2>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search movies" aria-label="Search movies" className="w-full rounded-full border border-white/10 bg-panel px-5 py-2.5 text-sm outline-none focus:border-gold sm:w-64" />
        </div>
        <div className="mb-8 flex gap-2 overflow-x-auto pb-1">
          {languages.map((l) => (
            <button key={l} onClick={() => setLanguage(l)} aria-pressed={language === l} className={`shrink-0 rounded-full px-4 py-1.5 text-sm transition ${language === l ? "bg-royal text-white" : "bg-white/5 text-cream/70 hover:bg-white/10"}`}>
              {l}
            </button>
          ))}
        </div>
        {shown.length ? (
          <div className={grid}>{shown.map((m) => <Card key={m.id} movie={m} />)}</div>
        ) : (
          <p className="py-10 text-center text-cream/50">No movies match your search.</p>
        )}
      </section>

      {upcoming.length > 0 && (
        <section id="upcoming" className="scroll-mt-24 py-14">
          <h2 className="mb-8 text-2xl font-semibold sm:text-3xl">Coming soon</h2>
          <div className={grid}>{upcoming.slice(0, 10).map((m) => <Card key={m.id} movie={m} upcoming />)}</div>
        </section>
      )}
    </div>
  );
}
