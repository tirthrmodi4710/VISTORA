import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { Sky } from "@/lib/rail";
import { buildStation, zoneAt, zoneOf, type Halt } from "./station";
import { hash, heading, point, type Track } from "./track";
import { World } from "./world";
import { Car, carsOf, consistFor, useTrainParts } from "./TrainModel";

export const VIEWS = ["Chase", "Front", "Side", "Driver", "Window", "Orbit", "Aerial"] as const;
export type View = (typeof VIEWS)[number];

export const LOOKS: Record<Sky, { top: string; horizon: string; ground: string; sun: string; sunlight: number; fill: number; orb: [number, number, number]; lit: boolean }> = {
  dawn: { top: "#5b6fb5", horizon: "#ffc3a0", ground: "#7d8f52", sun: "#ffb37a", sunlight: 1.6, fill: 0.9, orb: [700, 90, -500], lit: false },
  day: { top: "#3f8fe0", horizon: "#cfe8ff", ground: "#7fa34a", sun: "#fff6e0", sunlight: 2.4, fill: 1.3, orb: [350, 620, -450], lit: false },
  dusk: { top: "#3b2a6b", horizon: "#ff9a62", ground: "#7c8048", sun: "#ffa066", sunlight: 1.8, fill: 1.25, orb: [-700, 80, -450], lit: true },
  night: { top: "#03020c", horizon: "#1d1440", ground: "#121a22", sun: "#9db4ff", sunlight: 0.45, fill: 0.85, orb: [-380, 480, -600], lit: true },
};

const BEHIND = 320, AHEAD = 900, SLEEPER = 1.3;

/** Where the train is, in metres along the track. */
export type Motion = { at: number; speed: number; roll: (seconds: number) => void };

type Props = { track: Track; motion: RefObject<Motion>; look: (typeof LOOKS)[Sky]; view: View; type: string; halts: Halt[]; origin: number[]; turned: RefObject<Turned>; onPace: (framesPerSecond: number) => void };

/** How far the rider has swung and zoomed the camera by hand. */
export type Turned = { yaw: number; zoom: number };

const SKY = `
uniform vec3 top;
uniform vec3 horizon;
varying float h;
void main() {
  gl_FragColor = vec4(mix(horizon, top, smoothstep(0.0, 0.45, h)), 1.0);
  #include <colorspace_fragment>
}`;

const UP = new THREE.Vector3(0, 1, 0);
const dummy = new THREE.Object3D();
const tint = new THREE.Color();

function place(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, turn: number, sx = 1, sy = 1, sz = 1) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, turn, 0);
  dummy.scale.set(sx, sy, sz);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

