import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Header } from "@/components/home/Header";
import { Art } from "@/components/home/Poster";
import { ShowTimes } from "@/components/home/ShowTimes";
import { getMovie } from "@/lib/movies";
import { formatDate } from "@/lib/shows";

export const metadata: Metadata = { title: "Show times | VISTORA" };

export default function MoviePage({ params }: PageProps<"/movie/[id]">) {
  return (
    <>
      <Header />
      <Suspense fallback={<p className="p-10 text-center text-cream/50">Loading movie…</p>}>
        <Details params={params} />
      </Suspense>
    </>
  );
}

async function Details({ params }: Pick<PageProps<"/movie/[id]">, "params">) {
  const { id } = await params;
  const movie = /^\d+$/.test(id) ? await getMovie(Number(id)) : null;
  if (!movie) notFound();
  const facts = [
    movie.language,
    movie.runtime && `${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m`,
    movie.rating && `★ ${movie.rating.toFixed(1)}`,
  ].filter(Boolean);

  return (
    <main>
      <section className="relative overflow-hidden">
        {movie.backdrop && (
          <div aria-hidden className="absolute inset-0 opacity-30">
            <Art movie={movie} wide eager sizes="100vw" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/30" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-center gap-8 px-4 py-10 sm:px-8 md:flex-row md:items-start">
          <div className="relative aspect-[2/3] w-52 shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/15 md:w-72">
            <Art movie={movie} eager sizes="288px" />
          </div>
          <div className="text-center md:text-left">
            <h1 className="text-3xl font-bold sm:text-5xl">{movie.title}</h1>
            <p className="mt-3 text-sm text-cream/70">{facts.join(" · ")}</p>
            <ul className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
              {movie.genres.map((g) => <li key={g} className="rounded-full border border-white/15 px-3 py-1 text-xs">{g}</li>)}
            </ul>
            <p className="mt-5 max-w-2xl text-cream/80">{movie.overview}</p>
            {movie.director && <p className="mt-4 text-sm text-cream/60">Directed by <span className="text-gold">{movie.director}</span></p>}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-8">
        <section className="py-8">
          <h2 className="mb-6 text-2xl font-semibold">Show times</h2>
          {movie.released ? (
            <>
              <ShowTimes movieId={movie.id} title={movie.title} />
              <p className="mt-4 text-xs text-cream/40">Demo schedule: show times and prices are not from the cinemas.</p>
            </>
          ) : (
            <p className="rounded-2xl border border-white/10 bg-panel p-6">
              Booking has not opened yet.{movie.releaseDate && ` Releases on ${formatDate(movie.releaseDate, { day: "numeric", month: "long", year: "numeric" })}.`}
            </p>
          )}
        </section>

        {movie.cast.length > 0 && (
          <section className="py-8">
            <h2 className="mb-6 text-2xl font-semibold">Cast</h2>
            <ul className="grid grid-cols-3 gap-5 sm:grid-cols-4 lg:grid-cols-8">
              {movie.cast.map((c) => (
                <li key={`${c.name}-${c.role}`} className="text-center">
                  <div className="relative mx-auto aspect-square w-full max-w-28 overflow-hidden rounded-full bg-panel">
                    {c.photo && <Image src={c.photo} alt="" fill unoptimized className="object-cover object-top" />}
                  </div>
                  <p className="mt-2 text-sm">{c.name}</p>
                  <p className="text-xs text-cream/50">{c.role}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="text-center text-xs text-cream/40">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </main>
  );
}
