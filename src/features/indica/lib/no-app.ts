import { ehAppDaLoja } from "@/shared/lib/platform";

/**
 * Whether the VANT Indica entry may show on this platform.
 * Web: always (the server still decides which accounts see it).
 * Store apps: only in a build made with VITE_INDICA_LOJA=homologacao (internal TestFlight
 * homologation, Rick 30/11). Every regular store build leaves it unset, so Indica stays hidden
 * there until the App Store / Google Play compliance is validated.
 */
export function indicaNoApp(env: string | undefined = import.meta.env.VITE_INDICA_LOJA): boolean {
  return !ehAppDaLoja() || env === "homologacao";
}
