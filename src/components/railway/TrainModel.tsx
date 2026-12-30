/* Our own models of the train types, built from shapes and painted on canvases. */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Livery = { body: string; band: string; lower: string; line: string; roof: string };
export type Consist = { kind: "set" | "loco"; livery: Livery; loco: Livery; pushPull?: boolean };

const paint = (body: string, band: string, lower: string, line: string, roof = "#a9adb8"): Livery => ({ body, band, lower, line, roof });
const WAP = paint("#e9eaee", "#c8262c", "#c8262c", "#3a3f4b", "#8d919c");

const CONSISTS: Record<string, Consist> = {
  "Vande Bharat": { kind: "set", livery: paint("#f4f5f8", "#16213f", "#1f4fb8", "#1f4fb8", "#c9ced8"), loco: WAP },
  Rajdhani: { kind: "loco", livery: paint("#c3262d", "#d9d9de", "#8f1b22", "#f0d9a8"), loco: WAP },
  Shatabdi: { kind: "loco", livery: paint("#cfd6e2", "#2b63b5", "#8f9bb0", "#f2c230"), loco: paint("#e9eaee", "#2b63b5", "#2b63b5", "#3a3f4b", "#8d919c") },
  "Jan Shatabdi": { kind: "loco", livery: paint("#5c8fd6", "#e7ecf5", "#1d4489", "#f2c230"), loco: WAP },
  Duronto: { kind: "loco", livery: paint("#6fae3c", "#f1d33b", "#3f7a25", "#ffffff"), loco: paint("#d9e24a", "#3f7a25", "#3f7a25", "#3a3f4b", "#8d919c") },
  Tejas: { kind: "loco", livery: paint("#e8821e", "#f6e7c8", "#7a3f12", "#ffd36b"), loco: WAP },
  "Garib Rath": { kind: "loco", livery: paint("#2f8f52", "#e9efe6", "#1d5c34", "#f2c230"), loco: WAP },
  Humsafar: { kind: "loco", livery: paint("#1e3f7c", "#8fc3ea", "#142a55", "#f0a04b"), loco: WAP },
  "Amrit Bharat": { kind: "loco", pushPull: true, livery: paint("#e8722a", "#b9bdc7", "#4a4d57", "#ffffff"), loco: paint("#e8722a", "#4a4d57", "#4a4d57", "#ffffff", "#8d919c") },
};
const EXPRESS: Consist = { kind: "loco", livery: paint("#2556a8", "#8db8ea", "#193a74", "#e9eef7"), loco: paint("#b9322c", "#f0e3c2", "#7d201c", "#f0e3c2", "#8d919c") };

export const consistFor = (type: string) => CONSISTS[type] ?? EXPRESS;

const COACH = 23.2, LOCO = 20, CAB = 22, GAP = 0.8;

export type CarSpec = { part: "engine" | "coach" | "cab"; length: number; reversed?: boolean; offset: number };

/** The cars in order, with how far behind the leading car each one's middle is. */
export function carsOf(consist: Consist): CarSpec[] {
  const list: Omit<CarSpec, "offset">[] =
    consist.kind === "set"
      ? [{ part: "cab", length: CAB }, ...Array.from({ length: 6 }, () => ({ part: "coach" as const, length: COACH })), { part: "cab", length: CAB, reversed: true }]
      : [{ part: "engine", length: LOCO }, ...Array.from({ length: 9 }, () => ({ part: "coach" as const, length: COACH })), ...(consist.pushPull ? [{ part: "engine" as const, length: LOCO, reversed: true }] : [])];
  let back = 0;
  return list.map((car, i) => {
    const offset = i ? back + GAP + car.length / 2 : 0;
    back = offset + car.length / 2;
    return { ...car, offset };
  });
}

/* ---------- painted sides ---------- */

const PX = 48; // canvas pixels for one metre
const WALL = { bottom: 1.25, height: 2.6 };

