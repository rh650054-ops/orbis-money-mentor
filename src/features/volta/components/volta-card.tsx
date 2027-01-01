/* First card of Início for whoever stopped selling: 3rd working day on. In 55 of 100 pauses the person
   opens the app in the first days, so most are met here, with or without the notice. */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarCheck, Hand, Package } from "lucide-react";
import { guardarTextos, reais } from "@/features/comeco";
import { useVolta } from "../api/use-volta";
import { momento, semanaDe, textosDaVolta } from "../lib/textos";

const ICONE = { combinado: CalendarCheck, hoje: CalendarCheck, parou: Hand, esperando: Package } as const;

export function VoltaCard({ userId, diaria, vendidoHoje }: { userId: string; diaria: number; vendidoHoje: number }) {
  const navigate = useNavigate();
  const { data: v } = useVolta(userId);
  // the words on this phone follow the last sale and the marked day
  useEffect(() => { if (v?.tem_aviso) void guardarTextos({ lista: textosDaVolta(v) }); }, [v]);

  const m = momento(v);
  if (!v || m === "nada" || vendidoHoje > 0) return null;
  const Icone = ICONE[m];
  const titulo = m === "combinado" ? `Combinado: ${semanaDe(v.volta?.dia ?? v.hoje)} às ${v.volta?.hora}h.` : m === "hoje" ? "Hoje é o dia que você marcou." : m === "parou" ? "Tudo certo por aí?" : "Olha o que está te esperando.";
  const texto = m === "combinado" ? "Até lá, sem cobrança." : m === "hoje" ? `Você volta às ${v.volta?.hora}h. Meta de ${reais(diaria)}.` : v.parado <= 7 ? `${v.parado}º dia sem vender. Folga não conta.` : "Faz um tempo que você não vende.";
  return (
    <div className="orbis-card-in rounded-[18px] border p-4" style={{ background: "linear-gradient(160deg,#1C1608 0%,#111 60%)", borderColor: "rgba(245,184,0,.45)" }}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex-none w-11 h-11 rounded-[13px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.14)", border: "1px solid rgba(245,184,0,.4)", color: "#F5B800" }}><Icone size={21} strokeWidth={2.4} /></span>
        <div>
          <p className="font-display text-[16px] font-extrabold leading-tight">{titulo}</p>
          <p className="text-[13.5px] mt-1" style={{ color: "#B9B3A6" }}>{texto}</p>
        </div>
      </div>
      {m === "hoje"
        ? <button type="button" onClick={() => navigate("/defcon")} className="orbis-cta w-full mt-4" style={{ height: 50 }}>COMEÇAR AGORA</button>
        : <button type="button" onClick={() => navigate("/volta")} className={m === "combinado" ? "w-full min-h-[44px] mt-2 text-[14px] font-semibold text-[#A39D90]" : "orbis-cta w-full mt-4"} style={m === "combinado" ? undefined : { height: 50 }}>
            {m === "combinado" ? "mudar o dia" : m === "parou" ? "DIZER QUANDO VOLTO" : "VER"}
          </button>}
    </div>
  );
}
