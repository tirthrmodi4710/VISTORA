"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Movie } from "@/lib/movies";
import { Art } from "./Poster";

export function Hero({ movies }: { movies: Movie[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [touch, setTouch] = useState<number | null>(null);
  const go = (step: number) => setActive((i) => (i + step + movies.length) % movies.length);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setActive((i) => (i + 1) % movies.length), 6000);
    return () => clearTimeout(timer);
  }, [active, paused, movies.length]);

  return (
    <section
      aria-label="Trending movies"
      className="relative grid overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => setTouch(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const moved = e.changedTouches[0].clientX - (touch ?? 0);
        if (touch !== null && Math.abs(moved) > 50) go(moved < 0 ? 1 : -1);
      }}
    >
      {movies.map((movie, i) => (
        // Slides share one grid cell, so the tallest one sets the height.
        // On wide screens the height follows the 16:9 artwork, so nothing is cut off.
        <article key={movie.id} inert={i !== active} className={`relative flex flex-col transition-opacity duration-1000 [grid-area:1/1] lg:h-[min(56.25vw,calc(100svh-4.5rem))] lg:min-h-[460px] ${i === active ? "opacity-100" : "opacity-0"}`}>
          <div aria-hidden className="absolute inset-0 overflow-hidden opacity-40 blur-2xl lg:hidden">
            <Art movie={movie} wide eager={i === 0} sizes="100vw" />
          </div>
          <div className="relative aspect-video w-full shrink-0 lg:absolute lg:right-0 lg:top-0 lg:h-full lg:w-auto lg:max-w-full">
            <Art movie={movie} wide eager={i === 0} sizes="100vw" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-transparent lg:via-ink/10" />
            <div className="absolute inset-0 hidden bg-gradient-to-r from-ink via-ink/30 to-transparent lg:block" />
          </div>
          <div className={`relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-start px-4 pb-16 pt-2 lg:justify-end transition-opacity sm:px-8 lg:pb-20 ${i === active ? "opacity-100 delay-500 duration-500" : "opacity-0 duration-300"}`}>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.35em] text-gold">Trending this week</p>
            <h1 className="max-w-3xl text-3xl font-bold leading-tight sm:text-5xl xl:text-6xl">{movie.title}</h1>
            <p className="mt-3 text-sm text-cream/70">
              {movie.language}
              {movie.rating !== null && ` · ★ ${movie.rating.toFixed(1)}`}
            </p>
            <p className="mt-3 line-clamp-3 max-w-xl text-sm text-cream/80 sm:text-base">{movie.overview}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={`/movie/${movie.id}`} className="rounded-full bg-gradient-to-r from-gold-light to-gold px-7 py-3 text-sm font-semibold text-ink shadow-lg shadow-gold/20 transition hover:-translate-y-0.5">
                Book tickets
              </Link>
              <a href="#now-showing" className="rounded-full border border-white/25 px-7 py-3 text-sm backdrop-blur transition hover:bg-white/10">
                Browse movies
              </a>
            </div>
          </div>
        </article>
      ))}
      <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2">
        {movies.map((m, i) => (
          <button key={m.id} aria-label={`Show ${m.title}`} aria-current={i === active} onClick={() => setActive(i)} className={`h-1.5 rounded-full transition-all ${i === active ? "w-10 bg-gold" : "w-4 bg-white/30"}`} />
        ))}
      </div>
    </section>
  );
}
