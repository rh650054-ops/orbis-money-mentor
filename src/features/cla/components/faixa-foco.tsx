/* My clan inside the Foco: the same live board as the group X1, only with people of the clan (Rick, 25/12: "competir
   contra o seu clã"). The X1 wins when there is a duel today. The Saturday war has its own page. */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PlacarAoVivo } from "@/components/defcon/placar-ao-vivo";
import { formatCurrency } from "@/shared/lib/utils";
import { useClaAoVivo, useClaEstado } from "../api/use-cla";
import { frase, lugares, type Lugar } from "../lib/ao-vivo";
import { useAtualizar } from "../teste/barra-teste";
import { testeLigado } from "../teste/simulador";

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
  useAtualizar();
  const cla = useClaEstado(userId).data?.cla;
  const lista = useClaAoVivo(!!cla && cla.membros >= 2).data;
  // in the test my line is the pretend total plus what is really sold while this screen is open
  const teste = testeLigado(), inicio = useRef(vendido), meu = lista?.find((v) => v.eu)?.total ?? 0;
  const l = lugares(lista ?? [], teste ? meu + Math.max(0, vendido - inicio.current) : vendido);
  const subindo = useSubindo(l), f = frase(l, formatCurrency);
  if (!cla || l.length < 2) return null;
  return (
    <div>
      <PlacarAoVivo titulo={cla.nome.toUpperCase()} grupo={l.map((v) => ({ ...v, id: v.user_id, subindo: subindo.includes(v.user_id) }))}
        status={f?.texto} statusBom={f?.bom} aoTocar={() => navigate("/cla")} rotuloToque={`Abrir o clã ${cla.nome}`} />
      {teste && <p className="cla-so-teste mt-1 text-center text-[11px]" style={{ color: "#a9a294" }}>Clã de teste. A venda daqui é de verdade.</p>}
    </div>
  );
}

/** True when the board above is on screen: the Foco then shrinks the clock to keep everything in view. */
export function useClaNoFoco(userId: string | undefined) {
  return (useClaEstado(userId).data?.cla?.membros ?? 0) >= 2;
}
