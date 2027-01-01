/* The iPhone app's own screens (App Store 2.5.19, 28/12/2026). Every address here opens from a button the
 * person sees. The site's other addresses (sales, team, partners, payment returns) are in ./router and are not
 * compiled into the iPhone app. src/test/irmaos-iphone.test.ts keeps the two lists honest. */
import { lazy, Suspense } from "react";
import { lazyWithReload } from "@/shared/lib/lazy-with-reload";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "@/app/layout";
import RankingAlertas from "@/components/ranking/RankingAlertas";
import PulsoOrbis from "@/components/PulsoOrbis";
import PaywallGate from "@/components/PaywallGate";
import FeatureErrorBoundary from "@/shared/components/feature-error-boundary";
import { BoasVindasGate } from "@/features/boas-vindas";
import { ConsentimentoIaGate, DepoisDaPermissao } from "@/features/consentimento-ia";
import OfflineGate from "@/components/OfflineGate";

const VigiaQuick = lazy(() => import("@/features/vant-quick").then((m) => ({ default: m.VigiaQuick })));
const Index = lazyWithReload(() => import("@/pages/Index"));
const History = lazyWithReload(() => import("@/pages/History"));
const RelatorioPage = lazyWithReload(() => import("@/features/relatorio/routes/relatorio-page"));
const Profile = lazyWithReload(() => import("@/pages/Profile"));
const ContaPage = lazyWithReload(() => import("@/features/conta/routes/conta-page"));
const Settings = lazyWithReload(() => import("@/pages/Settings"));
import { SoProProdutos } from "@/features/produtos";
const ProdutosPage = lazyWithReload(() => import("@/features/produtos/routes/produtos-page"));
const QuizProdutoPage = lazyWithReload(() => import("@/features/produtos/routes/quiz-produto-page"));
const MercadoPage = lazyWithReload(() => import("@/features/produtos/routes/mercado-page"));
const FichaProdutoPage = lazyWithReload(() => import("@/features/produtos/routes/ficha-produto-page"));
const ProducaoPage = lazyWithReload(() => import("@/features/produtos/routes/producao-page"));
const CustoProduto = lazyWithReload(() => import("@/pages/CustoProduto"));
const Chat = lazyWithReload(() => import("@/pages/Chat"));
const Finances = lazyWithReload(() => import("@/pages/Finances"));
const Tributario = lazyWithReload(() => import("@/pages/Tributario"));
const Auth = lazyWithReload(() => import("@/pages/Auth"));
const ForgotPassword = lazyWithReload(() => import("@/pages/ForgotPassword"));
const ResetPassword = lazyWithReload(() => import("@/pages/ResetPassword"));
const ForcePasswordChange = lazyWithReload(() => import("@/pages/ForcePasswordChange"));
const RaioXExtrato = lazyWithReload(() => import("@/pages/RaioXExtrato"));
const OnboardingNovo = lazyWithReload(() => import("@/pages/onboarding/OnboardingNovo"));
const ModoOffline = lazyWithReload(() => import("@/pages/ModoOffline"));
const NotFound = lazyWithReload(() => import("@/pages/NotFound"));
const DailyGoals = lazyWithReload(() => import("@/pages/DailyGoals"));
const Ranking = lazyWithReload(() => import("@/pages/Ranking"));
const VenderPage = lazyWithReload(() => import("@/features/vender/routes/vender-page"));
const Pro = lazyWithReload(() => import("@/pages/Pro"));
const Planos = lazyWithReload(() => import("@/pages/Planos"));
const Clima = lazyWithReload(() => import("@/pages/Clima"));
const Rewards = lazyWithReload(() => import("@/pages/Rewards"));
const DefconChallenge = lazyWithReload(() => import("@/pages/DefconChallenge"));
const SpotFinder = lazyWithReload(() => import("@/pages/SpotFinder"));
const Privacidade = lazyWithReload(() => import("@/pages/Privacidade"));
const Termos = lazyWithReload(() => import("@/pages/Termos"));

function PageLoader() {
  // Centralizado no viewport de verdade: com min-h-[50vh] o spinner ficava no alto
  // e a metade de baixo virava um vão preto vazio a cada troca de tela.
  return (
    <div className="flex items-center justify-center min-h-[calc(100dvh-10rem)]">
      <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <PaywallGate />
      {/* VANT Quick (iPhone): account stamp for the widgets, cleanup on sign-out, widget tap → DEFCON */}
      <Suspense fallback={null}><VigiaQuick /></Suspense>
      {/* App da loja: tour de boas-vindas no 1º acesso de cada instalação, com ou sem conta (28/10) */}
      <BoasVindasGate />
      {/* IA de terceiros (Anthropic e OpenAI): pergunta uma vez antes de enviar qualquer dado (23/11, App Store 5.1.2(i)) */}
      <ConsentimentoIaGate />
      {/* Sem internet → painel com "Ativar modo offline" (cobre todas as telas) */}
      <OfflineGate />
      {/* Ranking: "fulano te ultrapassou" / "você passou fulano" — em qualquer tela, inclusive no DEFCON */}
      <DepoisDaPermissao><RankingAlertas /></DepoisDaPermissao>
      {/* Pulso: anota por onde ele andou e quanto tempo ficou. Não desenha nada.
          Fica aqui fora do Layout porque o DEFCON não passa pelo Layout — e é lá
          que a retenção mais importa. */}
      <PulsoOrbis />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/termos" element={<Termos />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/force-password-change" element={<ForcePasswordChange />} />
          {/* Onboarding 2.0 (contas novas): fora do Layout — sem nav, tela cheia */}
          <Route path="/onboarding-novo" element={<OnboardingNovo />} />
          {/* Placar Offline: fora do Layout — não depende de nada do servidor */}
          <Route path="/offline" element={<ModoOffline />} />
          <Route path="/defcon" element={<DefconChallenge />} />
          <Route
            path="/*"
            element={
              <Layout>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/history" element={<History />} />
                    <Route path="/insights" element={<RelatorioPage />} />
                    <Route path="/chat" element={<Chat />} />
                    <Route path="/finances" element={<Finances />} />
                    <Route path="/financas/extrato" element={<RaioXExtrato />} />
                    <Route path="/clima" element={<Clima />} />
                    <Route path="/tributario" element={<Tributario />} />
                    <Route path="/daily-goals" element={<DailyGoals />} />
                    <Route path="/ranking" element={<Ranking />} />
                    <Route path="/verificar" element={<FeatureErrorBoundary title="Vender"><VenderPage /></FeatureErrorBoundary>} />
                    <Route path="/pro" element={<Pro />} />
                    <Route path="/planos" element={<Planos />} />
                    <Route path="/rewards" element={<Rewards />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/my-account" element={<FeatureErrorBoundary title="Minha conta"><ContaPage /></FeatureErrorBoundary>} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/products" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><ProdutosPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/novo" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><QuizProdutoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/mercado" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><MercadoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/produzir" element={<FeatureErrorBoundary title="Produção"><SoProProdutos><ProducaoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/:id" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><FichaProdutoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/custo-produto" element={<SoProProdutos><CustoProduto /></SoProProdutos>} />
                    <Route path="/spot-finder" element={<SpotFinder />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </Layout>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