/** A flat strip that follows the track: ballast, rails and the overhead wire. */
function strip() {
  const rows = Math.ceil((BEHIND + AHEAD) / 6) + 1;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rows * 6), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(Array.from({ length: rows * 2 }, () => [0, 1, 0]).flat()), 3));
  g.setIndex(Array.from({ length: rows - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
  return g;
}

const STRIPS = [
  { offset: 0, width: 4.6, height: 0.12, color: "#7b6f68" },
  { offset: -0.84, width: 0.14, height: 0.42, color: "#c9ccd4" },
  { offset: 0.84, width: 0.14, height: 0.42, color: "#c9ccd4" },
  { offset: 0, width: 0.05, height: 6.1, color: "#22212b" },
];

export function RideScene({ track, motion, look, view, type, halts, origin, turned, onPace }: Props) {
  const pace = useRef({ frames: 0, seconds: 0 });
  const world = useMemo(() => new World(track, origin[0], origin[1], halts), [track, origin, halts]);
  useEffect(() => () => world.dispose(), [world]);
  // The made-up countryside, shown only until the real land has arrived.
  const standIn = useRef<THREE.Group>(null);
  const checked = useRef(-1);
  const consist = consistFor(type);
  const specs = useMemo(() => carsOf(consist), [consist]);
  const parts = useTrainParts(consist);
  const sleepers = useRef<THREE.InstancedMesh>(null);
  const poles = useRef<THREE.InstancedMesh>(null);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const houses = useRef<THREE.InstancedMesh>(null);
  const roofs = useRef<THREE.InstancedMesh>(null);
  const panes = useRef<THREE.InstancedMesh>(null);
  const fields = useRef<THREE.InstancedMesh>(null);
  const cars = useRef<(THREE.Group | null)[]>([]);
  const stations = useRef<THREE.Group>(null);
  const built = useRef(new Map<string, ReturnType<typeof buildStation> & { lit: boolean; level: number }>());
  const strips = useMemo(() => STRIPS.map(strip), []);
  const eye = useRef(new THREE.Vector3(30, 14, 40));
  const gaze = useRef(new THREE.Vector3());
  const shown = useRef<View>(undefined);

  useEffect(() => {
    const made = built.current;
    return () => {
      made.forEach((s) => s.dispose());
      made.clear();
    };
  }, [track]);

  const skyColors = useMemo(() => ({ top: { value: new THREE.Color(look.top) }, horizon: { value: new THREE.Color(look.horizon) } }), [look]);
  const stars = useMemo(() => new Float32Array(Array.from({ length: 900 }, (_, i) => {
    const a = hash(i) * Math.PI * 2, h = 0.08 + hash(i + 999) * 0.9, r = Math.sqrt(1 - h * h);
    return [Math.cos(a) * r * 1200, h * 1200, Math.sin(a) * r * 1200];
  }).flat()), []);

  useFrame(({ camera, clock }, delta) => {
    // Every few seconds, report how smoothly it is running.
    const p = pace.current;
    p.frames++;
    p.seconds += delta;
    if (p.seconds > 3) {
      onPace(p.frames / p.seconds);
      p.frames = p.seconds = 0;
    }

    const m = motion.current;
    m.roll(Math.min(delta, 0.1));
    const s = m.at;
    const [ox, oz] = point(track, s);
    if (clock.elapsedTime - checked.current > 0.25) {
      checked.current = clock.elapsedTime;
      world.update(s);
    }
    const oy = world.base(s);
    world.place(ox, oy, oz);
    standIn.current!.visible = !world.ready;
    /** How far the rails there are above the rails under the engine. */
    const lift = (along: number) => world.base(along) - oy;
    /** A spot `side` metres right of the track, `along` metres down it, relative to the engine. */
    const spot = (along: number, side = 0): [number, number, number] => {
      const [x, z] = point(track, along);
      const turn = heading(track, along);
      return [x - ox + Math.cos(turn) * side, z - oz - Math.sin(turn) * side, turn];
    };

    // Ballast, rails, wire
    strips.forEach((g, n) => {
      const { offset, width, height } = STRIPS[n];
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count / 2; i++) {
        const along = (Math.floor((s - BEHIND) / 6) + i) * 6;
        const [lx, lz] = spot(along, offset - width / 2), [rx, rz] = spot(along, offset + width / 2);
        p.setXYZ(i * 2, lx, height + lift(along), lz);
        p.setXYZ(i * 2 + 1, rx, height + lift(along), rz);
      }
      p.needsUpdate = true;
    });

    // Everything beside the line is fixed to its distance along it, so it passes by.
    const bed = sleepers.current!;
    const first = Math.floor((s - 150) / SLEEPER);
    for (let i = 0; i < bed.count; i++) {
      const [x, z, turn] = spot((first + i) * SLEEPER);
      place(bed, i, x, 0.24 + lift((first + i) * SLEEPER), z, turn);
    }
    bed.instanceMatrix.needsUpdate = true;

    const pole = poles.current!;
    const firstPole = Math.floor((s - BEHIND) / 55);
    for (let i = 0; i < pole.count; i++) {
      const [x, z, turn] = spot((firstPole + i) * 55, -4);
      const size = zoneAt(halts, (firstPole + i) * 55) ? 0 : 1;
      place(pole, i, x, 3.4 + lift((firstPole + i) * 55), z, turn, size, size, size);
    }
    pole.instanceMatrix.needsUpdate = true;

    if (!world.ready) {
      const trunk = trunks.current!, crown = crowns.current!;
      const firstTree = Math.floor((s - BEHIND) / 8);
      for (let i = 0; i < trunk.count / 2; i++) {
        for (let side = 0; side < 2; side++) {
          const n = firstTree + i, k = n * 2 + side, j = i * 2 + side;
          // The right side stays open near the line, so the side view can see the train.
          const away = (side ? 38 : 11) + hash(k) ** 2 * 190;
          const [x, z] = spot(n * 8 + hash(k + 7) * 8, side ? away : -away);
          const size = hash(k + 3) > 0.2 && away > (zoneAt(halts, n * 8)?.clear ?? 0) ? 0.7 + hash(k + 5) : 0;
          place(trunk, j, x, 1.3 * size, z, 0, size, size, size);
          place(crown, j, x, 3.9 * size, z, hash(k) * 6, size * (1 + hash(k + 9) * 0.4), size, size);
          crown.setColorAt(j, tint.setHSL(0.24 + hash(k + 11) * 0.08, 0.45, 0.24 + hash(k + 13) * 0.12));
        }
      }
      trunk.instanceMatrix.needsUpdate = crown.instanceMatrix.needsUpdate = true;
      if (crown.instanceColor) crown.instanceColor.needsUpdate = true;

      const house = houses.current!, roof = roofs.current!, pane = panes.current!;
      const firstHouse = Math.floor((s - BEHIND) / 45);
      const walls = ["#e8d8c0", "#c8dbe8", "#f0c4a8", "#d9d2e8"];
      for (let i = 0; i < house.count; i++) {
        const n = firstHouse + i;
        const side = hash(n + 21) > 0.5 ? 1 : -1;
        const [x, z, turn] = spot(n * 45 + hash(n) * 30, side * (24 + hash(n + 31) * 70));
        const size = hash(n + 41) > 0.45 && !zoneAt(halts, n * 45) ? 1 : 0;
        place(house, i, x, 1.7 * size, z, turn, size, size, size);
        place(roof, i, x, 4.3 * size, z, turn + Math.PI / 4, size, size, size);
        place(pane, i, x, 1.8 * size, z, turn, size, size, size);
        house.setColorAt(i, tint.set(walls[Math.floor(hash(n + 51) * walls.length)]));
      }
      house.instanceMatrix.needsUpdate = roof.instanceMatrix.needsUpdate = pane.instanceMatrix.needsUpdate = true;
      if (house.instanceColor) house.instanceColor.needsUpdate = true;

      const field = fields.current!;
      const firstField = Math.floor((s - BEHIND) / 70);
      for (let i = 0; i < field.count / 2; i++) {
        for (let side = 0; side < 2; side++) {
          const n = firstField + i, k = n * 2 + side, j = i * 2 + side;
          const [x, z, turn] = spot(n * 70, (side ? 1 : -1) * (45 + hash(k + 61) * 90));
          place(field, j, x, 0.02 + hash(k) * 0.05, z, turn, 30 + hash(k + 71) * 50, 1, 45 + hash(k + 81) * 25);
          field.setColorAt(j, tint.set(look.ground).offsetHSL((hash(k + 91) - 0.5) * 0.12, 0.05, (hash(k + 92) - 0.5) * 0.1));
        }
      }
      field.instanceMatrix.needsUpdate = true;
      if (field.instanceColor) field.instanceColor.needsUpdate = true;
    }

    // Stations within sight are built as they come and dropped once passed.
    const holder = stations.current!;
    const made = built.current;
    for (const halt of halts) {
      const zone = zoneOf(halt);
      const seen = zone.to > s - 700 && zone.from < s + 1400;
      const key = `${halt.at}`;
      let station = made.get(key);
      // Built again if the hour changes, or once the true ground heights have arrived.
      const level = Math.round(world.base(halt.at) + world.base(halt.at - 250) * 7);
      if (station && (!seen || station.lit !== look.lit || station.level !== level)) {
        holder.remove(station.group);
        station.dispose();
        made.delete(key);
        station = undefined;
      }
      if (!station && seen) {
        made.set(key, (station = { ...buildStation(track, world.base, halt, look.lit), lit: look.lit, level }));
        holder.add(station.group);
      }
      station?.group.position.set(station.x - ox, station.y - oy, station.z - oz);
    }

    // Train: the engine leads, coaches follow the curve.
    cars.current.forEach((car, i) => {
      if (!car) return;
      const along = s - specs[i].offset, reach = specs[i].length / 2 - 4;
      const [fx, fz] = spot(along + reach), [bx, bz] = spot(along - reach);
      const front = lift(along + reach), back = lift(along - reach);
      car.position.set((fx + bx) / 2, (front + back) / 2, (fz + bz) / 2);
      car.rotation.set(Math.atan2(front - back, reach * 2), Math.atan2(bx - fx, bz - fz), 0, "YXZ");
    });

    // Camera
    const stopped = Math.abs(m.speed) < 8 ? zoneAt(halts, s - 20) : undefined;
    const big = !!stopped && stopped.clear > 100;
    const rig: Record<View, [number, number, number, number, number, number]> = {
      // camera: metres along, right, up; looking at: along, right, up
      Chase: [-95, 17, 21, -12, 0, 1],
      Front: [30, 13, 8, -26, 0, 2.2],
      // Higher at a station, to see over the far platforms and their roofs.
      Side: [-16, big ? 44 : 30, big ? 34 : stopped ? 15 : 5, -26, 0, 2.6],
      Driver: [12, 0, 3.9, 101, 0, 2.6],
      Window: [-50, 2.2, 3.1, -20, 16, 2.2],
      Orbit: [-26, 46, 17, -44, 0, 2],
      Aerial: [-190, 40, 85, -20, 0, 0],
    };
    const [ca, cr, cu, la, lr, lu] = rig[view];
    const [cx, cz] = spot(s + ca, cr);
    const [lx, lz] = spot(s + la, lr);
    const fixed = view === "Driver" || view === "Window";
    const ease = shown.current !== view || fixed ? 1 : 1 - Math.exp(-delta * 4);
    shown.current = view;
    eye.current.lerp(dummy.position.set(cx, cu + lift(s + ca), cz), ease);
    gaze.current.lerp(dummy.position.set(lx, lu + lift(s + la), lz), ease);
    camera.position.copy(eye.current);
    if (!fixed) {
      // Swung and zoomed by hand, round the spot being looked at.
      const spin = turned.current.yaw + (view === "Orbit" ? clock.elapsedTime * 0.12 : 0);
      camera.position.sub(gaze.current).applyAxisAngle(UP, spin).multiplyScalar(turned.current.zoom).add(gaze.current);
      camera.position.y = Math.max(camera.position.y, gaze.current.y + 0.5);
    }
    camera.lookAt(gaze.current);
  });

  return (
    <>
      <fog attach="fog" args={[look.horizon, 350, 2600]} />
      {look.top === LOOKS.night.top ? <hemisphereLight args={["#93a6e8", "#4a4560", 1.7]} /> : <hemisphereLight args={[look.horizon, look.ground, look.fill]} />}
      <directionalLight position={look.orb} color={look.sun} intensity={look.sunlight} />

      {/* Sky, sun or moon, stars */}
      <mesh frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[6000, 32, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          uniforms={skyColors}
          vertexShader="varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
          fragmentShader={SKY}
        />
      </mesh>
      <mesh position={look.orb}>
        <sphereGeometry args={[34, 24, 24]} />
        <meshBasicMaterial color={look.sun} fog={false} />
      </mesh>
      {look.top === LOOKS.night.top && (
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[stars, 3]} />
          </bufferGeometry>
          <pointsMaterial color="#ffffff" size={2.4} sizeAttenuation={false} fog={false} />
        </points>
      )}

      <primitive object={world.group} />
      {/* Lies under everything, so land still loading never leaves a hole in the world */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -70, 0]}>
        <circleGeometry args={[5500, 48]} />
        <meshLambertMaterial color={look.ground} />
      </mesh>

      <group ref={standIn}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[1400, 48]} />
        <meshStandardMaterial color={look.ground} />
      </mesh>

      {/* Hills far away, softened by the haze */}
      {Array.from({ length: 26 }, (_, i) => {
        const a = (i / 26) * Math.PI * 2 + hash(i) * 0.2, r = 640 + hash(i + 5) * 120;
        return (
          <mesh key={i} position={[Math.cos(a) * r, -8, Math.sin(a) * r]} scale={[90 + hash(i + 9) * 90, 40 + hash(i + 13) * 70, 90 + hash(i + 17) * 90]}>
            <sphereGeometry args={[1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={look.ground} flatShading />
          </mesh>
        );
      })}

      <instancedMesh ref={fields} args={[undefined, undefined, 36]} frustumCulled={false}>
        <boxGeometry args={[1, 0.04, 1]} />
        <meshStandardMaterial />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, 300]} frustumCulled={false}>
        <cylinderGeometry args={[0.22, 0.34, 2.6, 6]} />
        <meshStandardMaterial color="#5a3d28" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, 300]} frustumCulled={false}>
        <icosahedronGeometry args={[2.1, 1]} />
        <meshStandardMaterial flatShading />
      </instancedMesh>
      <instancedMesh ref={houses} args={[undefined, undefined, 27]} frustumCulled={false}>
        <boxGeometry args={[6, 3.4, 6]} />
        <meshStandardMaterial />
      </instancedMesh>
      <instancedMesh ref={roofs} args={[undefined, undefined, 27]} frustumCulled={false}>
        <coneGeometry args={[4.8, 1.8, 4]} />
        <meshStandardMaterial color="#a8503a" flatShading />
      </instancedMesh>
      <instancedMesh ref={panes} args={[undefined, undefined, 27]} frustumCulled={false}>
        <boxGeometry args={[6.1, 1.1, 2]} />
        <meshBasicMaterial color={look.lit ? "#ffd47a" : "#35506e"} />
      </instancedMesh>

      </group>
      {strips.map((g, i) => (
        <mesh key={i} geometry={g} frustumCulled={false}>
          <meshStandardMaterial color={STRIPS[i].color} side={THREE.DoubleSide} metalness={i === 1 || i === 2 ? 0.8 : 0} roughness={i === 1 || i === 2 ? 0.3 : 1} />
        </mesh>
      ))}
      <instancedMesh ref={sleepers} args={[undefined, undefined, 420]} frustumCulled={false}>
        <boxGeometry args={[2.7, 0.14, 0.34]} />
        <meshStandardMaterial color="#463a35" />
      </instancedMesh>
      <instancedMesh ref={poles} args={[undefined, undefined, 23]} frustumCulled={false}>
        <boxGeometry args={[0.28, 6.8, 0.28]} />
        <meshStandardMaterial color="#6d7280" metalness={0.5} />
      </instancedMesh>
      <group ref={stations} />

      {specs.map((spec, i) => (
        <group key={i} ref={(g) => void (cars.current[i] = g)}>
          <Car spec={spec} parts={parts} consist={consist} lit={look.lit} lead={i === 0} />
        </group>
      ))}
    </>
  );
}
