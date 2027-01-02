import "./mock";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BarChart3, DollarSign, Home, UserCircle, Zap } from "lucide-react";
import "@/index.css";
import Antes from "./antes";
import Depois from "@/pages/SpotFinder";
import BackButton from "@/shared/components/back-button";
import { Toaster } from "@/shared/ui/toaster";

const novo = new URLSearchParams(location.search).get("v") !== "antes";
// same shell as src/app/layout.tsx (mobile)
const nav = [["Dashboard", Home], ["Foco", Zap], ["Vender", DollarSign], ["Relatório", BarChart3], ["Perfil", UserCircle]] as const;
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={["/spot-finder"]}>
      <div className="min-h-[100dvh] bg-background flex flex-col">
        {window.top === window && <p className="text-center text-[12px] font-bold py-1.5" style={{ background: "#26262a", color: "#d8d3c7" }}>Teste: sinais e valores inventados</p>}
        <main className="container mx-auto px-4 pt-2 pb-24">
          <div className="mb-2"><BackButton /></div>
          {novo ? <Depois /> : <Antes />}
        </main>
        <nav className="fixed bottom-0 left-0 right-0 z-50">
          <div className="w-full border-t border-white/10 bg-black/95 backdrop-blur-xl" style={{ paddingBottom: "0.5rem" }}>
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
      </div>
      <Toaster />
    </MemoryRouter>
  </QueryClientProvider>,
);
