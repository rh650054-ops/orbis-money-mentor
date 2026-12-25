/* My clan inside the Foco, in the look of the group X1: who sold how much today, only people of the clan. The X1
   wins when there is a duel today. 3 rows on a common phone (5 on a tall one), so the buttons below never move away. */
import { useEffect, useRef, useState } from "react";
import { Crown, TrendingUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { formatCurrency } from "@/shared/lib/utils";
import { useClaAoVivo, useClaEstado, useClaGuerra } from "../api/use-cla";
import { frase, linhasDoFoco, lugares, type Lugar } from "../lib/ao-vivo";
import { useAtualizar } from "../teste/barra-teste";
import { testeLigado } from "../teste/simulador";
import { OK, OURO } from "./pecas";

/** Who gained a place since the last read, for 4 seconds. */
function useSubindo(l: Lugar[]) {
  const antes = useRef<Record<string, number>>({});
  const [subiu, setSubiu] = useState<string[]>([]);
  const chave = l.map((v) => v.user_id).join();
  useEffect(() => {
    const novos = l.filter((v) => (antes.current[v.user_id] ?? 0) > v.pos).map((v) => v.user_id);
    antes.current = Object.fromEntries(l.map((v) => [v.user_id, v.pos]));
    if (!novos.length) return;
    setSubiu(novos);
    const t = setTimeout(() => setSubiu([]), 4000);
    return () => clearTimeout(t);
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the order changes
  return subiu;
}

export function ClaFaixaFoco({ userId, vendido }: { userId: string | undefined; vendido: number }) {
  const navigate = useNavigate();
  const cla = useClaEstado(userId).data?.cla;
  const lista = useClaAoVivo(!!cla && cla.membros >= 2).data;
  useAtualizar();
  const teste = testeLigado(), guerra = useClaGuerra(!!cla).data, naGuerra = guerra?.fase === "vivo" ? guerra.clas.find((c) => c.meu)?.posicao : undefined;
  // in the test my line is the pretend total plus what is really sold while this screen is open
  const inicio = useRef(vendido), meu = lista?.find((v) => v.eu)?.total ?? 0;
  const l = lugares(lista ?? [], teste ? meu + Math.max(0, vendido - inicio.current) : vendido), subindo = useSubindo(l), f = frase(l, formatCurrency);
  if (!cla || l.length < 2) return null;
  return (
    <button type="button" onClick={() => navigate("/cla")} aria-label={`Clã ${cla.nome} ao vivo. ${f?.texto ?? ""}. Abrir o clã`}
      className="mx-auto w-[min(340px,92vw)] rounded-[18px] border px-3 pt-2 pb-2 text-left active:scale-[.98] transition-transform"
      style={{ background: "radial-gradient(120% 90% at 50% 0%, #1a1306, #0b0b0d 70%)", borderColor: "rgba(245,184,0,.35)", boxShadow: "0 0 16px rgba(245,184,0,.14)" }}>
      <span className="flex items-center justify-between gap-2 text-[10px] font-black tracking-[.14em] uppercase" style={{ color: "#a39b8d" }}>
        <span className="flex items-center gap-1.5 min-w-0"><i className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: "#F2465A" }} /><span className="truncate">{cla.nome}</span></span>
        <span className="shrink-0">{naGuerra ? `guerra: ${naGuerra}º` : `${l.length} no clã · hoje`}</span>
      </span>
      <span className="block mt-1" role="list">
        {linhasDoFoco(l).map((v) => {
          const lidera = v.pos === 1 && v.total > 0;
          return (
            <span key={v.user_id} role="listitem" className={`items-center gap-2 h-7 rounded-[10px] px-1.5 ${v.folga ? "hidden [@media(min-height:900px)]:flex" : "flex"}`}
              style={v.eu ? { background: "rgba(245,184,0,.1)", boxShadow: "inset 0 0 0 1px rgba(245,184,0,.45)" } : undefined}>
              <b className="w-4 text-center text-[12px] font-black tabular-nums" style={{ color: lidera ? OURO : "#a39b8d" }}>{v.pos}</b>
              <span className="relative"><X1Avatar url={v.avatar} nome={v.nome} size={22} cor={lidera || v.eu ? OURO : "#3a3833"} />{lidera && <Crown className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3" style={{ color: OURO }} fill={OURO} strokeWidth={1} />}</span>
              <b className="flex-1 min-w-0 truncate text-[12.5px] font-black" style={{ color: v.eu ? "#fff" : "#e9e4d8" }}>{v.eu ? "Você" : v.nome.split(" ")[0]}</b>
              {subindo.includes(v.user_id) && <TrendingUp className="w-3.5 h-3.5 shrink-0" style={{ color: OK }} aria-label="subiu" />}
              <b className="shrink-0 text-[12.5px] font-black tabular-nums" style={{ color: lidera ? OURO : "#e9e4d8" }}>{formatCurrency(v.total)}</b>
            </span>
          );
        })}
      </span>
      {f && <span className="block mt-1 text-center text-[11.5px] font-bold" style={{ color: f.bom ? OK : "#ff9aa6" }}>{f.texto}</span>}
      {teste && <span className="block text-center text-[11px]" style={{ color: "#a9a294" }}>Clã de teste. A venda daqui é de verdade.</span>}
    </button>
  );
}
