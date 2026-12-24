"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { getBooking } from "@/lib/actions";
import { Booking, rupees } from "@/lib/booking";
import { formatDate, formatTime } from "@/lib/shows";

export default function Ticket() {
  const id = useSearchParams().get("id") ?? "";
  // undefined while loading, null if there is no such ticket.
  const [booking, setBooking] = useState<Booking | null>();
  const [failed, setFailed] = useState(false);
  const [qr, setQr] = useState("");

  useEffect(() => {
    getBooking(id).then(setBooking, () => setFailed(true));
  }, [id]);

  useEffect(() => {
    if (!booking) return;
    // No personal details go into the code.
    const text = ["VISTORA DEMO TICKET", booking.id, booking.title, booking.cinema, `${booking.date} ${booking.time}`, booking.seats.join(" ")].join("\n");
    QRCode.toDataURL(text, { margin: 1, width: 360 }).then(setQr);
  }, [booking]);

  if (failed) return <p className="p-10 text-center">Could not load your ticket. Please refresh the page.</p>;
  if (booking === undefined) return <p className="p-10 text-center">Loading your ticket…</p>;
  if (!booking) {
    return (
      <div className="p-10 text-center">
        <p>No ticket found. Check the link.</p>
        <Link href="/" className="mt-4 inline-block text-gold underline">Back to home</Link>
      </div>
    );
  }

  const facts = [
    ["Date", formatDate(booking.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })],
    ["Time", formatTime(booking.time)],
    ["Seats", booking.seats.join(", ")],
    ["Total", rupees(booking.total)],
    ["Booked by", booking.name],
    ["Booking ID", booking.id],
  ];

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <p className="mb-6 text-center text-lg font-semibold text-gold print:hidden">Your demo booking is confirmed</p>
      <article className="overflow-hidden rounded-3xl border border-gold/30 bg-panel [print-color-adjust:exact]">
        <div className="bg-ink px-6 py-4">
          <Image src="/brand/vistora-logo-header.png" alt="VISTORA" width={900} height={212} className="mx-auto h-12 w-auto" />
        </div>
        <div className="p-6">
          <h1 className="text-2xl font-bold">{booking.title}</h1>
          <p className="text-sm text-cream/60">{booking.cinema}</p>
          <dl className="mt-5 grid grid-cols-2 gap-4">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs uppercase tracking-widest text-cream/40">{label}</dt>
                <dd className="break-words font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="border-t border-dashed border-gold/40 p-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated in the browser */}
          {qr && <img src={qr} alt={`QR code for booking ${booking.id}`} className="mx-auto h-44 w-44 rounded-xl" />}
          <p className="mt-4 text-sm font-semibold text-gold">DEMO TICKET: not valid for entry</p>
        </div>
      </article>
      <div className="mt-6 flex justify-center gap-3 print:hidden">
        <button onClick={() => window.print()} className="rounded-full bg-gradient-to-r from-gold-light to-gold px-6 py-3 text-sm font-semibold text-ink">Print or save as PDF</button>
        <Link href="/" className="rounded-full border border-white/25 px-6 py-3 text-sm">Back to home</Link>
      </div>
    </main>
  );
}
