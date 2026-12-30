/*
 * The real land around the line, built as the train goes:
 *  - heights: Terrain Tiles on AWS (Mapzen, open data)
 *  - ground picture: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0)
 *  - water, woods, buildings, roads, bridges: OpenStreetMap through OpenFreeMap
 */
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { zoneAt, type Halt } from "./station";
import { hash, point, type Track } from "./track";

export const CREDITS = "© OpenStreetMap contributors · OpenFreeMap · Terrain Tiles · Sentinel-2 cloudless by EOX (modified Copernicus Sentinel data 2016 & 2017)";

const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
const PICTURE = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g";
const VECTOR = "https://tiles.openfreemap.org/planet";

const NEAR_Z = 14, FAR_Z = 11, HEIGHT_Z = 12;
/** How many tiles are fetched and built at the same time. */
const AT_ONCE = 4;

/* ---------- where things are ---------- */

type Frame = { lng0: number; lat0: number; east: number };

const toLocal = (f: Frame, lng: number, lat: number): [number, number] => [(lng - f.lng0) * f.east, -(lat - f.lat0) * 111_000];

const lngOf = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const latOf = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
const tileX = (lng: number, z: number) => ((lng + 180) / 360) * 2 ** z;
const tileY = (lat: number, z: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z;

/* ---------- loading ---------- */

function image(url: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

type Heights = Float32Array | null;

/** A tree's head: a few overlapping clumps of leaves. */
function crown() {
  const clumps = [[0, 0, 0, 1.8], [1.1, -0.5, 0.4, 1.25], [-1, -0.3, -0.5, 1.35], [0.1, 1.2, -0.2, 1.15]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 0).translate(x, y, z));
  const made = mergeGeometries(clumps);
  clumps.forEach((c) => c.dispose());
  return made;
}

export class World {
  readonly group = new THREE.Group();
  /** Set once the ground round the train is in place. */
  ready = false;
  private frame: Frame;
  private heights = new Map<string, Heights>();
  private asked = new Map<string, Promise<void>>();
  private tiles = new Map<string, THREE.Group | null>();
  private bases = new Map<number, number>();
  private vectorUrl: Promise<string | null>;
  private building = new Set<string>();
  private closed = false;
  private queue = Promise.resolve();
  private level = 0;

  constructor(private track: Track, lng0: number, lat0: number, private halts: Halt[] = []) {
    this.frame = { lng0, lat0, east: 111_320 * Math.cos((lat0 * Math.PI) / 180) };
    this.vectorUrl = fetch(VECTOR).then((r) => r.json()).then((j) => j.tiles[0] as string, () => null);
  }

  private lngLat(x: number, z: number): [number, number] {
    return [this.frame.lng0 + x / this.frame.east, this.frame.lat0 - z / 111_000];
  }

  private loadHeights(tx: number, ty: number) {
    const key = `${tx}/${ty}`;
    let job = this.asked.get(key);
    if (!job) {
      job = image(`${TERRAIN}/${HEIGHT_Z}/${key}.png`).then((img) => {
        if (!img) return void this.heights.set(key, null);
        const c = document.createElement("canvas");
        c.width = c.height = 256;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const rgba = g.getImageData(0, 0, 256, 256).data;
        const out = new Float32Array(65536);
        for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4] * 256 + rgba[i * 4 + 1] + rgba[i * 4 + 2] / 256 - 32768;
        this.heights.set(key, out);
      });
      this.asked.set(key, job);
    }
    return job;
  }

  /** Tiles are fetched together but put together one by one, with frames drawn in between. */
  private turn() {
    return (this.queue = this.queue.then(() => new Promise<void>((done) => setTimeout(done, 80))));
  }

  /** Height of the ground, or null if that part has not arrived. */
  private height(x: number, z: number): number | null {
    const [lng, lat] = this.lngLat(x, z);
    const fx = tileX(lng, HEIGHT_Z), fy = tileY(lat, HEIGHT_Z);
    const data = this.heights.get(`${Math.floor(fx)}/${Math.floor(fy)}`);
    if (!data) return null;
    const px = Math.min((fx % 1) * 256, 254.999), py = Math.min((fy % 1) * 256, 254.999);
    const i = Math.floor(px), j = Math.floor(py), u = px - i, v = py - j;
    const at = (a: number, b: number) => data[b * 256 + a];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  }

  /** Height of the rails there: the ground, averaged over a long stretch, as a railway is graded. */
  base = (along: number): number => {
    const step = Math.floor(along / 60), part = along / 60 - step;
    const from = this.knot(step);
    return from + (this.knot(step + 1) - from) * part;
  };

  private knot(step: number): number {
    const known = this.bases.get(step);
    if (known !== undefined) return known;
    let sum = 0, n = 0;
    for (let i = -6; i <= 6; i++) {
      const h = this.height(...point(this.track, step * 60 + i * 80));
      if (h !== null) {
        sum += h;
        n++;
      }
    }
    if (n < 13) return n ? sum / n : this.level;
    this.level = sum / n;
    this.bases.set(step, this.level);
    return this.level;
  }

  /** Call often with the train's place; loads what is near and drops what is left behind. */
  update(s: number) {
    if (this.closed) return;
    const [x, z] = point(this.track, s);
    const [ax, az] = point(this.track, s + 1200);
    const wanted: { key: string; z: number; x: number; y: number; away: number }[] = [];
    for (const [zoom, around] of [[NEAR_Z, 1], [FAR_Z, 1]]) {
      for (const [px, pz] of zoom === NEAR_Z ? [[x, z], [ax, az]] : [[x, z]]) {
        const [lng, lat] = this.lngLat(px, pz);
        const cx = Math.floor(tileX(lng, zoom)), cy = Math.floor(tileY(lat, zoom));
        for (let dx = -around; dx <= around; dx++) {
          for (let dy = -around; dy <= around; dy++) {
            const key = `${zoom}/${cx + dx}/${cy + dy}`;
            if (!wanted.some((w) => w.key === key)) wanted.push({ key, z: zoom, x: cx + dx, y: cy + dy, away: Math.hypot(dx, dy) + (zoom === FAR_Z ? 0.5 : 0) });
          }
        }
      }
    }
    for (const [key, group] of this.tiles) {
      if (wanted.some((w) => w.key === key)) continue;
      if (group) this.drop(group);
      this.tiles.delete(key);
    }
    // Ready once the ground under the train has arrived, or failed while other near ground did not.
    const [lng, lat] = this.lngLat(x, z);
    const under = `${NEAR_Z}/${Math.floor(tileX(lng, NEAR_Z))}/${Math.floor(tileY(lat, NEAR_Z))}`;
    this.ready ||= this.tiles.has(under) && [...this.tiles].some(([key, group]) => group && key.startsWith(`${NEAR_Z}/`));

    // Start the nearest missing tiles, a few at a time.
    const missing = wanted.filter((w) => !this.tiles.has(w.key) && !this.building.has(w.key)).sort((a, b) => a.away - b.away);
    for (const next of missing.slice(0, Math.max(AT_ONCE - this.building.size, 0))) {
      this.building.add(next.key);
      this.build(next.z, next.x, next.y, s)
        .catch(() => null)
        .then((group) => {
          this.building.delete(next.key);
          if (this.closed) return group && this.drop(group);
          this.tiles.set(next.key, group);
          if (group) this.group.add(group);
        });
    }
  }

  /** Put each tile where it belongs, seen from the train at (ox, oy, oz). */
  place(ox: number, oy: number, oz: number) {
    for (const tile of this.group.children) {
      const [x, z] = tile.userData.origin as [number, number];
      tile.position.set(x - ox, -oy, z - oz);
    }
  }

  dispose() {
    this.closed = true;
    for (const group of this.tiles.values()) if (group) this.drop(group);
    this.tiles.clear();
  }

  private drop(group: THREE.Group) {
    this.group.remove(group);
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) {
        (m as THREE.MeshLambertMaterial).map?.dispose();
        m.dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }

  private async build(zoom: number, tx: number, ty: number, s: number): Promise<THREE.Group | null> {
    const near = zoom === NEAR_Z;
    const [x0, z0] = toLocal(this.frame, lngOf(tx, zoom), latOf(ty, zoom));
    const [x1, z1] = toLocal(this.frame, lngOf(tx + 1, zoom), latOf(ty + 1, zoom));
    const width = x1 - x0, depth = z1 - z0;

    // Heights under this tile, with a margin for the grading of the line.
    const [hx0, hy0, hx1, hy1] = [lngOf(tx, zoom), latOf(ty, zoom), lngOf(tx + 1, zoom), latOf(ty + 1, zoom)];
    const jobs: Promise<void>[] = [];
    for (let i = Math.floor(tileX(hx0, HEIGHT_Z)) - (near ? 1 : 0); i <= Math.floor(tileX(hx1, HEIGHT_Z) - 1e-6) + (near ? 1 : 0); i++) {
      for (let j = Math.floor(tileY(hy0, HEIGHT_Z)) - (near ? 1 : 0); j <= Math.floor(tileY(hy1, HEIGHT_Z) - 1e-6) + (near ? 1 : 0); j++) jobs.push(this.loadHeights(i, j));
    }

    const url = near ? await this.vectorUrl : null;
    const [picture, buffer] = await Promise.all([
      image(`${PICTURE}/${zoom}/${ty}/${tx}.jpg`),
      url ? fetch(url.replace("{z}", String(zoom)).replace("{x}", String(tx)).replace("{y}", String(ty))).then((r) => (r.ok ? r.arrayBuffer() : null), () => null) : null,
      Promise.all(jobs),
    ]);
    await this.turn();
    if (this.closed) return null;
    const tile = buffer ? new VectorTile(new PbfReader(new Uint8Array(buffer))) : null;

    // The line near this tile, as points to measure from.
    const line: [number, number, number][] = [];
    for (let a = s - 3500; a <= s + 4500; a += near ? 20 : 90) {
      const [px, pz] = point(this.track, a);
      if (px > x0 - 250 && px < x1 + 250 && pz > z0 - 250 && pz < z1 + 250) line.push([px, pz, a]);
    }

    // Features in local metres.
    const features = (name: string) => {
      const layer = tile?.layers[name];
      if (!layer) return [];
      return Array.from({ length: layer.length }, (_, i) => {
        const f = layer.feature(i);
        return { type: f.type, props: f.properties, rings: f.loadGeometry().map((ring) => ring.map((p) => [x0 + (p.x / layer.extent) * width, z0 + (p.y / layer.extent) * depth] as [number, number])) };
      });
    };
    const water = features("water").filter((f) => f.type === 3);
    const cover = features("landcover").filter((f) => f.type === 3);
    const use = features("landuse").filter((f) => f.type === 3);
    const ways = features("transportation").filter((f) => f.type === 2);
    const rivers = features("waterway").filter((f) => f.type === 2);

    // Ground picture: the satellite view with sharp water, woods and roads painted over.
    const size = near ? 1024 : 256;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#8c9a5b";
    g.fillRect(0, 0, size, size);
    if (picture) g.drawImage(picture, 0, 0, size, size);
    const px = (x: number) => ((x - x0) / width) * size, pz = (z: number) => ((z - z0) / depth) * size;
    const trace = (rings: [number, number][][]) => {
      g.beginPath();
      for (const ring of rings) ring.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))));
    };
    // Fine grain, so the ground does not look smeared from close by.
    if (near) {
      for (let i = 0; i < 16000; i++) {
        g.fillStyle = hash(i + tx) > 0.5 ? "rgba(255,240,200,0.09)" : "rgba(20,40,10,0.12)";
        g.fillRect(hash(i + ty) * size, hash(i * 3 + 1) * size, 3, 3);
      }
    }
    const fill = (list: typeof water, color: string) => {
      g.fillStyle = color;
      for (const f of list) {
        trace(f.rings);
        g.fill("evenodd");
      }
    };
    fill(cover.filter((f) => f.props.class === "farmland"), "rgba(150,170,70,0.22)");
    fill(cover.filter((f) => f.props.class === "wood"), "rgba(35,75,30,0.6)");
    fill(cover.filter((f) => f.props.class === "grass"), "rgba(110,150,60,0.4)");
    fill(cover.filter((f) => f.props.class === "sand"), "rgba(215,190,130,0.7)");
    fill(use.filter((f) => f.props.class === "residential"), "rgba(175,155,135,0.5)");
    fill(water, "#3f6f9c");
    g.lineCap = g.lineJoin = "round";
    const stroke = (list: typeof ways, color: string, metres: number) => {
      g.strokeStyle = color;
      g.lineWidth = Math.max((metres / width) * size, 1);
      for (const f of list) {
        trace(f.rings);
        g.stroke();
      }
    };
    stroke(rivers, "#3f6f9c", 9);
    stroke(ways.filter((f) => ["motorway", "trunk", "primary", "secondary"].includes(f.props.class as string)), "#565250", 11);
    stroke(ways.filter((f) => ["tertiary", "minor"].includes(f.props.class as string)), "#8a7d6c", 6);
    stroke(ways.filter((f) => ["path", "track", "service"].includes(f.props.class as string)), "#a89676", 2.5);
    const painted = g.getImageData(0, 0, size, size).data;
    const isWater = (x: number, z: number) => {
      const i = (Math.min(Math.max(Math.floor(pz(z)), 0), size - 1) * size + Math.min(Math.max(Math.floor(px(x)), 0), size - 1)) * 4;
      return painted[i] === 63 && painted[i + 1] === 111 && painted[i + 2] === 156;
    };

    /** Nearest point of the line: how far, and where along it. */
    const nearest = (x: number, z: number): [number, number] => {
      let best = Infinity, along = 0;
      for (const [lx, lz, a] of line) {
        const d = (lx - x) ** 2 + (lz - z) ** 2;
        if (d < best) {
          best = d;
          along = a;
        }
      }
      return [Math.sqrt(best), along];
    };
    /** Ground level, cut or banked to meet the rails close by, but never filled in over water. */
    const ground = (x: number, z: number) => {
      const raw = this.height(x, z) ?? this.level;
      const [d, a] = nearest(x, z);
      // Stations need a wider level space.
      const flat = Math.max(38, zoneAt(this.halts, a)?.clear ?? 0);
      if (d > flat + 96) return raw;
      if (isWater(x, z)) return Math.min(raw, this.base(a) - 4);
      // Flat for at least one mesh cell each side, so the ground cannot dip under the rails.
      const t = Math.min(Math.max((d - flat) / 96, 0), 1);
      const rails = this.base(a) - 0.35;
      return rails + (raw - rails) * t * t * (3 - 2 * t);
    };

    const group = new THREE.Group();
    group.userData.origin = [x0, z0];

    const cells = near ? 72 : 40;
    const plane = new THREE.PlaneGeometry(width, depth, cells, cells);
    plane.rotateX(-Math.PI / 2);
    plane.translate(width / 2, 0, depth / 2);
    const spots = plane.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < spots.count; i++) {
      const x = x0 + spots.getX(i), z = z0 + spots.getZ(i);
      if (near) {
        spots.setY(i, ground(x, z));
        continue;
      }
      // The distant ground is coarse, so it is kept well under the detailed ground near the line.
      const raw = this.height(x, z) ?? this.level;
      const [d, a] = nearest(x, z);
      spots.setY(i, d < 900 ? Math.min(raw, this.base(a)) - 45 : raw - 12);
    }
    plane.computeVertexNormals();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    group.add(new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ map: texture })));
    if (!near) return group;

    const matrix = new THREE.Object3D();
    const set = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, turn = 0) => {
      matrix.position.set(x - x0, y, z - z0);
      matrix.rotation.set(0, turn, 0);
      matrix.scale.set(sx, sy, sz);
      matrix.updateMatrix();
      mesh.setMatrixAt(i, matrix.matrix);
    };

    // Trees: thick in mapped woods, scattered elsewhere, never on water or the line.
    const woods = cover.filter((f) => f.props.class === "wood");
    const inside = (x: number, z: number, rings: [number, number][][]) => {
      let hit = false;
      for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [ax, az] = ring[i], [bx, bz] = ring[j];
          if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
        }
      }
      return hit;
    };
    const trees: [number, number, number][] = [];
    for (let i = 0; i < 6000 && trees.length < 2200; i++) {
      const x = x0 + hash(i * 2 + tx) * width, z = z0 + hash(i * 2 + 1 + ty) * depth;
      const wooded = woods.some((f) => inside(x, z, f.rings));
      if (!wooded && hash(i + 7) > 0.24) continue;
      const [d, a] = nearest(x, z);
      // The right of the line stays open, so the side view can see the train.
      const [ax, az] = point(this.track, a), [bx, bz] = point(this.track, a + 10);
      const right = (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0;
      if (isWater(x, z) || d < Math.max(right ? 42 : 16, zoneAt(this.halts, a)?.clear ?? 0)) continue;
      trees.push([x, z, 0.6 + hash(i + 3) * 0.9]);
    }
    // Small trees and bushes beside the line, which is where speed is felt.
    for (const [n, [lx, lz, a]] of line.entries()) {
      if (lx < x0 || lx >= x1 || lz < z0 || lz >= z1) continue;
      const [bx, bz] = point(this.track, a + 10);
      const length = Math.hypot(bx - lx, bz - lz) || 1;
      const side = hash(n + tx) > 0.5 ? 1 : -1, away = (side > 0 ? 44 : 12) + hash(n + ty) * 45;
      const x = lx - ((bz - lz) / length) * side * away, z = lz + ((bx - lx) / length) * side * away;
      if (!isWater(x, z) && !zoneAt(this.halts, a)) trees.push([x, z, 0.25 + hash(n + 5) * 0.55]);
    }
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 2.6, 5), new THREE.MeshLambertMaterial({ color: "#5a3d28" }), trees.length);
    const crowns = new THREE.InstancedMesh(crown(), new THREE.MeshLambertMaterial({ flatShading: true }), trees.length);
    const tint = new THREE.Color();
    trees.forEach(([x, z, k], i) => {
      const y = ground(x, z);
      set(trunks, i, x, y + 1.3 * k, z, k);
      set(crowns, i, x, y + 3.9 * k, z, k * (1 + hash(i + 9) * 0.4), k, k, hash(i) * 6);
      crowns.setColorAt(i, tint.setHSL(0.23 + hash(i + 11) * 0.09, 0.42, 0.2 + hash(i + 13) * 0.14));
    });
    group.add(trunks, crowns);

    // Buildings where the map has them; a few houses in built-up areas where it has none.
    const houses: { x: number; z: number; w: number; d: number; h: number; turn: number }[] = [];
    for (const f of features("building").filter((b) => b.type === 3)) {
      const ring = f.rings[0];
      if (!ring || houses.length > 1400) continue;
      const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
      // Turned to match the longest wall.
      let turn = 0, longest = 0;
      for (let i = 1; i < ring.length; i++) {
        const dx = ring[i][0] - ring[i - 1][0], dz = ring[i][1] - ring[i - 1][1];
        if (Math.hypot(dx, dz) > longest) [longest, turn] = [Math.hypot(dx, dz), -Math.atan2(dz, dx)];
      }
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      const along = ring.map(([x, z]) => Math.abs((x - cx) * Math.cos(turn) - (z - cz) * Math.sin(turn)));
      const across = ring.map(([x, z]) => Math.abs((x - cx) * Math.sin(turn) + (z - cz) * Math.cos(turn)));
      houses.push({ x: cx, z: cz, w: Math.min(Math.max(...along) * 2, 90), d: Math.min(Math.max(...across) * 2, 90), h: Number(f.props.render_height) || 4, turn });
    }
    if (houses.length < 40) {
      for (const [n, f] of use.filter((u) => u.props.class === "residential").entries()) {
        const xs = f.rings[0].map((p) => p[0]), zs = f.rings[0].map((p) => p[1]);
        const [ax, bx, az, bz] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
        const count = Math.min(Math.floor(((bx - ax) * (bz - az)) / 900), 120);
        for (let i = 0; i < count && houses.length < 700; i++) {
          const x = ax + hash(i + n * 131) * (bx - ax), z = az + hash(i * 7 + n) * (bz - az);
          if (inside(x, z, f.rings)) houses.push({ x, z, w: 6 + hash(i) * 6, d: 6 + hash(i + 2) * 4, h: 3 + hash(i + 4) * 3, turn: hash(i + 6) * 3 });
        }
      }
    }
    const standing = houses.filter((h) => {
      const [d, a] = nearest(h.x, h.z);
      return d > Math.max(14, zoneAt(this.halts, a)?.clear ?? 0) && !isWater(h.x, h.z);
    });
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), standing.length);
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), standing.length);
    const paints = ["#e8d8c0", "#c8dbe8", "#f0c4a8", "#d9d2e8", "#f2efe6", "#e9c46a"];
    const tops = ["#a8503a", "#8d8f96", "#b9b2a8", "#7a4a3a"];
    standing.forEach((h, i) => {
      const y = ground(h.x, h.z);
      set(walls, i, h.x, y + h.h / 2, h.z, h.w, h.h, h.d, h.turn);
      set(roofs, i, h.x, y + h.h + 0.2, h.z, h.w * 1.08, 0.4, h.d * 1.08, h.turn);
      walls.setColorAt(i, tint.set(paints[Math.floor(hash(i + 51) * paints.length)]));
      roofs.setColorAt(i, tint.set(tops[Math.floor(hash(i + 53) * tops.length)]));
    });
    group.add(walls, roofs);

    // Bridges: where the line is well above the ground, piers and side girders.
    const spans = line.filter(([x, z, a]) => {
      if (x < x0 || x >= x1 || z < z0 || z >= z1) return false;
      return isWater(x, z) || this.base(a) - (this.height(x, z) ?? this.level) > 9;
    });
    if (spans.length) {
      const piers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#a39c90" }), spans.length);
      const girders = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#7b3f34" }), spans.length * 4);
      spans.forEach(([x, z, a], i) => {
        const top = this.base(a);
        const [bx, bz] = point(this.track, a + 10);
        const turn = Math.atan2(-(bx - x), -(bz - z));
        const drop = Math.max(top - ground(x, z), 3) + 3;
        set(piers, i, x, top - drop / 2 - 0.3, z, i % 2 ? 0 : 4.4, drop, 2.4, turn);
        [-3, 3].forEach((side, n) => {
          const gx = x + Math.cos(turn) * side, gz = z - Math.sin(turn) * side;
          set(girders, i * 4 + n * 2, gx, top + 2.1, gz, 0.22, 0.3, 20.5, turn);
          set(girders, i * 4 + n * 2 + 1, gx, top + 0.9, gz, 0.2, 2.6, 0.3, turn);
        });
      });
      group.add(piers, girders);
    }
    group.traverse((o) => (o.frustumCulled = false));
    return group;
  }
}
