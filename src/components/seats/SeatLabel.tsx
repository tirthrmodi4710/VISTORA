"use client";

// drei's <Html> renders through a second React root, which errors when React
// unmounts it mid-render. This moves an ordinary element over the canvas instead.
import { useFrame } from "@react-three/fiber";
import { RefObject, useState } from "react";
import * as THREE from "three";

type Props = { target: RefObject<HTMLDivElement | null>; position: [number, number, number] | null };

function place(el: HTMLElement, at: [number, number] | null) {
  el.style.visibility = at ? "visible" : "hidden";
  if (at) el.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -50%)`;
}

export function TrackLabel({ target, position }: Props) {
  const [point] = useState(() => new THREE.Vector3());

  useFrame(({ camera, size }) => {
    const el = target.current;
    if (!el) return;
    if (position) point.set(position[0], position[1] + 1.5, position[2]).project(camera);
    // Hidden when there is no seat, or the seat is behind the camera.
    if (!position || point.z >= 1) return place(el, null);
    place(el, [((point.x + 1) / 2) * size.width, ((1 - point.y) / 2) * size.height]);
  });
  return null;
}
