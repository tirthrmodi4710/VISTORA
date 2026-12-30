/* Our own stations, built from simple shapes and laid along the curve of the line. */
import * as THREE from "three";
import { hash, heading, point, type Track } from "./track";

/** `at` is where the front of the train stands. */
export type Halt = { at: number; name: string; big: boolean };

/** The train stands behind its stopping point, so the station is centred back from it. */
const BACK = 110;
const lengthOf = (big: boolean) => (big ? 380 : 260);

/** The stretch of line a station takes up, and how far to each side. */
export function zoneOf(h: Halt) {
  const half = lengthOf(h.big) / 2 + 90;
  return { from: h.at - BACK - half, to: h.at - BACK + half, clear: h.big ? 130 : 30 };
}

export const zoneAt = (halts: Halt[], along: number) => halts.map(zoneOf).find((z) => along > z.from && along < z.to);

type Shape = "box" | "glow" | "drum" | "ball";
type Piece = { x: number; y: number; z: number; sx: number; sy: number; sz: number; turn: number; tilt: number; color: string };

const PEOPLE = ["#8e2f4f", "#2e5c8a", "#d9a441", "#3f7a52", "#e8e4da", "#5a3f7a", "#c2503a", "#2b2d36"];
const WALLS = ["#d8cbb4", "#b9c4cf", "#c9a58e", "#e3dccb", "#a9b7a4", "#d2c0d4"];

const pick = <T,>(list: T[], n: number) => list[Math.floor(hash(n) * list.length)];

