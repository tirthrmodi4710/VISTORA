"use client";

import dynamic from "next/dynamic";

// The map and the India clock need the browser.
export default dynamic(() => import("./RailMap"), { ssr: false, loading: () => <p className="grid min-h-svh place-items-center text-cream/70">Loading the network…</p> });
