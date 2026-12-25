/* Modules that exist on the web/PWA (and Android) but are NOT part of the iPhone app
 * (App Store rejection 2.5.19, 09/12/2026): the X1 (duels and competition rooms, including the
 * legacy money wallet), the Competitions page and the VANT Indica affiliate program (balance and
 * payouts). Everything outside reaches them only through this file. The iPhone build aliases this
 * path to ./index.ios.ts (vite.config.ts), so none of this code is compiled into the iOS binary. */
export { TEM_X1, TEM_INDICA, TEM_BILHETE, BilhetePreview, rotasSoWeb } from "./rotas";
export { default as X1ConviteGlobal } from "@/components/competitions/x1-convite-global";
export { DefconX1Live } from "@/components/defcon/DefconX1Live";
export { VizinhosCard } from "@/components/x1/VizinhosCard";
export { useX1DefconAlert } from "@/hooks/useX1DefconAlert";
export { IndicaAtalho } from "@/features/indica";
// Clã (25/12/2026): web/Android first; the iPhone waits for the App Store review of the feature
export { TEM_CLA } from "./rotas";
export { ClaLinhaHome, ClaAvisoHome, ClaFaixaFoco, useClaNoFoco, ClaLinkPendente, ClaSelo, ClaSeloDe, ClaSelosProvider } from "@/features/cla";
// Desafio Avante (prize contest in money) and the weekly golden ticket: web/Android only (09/12)
export { TEM_PREMIO, TEM_CAIXA, Caixa } from "./rotas";
export { isWeeklyTicketPending, WEEKLY_TICKET_DONE_EVENT } from "@/shared/lib/weeklyChallenge";
export { RankingAbas } from "@/components/ranking/RankingAbas";
export { WeeklyChallengeTicket, DesafioFluxoBar, WeeklyChallengeIcon, WeeklyChallengeDashboardCard } from "@/components/competitions/WeeklyChallenge";