function nameBoard(name: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f2c230";
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = "#14102b";
  g.lineWidth = 14;
  g.strokeRect(14, 14, 996, 228);
  g.fillStyle = "#14102b";
  g.font = "bold 110px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(name.toUpperCase(), 512, 136, 940);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildStation(track: Track, base: (along: number) => number, halt: Halt, lit: boolean) {
  const centre = halt.at - BACK, long = lengthOf(halt.big), half = long / 2;
  const [ox, oz] = point(track, centre), oy = base(centre);
  const pieces: Record<Shape, Piece[]> = { box: [], glow: [], drum: [], ball: [] };

  /** A spot `u` metres along the platform and `side` metres right of our rails. */
  const spot = (u: number, side: number, y: number) => {
    const along = centre + u;
    const [x, z] = point(track, along), turn = heading(track, along);
    return { x: x - ox + Math.cos(turn) * side, y: base(along) - oy + y, z: z - oz - Math.sin(turn) * side, turn };
  };
  /** Sizes are across the line, up, and along it. */
  const add = (shape: Shape, u: number, side: number, y: number, sx: number, sy: number, sz: number, color: string, tilt = 0) => {
    pieces[shape].push({ ...spot(u, side, y), sx, sy, sz, color, tilt });
  };
  /** Cut a long thing into short pieces, so it bends with the line. */
  const run = (from: number, to: number, step: number, each: (u: number, length: number, i: number) => void) => {
    const n = Math.max(Math.ceil((to - from) / step), 1), piece = (to - from) / n;
    for (let i = 0; i < n; i++) each(from + (i + 0.5) * piece, piece + 0.04, i);
  };

  const lamp = lit ? "#fff0c4" : "#dcdce2", pane = lit ? "#ffcf7a" : "#3d5878";

  const person = (u: number, side: number, ground: number, n: number) => {
    const shirt = pick(PEOPLE, n), lower = pick(["#2b2d36", "#46506a", "#6b4a3a", shirt], n + 1);
    for (const x of [-0.12, 0.12]) add("box", u, side + x, ground + 0.4, 0.17, 0.8, 0.2, lower);
    add("box", u, side, ground + 1.12, 0.46, 0.68, 0.28, shirt);
    for (const x of [-0.3, 0.3]) add("box", u, side + x, ground + 1.12, 0.12, 0.62, 0.14, shirt);
    add("ball", u, side, ground + 1.66, 0.16, 0.18, 0.16, "#b9805a");
    add("ball", u, side, ground + 1.73, 0.17, 0.14, 0.18, "#201a1c");
    if (hash(n + 2) > 0.65) {
      add("box", u - 0.5, side + 0.32, ground + 0.34, 0.24, 0.6, 0.4, pick(PEOPLE, n + 3));
      add("box", u - 0.5, side + 0.32, ground + 0.76, 0.04, 0.28, 0.2, "#2b2d36");
    }
  };

  const bench = (u: number, side: number, n: number) => {
    const color = hash(n) > 0.5 ? "#a8342a" : "#1f4f86";
    add("box", u, side, 1.55, 0.6, 0.1, 2.2, color);
    add("box", u, side - 0.3, 1.95, 0.1, 0.6, 2.2, color);
    for (const d of [-0.9, 0.9]) add("box", u + d, side, 1.3, 0.55, 0.42, 0.12, "#6d7280");
  };

  const stall = (u: number, side: number) => {
    add("box", u, side, 1.65, 2, 1.1, 3, "#1d3f8f");
    add("box", u, side, 1.75, 2.06, 0.25, 3.06, "#e9b32f");
    add("box", u, side, 2.3, 2.1, 0.12, 3.1, "#e9e6df");
    add("box", u, side - 0.8, 2.9, 0.35, 1.2, 2.6, "#1d3f8f");
    for (let i = 0; i < 9; i++) add("box", u - 1 + (i % 3), side + 0.4, 2.5, 0.3, 0.3, 0.3, pick(PEOPLE, i + u));
    for (const d of [-1.45, 1.45]) add("box", u + d, side + 0.95, 3.15, 0.09, 1.7, 0.09, "#c9ccd4");
    for (let i = 0; i < 8; i++) add("box", u - 1.6 + i * 0.46, side, 4.05, 2.6, 0.14, 0.46, i % 2 ? "#e9772f" : "#f2efe6", 0.06);
  };

  const planter = (u: number, side: number) => {
    add("drum", u, side, 1.4, 0.32, 0.55, 0.32, "#b4532f");
    for (let i = 0; i < 4; i++) add("ball", u + (i % 2) * 0.3 - 0.15, side + (i > 1 ? 0.2 : -0.15), 1.95 + (i % 3) * 0.14, 0.34, 0.42, 0.34, i % 2 ? "#2f6b33" : "#3f8a3e");
  };

  /** A platform from `left` to `right`, with its painted edges. */
  const platform = (left: number, right: number) => {
    const mid = (left + right) / 2, width = right - left;
    run(-half, half, 6, (u, l, i) => {
      add("box", u, mid, 0.55, width, 1.1, l, "#9c968c");
      add("box", u, mid, 1.11, width - 0.5, 0.04, l - 0.12, i % 2 ? "#bcb7ad" : "#b3aea4");
    });
    for (const [edge, inward] of [[left, 1], [right, -1]]) {
      run(-half, half, 3, (u, l, i) => {
        add("box", u, edge + inward * 0.14, 1.06, 0.3, 0.18, l, i % 2 ? "#b23a2c" : "#ecebe6");
        add("box", u, edge + inward * 0.72, 1.14, 0.18, 0.02, l, "#e9b32f");
      });
    }
    // Ramps down at both ends
    for (const end of [-1, 1]) {
      for (let i = 0; i < 5; i++) add("box", end * (half + 1.2 + i * 2.4), mid, 0.45 - i * 0.1, width, 0.9 - i * 0.2, 2.45, "#8f8a81");
    }
  };

  /** A roof on posts, with a ribbed top, a striped fringe and lamps under it. */
  const shelter = (mid: number, width: number, from: number, to: number) => {
    run(from, to, 2, (u, l, i) => {
      for (const way of [-1, 1]) {
        add("box", u, mid + (way * width) / 4, 5.55, width / 2 + 0.15, 0.14, l, i % 2 ? "#2b63b5" : "#24569f", -way * 0.11);
        add("box", u, mid + way * (width / 2 + 0.06), 5.12, 0.08, 0.34, l, i % 2 ? "#eceef2" : "#1d3f8f");
      }
      add("box", u, mid, 5.9, 0.4, 0.16, l, "#1d3f8f");
    });
    run(from, to, 10, (u, _, i) => {
      add("drum", u, mid, 3.35, 0.16, 4.5, 0.16, "#1f4f9b");
      add("drum", u, mid, 1.45, 0.24, 0.6, 0.24, "#e9ebf0");
      add("box", u, mid, 5.3, width - 0.4, 0.16, 0.16, "#1f4f9b");
      add("glow", u + 5, mid, 5.18, 0.2, 0.08, 1.6, lamp);
      if (i % 3 === 1) {
        add("box", u + 2, mid, 4.1, 0.14, 0.7, 1.5, "#14102b");
        add("glow", u + 2, mid + 0.09, 4.1, 0.03, 0.5, 1.25, "#ff9a3c");
      }
    });
  };

  const furnish = (left: number, right: number, seed: number, crowd: number) => {
    const mid = (left + right) / 2, wide = (right - left) / 2 - 1.2;
    run(-half + 14, half - 14, 26, (u, _, i) => {
      if (i % 3 === 0) bench(u, mid - 0.4, seed + i);
      else if (i % 3 === 1) planter(u, mid + 0.8);
      else stall(u, mid);
    });
    for (let i = 0; i < crowd; i++) {
      person(-half + 8 + hash(i * 3 + seed) * (long - 16), mid + (hash(i * 5 + seed + 1) > 0.5 ? 1 : -1) * (0.6 + hash(i + seed) * (wide - 0.6)), 1.13, i * 7 + seed);
    }
    for (const u of [-half + 8, half - 8]) {
      add("drum", u, mid, 3.6, 0.09, 5, 0.09, "#6d7280");
      add("glow", u, mid, 6.1, 0.7, 0.18, 0.7, lamp);
    }
  };

  /** Lines beside ours, which swing in to meet it beyond the platforms. */
  const line = (offset: number) => {
    const swing = (u: number) => offset * (1 - THREE.MathUtils.smoothstep(Math.abs(u), half + 10, half + 90));
    run(-half - 90, half + 90, 3, (u, l) => {
      add("box", u, swing(u), 0.04, 3.6, 0.1, l, "#6f645e");
      for (const rail of [-0.84, 0.84]) {
        add("box", u, swing(u) + rail, 0.36, 0.1, 0.12, l, "#c9ccd4");
        add("box", u, swing(u) + rail, 0.28, 0.06, 0.1, l, "#7a5546");
      }
    });
    run(-half - 90, half + 90, 1.3, (u) => add("box", u, swing(u), 0.16, 2.7, 0.14, 0.34, "#463a35"));
  };

  const windows = (u: number, side: number, y: number, n: number) => {
    add("box", u, side, y, 0.12, 2.1, 1.7, "#6a3b33");
    add(!lit || hash(n) > 0.25 ? "glow" : "box", u, side + (side < 0 ? 0.05 : -0.05), y, 0.1, 1.8, 1.4, pane);
  };

  /** Posts at both edges and beams over every line, carrying the wire. */
  const gantries = (from: number, to: number) => {
    run(-half - 60, half + 60, 55, (u) => {
      for (const side of [from, to]) add("box", u, side, 3.6, 0.24, 7.2, 0.24, "#6d7280");
      add("box", u, (from + to) / 2, 7.05, to - from, 0.16, 0.16, "#6d7280");
    });
  };

  const boards: [number, number][] = [];

  if (!halt.big) {
    platform(-8.6, -2.3);
    platform(8, 13.6);
    line(5.2);
    shelter(-5.8, 4.8, -40, 55);
    furnish(-8.6, -2.3, 11, 34);
    furnish(8, 13.6, 71, 22);
    for (let i = 0; i < 14; i++) bench(-half + 16 + i * 17, 12.4, i);
    gantries(-9.4, 14.4);
    boards.push([-half * 0.55, -7.6], [half * 0.45, -7.6], [-half * 0.2, 12.8]);
    // A small station house with a tiled roof
    run(-34, 18, 6.5, (u, l, i) => {
      add("box", u, -12.6, 2.9, 6, 4.8, l, "#e8c9a0");
      add("box", u, -12.6, 1.0, 6.15, 1, l, "#a8503a");
      add("box", u, -12.6, 5.5, 7.4, 0.3, l, "#8f3f2e");
      add("box", u, -12.6, 5.85, 5, 0.4, l, "#a8503a");
      windows(u, -9.55, 3.1, i);
    });
  } else {
    platform(-11, -2.3);
    platform(-27, -18);
    platform(7.6, 16);
    platform(27, 34);
    for (const offset of [-14.5, 5.2, 19.6, 23.4]) line(offset);
    shelter(-6.8, 6.6, -half + 40, half - 60);
    shelter(-22.5, 7, -half + 60, half - 40);
    shelter(11.8, 6.6, -half + 70, half - 90);
    shelter(30.5, 5.4, -90, 70);
    [[-11, -2.3], [-27, -18], [7.6, 16], [27, 34]].forEach(([a, b], i) => furnish(a, b, 101 * (i + 1), 46 - i * 6));
    gantries(-28, 35);
    for (const u of [-half * 0.6, 0, half * 0.55]) boards.push([u, -10], [u, 14.8]);

    // Footbridges over every line, with stairs down to each platform
    for (const u of [-105, 145]) {
      run(-25, 32, 4, (side) => {
        add("box", u, side, 8.1, 4.05, 0.3, 4.4, "#8d919c");
        add("box", u, side, 11, 4.05, 0.18, 5, "#24569f");
        for (const edge of [-2.15, 2.15]) {
          add("box", u + edge, side, 8.75, 4.05, 1, 0.1, "#c9ccd4");
          add("box", u + edge, side, 10, 0.12, 2, 0.12, "#1f4f9b");
        }
      });
      for (const side of [-24, -8.5, 10, 31]) {
        add("box", u - 1.8, side, 4.6, 0.4, 7, 0.4, "#1f4f9b");
        add("box", u + 1.8, side, 4.6, 0.4, 7, 0.4, "#1f4f9b");
        for (let i = 0; i < 20; i++) add("box", u + 2.6 + i * 0.55, side, 7.95 - i * 0.35, 2.4, 0.3, 0.6, i % 2 ? "#aaa59c" : "#98938a");
      }
    }

    // The station building, with a tall centre, clock and domes
    run(-110, 110, 7, (u, l, i) => {
      const middle = Math.abs(u) < 24, height = middle ? 19 : 13;
      add("box", u, -42, height / 2, 15, height, l, "#e6d2ae");
      add("box", u, -42, 0.9, 15.4, 1.8, l, "#9c4a38");
      for (const y of [6.6, 11.2, ...(middle ? [16] : [])]) add("box", u, -42, y + 1.6, 15.5, 0.35, l, "#a8503a");
      add("box", u, -42, height + 0.45, 15.8, 0.9, l, "#8f3f2e");
      for (const [n, y] of [3.4, 8.6, ...(middle ? [13.6] : [])].entries()) windows(u, -34.45, y, i * 5 + n);
      add("box", u + l / 2, -34.3, height / 2, 0.5, height, 0.5, "#f2e6cc");
    });
    add("box", 0, -41, 26, 9, 14, 9, "#e6d2ae");
    add("box", 0, -41, 33.4, 10, 0.8, 10, "#8f3f2e");
    add("ball", 0, -41, 34, 4.6, 5, 4.6, "#a8503a");
    add("drum", 0, -41, 40.4, 0.18, 3, 0.18, "#e9b32f");
    add("glow", 0, -36.4, 28, 0.2, 4.2, 4.2, lit ? "#fff0c4" : "#f4f1e8");
    add("box", 0, -36.25, 28.8, 0.1, 1.7, 0.22, "#14102b");
    add("box", 0.7, -36.25, 28, 0.1, 0.22, 1.3, "#14102b");
    for (const u of [-104, 104]) {
      add("box", u, -42, 15, 11, 4, 11, "#e6d2ae");
      add("ball", u, -42, 17, 4.4, 4.2, 4.4, "#a8503a");
    }

    // Forecourt with autos and cars, then the city on both sides
    run(-120, 120, 8, (u, l) => add("box", u, -60, 0.02, 20, 0.1, l, "#55535c"));
    for (let i = 0; i < 46; i++) {
      const u = -112 + i * 5, side = -55 - hash(i) * 8;
      if (hash(i + 4) < 0.3) continue;
      const auto = hash(i + 9) > 0.45;
      add("box", u, side, 0.8, auto ? 2.2 : 3.8, 0.8, auto ? 1.4 : 1.8, auto ? "#e9b32f" : pick(PEOPLE, i));
      add("box", u, side, 1.55, auto ? 1.6 : 2, auto ? 0.8 : 0.7, auto ? 1.35 : 1.65, auto ? "#2f6b33" : "#c9d4e2");
    }
    for (let i = 0; i < 190; i++) {
      const left = i % 3 > 0;
      const u = -half - 80 + hash(i + 201) * (long + 160);
      const side = left ? -76 - hash(i + 202) * 90 : 66 + hash(i + 202) * 75;
      const w = 9 + hash(i + 203) * 12, d = 9 + hash(i + 204) * 12;
      const h = (left ? 7 : 5) + hash(i + 205) ** 2 * (left ? 30 : 12);
      add("box", u, side, h / 2 - 0.3, w, h, d, pick(WALLS, i + 206));
      add("box", u, side, h - 0.1, w + 0.6, 0.5, d + 0.6, "#77727c");
      add("drum", u + 2, side, h + 1, 1.2, 1.8, 1.2, "#2b2d36");
      const face = side - (Math.sign(side) * w) / 2;
      for (let floor = 0; floor < Math.min(Math.floor(h / 3.4), 7); floor++) {
        add(lit && hash(i * 13 + floor) > 0.45 ? "glow" : "box", u, face, 2 + floor * 3.4, 0.14, 1.3, d - 2.4, lit && hash(i * 13 + floor) > 0.45 ? "#ffcf7a" : "#46607f");
      }
    }
  }

  const group = new THREE.Group();
  const shapes: Record<Shape, [THREE.BufferGeometry, THREE.Material]> = {
    box: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial()],
    glow: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()],
    drum: [new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshLambertMaterial()],
    ball: [new THREE.SphereGeometry(1, 10, 8), new THREE.MeshLambertMaterial()],
  };
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  dummy.rotation.order = "YXZ";
  for (const [shape, list] of Object.entries(pieces) as [Shape, Piece[]][]) {
    const [geometry, material] = shapes[shape];
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.turn, p.tilt);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.set(p.color));
    });
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  const texture = nameBoard(halt.name);
  const face = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, color: lit ? "#d8d8d8" : "#ffffff" });
  const plate = new THREE.PlaneGeometry(7, 1.75);
  for (const [u, side] of boards) {
    const p = spot(u, side, 3);
    const board = new THREE.Mesh(plate, face);
    board.position.set(p.x, p.y, p.z);
    board.rotation.y = p.turn + Math.PI / 2;
    group.add(board);
    for (const d of [-3, 3]) {
      const q = spot(u + d, side, 1.9);
      const post = new THREE.Mesh(shapes.box[0], shapes.box[1]);
      post.position.set(q.x, q.y, q.z);
      post.scale.set(0.16, 1.7, 0.16);
      group.add(post);
    }
  }

  const dispose = () => {
    for (const [geometry, material] of Object.values(shapes)) {
      geometry.dispose();
      material.dispose();
    }
    group.children.forEach((c) => c instanceof THREE.InstancedMesh && c.dispose());
    plate.dispose();
    face.dispose();
    texture.dispose();
  };
  return { group, dispose, x: ox, z: oz, y: oy };
}
