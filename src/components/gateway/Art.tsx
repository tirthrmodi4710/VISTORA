/* Original artwork for the two doors on the home page. */

const frame = { viewBox: "0 0 800 900", preserveAspectRatio: "xMidYMid slice", "aria-hidden": true, className: "h-full w-full" } as const;

export function CinemaArt() {
  return (
    <svg {...frame}>
      <defs>
        <linearGradient id="cine-screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7a1df0" />
          <stop offset="0.55" stopColor="#c58bd8" />
          <stop offset="1" stopColor="#ffe0a3" />
        </linearGradient>
        <linearGradient id="cine-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9a4ff" stopOpacity="0.32" />
          <stop offset="1" stopColor="#c9a4ff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="cine-glow">
          <stop offset="0" stopColor="#7a1df0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7a1df0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="800" height="900" fill="#0a0517" />
      <ellipse className="gate-pulse" cx="400" cy="300" rx="420" ry="300" fill="url(#cine-glow)" />
      <path d="M120 215 Q400 170 680 215 L665 390 Q400 362 135 390 Z" fill="url(#cine-screen)" />
      <path d="M135 390 Q400 362 665 390 L800 760 L0 760 Z" fill="url(#cine-beam)" />
      {/* Curtains */}
      {[0, 1, 2].map((i) => (
        <g key={i} fill={i % 2 ? "#220a45" : "#190735"}>
          <path d={`M${i * 30} 80 h34 q-20 250 4 520 h-38 Z`} />
          <path d={`M${800 - i * 30} 80 h-34 q20 250 -4 520 h38 Z`} />
        </g>
      ))}
      {/* Rows of seats, larger as they come closer */}
      {[0, 1, 2, 3, 4].map((row) => {
        const w = 42 + row * 12;
        const count = 11 - row;
        const left = 400 - (count * (w + 10) - 10) / 2;
        return Array.from({ length: count }, (_, i) => {
          const curve = Math.abs(i - (count - 1) / 2) ** 2 * (1.2 + row * 0.4);
          return (
            <g key={`${row}-${i}`} transform={`translate(${left + i * (w + 10)} ${470 + row * 78 - curve})`}>
              <rect width={w} height={w * 1.05} rx={w * 0.32} fill={`hsl(265 55% ${17 - row * 2.6}%)`} />
              <path d={`M${w * 0.22} 3 H${w * 0.78}`} stroke="#e3b260" strokeOpacity={0.75 - row * 0.1} strokeWidth="2" strokeLinecap="round" />
            </g>
          );
        });
      })}
    </svg>
  );
}

export function RailArt() {
  const horizon = 390;
  return (
    <svg {...frame}>
      <defs>
        <linearGradient id="rail-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05030f" />
          <stop offset="1" stopColor="#3a1a5e" />
        </linearGradient>
        <radialGradient id="rail-light">
          <stop offset="0" stopColor="#fff3d6" />
          <stop offset="0.25" stopColor="#ffe0a3" stopOpacity="0.6" />
          <stop offset="1" stopColor="#e3b260" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="800" height="900" fill="#0a0517" />
      <rect width="800" height={horizon} fill="url(#rail-sky)" />
      {Array.from({ length: 46 }, (_, i) => (
        <circle key={i} className={i % 5 === 0 ? "gate-pulse" : undefined} cx={(i * 173) % 800} cy={(i * 97) % 300 + 20} r={i % 7 === 0 ? 2 : 1.1} fill="#fbf5ea" opacity={0.25 + (i % 4) * 0.15} />
      ))}
      {/* The golden arc from the VISTORA logo */}
      <path d="M90 270 Q390 80 690 190" fill="none" stroke="#e3b260" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      <path d="M690 172 l4 14 14 4 -14 4 -4 14 -4 -14 -14 -4 14 -4 Z" fill="#ffe0a3" />
      <path d={`M0 ${horizon} L0 340 Q120 290 230 350 T470 ${horizon} Z M800 ${horizon} L800 320 Q690 280 590 345 T340 ${horizon} Z`} fill="#160a2e" />
      {/* Track running to the horizon */}
      <path d={`M385 ${horizon} L415 ${horizon} L700 900 L100 900 Z`} fill="#120822" />
      {Array.from({ length: 16 }, (_, i) => {
        const t = ((i + 1) / 16) ** 2;
        const y = horizon + t * 510;
        const half = 16 + t * 270;
        return <rect key={i} x={400 - half} y={y} width={half * 2} height={2 + t * 16} fill="#2c1a4a" />;
      })}
      <path d={`M392 ${horizon} L190 900 M408 ${horizon} L610 900`} stroke="#e3b260" strokeWidth="5" fill="none" />
      {/* The night train */}
      <path d="M352 420 V322 Q354 276 400 274 Q446 276 448 322 V420 Q400 434 352 420 Z" fill="#241045" stroke="#e3b260" strokeWidth="2" />
      <path d="M366 328 Q368 298 400 296 Q432 298 434 328 V346 H366 Z" fill="#ffe0a3" opacity="0.9" />
      <path d="M400 296 V346" stroke="#241045" strokeWidth="3" />
      <path d="M352 372 H448" stroke="#7a1df0" strokeWidth="8" />
      <ellipse className="gate-pulse" cx="400" cy="400" rx="150" ry="90" fill="url(#rail-light)" />
      <circle cx="378" cy="400" r="6" fill="#fff3d6" />
      <circle cx="422" cy="400" r="6" fill="#fff3d6" />
    </svg>
  );
}
