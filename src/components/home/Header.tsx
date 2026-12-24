"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { currentUser, logout } from "@/lib/auth";
import { CITIES, useCity } from "./city";

export function Header() {
  const [city, setCity] = useCity();
  const dialog = useRef<HTMLDialogElement>(null);
  const [user, setUser] = useState<{ name: string } | null>();

  useEffect(() => {
    currentUser().then(setUser, () => setUser(null));
  }, []);

  async function signOut() {
    await logout();
    // A full reload clears every page Next.js was keeping for this user.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <Link href="/">
          <Image src="/brand/vistora-logo-header.png" alt="VISTORA" width={900} height={260} priority className="h-9 w-auto sm:h-11" />
        </Link>
        <nav className="hidden gap-8 text-sm text-cream/70 md:flex">
          <Link className="hover:text-gold" href="/#now-showing">Now Showing</Link>
          <Link className="hover:text-gold" href="/#upcoming">Coming Soon</Link>
          <Link className="hover:text-gold" href="/#experience">Step Inside</Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
        <button onClick={() => dialog.current?.showModal()} className="rounded-full border border-gold/40 px-4 py-2 text-sm transition hover:border-gold hover:bg-gold/10">
          {city ?? "Select city"} <span aria-hidden className="text-gold">▾</span>
        </button>
          {user === null && (
            <Link href="/login" className="whitespace-nowrap rounded-full bg-gradient-to-r from-gold-light to-gold px-4 py-2 text-sm font-semibold text-ink">Sign in</Link>
          )}
          {user && (
            <>
              <span className="hidden max-w-32 truncate text-sm text-cream/70 lg:block">Hi, {user.name}</span>
              <button onClick={signOut} className="whitespace-nowrap text-sm text-cream/60 hover:text-gold">Log out</button>
            </>
          )}
        </div>
      </div>

      <dialog ref={dialog} className="m-auto w-[min(34rem,92vw)] rounded-3xl border border-white/10 bg-panel p-6 text-cream backdrop:bg-black/70 backdrop:backdrop-blur-sm">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Choose your city</h2>
          <button onClick={() => dialog.current?.close()} aria-label="Close" className="text-cream/60 hover:text-cream">✕</button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {CITIES.map((name) => (
            <button
              key={name}
              onClick={() => {
                setCity(name);
                dialog.current?.close();
              }}
              className={`rounded-xl border px-3 py-3 text-sm transition ${city === name ? "border-gold bg-gold/15 text-gold" : "border-white/10 hover:border-royal hover:bg-royal/15"}`}
            >
              {name}
            </button>
          ))}
        </div>
      </dialog>
    </header>
  );
}
