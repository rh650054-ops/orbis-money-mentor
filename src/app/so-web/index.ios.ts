/* iPhone build (VITE_ALVO=ios): the Competitions page and VANT Indica are not part of the app. Same names as
 * ./index.ts, with nothing behind them: no routes, no components, no data.
 * The X1 is back since 25/12/2026, the same as on the web and Android: real sales, points only. The wallet that
 * App Review found (2.5.19) no longer exists in the code of any build; scripts/pacote-ios.mjs proves it. */
import { rotasX1 } from "./rotas-x1";
import { rotasCla } from "./rotas-cla";

export const TEM_X1 = true;
export const TEM_COMPETICOES = false;
export const TEM_INDICA = false;
export const TEM_BILHETE = false;
export const BilhetePreview = (): null => null;
export { default as X1ConviteGlobal } from "@/components/competitions/x1-convite-global";
export { DefconX1Live } from "@/components/defcon/DefconX1Live";
export { VizinhosCard } from "@/components/x1/VizinhosCard";
export { useX1DefconAlert } from "@/hooks/useX1DefconAlert";
export const IndicaAtalho = (): null => null;
/** TEST BUILD (branch teste/cla-iphone, never merged): the clan is on so Rick can try it on his iPhone.
 *  In main it stays out of the iPhone app until reporting and blocking exist (App Store 1.2). */
export const TEM_CLA = true;
export { ClaLinhaHome, ClaAvisoHome, ClaFaixaFoco, useClaNoFoco, ClaLinkPendente, ClaSelo, ClaSeloDe, ClaSelosProvider } from "@/features/cla";
export const rotasSoWeb = () => [...rotasX1(), ...rotasCla()];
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
