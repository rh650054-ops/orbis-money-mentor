/* Web/PWA (and Android) routes of the modules the iPhone app does not include (see ./index.ts). */
import { Navigate, Route } from "react-router-dom";
import { lazyWithReload } from "@/shared/lib/lazy-with-reload";
import FeatureErrorBoundary from "@/shared/components/feature-error-boundary";
import { x1SoPontos } from "@/shared/lib/x1-loja";

export const TEM_X1 = true;
export const TEM_INDICA = true;
/** Clã: create, invite, weekly pact and monthly ranking (25/12/2026). */
export const TEM_CLA = true;
/** The golden-ticket preview of the prize challenge (admin tool, with affiliate commissions). */
export const TEM_BILHETE = true;
/** Desafio Avante: money prizes for the ranking leaders (web/Android only, 09/12). */
export const TEM_PREMIO = true;
/** Caixa da Vant: the partners' finance panel (admin tool with its own login), web only (09/12). */
export const TEM_CAIXA = true;
export const Caixa = lazyWithReload(() => import("@/pages/Caixa"));
export const BilhetePreview = lazyWithReload(() => import("@/pages/BilhetePreview"));

const Competitions = lazyWithReload(() => import("@/pages/Competitions"));
const X1 = lazyWithReload(() => import("@/pages/X1"));
const X1Carteira = lazyWithReload(() => import("@/pages/X1Carteira"));
const X1Escolher = lazyWithReload(() => import("@/pages/X1Escolher"));
const X1Luta = lazyWithReload(() => import("@/pages/X1Luta"));
const X1Sala = lazyWithReload(() => import("@/pages/X1Sala"));
const X1SalaNova = lazyWithReload(() => import("@/pages/X1SalaNova"));
const IndicaPage = lazyWithReload(() => import("@/features/indica/routes/indica-page"));
const IndicaKitPage = lazyWithReload(() => import("@/features/indica/routes/kit-page"));
const ClaPage = lazyWithReload(() => import("@/features/cla/routes/cla-page"));
const CriarClaPage = lazyWithReload(() => import("@/features/cla/routes/criar-page"));
const ChamarClaPage = lazyWithReload(() => import("@/features/cla/routes/chamar-page"));
const GuerraClaPage = lazyWithReload(() => import("@/features/cla/routes/guerra-page"));
const FocoClaPage = lazyWithReload(() => import("@/features/cla/routes/foco-semana-page"));
const RankingClasPage = lazyWithReload(() => import("@/features/cla/routes/ranking-clas-page"));
const ChatClaPage = lazyWithReload(() => import("@/features/cla/routes/chat-page"));
const EntrarClaPage = lazyWithReload(() => import("@/features/cla/routes/entrar-page"));
const TermosIndicaPage = lazyWithReload(() => import("@/features/indica/routes/termos-indica-page"));

/** Children of the protected <Routes> block in app/router.tsx. */
export function rotasSoWeb() {
  return [
    <Route key="competitions" path="/competitions" element={<Competitions />} />,
    <Route key="x1" path="/x1" element={<X1 />} />,
    <Route key="x1-carteira" path="/x1/carteira" element={x1SoPontos() ? <Navigate to="/x1" replace /> : <X1Carteira />} />,
    <Route key="x1-escolher" path="/x1/escolher" element={<X1Escolher />} />,
    <Route key="x1-luta" path="/x1/luta/:id" element={<X1Luta />} />,
    // Sala de Competição (X1 em grupo): abrir · placar ao vivo · chamar mais
    <Route key="x1-sala-nova" path="/x1/sala/nova" element={<X1SalaNova />} />,
    <Route key="x1-sala" path="/x1/sala/:id" element={<X1Sala />} />,
    <Route key="x1-sala-chamar" path="/x1/sala/:id/chamar" element={<X1SalaNova />} />,
    <Route key="cla" path="/cla" element={<FeatureErrorBoundary title="Clã"><ClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-novo" path="/cla/novo" element={<FeatureErrorBoundary title="Novo clã"><CriarClaPage key="novo" /></FeatureErrorBoundary>} />,
    <Route key="cla-editar" path="/cla/editar" element={<FeatureErrorBoundary title="Nome e brasão"><CriarClaPage key="editar" editar /></FeatureErrorBoundary>} />,
    <Route key="cla-chamar" path="/cla/chamar" element={<FeatureErrorBoundary title="Chamar pro clã"><ChamarClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-guerra" path="/cla/guerra" element={<FeatureErrorBoundary title="Guerra de sábado"><GuerraClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-foco" path="/cla/foco" element={<FeatureErrorBoundary title="Foco da semana"><FocoClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-ranking" path="/cla/ranking" element={<FeatureErrorBoundary title="Ranking dos clãs"><RankingClasPage /></FeatureErrorBoundary>} />,
    <Route key="cla-chat" path="/cla/chat" element={<FeatureErrorBoundary title="Chat do clã"><ChatClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-entrar" path="/cla/entrar/:codigo" element={<FeatureErrorBoundary title="Convite do clã"><EntrarClaPage /></FeatureErrorBoundary>} />,
    <Route key="indica" path="/indica" element={<FeatureErrorBoundary title="VANT Indica"><IndicaPage /></FeatureErrorBoundary>} />,
    <Route key="indica-kit" path="/indica/kit" element={<FeatureErrorBoundary title="Kit de divulgação"><IndicaKitPage /></FeatureErrorBoundary>} />,
    <Route key="indica-termos" path="/indica/termos" element={<FeatureErrorBoundary title="Termos do VANT Indica"><TermosIndicaPage /></FeatureErrorBoundary>} />,
  ];
}
