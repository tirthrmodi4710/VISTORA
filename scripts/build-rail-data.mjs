// Builds public/railway/trains.json. Run: npm run rail:data
// Timetable (December 2026): github.com/134shubhamyadav/railgrid-india. Its code is MIT, but
// the 2026 timetable comes from a public web index that it marks for redistribution review.
// Track shape: github.com/prasenjit-27/Indian-Railway-Data (MIT).
import { writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const NEW = "https://raw.githubusercontent.com/134shubhamyadav/railgrid-india/HEAD/data/processed";
const OLD = "https://raw.githubusercontent.com/prasenjit-27/Indian-Railway-Data/HEAD";
const TYPES = ["Vande Bharat", "Rajdhani", "Shatabdi", "Duronto", "Tejas", "Amrit Bharat", "Jan Shatabdi", "Garib Rath", "Humsafar", "Sampark Kranti", "Superfast"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  const body = Buffer.from(await res.arrayBuffer());
  return JSON.parse(url.endsWith(".gz") ? gunzipSync(body) : body);
}

const [trains, routes, stations, old] = await Promise.all([
  get(`${NEW}/trains.json.gz`), get(`${NEW}/routes.json.gz`), get(`${NEW}/stations.json`), get(`${OLD}/trains.json`),
]);

const place = new Map(stations.filter((s) => s.latitude && s.longitude).map((s) => [s.station_code, [s.station_name, +s.longitude.toFixed(4), +s.latitude.toFixed(4)]]));

const km = (a, b) => {
  const [, x1, y1] = place.get(a), [, x2, y2] = place.get(b);
  return Math.hypot((x2 - x1) * Math.cos(((y1 + y2) * Math.PI) / 360), y2 - y1) * 111;
};

// Neighbouring stations in the older data describe where the lines run.
const links = new Map();
const link = (a, b) => (links.get(a) ?? links.set(a, new Set()).get(a)).add(b);
for (const train of old) {
  const codes = train.completeOrderedRoute.map((s) => s.stationCode).filter((c) => place.has(c));
  for (let i = 1; i < codes.length; i++) {
    if (codes[i] !== codes[i - 1] && km(codes[i - 1], codes[i]) < 60) {
      link(codes[i - 1], codes[i]);
      link(codes[i], codes[i - 1]);
    }
  }
}

/** Shortest way along the lines from one halt to the next, or a straight line. */
function path(from, to) {
  const limit = km(from, to) * 1.8 + 20;
  const best = new Map([[from, 0]]), before = new Map(), open = [[km(from, to), from]];
  while (open.length) {
    let min = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[min][0]) min = i;
    const [score, here] = open.splice(min, 1)[0];
    if (here === to) {
      const way = [to];
      while (way[0] !== from) way.unshift(before.get(way[0]));
      return way;
    }
    if (score > limit) break;
    for (const next of links.get(here) ?? []) {
      const cost = best.get(here) + km(here, next);
      if (cost < (best.get(next) ?? Infinity)) {
        best.set(next, cost);
        before.set(next, here);
        open.push([cost + km(next, to), next]);
      }
    }
  }
  return [from, to];
}

const minutes = (day, time) => (time ? day * 1440 + +time.slice(0, 2) * 60 + +time.slice(3, 5) : null);
const legs = {}, used = new Set(), out = [];

for (const train of trains) {
  if (train.train_status !== "ACTIVE" || !TYPES.includes(train.train_type) || !train.operating_days?.length) continue;
  const stops = (routes[train.train_number] ?? [])
    .filter((s) => place.has(s.code))
    .map((s) => {
      const arr = minutes(s.day, s.arr), dep = minutes(s.dep_day ?? s.day, s.dep);
      return [s.code, arr ?? dep, dep ?? arr];
    })
    .filter((s) => s[1] !== null);
  if (stops.length < 2 || stops.some((s, i) => s[2] < s[1] || (i && s[1] < stops[i - 1][2]))) continue;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1][0], b = stops[i][0];
    legs[`${a}-${b}`] ??= path(a, b);
    legs[`${a}-${b}`].forEach((c) => used.add(c));
  }
  const days = train.operating_days.reduce((mask, d) => mask | (1 << DAYS.indexOf(d)), 0);
  out.push([train.train_number, train.train_name, train.train_type, days, stops]);
}

writeFileSync("public/railway/trains.json", JSON.stringify({ stations: Object.fromEntries([...used].map((c) => [c, place.get(c)])), legs, trains: out }));
console.log(`${out.length} trains, ${used.size} stations`);
