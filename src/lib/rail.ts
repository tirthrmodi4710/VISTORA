/** Train positions worked out from the timetable. All clock times are India time (IST). */

export type Station = [name: string, lng: number, lat: number];
export type Stop = [code: string, arrive: number, depart: number];
export type Train = [number: string, name: string, type: string, days: number, stops: Stop[]];
export type RailData = { stations: Record<string, Station>; legs: Record<string, string[]>; trains: Train[] };

export const CATEGORIES = [
  { name: "Vande Bharat", color: "#2f8bff" },
  { name: "Rajdhani", color: "#e5484d" },
  { name: "Shatabdi", color: "#a855f7" },
  { name: "Duronto", color: "#2fb67c" },
  { name: "Superfast", color: "#e3a23a" },
  { name: "Other", color: "#12a5a5" },
];

export const category = (type: string) => {
  if (type === "Jan Shatabdi") return "Shatabdi";
  return CATEGORIES.some((c) => c.name === type) ? type : "Other";
};

/** The India date and time of a moment, read with the getUTC methods. */
export const ist = (ms: number) => new Date(ms + 330 * 60_000);

export const clock = (minute: number) => {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export type Sky = "dawn" | "day" | "dusk" | "night";

export function skyAt(minute: number): Sky {
  if (minute >= 360 && minute < 480) return "dawn";
  if (minute >= 480 && minute < 1020) return "day";
  if (minute >= 1020 && minute < 1140) return "dusk";
  return "night";
}

export type Run = {
  /** Minutes since midnight IST on the day the train left its first station. */
  elapsed: number;
  /** That day, as YYYY-MM-DD. */
  date: string;
};

/** The run of this train that is on the line now, running `delay` minutes late. */
export function runAt(train: Train, now: number, delay = 0): Run | null {
  const stops = train[4];
  const today = ist(now);
  const minute = today.getUTCHours() * 60 + today.getUTCMinutes() + today.getUTCSeconds() / 60;
  for (let back = 0; back <= 4; back++) {
    const day = new Date(today.getTime() - back * 86_400_000);
    if (!(train[3] & (1 << day.getUTCDay()))) continue;
    const elapsed = back * 1440 + minute - delay;
    if (elapsed >= stops[0][2] && elapsed <= stops[stops.length - 1][1]) return { elapsed, date: day.toISOString().slice(0, 10) };
  }
  return null;
}

export type Position = { lng: number; lat: number; bearing: number; speed: number; next: number; halted: boolean; point: number; covered: number };

const distance = (a: Station, b: Station) => Math.hypot((b[1] - a[1]) * Math.cos(((a[2] + b[2]) * Math.PI) / 360), b[2] - a[2]) * 111;

export function positionAt(data: RailData, train: Train, elapsed: number): Position {
  const stops = train[4];
  let next = 1;
  while (next < stops.length - 1 && elapsed > stops[next][1] && elapsed >= stops[next][2]) next++;
  const from = stops[next - 1], to = stops[next];
  const way = data.legs[`${from[0]}-${to[0]}`].map((c) => data.stations[c]);
  const lengths = way.slice(1).map((s, i) => distance(way[i], s));
  const total = lengths.reduce((a, b) => a + b, 0);
  const span = Math.max(to[1] - from[2], 1);
  const share = Math.min(Math.max((elapsed - from[2]) / span, 0), 1);
  // Pull away gently and brake into the station, over up to a minute and a half.
  const ramp = Math.min(1.5 / span, 0.25), top = 1 / (1 - ramp);
  const gone = share < ramp ? (top * share * share) / (2 * ramp) : share > 1 - ramp ? 1 - (top * (1 - share) ** 2) / (2 * ramp) : top * (share - ramp / 2);
  const pace = top * Math.min(share / ramp, 1, (1 - share) / ramp);
  let left = gone * total, i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  const a = way[i], b = way[i + 1], f = lengths[i] ? Math.min(left / lengths[i], 1) : 0;
  const halted = share === 0 || share === 1;
  return {
    lng: a[1] + (b[1] - a[1]) * f,
    lat: a[2] + (b[2] - a[2]) * f,
    bearing: (Math.atan2((b[1] - a[1]) * Math.cos((a[2] * Math.PI) / 180), b[2] - a[2]) * 180) / Math.PI,
    speed: halted ? 0 : Math.round((total / span) * 60 * pace),
    next,
    halted,
    point: i,
    covered: gone * total,
  };
}

const legOf = (data: RailData, train: Train, i: number) => data.legs[`${train[4][i][0]}-${train[4][i + 1][0]}`].map((c) => data.stations[c]);

export const routeOf = (data: RailData, train: Train) => train[4].slice(1).flatMap((_, i) => legOf(data, train, i).map((s) => [s[1], s[2]]));

/** The line already travelled, and the line still ahead. */
export function splitRoute(data: RailData, train: Train, p: Position) {
  const done: number[][] = [], ahead: number[][] = [];
  for (let leg = 0; leg < train[4].length - 1; leg++) {
    const points = legOf(data, train, leg).map((s) => [s[1], s[2]]);
    if (leg < p.next - 1) done.push(...points);
    else if (leg > p.next - 1) ahead.push(...points);
    else {
      done.push(...points.slice(0, p.point + 1), [p.lng, p.lat]);
      ahead.push([p.lng, p.lat], ...points.slice(p.point + 1));
    }
  }
  return { done, ahead };
}

/** Kilometres from the first station to each halt, measured along the drawn line. */
export function kilometres(data: RailData, train: Train) {
  const marks = [0];
  for (let leg = 0; leg < train[4].length - 1; leg++) {
    const way = legOf(data, train, leg);
    marks.push(way.slice(1).reduce((sum, s, i) => sum + distance(way[i], s), marks[leg]));
  }
  return marks;
}

const titled = (text: string) => text.toLowerCase().replace(/(^|[\s\-(/])\p{L}/gu, (c) => c.toUpperCase()).replace(/\b(Jn|Ksr|Mgr|Csmt|Ltt)\b/g, (w) => (w === "Jn" ? w : w.toUpperCase()));

/** Names often read "Mumbai New Delhi TEJAS RAJDHANI"; the capitals are the train's own name. */
export const trainName = (name: string) => titled(/(?:\b[A-Z]{2,}\b[\s.]*){2,}$/.exec(name)?.[0].trim() ?? name);

export const stationName = titled;

/** Lower comes first: in the sidebar, and on the map where trains would cover each other. */
export function rank(train: Train) {
  const order = ["Rajdhani", "Vande Bharat", "Shatabdi", "Duronto", "Tejas"];
  if (FAMOUS.includes(train[0])) return 0;
  const i = order.indexOf(train[2]);
  return i < 0 ? order.length + 1 : i + 1;
}

const FAMOUS = ["12951", "12301", "12627", "12841", "12002", "12621", "12903", "12123", "12615", "12137"];