function canvasTexture(width: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = Math.round(width * PX);
  c.height = Math.round(WALL.height * PX);
  draw(c.getContext("2d")!, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const box = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

/** Window positions in pixels, shared by the paint and the night lights. */
function windows(part: CarSpec["part"], w: number): [number, number, number, number][] {
  if (part === "engine") return [];
  const wide = 1.25 * PX, start = 2.3 * PX, end = w - (part === "cab" ? 0.4 : 2.3) * PX;
  const count = Math.floor((end - start) / (wide + 0.35 * PX));
  const step = (end - start) / count;
  return Array.from({ length: count }, (_, i) => [start + i * step + (step - wide) / 2, 0.62 * PX, wide, 0.88 * PX]);
}

function side(part: CarSpec["part"], length: number, l: Livery) {
  const map = canvasTexture(length, (g, w, h) => {
    box(g, 0, 0, w, h, 0, l.body);
    if (part === "engine") {
      box(g, 0, h * 0.6, w, h * 0.17, 0, l.band);
      box(g, 0, h * 0.86, w, h * 0.14, 0, "#3a3f4b");
      for (const at of [0.24, 0.62]) {
        box(g, w * at, h * 0.14, w * 0.14, h * 0.36, 6, "#6d7280");
        for (let i = 0; i < 9; i++) box(g, w * at + 6, h * 0.17 + i * 4, w * 0.14 - 12, 2, 1, "#2a2e38");
      }
      for (const at of [0.04, 0.9]) {
        box(g, w * at, h * 0.1, w * 0.06, h * 0.72, 5, "#c9ccd4");
        box(g, w * at + 8, h * 0.16, w * 0.06 - 16, h * 0.28, 4, "#14203a");
      }
      g.fillStyle = "#c8262c";
      g.font = `bold ${h * 0.14}px sans-serif`;
      g.textAlign = "center";
      g.fillText("VISTORA RAIL", w * 0.5, h * 0.4);
      return;
    }
    box(g, 0, 0.5 * PX, w, 1.12 * PX, 0, l.band);
    box(g, 0, h - 0.62 * PX, w, 0.62 * PX, 0, l.lower);
    box(g, 0, h - 0.72 * PX, w, 0.08 * PX, 0, l.line);
    box(g, 0, 0.42 * PX, w, 0.06 * PX, 0, l.line);
    for (const [x, y, ww, wh] of windows(part, w)) {
      box(g, x - 4, y - 4, ww + 8, wh + 8, 12, "#c4c8d1");
      box(g, x, y, ww, wh, 9, "#101b33");
      box(g, x + 5, y + 4, ww * 0.35, wh - 8, 4, "rgba(150,190,240,0.22)");
    }
    for (const x of part === "cab" ? [0.7 * PX] : [0.45 * PX, w - 1.45 * PX]) {
      box(g, x, 0.32 * PX, PX, h - 0.4 * PX, 6, "rgba(10,12,24,0.35)");
      box(g, x + 4, 0.36 * PX, PX - 8, h - 0.48 * PX, 5, l.body);
      box(g, x + 12, 0.56 * PX, PX - 24, 0.8 * PX, 7, "#101b33");
      box(g, x + PX - 14, h * 0.56, 4, 0.45 * PX, 2, "#8a8f9c");
    }
  });
  const glow = canvasTexture(length, (g, w, h) => {
    box(g, 0, 0, w, h, 0, "#000");
    for (const [x, y, ww, wh] of windows(part, w)) {
      box(g, x, y, ww, wh, 9, "#ffc56a");
      box(g, x, y, ww, wh * 0.28, 5, "#c98a3c");
    }
  });
  return { map, glow };
}

/* ---------- shapes ---------- */

/** The coach seen end on: flat walls, rounded roof. Extruded along the coach. */
function shell(length: number) {
  const s = new THREE.Shape();
  s.moveTo(-1.45, 1.05);
  s.lineTo(1.45, 1.05);
  s.lineTo(1.6, 1.3);
  s.lineTo(1.6, 3.75);
  s.quadraticCurveTo(1.5, 4.4, 0, 4.45);
  s.quadraticCurveTo(-1.5, 4.4, -1.6, 3.75);
  s.lineTo(-1.6, 1.3);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -length / 2);
  return g;
}

/** The pointed front of a train set: cross-sections that shrink towards the tip. */
function nose(l: Livery) {
  const STEPS = 22, AROUND = 40, LONG = 7;
  const ring = (step: number) => {
    const t = step / STEPS;
    const half = 1.6 * (1 - 0.55 * t ** 2.6), top = 4.45 - 2.85 * t ** 1.7, bottom = 1.05 + 0.25 * t ** 3;
    return Array.from({ length: AROUND }, (_, i) => {
      const a = (i / AROUND) * Math.PI * 2, c = Math.cos(a), v = Math.sin(a);
      // A rounded rectangle.
      const x = half * Math.sign(c) * Math.abs(c) ** 0.45, y = (top + bottom) / 2 + ((top - bottom) / 2) * Math.sign(v) * Math.abs(v) ** 0.45;
      return new THREE.Vector3(x, y, -t * LONG);
    });
  };
  const positions: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  const colorAt = (t: number, y: number, x: number) => {
    const top = 4.45 - 2.85 * t ** 1.7;
    if (t > 0.16 && t < 0.72 && y > top - 1 && Math.abs(x) < 1.35) return "#0b1426"; // windscreen
    if (y > 2.25 + t * 0.2 && y < 3.4 - t * 1.6) return l.band;
    if (y < 2.05 - t * 0.45) return l.lower;
    return l.body;
  };
  const push = (p: THREE.Vector3, c: THREE.Color) => {
    positions.push(p.x, p.y, p.z);
    colors.push(c.r, c.g, c.b);
  };
  for (let s = 0; s < STEPS; s++) {
    const a = ring(s), b = ring(s + 1);
    for (let i = 0; i < AROUND; i++) {
      const j = (i + 1) % AROUND;
      const quad = [a[i], b[i], a[j], a[j], b[i], b[j]];
      color.set(colorAt((s + 0.5) / STEPS, (a[i].y + b[j].y) / 2, (a[i].x + b[j].x) / 2));
      quad.forEach((p) => push(p, color));
    }
  }
  const tip = ring(STEPS), middle = tip.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(AROUND);
  color.set(l.lower);
  for (let i = 0; i < AROUND; i++) [middle, tip[(i + 1) % AROUND], tip[i]].forEach((p) => push(p, color));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Geometry and paint for one train, made once and shared by its cars. */
export function useTrainParts(consist: Consist) {
  const parts = useMemo(() => {
    const made = {
      coach: { shell: shell(COACH), paint: side("coach", COACH, consist.livery) },
      cab: consist.kind === "set" ? { shell: shell(CAB - 7), paint: side("cab", CAB - 7, consist.livery) } : null,
      engine: consist.kind === "loco" ? { shell: shell(LOCO), paint: side("engine", LOCO, consist.loco) } : null,
      nose: consist.kind === "set" ? nose(consist.livery) : null,
    };
    return made;
  }, [consist]);
  useEffect(() => () => {
    for (const p of [parts.coach, parts.cab, parts.engine]) {
      p?.shell.dispose();
      p?.paint.map.dispose();
      p?.paint.glow.dispose();
    }
    parts.nose?.dispose();
  }, [parts]);
  return parts;
}

/* ---------- a car ---------- */

const Box = ({ at, size, color, metal = 0.2 }: { at: [number, number, number]; size: [number, number, number]; color: string; metal?: number }) => (
  <mesh position={at}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} metalness={metal} roughness={0.55} />
  </mesh>
);

function Bogie({ z, axles }: { z: number; axles: number }) {
  return (
    <group position={[0, 0, z]}>
      <Box at={[0, 0.78, 0]} size={[2.3, 0.28, axles * 1.25 + 0.7]} color="#23242c" />
      {Array.from({ length: axles }, (_, i) => (
        <group key={i} position={[0, 0.62, (i - (axles - 1) / 2) * 1.4]}>
          {[-0.84, 0.84].map((x) => (
            <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.46, 0.46, 0.16, 18]} />
              <meshStandardMaterial color="#565a66" metalness={0.8} roughness={0.35} />
            </mesh>
          ))}
          {[-1.2, 1.2].map((x) => (
            <Box key={x} at={[x, 0, 0]} size={[0.12, 0.3, 0.5]} color="#c9a13a" />
          ))}
        </group>
      ))}
    </group>
  );
}

