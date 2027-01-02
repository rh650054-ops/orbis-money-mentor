import { estado } from "./mock";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BarChart3, DollarSign, Home, UserCircle, Zap } from "lucide-react";
import "@/index.css";
import Ranking from "@/pages/Ranking";
import FloatingChatButton from "@/components/FloatingChatButton";
import BackButton from "@/shared/components/back-button";
import Competitions from "@/pages/Competitions";
import { CorridaRanking } from "@/features/corrida-ranking";
import { corrida, tela } from "./mock";
import { Toaster } from "@/shared/ui/toaster";

const ESTADOS = [["vendeu", "Já vendeu"], ["sem", "Sem venda"], ["cheio-sem", "Sem venda, mês cheio"], ["lider", "Líder"], ["oculto", "Oculto"], ["vazio", "Ninguém vendeu"]] as const;
// same shell as src/app/layout.tsx (mobile)
const nav = [["Dashboard", Home], ["Foco", Zap], ["Vender", DollarSign], ["Relatório", BarChart3], ["Perfil", UserCircle]] as const;
const limpo = new URLSearchParams(location.search).has("limpo");
// the cloud browser is never narrower than 500: this zoom gives the layout of a 390 px phone
if (limpo) document.documentElement.style.zoom = String(window.innerWidth / 390);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[tela === "competicoes" ? "/competitions" : "/ranking"]}>
      <div className="min-h-[100dvh] bg-background flex flex-col">
        <main className="container mx-auto px-4 pt-2 pb-[calc(6rem+env(safe-area-inset-bottom))]" style={{ paddingTop: "max(env(safe-area-inset-top), 0.5rem)" }}>
          <div className="mb-2"><BackButton /></div>
          {!limpo && (
            <div className="mb-4 rounded-xl p-3" style={{ background: "#26262a" }}>
              <p className="text-[12px] font-bold text-center" style={{ color: "#d8d3c7" }}>Teste: pessoas e valores inventados</p>
              <div className="flex flex-wrap justify-center gap-1.5 mt-2">
                {ESTADOS.map(([e, n]) => <a key={e} href={`?e=${e}`} className="text-[12px] font-bold rounded-full px-3 py-1.5" style={e === estado ? { background: "#F5B800", color: "#1a1305" } : { background: "#111", color: "#d8d3c7" }}>{n}</a>)}
              </div>
            </div>
          )}
          {tela === "competicoes" ? <Competitions /> : tela ? <CorridaRanking corrida={corrida} porVenda={25} onFim={() => location.reload()} /> : <Ranking />}
        </main>
        <nav className="fixed bottom-0 left-0 right-0 z-50">
          <div className="w-full border-t border-white/10 bg-black/95 backdrop-blur-xl" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 0.5rem)" }}>
            <div className="relative mx-auto max-w-lg grid grid-cols-5 items-start h-[62px] pt-2 px-2">
              {nav.map(([n, I]) => (
                <span key={n} className="relative z-10 flex flex-col items-center justify-center gap-1.5">
                  {n === "Vender"
                    ? <span className="w-11 h-11 -mt-3 rounded-full flex items-center justify-center bg-gradient-to-br from-primary to-[hsl(45_100%_40%)]"><I className="h-5 w-5 text-primary-foreground" strokeWidth={2.75} /></span>
                    : <I className="h-6 w-6 text-muted-foreground" strokeWidth={2} />}
                  <span className="text-[11px] leading-none font-semibold text-muted-foreground">{n}</span>
                </span>
              ))}
            </div>
          </div>
        </nav>
        <FloatingChatButton />
      </div>
      <Toaster />
    </MemoryRouter>
  </QueryClientProvider>,
);
