/* iPhone build (VITE_ALVO=ios): the Competitions page and VANT Indica are not part of the app. Same names as
 * ./index.ts, with nothing behind them: no routes, no components, no data.
 * The X1 is back since 25/12/2026, the same as on the web and Android: real sales, points only. The wallet that
 * App Review found (2.5.19) no longer exists in the code of any build; scripts/pacote-ios.mjs proves it. */
import { createElement, Fragment, type ReactNode } from "react";

export const TEM_X1 = true;
export const TEM_COMPETICOES = false;
export const TEM_INDICA = false;
export const TEM_BILHETE = false;
export const BilhetePreview = (): null => null;
export { rotasX1 as rotasSoWeb } from "./rotas-x1";
export { default as X1ConviteGlobal } from "@/components/competitions/x1-convite-global";
export { DefconX1Live } from "@/components/defcon/DefconX1Live";
export { VizinhosCard } from "@/components/x1/VizinhosCard";
export { useX1DefconAlert } from "@/hooks/useX1DefconAlert";
export const IndicaAtalho = (): null => null;
/** Clã (25/12): not in the iPhone app yet. The Home keeps its row, names keep no crest. */
export const TEM_CLA = false;
export const ClaLinhaHome = ({ padrao }: { userId: string | undefined; padrao: ReactNode }) => createElement(Fragment, null, padrao);
export const ClaAvisoHome = (_: { userId: string | undefined }): null => null;
export const ClaFaixaFoco = (_: { userId: string | undefined; vendido: number }): null => null;
/** No clan board on the Foco of the iPhone. */
export const useClaNoFoco = (_userId: string | undefined): boolean => false;
export const ClaLinkPendente = (): null => null;
export const ClaSelo = (_: { userId: string; tamanho?: number; comNome?: boolean }): null => null;
export const ClaSeloDe = (_: { userId: string; tamanho?: number; comNome?: boolean }): null => null;
export const ClaSelosProvider = ({ children }: { ids: string[]; children: ReactNode }) => createElement(Fragment, null, children);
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
