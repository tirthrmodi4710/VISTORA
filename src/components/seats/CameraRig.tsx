"use client";

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EYE_HEIGHT, SCREEN, Seat } from "@/lib/hall";

export type View = "top" | "angle" | "seat";

const OVERVIEW = {
  top: { position: new THREE.Vector3(0, 27, 1), target: new THREE.Vector3(0, 0, 12), fov: 45 },
  angle: { position: new THREE.Vector3(-10, 11, 3), target: new THREE.Vector3(0.5, 1, 13), fov: 48 },
};

type Props = { view: View; seat: Seat | null; recentre: number };

export function CameraRig({ view, seat, recentre }: Props) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const flying = useRef(true);
  const look = useRef({ yaw: 0, pitch: 0 });
  const target = useRef(new THREE.Vector3(0, 1, 13));
  const inSeat = view === "seat" && seat !== null;

  // Start a new flight whenever the destination changes.
  useEffect(() => {
    flying.current = true;
    look.current = { yaw: 0, pitch: 0 };
  }, [view, seat, recentre]);

  // In the seat, dragging turns your head.
  useEffect(() => {
    if (!inSeat) return;
    const el = gl.domElement;
    let last: [number, number] | null = null;
    const down = (e: PointerEvent) => (last = [e.clientX, e.clientY]);
    const up = () => (last = null);
    const move = (e: PointerEvent) => {
      if (!last) return;
      const l = look.current;
      l.yaw = THREE.MathUtils.clamp(l.yaw + (e.clientX - last[0]) * 0.004, -2, 2);
      l.pitch = THREE.MathUtils.clamp(l.pitch + (e.clientY - last[1]) * 0.003, -0.7, 0.7);
      last = [e.clientX, e.clientY];
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [inSeat, gl]);

  useFrame((state, delta) => {
    const camera = state.camera as THREE.PerspectiveCamera;
    const ease = 1 - Math.exp(-delta * 4);
    // Widen the view on narrow (phone) screens.
    const aspect = size.width / size.height;
    const base = inSeat ? 62 : OVERVIEW[view === "top" ? "top" : "angle"].fov;
    const fov = aspect < 1 ? Math.min(base / Math.max(aspect, 0.6), 90) : base;
    camera.fov += (fov - camera.fov) * ease;
    camera.updateProjectionMatrix();

    if (inSeat) {
      const [x, y, z] = seat.position;
      const eye = new THREE.Vector3(x, y + EYE_HEIGHT, z + 0.05);
      camera.position.lerp(eye, ease);
      const toScreen = new THREE.Vector3(0, SCREEN.y, 0).sub(eye);
      const yaw = Math.atan2(toScreen.x, toScreen.z) + look.current.yaw;
      const pitch = Math.atan2(toScreen.y, Math.hypot(toScreen.x, toScreen.z)) + look.current.pitch;
      const ahead = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      target.current.lerp(ahead.multiplyScalar(5).add(eye), ease);
      camera.lookAt(target.current);
    } else if (flying.current) {
      const goal = OVERVIEW[view === "top" ? "top" : "angle"];
      camera.position.lerp(goal.position, ease);
      target.current.lerp(goal.target, ease);
      camera.lookAt(target.current);
      if (camera.position.distanceTo(goal.position) < 0.05) flying.current = false;
    }
    if (controls.current) {
      controls.current.enabled = !flying.current;
      if (flying.current) controls.current.target.copy(target.current);
      else target.current.copy(controls.current.target);
    }
  });

  if (inSeat) return null;
  return (
    <OrbitControls ref={controls} makeDefault enablePan={false} minDistance={7} maxDistance={32} maxPolarAngle={1.35} />
  );
}
