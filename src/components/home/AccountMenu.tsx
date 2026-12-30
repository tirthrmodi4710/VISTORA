"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { currentUser, logout } from "@/lib/auth";

/** Sign in, or the signed-in name with Log out. `next` is where signing in returns to. */
export function AccountMenu({ next = "/" }: { next?: string }) {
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

  if (user === null) {
    return (
      <Link href={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} className="whitespace-nowrap rounded-full bg-gradient-to-r from-gold-light to-gold px-4 py-2 text-sm font-semibold text-ink">
        Sign in
      </Link>
    );
  }
  if (!user) return null;
  return (
    <>
      <span className="hidden max-w-32 truncate text-sm text-cream/70 lg:block">Hi, {user.name}</span>
      <button onClick={signOut} className="whitespace-nowrap text-sm text-cream/60 hover:text-gold">Log out</button>
    </>
  );
}
