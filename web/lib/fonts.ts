import { Instrument_Serif } from "next/font/google";

// Display serif for a few large italic accents (self-hosted by next/font at build time).
export const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["italic"], display: "swap" });
