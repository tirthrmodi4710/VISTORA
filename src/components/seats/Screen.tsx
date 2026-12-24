"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { SCREEN } from "@/lib/hall";

function setMuted(video: HTMLVideoElement, muted: boolean) {
  video.muted = muted;
}

function attachHidden(video: HTMLVideoElement) {
  video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
  document.body.appendChild(video);
}

/** Plays the trailer on the cinema screen. */
export type TrailerState = "playing" | "paused" | "error";

export function Screen({ sound, onState }: { sound: boolean; onState: (state: TrailerState) => void }) {
  const [video] = useState(() => {
    const el = document.createElement("video");
    el.src = "/video/trailer.mp4";
    el.loop = true;
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    return el;
  });
  const [texture] = useState(() => {
    const t = new THREE.VideoTexture(video);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onPlaying = () => {
      setReady(true);
      onState("playing");
    };
    const onPause = () => onState("paused");
    const onError = () => onState("error");
    // Browsers may refuse autoplay or pause a video that is not in the page,
    // so keep it in the page (invisible) and retry on every click or tap.
    const play = () => void video.play().catch(() => onState("paused"));
    attachHidden(video);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("error", onError);
    window.addEventListener("pointerdown", play);
    play();
    return () => {
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("error", onError);
      window.removeEventListener("pointerdown", play);
      video.pause();
      video.remove();
    };
  }, [video, onState]);

  useEffect(() => {
    setMuted(video, !sound);
    video.play().catch(() => {});
  }, [sound, video]);

  return (
    <group position={[0, SCREEN.y, 0.05]}>
      <mesh>
        <planeGeometry args={[SCREEN.width, SCREEN.height]} />
        <meshBasicMaterial key={String(ready)} map={ready ? texture : null} color={ready ? "#ffffff" : "#c9d2e8"} toneMapped={false} />
      </mesh>
      {/* Light thrown from the screen into the hall. */}
      <pointLight position={[0, 0, 2.5]} intensity={28} distance={18} color="#aebfff" />
    </group>
  );
}