function Pantograph({ z }: { z: number }) {
  return (
    <group position={[0, 4.5, z]}>
      {[[0.45, 0.6], [1.15, -0.6]].map(([y, tilt]) => (
        <mesh key={y} position={[0, y, 0]} rotation={[tilt, 0, 0]}>
          <boxGeometry args={[0.09, 0.95, 0.09]} />
          <meshStandardMaterial color="#b33a2e" />
        </mesh>
      ))}
      <Box at={[0, 1.55, -0.02]} size={[2, 0.07, 0.3]} color="#23242c" />
    </group>
  );
}

/** Soft shade under each car, painted once. */
let shade: THREE.CanvasTexture | undefined;
function contactShade() {
  if (shade) return shade;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.filter = "blur(7px)";
  g.fillStyle = "#000";
  g.fillRect(12, 8, 40, 48);
  return (shade = new THREE.CanvasTexture(c));
}

/** A roof air-conditioning unit with its two fans and vent slats. */
function CoolingUnit({ z }: { z: number }) {
  return (
    <group position={[0, 4.5, z]}>
      <Box at={[0, 0, 0]} size={[2.1, 0.26, 4.4]} color="#aeb3bf" metal={0.5} />
      {[-1.3, -0.3].map((d) => (
        <group key={d} position={[0, 0.15, d]}>
          <mesh>
            <cylinderGeometry args={[0.42, 0.42, 0.06, 18]} />
            <meshStandardMaterial color="#2b2d36" />
          </mesh>
          {[0, Math.PI / 2].map((turn) => (
            <mesh key={turn} position={[0, 0.04, 0]} rotation={[0, turn, 0]}>
              <boxGeometry args={[0.78, 0.02, 0.07]} />
              <meshStandardMaterial color="#8b909c" />
            </mesh>
          ))}
        </group>
      ))}
      {[0.5, 0.75, 1, 1.25, 1.5, 1.75].map((d) => <Box key={d} at={[0, 0.15, d]} size={[1.6, 0.04, 0.1]} color="#4a4f5c" />)}
    </group>
  );
}

