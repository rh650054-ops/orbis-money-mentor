import type { Parcial } from "@/shared/lib/feedback-venda";

/** What the vendor hears today, for comparison. Site and Android: two rising notes. */
export const SOM_DE_HOJE_SITE: readonly Parcial[] = [
  { f: 1174.66, t: 0, d: 0.16, p: 0.16 },
  { f: 1760, t: 0.07, d: 0.33, p: 0.14 },
  { f: 3520, t: 0.07, d: 0.18, p: 0.03 },
];
/** iPhone since 10/12/2026 (branch ios/versao-limpa, version 63): two coins dropping. */
export const SOM_DE_HOJE_IPHONE: readonly Parcial[] = [
  { f: 620, t: 0, d: 0.06, p: 0.14, onda: "triangle" },
  { f: 3310, t: 0, d: 0.035, p: 0.07 },
  { f: 4470, t: 0.003, d: 0.03, p: 0.06 },
  { f: 5870, t: 0.005, d: 0.03, p: 0.05 },
  { f: 7420, t: 0.002, d: 0.025, p: 0.04 },
  { f: 8890, t: 0.006, d: 0.02, p: 0.03 },
  { f: 2349.32, t: 0.01, d: 0.38, p: 0.2 },
  { f: 5450.42, t: 0.01, d: 0.22, p: 0.07 },
  { f: 8457.55, t: 0.01, d: 0.12, p: 0.03 },
  { f: 740, t: 0.3, d: 0.07, p: 0.18, onda: "triangle" },
  { f: 3520, t: 0.3, d: 0.035, p: 0.09 },
  { f: 4690, t: 0.303, d: 0.03, p: 0.08 },
  { f: 6130, t: 0.305, d: 0.03, p: 0.06 },
  { f: 7860, t: 0.302, d: 0.025, p: 0.05 },
  { f: 9310, t: 0.306, d: 0.02, p: 0.036 },
  { f: 2793.83, t: 0.31, d: 0.55, p: 0.26 },
  { f: 6481.69, t: 0.31, d: 0.32, p: 0.09 },
  { f: 10057.79, t: 0.31, d: 0.16, p: 0.036 },
  { f: 4186.01, t: 0.4, d: 0.05, p: 0.06 },
  { f: 5274.04, t: 0.43, d: 0.04, p: 0.04 },
];
