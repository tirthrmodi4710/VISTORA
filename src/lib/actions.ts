"use server";

// Everything here runs on the server and can be called by anyone, so inputs are checked.
import { randomBytes } from "node:crypto";
import { Booking, price, readShow } from "./booking";
import { db } from "./db";
import { getMovie } from "./movies";
import { getUser } from "./session";
import { findCinema } from "./shows";

export type ShowKey = { movieId: number; cinemaId: string; date: string; time: string };

/** Seats already sold for one show, or null if the database cannot be reached. */
export async function getSoldSeats({ movieId, cinemaId, date, time }: ShowKey): Promise<string[] | null> {
  if (!Number.isSafeInteger(movieId) || [cinemaId, date, time].some((v) => typeof v !== "string")) return [];
  try {
    if (!(await getUser())) return [];
    const { rows } = await db().query<{ seat_id: string }>(
      "SELECT seat_id FROM booked_seats WHERE cinema_id = $1 AND movie_id = $2 AND show_date = $3 AND show_time = $4",
      [cinemaId, movieId, date, time],
    );
    return rows.map((r) => r.seat_id);
  } catch (error) {
    console.error("Could not read sold seats:", error);
    return null;
  }
}

export type BookingResult = { id: string } | { error: string };

export async function createBooking(query: string): Promise<BookingResult> {
  const show = readShow(new URLSearchParams(String(query)));
  if (!show) return { error: "This selection can no longer be booked. Please choose your show again." };

  try {
    const user = await getUser();
    if (!user) return { error: "Your session has ended. Please sign in again." };

    // Take the title from TMDB, not from the address bar.
    const movie = await getMovie(show.movieId);
    if (!movie?.released) return { error: "Booking is not open for this movie." };

    const id = `VS${randomBytes(8).toString("hex").toUpperCase()}`;
    const seats = show.seats.map((s) => s.id);
    const show_ = [show.cinema.id, show.movieId, show.date, show.time];
    const client = await db().connect();
    try {
      // Either every seat is saved, or none is.
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO bookings (id, cinema_id, movie_id, show_date, show_time, title, seats, total, name, user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [id, ...show_, movie.title, seats, price(show).total, user.name, user.id],
      );
      await client.query(
        "INSERT INTO booked_seats (cinema_id, movie_id, show_date, show_time, booking_id, seat_id) SELECT $1,$2,$3,$4,$5, unnest($6::text[])",
        [...show_, id, seats],
      );
      await client.query("COMMIT");
      return { id };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    // 23505: the primary key refused a seat that is already sold.
    if ((error as { code?: string }).code === "23505") {
      return { error: "Someone has just booked one of these seats. Please change your seats." };
    }
    console.error("Booking failed:", error);
    return { error: "We could not save your booking. Please try again." };
  }
}

export async function getBooking(id: string): Promise<Booking | null> {
  if (!/^VS[0-9A-F]{16}$/.test(String(id))) return null;
  const user = await getUser();
  if (!user) return null;
  // Your own tickets only; the admin can open any.
  const { rows } = await db().query("SELECT * FROM bookings WHERE id = $1 AND (user_id = $2 OR $3)", [id, user.id, user.role === "admin"]);
  const row = rows[0];
  if (!row) return null;
  const cinema = findCinema(row.cinema_id);
  return {
    id: row.id,
    movieId: row.movie_id,
    title: row.title,
    cinema: cinema ? `${cinema.name}, ${cinema.area}` : row.cinema_id,
    date: row.show_date,
    time: row.show_time,
    seats: row.seats,
    total: Number(row.total),
    name: row.name,
  };
}
