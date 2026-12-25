/* iPhone build (VITE_ALVO=ios): the X1, the Competitions page and VANT Indica are not part of the
 * app. Same names as ./index.ts, with nothing behind them: no routes, no components, no data. */
import type { X1LiveState } from "@/hooks/useX1DefconAlert";

export const TEM_X1 = false;
export const TEM_INDICA = false;
export const TEM_BILHETE = false;
export const BilhetePreview = (): null => null;
export const X1ConviteGlobal = (): null => null;
export const DefconX1Live = (_: { x1: X1LiveState }): null => null;
export const VizinhosCard = (_: { userId: string | undefined; totalSold: number }): null => null;
/** No duel exists in the iPhone app: the DEFCON never shows the X1 widget. */
export const useX1DefconAlert = (_userId: string | undefined, _active: boolean): X1LiveState | undefined => undefined;
export const IndicaAtalho = (): null => null;
/** TEST BUILD (branch teste/cla-iphone, never merged): the clan is on so Rick can try it on his iPhone.
 *  In main it stays out of the iPhone app until reporting and blocking exist (App Store 1.2). */
export const TEM_CLA = true;
export { ClaLinhaHome, ClaAvisoHome, ClaFaixaFoco, useClaNoFoco, ClaLinkPendente, ClaSelo, ClaSeloDe, ClaSelosProvider } from "@/features/cla";
export { rotasCla as rotasSoWeb } from "./rotas-cla";
/** No prize contest in the iPhone app (App Store 5.3, 09/12): the ranking is the plain leaderboard. */
export const TEM_PREMIO = false;
export const RankingAbas = (_: Record<string, unknown>): null => null;
export const WeeklyChallengeTicket = (): null => null;
export const DesafioFluxoBar = (): null => null;
export const WeeklyChallengeIcon = (): null => null;
export const WeeklyChallengeDashboardCard = (): null => null;
export const isWeeklyTicketPending = (): boolean => false;
export const WEEKLY_TICKET_DONE_EVENT = "orbis:weekly-ticket-done";
/** The partners' cash panel (admin) is not part of the iPhone app. */
export const TEM_CAIXA = false;
export const Caixa = (): null => null;
