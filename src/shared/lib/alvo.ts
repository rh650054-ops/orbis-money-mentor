/* Build target, fixed at COMPILE time (Rick, 09/12/2026 — App Store rejection 2.5.19).
 * The iPhone build runs `npm run build:ios` (vite build --mode ios). vite.config.ts replaces
 * import.meta.env.VITE_ALVO with a literal, so every module the iPhone app does not offer is left out of the binary:
 * it is not hidden, disabled or renamed, it simply is not compiled in (see src/app/so-web).
 * The web/PWA and the Android build keep VITE_ALVO unset. */
export const ALVO_IOS: boolean = import.meta.env.VITE_ALVO === "ios";
