"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { createBooking } from "@/lib/actions";
import { price, readShow, rupees } from "@/lib/booking";
import { formatDate, formatTime } from "@/lib/shows";

export default function Checkout() {
  const query = useSearchParams();
  const router = useRouter();
  // Read on every change: Next.js keeps this page alive while you edit your seats.
  const selection = query.toString();
  const show = useMemo(() => readShow(new URLSearchParams(selection)), [selection]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!show) {
    return (
      <div className="p-10 text-center">
        <p>This selection can no longer be booked. The show may have started.</p>
        <Link href="/movies" className="mt-4 inline-block text-gold underline">Choose a movie</Link>
      </div>
    );
  }

  const { tickets, fee, gst, total } = price(show);

  async function confirm() {
    setSaving(true);
    setError("");
    const result = await createBooking(query.toString()).catch(() => ({ error: "No connection. Please try again." }));
    if ("error" in result) {
      setError(result.error);
      setSaving(false);
    } else {
      setSaving(false);
      router.replace(`/ticket?id=${result.id}`);
    }
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-10 md:grid-cols-2">
      <section className="h-fit rounded-3xl border border-white/10 bg-panel p-6">
        <h1 className="text-2xl font-semibold">Booking summary</h1>
        <p className="mt-5 text-lg font-semibold text-gold">{show.title}</p>
        <p className="text-sm text-cream/70">{show.cinema.name}, {show.cinema.area}</p>
        <p className="text-sm text-cream/70">{formatDate(show.date, { weekday: "long", day: "numeric", month: "long" })} · {formatTime(show.time)}</p>
        <ul className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
          {show.seats.map((s) => (
            <li key={s.id} className="flex justify-between">
              <span>Seat {s.id} <span className="text-cream/50">({s.tier})</span></span>
              <span>{rupees(s.price + show.cinema.extra)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm text-cream/70">
          <div className="flex justify-between"><dt>Tickets</dt><dd>{rupees(tickets)}</dd></div>
          <div className="flex justify-between"><dt>Convenience fee</dt><dd>{rupees(fee)}</dd></div>
          <div className="flex justify-between"><dt>GST on fee (18%)</dt><dd>{rupees(gst)}</dd></div>
          <div className="flex justify-between pt-2 text-lg font-semibold text-cream"><dt>Total</dt><dd>{rupees(total)}</dd></div>
        </dl>
        <Link href={`/seats?${query.toString()}`} className="mt-4 inline-block text-sm text-gold underline">Change seats</Link>
      </section>

      <section className="h-fit space-y-4 rounded-3xl border border-white/10 bg-panel p-6">
        <h2 className="text-xl font-semibold">Confirm your booking</h2>
        <p className="text-sm text-cream/70">The ticket is issued in the name on your account.</p>
        <p className="text-xs text-cream/50">Demo: no payment is taken and nothing is sent.</p>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <button onClick={confirm} disabled={saving} className="w-full rounded-full bg-gradient-to-r from-gold-light to-gold py-3 font-semibold text-ink transition hover:-translate-y-0.5 disabled:opacity-60">
          {saving ? "Booking…" : "Confirm demo booking"}
        </button>
      </section>
    </main>
  );
}