/** Boxes of equipment slung under the floor. */
function Underframe({ length }: { length: number }) {
  const room = length - 12;
  return (
    <>
      {[-0.36, -0.12, 0.13, 0.37].map((at, i) => (
        <group key={at} position={[0, 0.82, at * room]}>
          <Box at={[0, 0, 0]} size={[2.7 - (i % 2) * 0.4, 0.5, room * 0.18]} color={i % 2 ? "#3a3d48" : "#2b2d36"} metal={0.5} />
          <Box at={[0, 0.04, 0]} size={[2.74 - (i % 2) * 0.4, 0.05, room * 0.16]} color="#565a66" metal={0.6} />
        </group>
      ))}
    </>
  );
}

/**
 * A car is made of many small plain parts. Drawing them one at a time is slow,
 * so they are baked into a single shape that keeps each part's colour.
 */
function useMerged(parts: unknown, spec: CarSpec) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const car = ref.current!;
    car.updateWorldMatrix(true, true);
    const back = car.matrixWorld.clone().invert();
    const hidden: THREE.Mesh[] = [], shapes: THREE.BufferGeometry[] = [];
    car.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
      const { map, vertexColors, color } = o.material;
      if (map || vertexColors) return;
      const shape: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      shape.applyMatrix4(back.clone().multiply(o.matrixWorld));
      for (const name of Object.keys(shape.attributes)) if (name !== "position" && name !== "normal") shape.deleteAttribute(name);
      const count = shape.attributes.position.count;
      shape.setAttribute("color", new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => color.toArray()).flat()), 3));
      shape.clearGroups();
      shapes.push(shape);
      hidden.push(o);
    });
    const one = new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.5 }));
    shapes.forEach((s) => s.dispose());
    hidden.forEach((m) => (m.visible = false));
    car.add(one);
    return () => {
      car.remove(one);
      one.geometry.dispose();
      one.material.dispose();
      hidden.forEach((m) => (m.visible = true));
    };
  }, [parts, spec]);
  return ref;
}

