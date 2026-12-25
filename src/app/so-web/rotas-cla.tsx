/* TEST BUILD: the clan routes alone, for the iPhone (nothing of the X1 comes along). */
import type { ReactNode } from "react";
import { Route } from "react-router-dom";
import { lazyWithReload } from "@/shared/lib/lazy-with-reload";
import FeatureErrorBoundary from "@/shared/components/feature-error-boundary";

const ClaPage = lazyWithReload(() => import("@/features/cla/routes/cla-page"));
const CriarClaPage = lazyWithReload(() => import("@/features/cla/routes/criar-page"));
const ChamarClaPage = lazyWithReload(() => import("@/features/cla/routes/chamar-page"));
const FocoClaPage = lazyWithReload(() => import("@/features/cla/routes/foco-semana-page"));
const GuerraClaPage = lazyWithReload(() => import("@/features/cla/routes/guerra-page"));
const RankingClasPage = lazyWithReload(() => import("@/features/cla/routes/ranking-clas-page"));
const ChatClaPage = lazyWithReload(() => import("@/features/cla/routes/chat-page"));
const EntrarClaPage = lazyWithReload(() => import("@/features/cla/routes/entrar-page"));

export const rotasCla = (): ReactNode => [
    <Route key="cla" path="/cla" element={<FeatureErrorBoundary title="Clã"><ClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-novo" path="/cla/novo" element={<FeatureErrorBoundary title="Novo clã"><CriarClaPage key="novo" /></FeatureErrorBoundary>} />,
    <Route key="cla-editar" path="/cla/editar" element={<FeatureErrorBoundary title="Nome e brasão"><CriarClaPage key="editar" editar /></FeatureErrorBoundary>} />,
    <Route key="cla-chamar" path="/cla/chamar" element={<FeatureErrorBoundary title="Chamar pro clã"><ChamarClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-foco" path="/cla/foco" element={<FeatureErrorBoundary title="Foco da semana"><FocoClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-guerra" path="/cla/guerra" element={<FeatureErrorBoundary title="Guerra de sábado"><GuerraClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-ranking" path="/cla/ranking" element={<FeatureErrorBoundary title="Ranking dos clãs"><RankingClasPage /></FeatureErrorBoundary>} />,
    <Route key="cla-chat" path="/cla/chat" element={<FeatureErrorBoundary title="Chat do clã"><ChatClaPage /></FeatureErrorBoundary>} />,
    <Route key="cla-entrar" path="/cla/entrar/:codigo" element={<FeatureErrorBoundary title="Convite do clã"><EntrarClaPage /></FeatureErrorBoundary>} />,
  ];
