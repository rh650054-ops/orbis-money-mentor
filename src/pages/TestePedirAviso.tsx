/* TEMPORARY: the question at the end of the day with an invented person, only on preview links. Never merged. */
import { useState } from "react";
import { DefconEndScreen } from "@/components/defcon/DefconEndScreen";
import { PerguntaDoAviso } from "@/features/volta/components/aviso-no-fim";

type Tela = "menu" | "relatorio" | "pergunta" | "sim" | "nao";
export default function TestePedirAviso() {
  const q = new URLSearchParams(window.location.search);
  const [tela, setTela] = useState<Tela>((q.get("tela") as Tela | null) ?? "menu");
  if (!window.location.hostname.endsWith(".vercel.app")) return null;
  const esconde = <style>{'[aria-label^="Notifications"]{display:none!important}'}</style>;
  if (tela === "relatorio") return <>{esconde}<DefconEndScreen phase="finished" totalBlocks={4} totalSold={240} dailyGoal={200} workedMinutes={240} totalApproaches={60} totalSalesCount={24}
    onSaveBreakdown={() => Promise.resolve()} onExit={() => setTela("pergunta")} /></>;
  if (tela === "pergunta") return <>{esconde}<PerguntaDoAviso pedir={() => Promise.resolve("liberado" as const)} onResposta={(r) => setTela(r === "liberado" ? "sim" : "nao")} /></>;
  const caixa = "block w-full text-left rounded-[16px] px-4 py-4 text-[17px] font-bold";
  return (
    <div className="min-h-screen bg-black text-[#F4F1EA] px-6 py-14 space-y-3">{esconde}
      <p className="text-[24px] font-black">{tela === "sim" ? "Aviso ligado" : tela === "nao" ? "Sem aviso" : "Fim do dia"}</p>
      <p className="text-[14px] pb-3" style={{ color: "#B9B3A6" }}>{tela === "sim" ? "No app, o celular pede a permissão e a pessoa segue pra tela de sempre. A VANT não pergunta de novo." : tela === "nao" ? "A pessoa segue pra tela de sempre. A VANT não pergunta de novo, e dá pra ligar em Configurações." : "Teste com um dia inventado. Nada é salvo e ninguém recebe aviso."}</p>
      <button type="button" className={caixa} style={{ background: "#141414", border: "1px solid rgba(245,184,0,.35)" }} onClick={() => setTela("relatorio")}>{tela === "menu" ? "Ver o relatório e finalizar o dia" : "Ver de novo"}</button>
      {tela === "menu" && <button type="button" className={caixa} style={{ background: "#141414", border: "1px solid rgba(245,184,0,.35)" }} onClick={() => setTela("pergunta")}>Ir direto pra pergunta</button>}
    </div>
  );
}
