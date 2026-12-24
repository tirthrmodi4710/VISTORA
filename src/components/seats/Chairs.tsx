"use client";

import { ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SEATS } from "@/lib/hall";

// Phones get smoother frame rates from fewer triangles per rounded edge.
const SEGMENTS = typeof window !== "undefined" && window.matchMedia("(pointer: coarse), (max-width: 767px)").matches ? 1 : 2;

const box = (w: number, h: number, d: number, radius: number, x: number, y: number, z: number, tilt = 0) => {
  const g = new RoundedBoxGeometry(w, h, d, SEGMENTS, radius);
  g.rotateX(tilt);
  g.translate(x, y, z);
  return g;
};

const cup = (radius: number, height: number, x: number, y: number, z: number) =>
  new THREE.CylinderGeometry(radius, radius, height, 16).toNonIndexed().translate(x, y, z);

/** A padded recliner facing -z (towards the screen), split by material. */
function buildChair() {
  const sides = [-1, 1];
  const leather = mergeGeometries([
    box(0.46, 0.14, 0.52, 0.065, 0, 0.45, -0.04), // seat cushion
    box(0.46, 0.09, 0.12, 0.045, 0, 0.43, -0.31), // cushion front roll
    box(0.44, 0.24, 0.14, 0.065, 0, 0.62, 0.25, 0.14), // lumbar pad
    box(0.44, 0.25, 0.13, 0.06, 0, 0.855, 0.29, 0.17), // shoulder pad
    box(0.36, 0.17, 0.15, 0.072, 0, 1.075, 0.32, 0.12), // headrest
    ...sides.map((s) => box(0.09, 0.52, 0.13, 0.044, s * 0.23, 0.76, 0.3, 0.16)), // back bolsters
    ...sides.map((s) => box(0.12, 0.08, 0.58, 0.038, s * 0.3, 0.63, -0.01)), // arm pads
    box(0.42, 0.22, 0.09, 0.04, 0, 0.27, -0.33, -0.1), // footrest
  ]);
  const shell = mergeGeometries([
    box(0.54, 0.62, 0.08, 0.038, 0, 0.75, 0.39, 0.16), // back shell
    ...sides.map((s) => box(0.1, 0.42, 0.68, 0.045, s * 0.31, 0.39, 0.02)), // arm sides
    box(0.5, 0.24, 0.5, 0.04, 0, 0.24, 0.04), // base
    box(0.44, 0.12, 0.42, 0.02, 0, 0.06, 0.06), // plinth
  ]);
  const metal = mergeGeometries(sides.map((s) => cup(0.045, 0.025, s * 0.3, 0.675, -0.23)));
  return { leather, shell, metal };
}

/** A soft shadow that grounds each chair without real-time shadows. */
function shadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,0.75)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/** A cross that marks a sold seat from above. */
function buildCross() {
  const arm = (angle: number) => new THREE.BoxGeometry(0.34, 0.02, 0.055).rotateY(angle);
  return mergeGeometries([arm(Math.PI / 4), arm(-Math.PI / 4)]);
}

export const SEAT_COLORS = {
  Classic: "#7a1f2e",
  Prime: "#94213f",
  Recliner: "#9a4a1c",
  sold: "#77767f",
  selected: "#ffbe33",
  hover: "#e0607a",
};

type Props = {
  selected: string[];
  sold: Set<string>;
  showMarks: boolean;
  hovered: number | null;
  onHover: (index: number | null) => void;
  onPick: (index: number) => void;
};

export function Chairs({ selected, sold, showMarks, hovered, onHover, onPick }: Props) {
  const leatherRef = useRef<THREE.InstancedMesh>(null);
  const shellRef = useRef<THREE.InstancedMesh>(null);
  const metalRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);
  const crossRef = useRef<THREE.InstancedMesh>(null);
  const chair = useMemo(() => buildChair(), []);
  const cross = useMemo(() => buildCross(), []);
  const shadow = useMemo(() => shadowTexture(), []);
  const flat = useMemo(() => new THREE.PlaneGeometry(0.95, 1.05).rotateX(-Math.PI / 2).translate(0, 0.006, 0), []);

  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    for (const mesh of [leatherRef.current!, shellRef.current!, metalRef.current!, shadowRef.current!]) {
      SEATS.forEach((seat, i) => mesh.setMatrixAt(i, matrix.makeTranslation(...seat.position)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);

  useLayoutEffect(() => {
    const leather = leatherRef.current!;
    const shell = shellRef.current!;
    const crosses = crossRef.current!;
    const color = new THREE.Color();
    const matrix = new THREE.Matrix4();
    let count = 0;
    SEATS.forEach((seat, i) => {
      const isSold = sold.has(seat.id);
      const key = isSold ? "sold" : selected.includes(seat.id) ? "selected" : hovered === i ? "hover" : seat.tier;
      leather.setColorAt(i, color.set(SEAT_COLORS[key]));
      shell.setColorAt(i, color.set(isSold ? "#4b4a52" : "#3a141d"));
      if (isSold) {
        const [x, y, z] = seat.position;
        crosses.setMatrixAt(count++, matrix.makeTranslation(x, y + 0.56, z - 0.08));
      }
    });
    crosses.count = count;
    crosses.instanceMatrix.needsUpdate = true;
    leather.instanceColor!.needsUpdate = true;
    shell.instanceColor!.needsUpdate = true;
  }, [selected, sold, hovered]);

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const move = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const i = e.instanceId!;
    onHover(i);
    document.body.style.cursor = sold.has(SEATS[i].id) ? "not-allowed" : "pointer";
  };

  return (
    <group>
      <instancedMesh ref={shadowRef} args={[flat, undefined, SEATS.length]} raycast={() => null}>
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </instancedMesh>
      <instancedMesh
        ref={leatherRef}
        args={[chair.leather, undefined, SEATS.length]}
        onPointerMove={move}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          e.stopPropagation();
          // A drag that rotates the camera must not select a seat.
          if (e.delta < 6) onPick(e.instanceId!);
        }}
      >
        <meshPhysicalMaterial roughness={0.48} clearcoat={0.35} clearcoatRoughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={shellRef} args={[chair.shell, undefined, SEATS.length]} raycast={() => null}>
        <meshStandardMaterial roughness={0.5} metalness={0.25} />
      </instancedMesh>
      <instancedMesh ref={metalRef} args={[chair.metal, undefined, SEATS.length]} raycast={() => null}>
        <meshStandardMaterial color="#b9bcc4" roughness={0.25} metalness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crossRef} args={[cross, undefined, SEATS.length]} raycast={() => null} visible={showMarks} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
