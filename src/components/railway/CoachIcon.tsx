import { useState } from "react";
import { coach } from "./icons";

export function CoachIcon({ color, className = "w-14" }: { color: string; className?: string }) {
  const [src] = useState(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 72;
    c.getContext("2d")!.putImageData(coach(color, "east"), 0, 0);
    return c.toDataURL();
  });
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`-rotate-12 ${className}`} />;
}
