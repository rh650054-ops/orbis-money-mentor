/* The trial-day simulator is not part of the iPhone app (28/12/2026): every account sees its own real day. */
import type { Passo } from "./jornada-lib";
export const EVENTO_SIMULACAO = "vant:jornada";
export const lerSimulacao = (_uid: string | null | undefined): null => null;
export const passosSimulados = (_uid: string): Passo[] => [];
export const gravarPassoSimulado = (_uid: string, _passo: Passo): void => undefined;
