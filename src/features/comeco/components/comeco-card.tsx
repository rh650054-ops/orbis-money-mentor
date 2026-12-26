/* First card of Início until the marked day: the deal is waiting there, with or without the notice. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AlarmClock } from "lucide-react";
import { avisar } from "@/shared/lib/avisar";
import { salvarHoraInicio } from "@/shared/onboarding/plano";
import { useComeco, useGuardarAviso, useMarcarDia } from "../api/use-comeco";
import { temSuporte } from "../lib/aviso";
import { guardarTextos, inscreverNoAviso, textosDoAviso } from "../lib/aviso-do-app";
import { diaDeVenda, diasAte, reais } from "../lib/dias";
import { Fantasma } from "./casca";
import { DiaEHora } from "./dia-e-hora";

export function ComecoCard({ userId, diaria, vendidoHoje }: { userId: string; diaria: number; vendidoHoje: number }) {
  const navigate = useNavigate();
  const { data: estado } = useComeco(userId);
  const marcar = useMarcarDia(userId);
  const guardar = useGuardarAviso(userId);
  const [mudando, setMudando] = useState(false);
  const c = estado?.combinado;
  const comAviso = !!c?.tem_aviso;

  // the words on this phone follow the deal (new day, new hour, new goal)
  useEffect(() => { if (c && comAviso && diaria > 0) void guardarTextos(textosDoAviso(c.dia, c.hora, diaria)); }, [c, comAviso, diaria]);

  if (!estado?.hoje || !c || c.dia < estado.hoje || vendidoHoje > 0) return null;
  const ehHoje = c.dia === estado.hoje;
  const d = diaDeVenda(estado.hoje, c.dia);
  const dias = diasAte(estado.hoje, estado.fim ?? c.dia);
  const podePedir = !ehHoje && !c.tem_aviso && !!estado.chave && temSuporte() && Notification.permission !== "denied";
  const pedir = async () => {
    try {
      const r = await inscreverNoAviso(estado.chave);
      if (!r.endpoint) return;
      await guardarTextos(textosDoAviso(c.dia, c.hora, diaria));
      await guardar.mutateAsync(r.endpoint);
    } catch (e) { avisar.usuario("Não consegui ligar o aviso. Tenta de novo.", e, "começo: ligar o aviso"); }
  };

  if (mudando) {
    // full screen, out of the animated notice row that would trap a fixed element
    return createPortal(<DiaEHora dias={dias} cadastro={estado.cadastro ?? estado.hoje} fimMarcado={estado.fim ?? undefined} diaria={diaria}
      data={dias.some((x) => x.data === c.dia) ? c.dia : null} hora={c.hora} salvando={marcar.isPending}
      onAgora={() => navigate("/defcon?primeiro=1")} onDepois={() => setMudando(false)} textoDepois="deixar como está"
      onMarcar={(dia, hora) => marcar.mutate({ dia, hora }, {
        onSuccess: () => { void salvarHoraInicio(userId, hora); setMudando(false); },
        onError: (e) => avisar.usuario("Não consegui mudar o dia. Tenta de novo.", e, "começo: mudar o dia"),
      })} />, document.body);
  }
  return (
    <div className="orbis-card-in rounded-[18px] border p-4" style={{ background: "linear-gradient(160deg,#1C1608 0%,#111 60%)", borderColor: "rgba(245,184,0,.45)" }}>
      <div className="flex items-center gap-3">
        <span className="flex-none w-11 h-11 rounded-[13px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.14)", border: "1px solid rgba(245,184,0,.4)", color: "#F5B800" }}>
          <AlarmClock size={21} strokeWidth={2.4} />
        </span>
        <div>
          <p className="font-display text-[16px] font-extrabold leading-tight">{ehHoje ? "Hoje é o dia que você marcou." : `Combinado: ${d.quando === "amanhã" ? "amanhã" : d.semana} às ${c.hora}h.`}</p>
          <p className="text-[13.5px] mt-1" style={{ color: "#B9B3A6" }}>{ehHoje ? `Você começa às ${c.hora}h. ` : ""}Meta de {reais(diaria)}.</p>
        </div>
      </div>
      {ehHoje ? <button type="button" onClick={() => navigate("/defcon?primeiro=1")} className="orbis-cta w-full mt-4" style={{ height: 50 }}>COMEÇAR AGORA</button>
        : podePedir ? <button type="button" onClick={() => void pedir()} className="orbis-cta w-full mt-4" style={{ height: 50 }}>ME CHAMA NA HORA</button>
        : <button type="button" onClick={() => navigate("/defcon?treino=1&primeiro=1")} className="orbis-cta w-full mt-4" style={{ height: 50 }}>CONHECER O FOCO</button>}
      {dias.length > 0 && <Fantasma onClick={() => setMudando(true)}>mudar o dia</Fantasma>}
    </div>
  );
}
