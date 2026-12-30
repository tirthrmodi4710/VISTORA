import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/home/Header";
import { Hero } from "@/components/home/Hero";
import { MovieSections } from "@/components/home/MovieSections";
import { getCatalogue } from "@/lib/movies";

export const metadata: Metadata = { title: "Movies | VISTORA" };

export default async function Movies() {
  const { sample, trending, nowShowing, upcoming } = await getCatalogue();

  return (
    <div id="top">
      <Header />
      {sample && (
        <p className="bg-royal/25 px-4 py-2 text-center text-xs text-cream/80">
          Sample movies shown. Add a TMDB key to see real releases.
        </p>
      )}
      <main>
        <Hero movies={trending} />
        <MovieSections nowShowing={nowShowing} upcoming={upcoming} />

        <section id="experience" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-14 sm:px-8">
          <div className="rounded-3xl border border-gold/20 bg-gradient-to-br from-royal/30 via-panel to-ink px-6 py-14 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-gold">Only on VISTORA</p>
            <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">See the screen from your seat</h2>
            <p className="mx-auto mt-3 max-w-xl text-cream/70">Walk into the hall, settle into any seat and watch the screen come alive, all before you book.</p>
            <Link href="/seats" className="mt-7 inline-block rounded-full bg-gradient-to-r from-gold-light to-gold px-7 py-3 text-sm font-semibold text-ink transition hover:-translate-y-0.5">
              Step inside the cinema
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/5 px-4 py-10 text-center text-xs text-cream/40">
        <p className="text-sm text-cream/70">VISTORA · Your World of Experiences</p>
        <p className="mt-2">Demo website: no real bookings or payments.</p>
        {!sample && <p className="mt-1">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>}
      </footer>
    </div>
  );
}
