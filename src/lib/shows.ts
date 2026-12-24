// Demo schedule: real cinema names, generated show times and prices.

export type Cinema = { id: string; name: string; area: string; extra: number };

export const CINEMAS: Record<string, Cinema[]> = {
  Ahmedabad: [
    { id: "amd-acropolis", name: "PVR Acropolis", area: "Thaltej", extra: 40 },
    { id: "amd-one", name: "Cinépolis Nexus Ahmedabad One", area: "Vastrapur", extra: 30 },
    { id: "amd-citygold", name: "City Gold", area: "Ashram Road", extra: 0 },
  ],
  Mumbai: [
    { id: "bom-palladium", name: "PVR ICON Phoenix Palladium", area: "Lower Parel", extra: 180 },
    { id: "bom-inorbit", name: "INOX Inorbit Mall", area: "Malad", extra: 90 },
    { id: "bom-regal", name: "Regal Cinema", area: "Colaba", extra: 20 },
  ],
  Bengaluru: [
    { id: "blr-nexus", name: "PVR Nexus", area: "Koramangala", extra: 120 },
    { id: "blr-garuda", name: "INOX Garuda Mall", area: "Magrath Road", extra: 80 },
    { id: "blr-meenakshi", name: "Cinépolis Royal Meenakshi Mall", area: "Bannerghatta Road", extra: 50 },
  ],
};

export const findCinema = (id: string | null) =>
  Object.values(CINEMAS).flat().find((c) => c.id === id) ?? null;

const SLOTS = ["09:15", "10:30", "12:45", "13:30", "16:00", "17:15", "19:30", "20:45", "22:30"];

/** The same movie, cinema and date always give the same times. */
export function showTimes(movieId: number, cinemaId: string, date: string) {
  let hash = 0;
  for (const ch of `${movieId}|${cinemaId}|${date}`) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SLOTS.filter((_, i) => (hash >>> i) & 1 || i === hash % SLOTS.length);
}

/** Date (YYYY-MM-DD) and time (HH:MM) in India. */
export function indiaNow(ms: number) {
  const iso = new Date(ms + 5.5 * 3600_000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });

export function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
