"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { FIRST_ROW_Z, HALL_DEPTH, HALL_HALF_WIDTH, ROWS, ROW_DEPTH, ROW_RISE, SEAT_SPACING, SEATS_PER_ROW } from "@/lib/hall";

const WALL_HEIGHT = 8;

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(64, 0);
  ctx.scale(1, 3.6);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
  g.addColorStop(0, "rgba(255,214,160,0.85)");
  g.addColorStop(0.45, "rgba(255,180,110,0.22)");
  g.addColorStop(1, "rgba(255,170,100,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-64, 0, 128, 72);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Fine grain for carpet and wall fabric. */
function grainTexture(base: string, repeatX: number, repeatY: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const x = (i * 73) % 128;
    const y = (i * 151 + Math.floor(i / 128) * 37) % 128;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.2)";
    ctx.fillRect(x, y, 2, 2);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  return t;
}

/** Walls and ceiling are one-sided, so the camera can look in from outside the hall. */
export function Hall() {
  const glow = useMemo(() => glowTexture(), []);
  const carpet = useMemo(() => grainTexture("#2b2530", 12, 2), []);
  const fabric = useMemo(() => grainTexture("#3d2a2c", 14, 5), []);
  const half = HALL_HALF_WIDTH;
  const aisleInner = (SEATS_PER_ROW * SEAT_SPACING) / 2 + 0.15;
  const aisleWidth = half - aisleInner;

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, HALL_DEPTH / 2]}>
        <planeGeometry args={[half * 2, HALL_DEPTH]} />
        <meshStandardMaterial color="#232026" roughness={1} />
      </mesh>

      {/* Stepped floor with a lit edge on each aisle step. */}
      {ROWS.map((row, r) => {
        const z = FIRST_ROW_Z + r * ROW_DEPTH;
        const height = Math.max(r * ROW_RISE, 0.02);
        const depth = r === ROWS.length - 1 ? HALL_DEPTH - z + 0.75 : ROW_DEPTH;
        return (
          <group key={row}>
            <mesh position={[0, r * ROW_RISE - height / 2, z - 0.75 + depth / 2]}>
              <boxGeometry args={[half * 2, height, depth]} />
              <meshStandardMaterial map={carpet} roughness={1} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * (aisleInner + aisleWidth / 2), r * ROW_RISE + 0.012, z - 0.7]}>
                <boxGeometry args={[aisleWidth - 0.1, 0.02, 0.05]} />
                <meshBasicMaterial color="#d9a35b" />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Side walls with lamps. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * half, 0, HALL_DEPTH / 2]} rotation-y={(-side * Math.PI) / 2}>
          <mesh position-y={WALL_HEIGHT / 2}>
            <planeGeometry args={[HALL_DEPTH, WALL_HEIGHT]} />
            <meshStandardMaterial map={fabric} roughness={0.95} />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => {
            const x = -HALL_DEPTH / 2 + (i + 0.5) * (HALL_DEPTH / 6);
            return (
              <group key={i} position={[x, 0, 0.02]}>
                <mesh position-y={5}>
                  <planeGeometry args={[2.2, 4.4]} />
                  <meshBasicMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
                </mesh>
                <mesh position={[HALL_DEPTH / 12, WALL_HEIGHT / 2, 0.01]}>
                  <planeGeometry args={[0.14, WALL_HEIGHT]} />
                  <meshStandardMaterial color="#7a5238" roughness={0.45} />
                </mesh>
                <mesh position={[0, 7.15, 0.03]}>
                  <circleGeometry args={[0.11, 20]} />
                  <meshBasicMaterial color="#ffe6c2" toneMapped={false} />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}

      {/* Ceiling with recessed lights, seen only from inside. */}
      <group position={[0, WALL_HEIGHT, HALL_DEPTH / 2]} rotation-x={Math.PI / 2}>
        <mesh>
          <planeGeometry args={[half * 2, HALL_DEPTH]} />
          <meshStandardMaterial color="#1c171f" roughness={1} />
        </mesh>
        {[-5.6, 5.6].map((x) => (
          <mesh key={x} position={[x, 0, -0.02]}>
            <planeGeometry args={[0.1, HALL_DEPTH - 2]} />
            <meshBasicMaterial color="#c98f4d" toneMapped={false} />
          </mesh>
        ))}
        {Array.from({ length: 28 }, (_, i) => (
          <mesh key={i} position={[((i % 4) - 1.5) * 2.6, (Math.floor(i / 4) - 3) * 2.8, -0.02]}>
            <circleGeometry args={[0.08, 16]} />
            <meshBasicMaterial color="#fff0d8" toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Curtains beside the screen. */}
      {[-1, 1].flatMap((side) =>
        Array.from({ length: 6 }, (_, i) => (
          <mesh key={`${side}-${i}`} position={[side * (5.3 + i * 0.3), WALL_HEIGHT / 2, 0.02]}>
            <cylinderGeometry args={[0.17, 0.17, WALL_HEIGHT, 12]} />
            <meshStandardMaterial color="#4a0f1c" roughness={0.75} />
          </mesh>
        )),
      )}

      {/* Handrails along the side walls, following the steps. */}
      {[-1, 1].map((side) => {
        const length = (ROWS.length - 1) * ROW_DEPTH;
        const rise = (ROWS.length - 1) * ROW_RISE;
        return (
          <mesh key={side} position={[side * (half - 0.12), rise / 2 + 1, FIRST_ROW_Z + length / 2]} rotation-x={-Math.atan2(rise, length)}>
            <boxGeometry args={[0.06, 0.06, Math.hypot(length, rise)]} />
            <meshStandardMaterial color="#b88a52" metalness={0.85} roughness={0.3} />
          </mesh>
        );
      })}

      {/* Screen wall and back wall. */}
      <mesh position={[0, WALL_HEIGHT / 2, 0]}>
        <planeGeometry args={[half * 2, WALL_HEIGHT]} />
        <meshStandardMaterial color="#0d0c10" roughness={1} />
      </mesh>
      <mesh position={[0, WALL_HEIGHT / 2, HALL_DEPTH]} rotation-y={Math.PI}>
        <planeGeometry args={[half * 2, WALL_HEIGHT]} />
        <meshStandardMaterial color="#2a2124" roughness={1} />
      </mesh>
    </group>
  );
}
