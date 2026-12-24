import { useSyncExternalStore } from "react";

export const CITIES = [
  "Ahmedabad", "Mumbai", "Bengaluru", "Delhi NCR", "Pune", "Hyderabad",
  "Chennai", "Kolkata", "Surat", "Vadodara", "Rajkot", "Jaipur",
];

const KEY = "vistora-city";
const EVENT = "vistora-city-change";

function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

/** The visitor's chosen city, remembered in this browser. */
export function useCity() {
  const city = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => null);
  const setCity = (next: string) => {
    localStorage.setItem(KEY, next);
    window.dispatchEvent(new Event(EVENT));
  };
  return [city, setCity] as const;
}
