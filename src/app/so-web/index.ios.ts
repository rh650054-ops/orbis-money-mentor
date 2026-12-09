/* iPhone build (VITE_ALVO=ios): the X1, the Competitions page and VANT Indica are not part of the
 * app. Same names as ./index.ts, with nothing behind them: no routes, no components, no data. */
import type { ReactNode } from "react";
import type { X1LiveState } from "@/hooks/useX1DefconAlert";

export const TEM_X1 = false;
export const TEM_INDICA = false;
export const TEM_BILHETE = false;
export const BilhetePreview = (): null => null;
export const rotasSoWeb = (): ReactNode => null;
export const X1ConviteGlobal = (): null => null;
export const DefconX1Live = (_: { x1: X1LiveState }): null => null;
export const VizinhosCard = (_: { userId: string | undefined; totalSold: number }): null => null;
/** No duel exists in the iPhone app: the DEFCON never shows the X1 widget. */
export const useX1DefconAlert = (_userId: string | undefined, _active: boolean): X1LiveState | undefined => undefined;
export const IndicaAtalho = (): null => null;
