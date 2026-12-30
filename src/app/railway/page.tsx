import type { Metadata } from "next";
import RailMap from "@/components/railway/RailMapLoader";

export const metadata: Metadata = { title: "Live train map | VISTORA" };

export default function Railway() {
  return <RailMap />;
}
