import { lazy, Suspense, type ComponentType } from "react";
import { plataforma } from "@/shared/lib/platform";
import { avisar } from "@/shared/lib/avisar";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { x1SoPontos } from "@/shared/lib/x1-loja";
import Layout from "@/app/layout";
import RankingAlertas from "@/components/ranking/RankingAlertas";
import X1ConviteGlobal from "@/components/competitions/x1-convite-global";
import PulsoOrbis from "@/components/PulsoOrbis";
import PaywallGate from "@/components/PaywallGate";
import FeatureErrorBoundary from "@/shared/components/feature-error-boundary";
import { AvisoNovoDominio } from "@/features/novo-dominio";
import { BoasVindasGate } from "@/features/boas-vindas";
import { CaminhoAssinaturaSheet } from "@/features/renovacao";
import { ConsentimentoIaGate } from "@/features/consentimento-ia";
import OfflineGate from "@/components/OfflineGate";

// Recarrega a página UMA vez se um chunk antigo sumiu após um deploy novo.
// Corrige o bug de "cliquei no menu, ficou amarelo, mas a tela não trocou"
// (a URL muda mas o componente da rota falha em carregar por causa do cache).
function lazyWithReload<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(() =>
    factory()
      .then((m) => {
        try {
          sessionStorage.removeItem("orbis-chunk-reload");
        } catch (e) {
          avisar.silencioso("router: limpar flag de reload", e);
        }
        return m;
      })
      .catch((err) => {
        try {
          if (sessionStorage.getItem("orbis-chunk-reload") !== "1") {
            sessionStorage.setItem("orbis-chunk-reload", "1");
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch (e) {
          avisar.silencioso("router: flag de reload de chunk", e);
        }
        throw err;
      }),
  );
}

const VigiaQuick = lazy(() => import("@/features/vant-quick").then((m) => ({ default: m.VigiaQuick })));
const Index = lazyWithReload(() => import("@/pages/Index"));
const EntrarNovoDominio = lazyWithReload(() => import("@/features/novo-dominio/routes/entrar-page"));
const Transactions = lazyWithReload(() => import("@/pages/Transactions"));
const History = lazyWithReload(() => import("@/pages/History"));
const RelatorioPage = lazyWithReload(() => import("@/features/relatorio/routes/relatorio-page"));
const Profile = lazyWithReload(() => import("@/pages/Profile"));
const ContaPage = lazyWithReload(() => import("@/features/conta/routes/conta-page"));
const Settings = lazyWithReload(() => import("@/pages/Settings"));
import { SoProProdutos } from "@/features/produtos";
import { abrirCrm } from "@/shared/lib/link-externo";
const Products = lazyWithReload(() => import("@/pages/Products"));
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
const Payment = lazyWithReload(() => import("@/pages/Payment"));
const Benefits = lazyWithReload(() => import("@/pages/Benefits"));
/** /admin moved to the CRM site; keep old links/bookmarks working. */
function IrParaCrm() {
  if (typeof window !== "undefined") void abrirCrm();
  return null;
}
const MeuExtrato = lazyWithReload(() => import("@/pages/MeuExtrato"));
const RaioXExtrato = lazyWithReload(() => import("@/pages/RaioXExtrato"));
const Caixa = lazyWithReload(() => import("@/pages/Caixa"));
const BilhetePreview = lazyWithReload(() => import("@/pages/BilhetePreview"));
const Install = lazyWithReload(() => import("@/pages/Install"));
const OnboardingNovo = lazyWithReload(() => import("@/pages/onboarding/OnboardingNovo"));
const ModoOffline = lazyWithReload(() => import("@/pages/ModoOffline"));
const NotFound = lazyWithReload(() => import("@/pages/NotFound"));
const DailyGoals = lazyWithReload(() => import("@/pages/DailyGoals"));
const Ranking = lazyWithReload(() => import("@/pages/Ranking"));
const Competitions = lazyWithReload(() => import("@/pages/Competitions"));
const X1 = lazyWithReload(() => import("@/pages/X1"));
const X1Carteira = lazyWithReload(() => import("@/pages/X1Carteira"));
const MpRetorno = lazyWithReload(() => import("@/pages/MpRetorno"));
const VenderPage = lazyWithReload(() => import("@/features/vender/routes/vender-page"));
const Pro = lazyWithReload(() => import("@/pages/Pro"));
const Planos = lazyWithReload(() => import("@/pages/Planos"));
const Cobrar = lazyWithReload(() => import("@/pages/Cobrar"));
const Clima = lazyWithReload(() => import("@/pages/Clima"));
const X1Escolher = lazyWithReload(() => import("@/pages/X1Escolher"));
const X1Luta = lazyWithReload(() => import("@/pages/X1Luta"));
const X1Sala = lazyWithReload(() => import("@/pages/X1Sala"));
const X1SalaNova = lazyWithReload(() => import("@/pages/X1SalaNova"));
const Rewards = lazyWithReload(() => import("@/pages/Rewards"));
const DefconChallenge = lazyWithReload(() => import("@/pages/DefconChallenge"));
const BankConnections = lazyWithReload(() => import("@/pages/BankConnections"));
const SpotFinder = lazyWithReload(() => import("@/pages/SpotFinder"));
const Privacidade = lazyWithReload(() => import("@/pages/Privacidade"));
const Termos = lazyWithReload(() => import("@/pages/Termos"));
const AssinarPage = lazyWithReload(() => import("@/features/assinar/routes/assinar-page"));
const SuportePage = lazyWithReload(() => import("@/features/suporte/routes/suporte-page"));
const ExcluirContaPage = lazyWithReload(() => import("@/features/suporte/routes/excluir-conta-page"));
const IndicaPage = lazyWithReload(() => import("@/features/indica/routes/indica-page"));
const IndicaKitPage = lazyWithReload(() => import("@/features/indica/routes/kit-page"));
const TermosIndicaPage = lazyWithReload(() => import("@/features/indica/routes/termos-indica-page"));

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
      {plataforma() === "ios" && <Suspense fallback={null}><VigiaQuick /></Suspense>}
      {/* App da loja: tour de boas-vindas no 1º acesso de cada instalação, com ou sem conta (28/10) */}
      <BoasVindasGate />
      {/* IA de terceiros (Anthropic e OpenAI): pergunta uma vez antes de enviar qualquer dado (23/11, App Store 5.1.2(i)) */}
      <ConsentimentoIaGate />
      {/* Renovação: quem tem assinatura viva na Hotmart vê o caminho certo, não um checkout recusado (26/11) */}
      <CaminhoAssinaturaSheet />
      {/* "A Vant mudou de endereço": só em app.orbis.inf.br e só depois que o Rick liga
          (app_settings.aviso_novo_dominio = 'on') */}
      <AvisoNovoDominio />
      {/* Sem internet → painel com "Ativar modo offline" (cobre todas as telas) */}
      <OfflineGate />
      {/* Ranking: "fulano te ultrapassou" / "você passou fulano" — em qualquer tela, inclusive no DEFCON */}
      <RankingAlertas />
      {/* X1: convite pra aceitar/recusar em qualquer tela (24/10) */}
      <X1ConviteGlobal />
      {/* Pulso: anota por onde ele andou e quanto tempo ficou. Não desenha nada.
          Fica aqui fora do Layout porque o DEFCON não passa pelo Layout — e é lá
          que a retenção mais importa. */}
      <PulsoOrbis />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          {/* Chega do endereço antigo já logado (passe de uso único) */}
          <Route path="/entrar" element={<FeatureErrorBoundary title="Entrar"><EntrarNovoDominio /></FeatureErrorBoundary>} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/termos" element={<Termos />} />
          {/* páginas que as lojas exigem: suporte (Apple) e exclusão de conta sem o app (Google) */}
          <Route path="/suporte" element={<FeatureErrorBoundary title="Suporte"><SuportePage /></FeatureErrorBoundary>} />
          <Route path="/excluir-conta" element={<FeatureErrorBoundary title="Excluir conta"><ExcluirContaPage /></FeatureErrorBoundary>} />
          {/* aberta pelo app da loja no navegador do celular (modelo Néctar), sem login */}
          <Route path="/assinar" element={<FeatureErrorBoundary title="Assinar"><AssinarPage /></FeatureErrorBoundary>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/force-password-change" element={<ForcePasswordChange />} />
          <Route path="/payment" element={<Payment />} />
          <Route path="/benefits" element={<Benefits />} />
          <Route path="/install" element={<Install />} />
          {/* Onboarding 2.0 (contas novas): fora do Layout — sem nav, tela cheia */}
          <Route path="/onboarding-novo" element={<OnboardingNovo />} />
          {/* Placar Offline: fora do Layout — não depende de nada do servidor */}
          <Route path="/offline" element={<ModoOffline />} />
          <Route path="/defcon" element={<DefconChallenge />} />
          <Route path="/bilhete" element={<BilhetePreview />} />
          {/* Caixa da Vant: painel financeiro dos sócios, fora do Layout (login próprio) */}
          <Route path="/caixa" element={<Caixa />} />
          <Route
            path="/*"
            element={
              <Layout>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/transactions" element={<Transactions />} />
                    <Route path="/history" element={<History />} />
                    <Route path="/insights" element={<RelatorioPage />} />
                    <Route path="/chat" element={<Chat />} />
                    <Route path="/finances" element={<Finances />} />
                    <Route path="/financas/extrato" element={<RaioXExtrato />} />
                    <Route path="/clima" element={<Clima />} />
                    <Route path="/tributario" element={<Tributario />} />
                    <Route path="/daily-goals" element={<DailyGoals />} />
                    <Route path="/ranking" element={<Ranking />} />
                    <Route path="/competitions" element={<Competitions />} />
                    <Route path="/x1" element={<X1 />} />
                    <Route path="/x1/carteira" element={x1SoPontos() ? <Navigate to="/x1" replace /> : <X1Carteira />} />
                    <Route path="/verificar" element={<FeatureErrorBoundary title="Vender"><VenderPage /></FeatureErrorBoundary>} />
                    <Route path="/pro" element={<Pro />} />
                    <Route path="/planos" element={<Planos />} />
                    <Route path="/cobrar" element={<Cobrar />} />
                    <Route path="/mp/retorno" element={<MpRetorno />} />
                    <Route path="/pb/retorno" element={<MpRetorno />} />
                    <Route path="/x1/escolher" element={<X1Escolher />} />
                    <Route path="/x1/luta/:id" element={<X1Luta />} />
                    {/* Sala de Competição (X1 em grupo): abrir · placar ao vivo · chamar mais */}
                    <Route path="/x1/sala/nova" element={<X1SalaNova />} />
                    <Route path="/x1/sala/:id" element={<X1Sala />} />
                    <Route path="/x1/sala/:id/chamar" element={<X1SalaNova />} />
                    <Route path="/rewards" element={<Rewards />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/indica" element={<FeatureErrorBoundary title="VANT Indica"><IndicaPage /></FeatureErrorBoundary>} />
                    <Route path="/indica/kit" element={<FeatureErrorBoundary title="Kit de divulgação"><IndicaKitPage /></FeatureErrorBoundary>} />
                    <Route path="/indica/termos" element={<FeatureErrorBoundary title="Termos do VANT Indica"><TermosIndicaPage /></FeatureErrorBoundary>} />
                    <Route path="/my-account" element={<FeatureErrorBoundary title="Minha conta"><ContaPage /></FeatureErrorBoundary>} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/products" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><ProdutosPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/novo" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><QuizProdutoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/ficha" element={<SoProProdutos><Products /></SoProProdutos>} />
                    <Route path="/products/mercado" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><MercadoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/produzir" element={<FeatureErrorBoundary title="Produção"><SoProProdutos><ProducaoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/products/:id" element={<FeatureErrorBoundary title="Produtos"><SoProProdutos><FichaProdutoPage /></SoProProdutos></FeatureErrorBoundary>} />
                    <Route path="/custo-produto" element={<SoProProdutos><CustoProduto /></SoProProdutos>} />
                    <Route path="/bank-connections" element={<BankConnections />} />
                    <Route path="/spot-finder" element={<SpotFinder />} />
                    <Route path="/meu-extrato" element={<MeuExtrato />} />
                    {/* Admin moved to the CRM site (18/10/2026): old links land there. */}
                    <Route path="/admin/*" element={<IrParaCrm />} />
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
