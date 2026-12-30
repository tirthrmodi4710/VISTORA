/** The route as a line in metres on flat ground: x is east, z is south. */
export type Track = { x: number[]; z: number[]; at: number[]; length: number; round: number };

/** `round` sets how far apart the samples are that round off corners. */
export function makeTrack(points: number[][], round = 110): Track {
  const [lng0, lat0] = points[0];
  const east = 111_320 * Math.cos((lat0 * Math.PI) / 180);
  const x: number[] = [], z: number[] = [], at: number[] = [];
  for (const [lng, lat] of points) {
    const px = (lng - lng0) * east, pz = -(lat - lat0) * 111_000;
    const n = x.length;
    const step = n ? Math.hypot(px - x[n - 1], pz - z[n - 1]) : 0;
    if (n && step < 1) continue;
    x.push(px);
    z.push(pz);
    at.push(n ? at[n - 1] + step : 0);
  }
  return { x, z, at, length: at[at.length - 1], round };
}

function raw(t: Track, s: number): [number, number] {
  let low = 0, high = t.at.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (t.at[mid] <= s) low = mid;
    else high = mid;
  }
  // Beyond either end the line carries straight on.
  const f = (s - t.at[low]) / (t.at[high] - t.at[low] || 1);
  return [t.x[low] + (t.x[high] - t.x[low]) * f, t.z[low] + (t.z[high] - t.z[low]) * f];
}

/** A point on the line with its corners rounded, as a train would take them. */
export function point(t: Track, s: number): [number, number] {
  let x = 0, z = 0;
  for (let i = -3; i <= 3; i++) {
    const [px, pz] = raw(t, s + i * t.round);
    x += px;
    z += pz;
  }
  return [x / 7, z / 7];
}

/** Direction of travel there, as a rotation about the vertical axis for a model that faces -z. */
export function heading(t: Track, s: number) {
  const [ax, az] = point(t, s - 8), [bx, bz] = point(t, s + 8);
  return Math.atan2(-(bx - ax), -(bz - az));
}

/** The same number for the same spot every time, between 0 and 1. */
export const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** How far along the line each station is, taken in order. */
export function stationsAlong(t: Track, spots: [number, number][]) {
  let from = 0;
  return spots.map(([x, z]) => {
    let best = Infinity, found = from;
    for (let i = from; i < t.at.length - 1; i++) {
      const dx = t.x[i + 1] - t.x[i], dz = t.z[i + 1] - t.z[i];
      const f = Math.min(Math.max(((x - t.x[i]) * dx + (z - t.z[i]) * dz) / (dx * dx + dz * dz || 1), 0), 1);
      const d = Math.hypot(t.x[i] + dx * f - x, t.z[i] + dz * f - z);
      if (d < best) {
        best = d;
        found = i;
      }
    }
    from = found;
    const dx = t.x[found + 1] - t.x[found], dz = t.z[found + 1] - t.z[found];
    const f = Math.min(Math.max(((x - t.x[found]) * dx + (z - t.z[found]) * dz) / (dx * dx + dz * dz || 1), 0), 1);
    return { at: t.at[found] + (t.at[found + 1] - t.at[found]) * f, off: best };
  });
}
