/*
 * Live running data from Loko (loko.devh.in), an unofficial free service. It is called from
 * the visitor's browser, only while they are using the page, as its terms ask. Every screen
 * that shows this data must carry the "Train data by Loko" credit.
 */

const BASE = "https://lokox.devh.in/api/v1";

async function call(path: string, body?: object): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, {
    signal: AbortSignal.timeout(12_000),
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`Loko replied ${res.status}`);
  return res.json();
}

/** Delay in minutes for each running train that has a live report. */
export async function liveDelays(): Promise<Map<string, number>> {
  const reply = (await call("/live/map")) as Record<string, unknown>;
  const rows = Object.values(reply).find((v): v is unknown[][] => Array.isArray(v) && Array.isArray(v[0])) ?? [];
  const delays = new Map<string, number>();
  // Columns: 0 train number, 6 delay in minutes, 8 whether it is a live report.
  for (const row of rows) {
    const delay = Number(row[6]);
    if (row[8] && Number.isFinite(delay) && Math.abs(delay) < 1440) delays.set(String(row[0]).padStart(5, "0"), delay);
  }
  return delays;
}

export type LiveStatus = { state: string; station: string; delay: number | null };

export async function liveStatus(number: string, date: string): Promise<LiveStatus> {
  const reply = (await call("/train/live/status", { train_number: number, date })) as Record<string, unknown>;
  if (typeof reply.running_status !== "string") throw new Error("Unexpected reply");
  const delay = Number(reply.delay ?? NaN);
  return { state: reply.running_status, station: typeof reply.curStn === "string" ? reply.curStn : "", delay: Number.isFinite(delay) ? delay : null };
}

/** The mapped path of the train's line, as [longitude, latitude] points. */
export async function liveRoute(number: string): Promise<number[][]> {
  const reply = (await call(`/train/${encodeURIComponent(number)}/route`)) as { features?: { geometry?: { type: string; coordinates: unknown } }[] };
  return (reply.features ?? []).flatMap(({ geometry }) => {
    if (geometry?.type === "LineString") return geometry.coordinates as number[][];
    if (geometry?.type === "MultiLineString") return (geometry.coordinates as number[][][]).flat();
    return [];
  });
}
