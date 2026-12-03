import { PT_Serif } from "next/font/google";

// Document voice for the plan pass (title, price). PT Serif covers Mongolian Cyrillic (Ө, Ү).
const ptSerif = PT_Serif({ weight: "700", subsets: ["latin", "cyrillic", "cyrillic-ext"], display: "swap" });

export const passSerif = ptSerif.className;
