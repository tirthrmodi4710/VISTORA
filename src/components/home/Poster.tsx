import Image from "next/image";
import type { Movie } from "@/lib/movies";

const TINTS = ["from-royal/80", "from-gold/60", "from-fuchsia-700/70", "from-sky-800/80", "from-rose-800/70"];

/** The film's artwork, or a styled title card when there is none. */
export function Art({ movie, wide, eager, sizes }: { movie: Movie; wide?: boolean; eager?: boolean; sizes: string }) {
  const src = wide ? movie.backdrop : movie.poster;
  if (src) return <Image src={src} alt={wide ? "" : movie.title} fill sizes={sizes} loading={eager ? "eager" : "lazy"} unoptimized className="object-cover" />;
  return (
    <div className={`absolute inset-0 flex items-end bg-gradient-to-br ${TINTS[movie.id % TINTS.length]} via-panel to-ink p-4`}>
      {!wide && <span className="text-xl font-semibold leading-tight">{movie.title}</span>}
    </div>
  );
}
