/* ============================================================
   BANNER DE RANKING — aparece em QUALQUER tela (fica na raiz do router,
   junto do PaywallGate), inclusive dentro do DEFCON.
     • vermelho: "Gabriel, Ana e +1 te passaram · você caiu de #2 pra #5"
     • dourado:  "Você passou Ana · de #14 pra #13"
   UM card por direção, nunca uma pilha (Rick, 02/10): vários eventos viram
   um resumo só. Toque em "Ver ranking" leva pro /ranking e marca todos como vistos.
   ============================================================ */
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, Swords, TrendingDown, TrendingUp, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useRankingAlertas, textoGrupo } from "@/hooks/useRankingAlertas";
import { useEffect, useRef } from "react";
import { avisar } from "@/shared/lib/avisar";
import { pulsoFala } from "@/shared/lib/pulso";
import { TEM_X1 } from "@/app/so-web";
import { ALVO_IOS } from "@/shared/lib/alvo";

export default function RankingAlertas() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { grupos, dispensarGrupo } = useRankingAlertas(user?.id);

  // Anota no pulso quando um card APARECE de verdade (uma vez por grupo).
  // A ultrapassagem é, na sua leitura, o maior motor de motivação do DEFCON —
  // então é a fala que mais interessa medir: prendeu ou espantou?
  const jaAnotados = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const g of grupos) {
      if (jaAnotados.current.has(g.id)) continue;
      jaAnotados.current.add(g.id);
      try {
        pulsoFala(g.tipo === "foi_ultrapassado" ? "ranking_te_passaram" : "ranking_voce_subiu");
      } catch (e) { avisar.silencioso("RankingAlertas: pulso", e); }
    }
  }, [grupos]);

  // O Caixa da Vant (painel dos sócios) não é tela de vendedor: sem banner de ranking lá.
  if (!user || grupos.length === 0 || (!ALVO_IOS && location.pathname.startsWith("/caixa"))) return null;

  return (
    <div className="fixed left-0 right-0 z-[70] px-3 pointer-events-none" style={{ top: "calc(env(safe-area-inset-top) + 8px)" }}>
      <div className="max-w-md mx-auto space-y-2">
        {grupos.map((a) => {
          const caiu = a.tipo === "foi_ultrapassado";
          const { titulo, corpo } = textoGrupo(a);
          const cor = caiu ? "#F2465A" : "#F5B800";
          return (
            <div key={a.id} className="orbis-card-in pointer-events-auto rounded-[18px] border px-3.5 py-3 flex items-center gap-3 shadow-2xl"
              style={{ borderColor: `${cor}66`, background: caiu ? "linear-gradient(135deg,#2a0b10 0%,#120608 100%)" : "linear-gradient(135deg,#2a1f05 0%,#120e03 100%)", boxShadow: `0 18px 40px -18px ${cor}99` }}>
              <span className="relative w-11 h-11 rounded-full shrink-0 flex items-center justify-center overflow-hidden" style={{ background: `${cor}22`, border: `1.5px solid ${cor}88` }}>
                {a.outro_avatar ? <img src={a.outro_avatar} alt="" className="w-full h-full object-cover" /> : (caiu ? <TrendingDown className="w-5 h-5" style={{ color: cor }} strokeWidth={2.4} /> : <TrendingUp className="w-5 h-5" style={{ color: cor }} strokeWidth={2.4} />)}
              </span>
              <button type="button" onClick={() => { void dispensarGrupo(a); navigate("/ranking"); }} className="flex-1 min-w-0 text-left">
                <span className="block text-[10px] font-extrabold tracking-[.16em] uppercase" style={{ color: cor }}>{caiu ? "Ranking · te passaram" : "Ranking · você subiu"}</span>
                <b className="block text-[14.5px] font-extrabold leading-tight mt-0.5 text-white truncate">{titulo}</b>
                <small className="block text-[12px] mt-0.5 leading-snug" style={{ color: "rgba(255,255,255,.72)" }}>{corpo}</small>
              </button>
              {TEM_X1 && caiu && a.outro_user_id ? (
                // Te passaram → "Chama pro X1" (Rick, 08/09): a arena abre já com ele selecionado.
                <button type="button" onClick={() => { void dispensarGrupo(a); navigate(`/x1/escolher?alvo=${a.outro_user_id}`); }} aria-label="Chamar pro X1" className="shrink-0 h-9 px-2.5 rounded-[11px] inline-flex items-center gap-1 text-[11px] font-extrabold" style={{ background: cor, color: "#fff" }}>
                  <Swords className="w-3.5 h-3.5" strokeWidth={2.8} /> X1
                </button>
              ) : (
                <button type="button" onClick={() => { void dispensarGrupo(a); navigate("/ranking"); }} aria-label="Ver ranking" className="shrink-0 h-9 px-2.5 rounded-[11px] inline-flex items-center gap-0.5 text-[11.5px] font-extrabold" style={{ background: cor, color: caiu ? "#fff" : "#1A1200" }}>
                  Ver <ChevronRight className="w-3.5 h-3.5" strokeWidth={3} />
                </button>
              )}
              <button type="button" onClick={() => void dispensarGrupo(a)} aria-label="Fechar" className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center" style={{ color: "rgba(255,255,255,.55)" }}><X className="w-4 h-4" /></button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
