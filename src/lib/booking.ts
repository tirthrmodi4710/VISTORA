import { MAX_SEATS, SEATS, Seat } from "./hall";
import { Cinema, findCinema, indiaNow, showTimes } from "./shows";

export const FEE_PER_SEAT = 25;
export const GST_ON_FEE = 0.18;

export type Show = { movieId: number; title: string; cinema: Cinema; date: string; time: string; seats: Seat[] };

export type Booking = {
  id: string;
  movieId: number;
  title: string;
  cinema: string;
  date: string;
  time: string;
  seats: string[];
  total: number;
  name: string;
};

/** Reads a selection from the address bar. Returns null if anything in it is not bookable. */
export function readShow(query: { get(name: string): string | null }): Show | null {
  const movieId = Number(query.get("movie"));
  const title = query.get("title");
  const cinema = findCinema(query.get("cinema"));
  const date = query.get("date") ?? "";
  const time = query.get("time") ?? "";
  const ids = [...new Set((query.get("seats") ?? "").split(",").filter(Boolean))];
  const seats = SEATS.filter((s) => ids.includes(s.id) && !s.taken);
  if (!movieId || !title || !cinema || !ids.length || ids.length > MAX_SEATS || seats.length !== ids.length) return null;
  const now = indiaNow(Date.now());
  const upcoming = date > now.date || (date === now.date && time > now.time);
  if (!upcoming || !showTimes(movieId, cinema.id, date).includes(time)) return null;
  return { movieId, title, cinema, date, time, seats };
}

export function price(show: Show) {
  const tickets = show.seats.reduce((sum, s) => sum + s.price + show.cinema.extra, 0);
  const fee = show.seats.length * FEE_PER_SEAT;
  const gst = Math.round(fee * GST_ON_FEE * 100) / 100;
  return { tickets, fee, gst, total: tickets + fee + gst };
}

export const rupees = (amount: number) =>
  `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
