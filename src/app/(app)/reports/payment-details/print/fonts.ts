import { Noto_Sans_Sinhala } from "next/font/google";

/**
 * Sinhala for the Payment details print only (the root layout's Geist is Latin): a student's Sinhala name must not
 * depend on what the device happens to have. Self-hosted by next/font, `preload: false` (fetched only when a Sinhala
 * character is on the page). Its own declaration, so the Daily Summary's file stays untouched.
 */
export const pdSinhala = Noto_Sans_Sinhala({
  subsets: ["sinhala"],
  variable: "--font-pd-sinhala",
  display: "swap",
  preload: false,
});
