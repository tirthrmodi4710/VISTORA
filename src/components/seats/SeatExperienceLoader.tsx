"use client";

import dynamic from "next/dynamic";

// Needs the browser, so it is not rendered on the server.
export default dynamic(() => import("./SeatExperience"), { ssr: false, loading: () => <p className="p-10 text-center">Loading…</p> });