/** A car faces -z. `lit` turns on the windows and, at the front, the lamps. */
export function Car({ spec, parts, consist, lit, lead }: { spec: CarSpec; parts: ReturnType<typeof useTrainParts>; consist: Consist; lit: boolean; lead: boolean }) {
  const { part, length, reversed } = spec;
  const l = part === "engine" ? consist.loco : consist.livery;
  const piece = parts[part]!;
  // A cab car is a shorter shell with the nose in front of it.
  const body = part === "cab" ? length - 7 : length;
  const shift = part === "cab" ? 3.5 : 0;
  const front = -length / 2;
  const merged = useMerged(parts, spec);
  return (
    <group ref={merged} rotation={[0, reversed ? Math.PI : 0, 0]}>
      <mesh position={[0, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.6, length + 2]} />
        <meshBasicMaterial map={contactShade()} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <group position={[0, 0, shift]}>
        <mesh geometry={piece.shell}>
          <meshStandardMaterial color={part === "engine" ? l.body : l.roof} metalness={0.35} roughness={0.45} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 1.612, WALL.bottom + WALL.height / 2, 0]} rotation={[0, (s * Math.PI) / 2, 0]} scale={[part === "cab" ? s : 1, 1, 1]}>
            <planeGeometry args={[body, WALL.height]} />
            <meshStandardMaterial map={piece.paint.map} emissive="#ffffff" emissiveMap={piece.paint.glow} emissiveIntensity={lit ? 1.15 : 0} metalness={0.25} roughness={0.4} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>

      {part === "cab" && parts.nose && (
        <mesh geometry={parts.nose} position={[0, 0, front + 7]}>
          <meshStandardMaterial vertexColors metalness={0.4} roughness={0.3} side={THREE.DoubleSide} />
        </mesh>
      )}

      {part === "coach" && (
        <>
          {[-6.5, 6.5].map((z) => <CoolingUnit key={z} z={z} />)}
          <Box at={[0, 4.47, 0]} size={[0.5, 0.08, 7]} color="#7d828f" metal={0.6} />
          {/* Ribbed rubber passage to the next car */}
          {[-1, 1].map((s) => [0, 1, 2, 3].map((i) => <Box key={`${s}${i}`} at={[0, 2.5, s * (length / 2 + 0.05 + i * 0.11)]} size={[i % 2 ? 2.15 : 2.45, i % 2 ? 2.55 : 2.85, 0.11]} color={i % 2 ? "#181920" : "#3a3d48"} />))}
          {/* Steps under the doors */}
          {[-1, 1].map((s) => [-1, 1].map((end) => <Box key={`${s}${end}`} at={[s * 1.55, 1, end * (length / 2 - 0.95)]} size={[0.25, 0.1, 1.05]} color="#e9b32f" />))}
        </>
      )}

      {part === "engine" && (
        <>
          {[-1, 1].map((end) => (
            <group key={end}>
              {/* Cab front: windows, coloured skirt, buffers */}
              {[-0.68, 0.68].map((x) => <Box key={x} at={[x, 3.2, (end * length) / 2 + end * 0.03]} size={[1.15, 0.95, 0.08]} color="#101b33" metal={0.8} />)}
              <Box at={[0, 2.05, (end * length) / 2 + end * 0.04]} size={[3.22, 0.5, 0.1]} color={l.band} />
              <Box at={[0, 1.25, (end * length) / 2 + end * 0.12]} size={[3, 0.5, 0.28]} color="#2b2d36" />
              {[-1, 1].map((x) => <Box key={x} at={[x, 1.2, (end * length) / 2 + end * 0.45]} size={[0.34, 0.34, 0.5]} color="#14151b" metal={0.8} />)}
            </group>
          ))}
          <Box at={[0, 4.55, 0]} size={[1.9, 0.3, 9]} color="#6d7280" metal={0.6} />
          <Pantograph z={-6.5} />
          <Pantograph z={6.5} />
          <Box at={[0, 0.72, 0]} size={[2.4, 0.7, 5]} color="#2b2d36" />
        </>
      )}
      {part === "cab" && <CoolingUnit z={shift + 1} />}
      {part !== "engine" && <Underframe length={body} />}

      <Bogie z={-length / 2 + 4} axles={part === "engine" ? 3 : 2} />
      <Bogie z={length / 2 - 4} axles={part === "engine" ? 3 : 2} />

      {/* Lamps at the front, red tail lamps at the back */}
      {(lead || reversed) && part !== "coach" && (
        <>
          {(part === "engine" ? [[-1.05, 2.05], [1.05, 2.05], [0, 4.05]] : [[-0.55, 1.95], [0.55, 1.95]]).map(([x, y]) => (
            <mesh key={`${x}${y}`} position={[x, y, front - (part === "cab" ? 0.02 : 0.12)]}>
              <sphereGeometry args={[0.17, 12, 12]} />
              <meshBasicMaterial color={lead ? "#fff6da" : "#ff3b30"} />
            </mesh>
          ))}
          {lead && lit && <pointLight position={[0, 2.4, front - 8]} intensity={900} distance={90} color="#ffe6b0" />}
        </>
      )}
    </group>
  );
}
