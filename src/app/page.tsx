import Image from "next/image";
import Link from "next/link";
import { CinemaArt, RailArt } from "@/components/gateway/Art";
import { AccountMenu } from "@/components/home/AccountMenu";

const doors = [
  { href: "/movies", eyebrow: "The big screen", title: "Movies", text: "Pick a film, then see the screen from your seat before you book.", action: "Explore movies", Art: CinemaArt },
  { href: "/railway", eyebrow: "The long journey", title: "Railway", text: "Watch trains move across India on a live map. Ticket booking comes next.", action: "Open the live map", Art: RailArt },
];

export default function Home() {
  return (
    <main className="flex min-h-svh flex-col">
      <header className="gate-rise relative flex items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <Image src="/brand/vistora-logo-header.png" alt="VISTORA" width={900} height={260} priority className="h-9 w-auto sm:h-11" />
        <p className="absolute left-1/2 hidden -translate-x-1/2 text-xs uppercase tracking-[0.45em] text-cream/60 lg:block">
          Your World of <span className="text-gold">Experiences</span>
        </p>
        <div className="flex min-h-9 items-center gap-3">
          <AccountMenu />
        </div>
      </header>
      <h1 className="sr-only">Choose movies or railway booking</h1>

      <div className="flex flex-1 flex-col gap-3 px-3 pb-3 lg:flex-row lg:gap-4 lg:px-4 lg:pb-4">
        {doors.map(({ href, eyebrow, title, text, action, Art }, i) => (
          // On wide screens the door under the pointer opens wider.
          <Link
            key={href}
            href={href}
            style={{ animationDelay: `${150 + i * 150}ms` }}
            className="gate-rise group relative isolate flex min-h-[26rem] flex-1 flex-col justify-end overflow-hidden rounded-3xl border border-white/10 outline-none transition-[flex-grow,border-color,box-shadow] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:border-gold/60 hover:shadow-2xl hover:shadow-royal/30 focus-visible:border-gold lg:min-h-0 lg:hover:grow-[1.6] lg:focus-visible:grow-[1.6]"
          >
            <div className="absolute inset-0 -z-10 transition duration-1000 ease-out group-hover:scale-105 group-focus-visible:scale-105 lg:brightness-75 lg:group-hover:brightness-110 lg:group-focus-visible:brightness-110">
              <Art />
            </div>
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/55 via-30% to-transparent to-60%" />
            <div className="p-6 sm:p-10">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-gold">{eyebrow}</p>
              <h2 className="mt-2 text-4xl font-bold sm:text-6xl">{title}</h2>
              <p className="mt-3 max-w-md text-sm text-cream/70 sm:text-base">{text}</p>
              <span className="mt-6 inline-flex items-center gap-3 rounded-full border border-gold/50 px-6 py-3 text-sm font-semibold text-gold transition duration-500 group-hover:bg-gradient-to-r group-hover:from-gold-light group-hover:to-gold group-hover:text-ink">
                {action}
                <span aria-hidden className="transition-transform duration-500 group-hover:translate-x-1">→</span>
              </span>
            </div>
          </Link>
        ))}
      </div>
      <p className="px-4 pb-3 text-center text-xs text-cream/40">Demo website: no real bookings or payments.</p>
    </main>
  );
}
