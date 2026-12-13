/**
 * A colour for each hall, so a room is recognised at a glance. Purely visual: it is worked out from the hall's id (no stored value, no
 * schema change) and the hall's NAME always sits next to it, so colour is never the only signal. Plain hex on purpose (Chrome 102 safe,
 * no custom properties). Red and orange are left out: they mean "refused" and "careful" everywhere else in the app.
 */
export type HallColor = {
  /** Strong colour: icon discs, the stripe on a card. White text/icons read on it. */
  solid: string;
  /** Very light wash for a button or tile background. */
  tint: string;
  /** Border on the wash. */
  edge: string;
  /** Dark text colour that reads on the wash. */
  ink: string;
};

export const HALL_COLORS: readonly HallColor[] = [
  { solid: "#7C3AED", tint: "#F2EBFD", edge: "#C4A6F7", ink: "#381A6B" },
  { solid: "#2563EB", tint: "#E9EFFD", edge: "#9DB9F6", ink: "#112D6A" },
  { solid: "#0284C7", tint: "#E6F3F9", edge: "#8DC8E6", ink: "#013B5A" },
  { solid: "#0D9488", tint: "#E7F4F3", edge: "#92CFC9", ink: "#06433D" },
  { solid: "#16A34A", tint: "#E8F6ED", edge: "#96D6AE", ink: "#0A4921" },
  { solid: "#65A30D", tint: "#F0F6E7", edge: "#BAD692", ink: "#2D4906" },
  { solid: "#DB2777", tint: "#FBE9F1", edge: "#EF9EC2", ink: "#631236" },
  { solid: "#C026D3", tint: "#F9E9FB", edge: "#E39DEB", ink: "#56115F" },
  { solid: "#4F46E5", tint: "#EDECFC", edge: "#B0ACF3", ink: "#241F67" },
  { solid: "#0891B2", tint: "#E6F4F7", edge: "#90CEDC", ink: "#044150" },
];

export function hallColor(hallId: number): HallColor {
  const n = HALL_COLORS.length;
  return HALL_COLORS[((Math.trunc(hallId) % n) + n) % n];
}
