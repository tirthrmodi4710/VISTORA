// Sample hall layout for the prototype. Units are metres; the screen is at z = 0.

export type Tier = "Prime" | "Classic" | "Recliner";

export type Seat = {
  id: string;
  row: string;
  number: number;
  tier: Tier;
  price: number;
  taken: boolean;
  /** Floor position under the seat. */
  position: [number, number, number];
};

export const ROWS = "ABCDEFGHIJ".split("");
export const SEATS_PER_ROW = 14;
export const SEAT_SPACING = 0.72;
export const ROW_DEPTH = 1.5;
export const ROW_RISE = 0.32;
export const FIRST_ROW_Z = 6;
export const HALL_HALF_WIDTH = 7;
export const HALL_DEPTH = FIRST_ROW_Z + ROWS.length * ROW_DEPTH + 1;
export const SCREEN = { width: 10, height: 5.625, y: 3.8 };
export const EYE_HEIGHT = 1.18;
export const MAX_SEATS = 8;

const TIERS: { until: number; tier: Tier; price: number }[] = [
  { until: 3, tier: "Classic", price: 180 },
  { until: 8, tier: "Prime", price: 260 },
  { until: 10, tier: "Recliner", price: 450 },
];

export const SEATS: Seat[] = ROWS.flatMap((row, r) =>
  Array.from({ length: SEATS_PER_ROW }, (_, c) => {
    const { tier, price } = TIERS.find((t) => r < t.until)!;
    return {
      id: `${row}${c + 1}`,
      row,
      number: c + 1,
      tier,
      price,
      // Fixed pattern, so the demo looks the same on every load.
      taken: (r * 31 + c * 17 + r * c * 7) % 11 < 2,
      position: [
        (c - (SEATS_PER_ROW - 1) / 2) * SEAT_SPACING,
        r * ROW_RISE,
        FIRST_ROW_Z + r * ROW_DEPTH,
      ],
    };
  }),
);
