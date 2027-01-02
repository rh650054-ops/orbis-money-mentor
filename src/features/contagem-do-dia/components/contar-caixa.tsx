/* "O que voltou na caixa?" — the count itself (end of the day, or the morning after). */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { chaveDe, levouDe } from "../lib/conta";
import { useContar } from "../hooks/use-contar";
import type { ContagemDoDia, ItemContado } from "../types";
import { AvisoDiferenca } from "./aviso-diferenca";
import { LinhaSabor } from "./linha-sabor";

export function ContarCaixa({ userId, c, onSalvo, onDepois }: { userId: string; c: ContagemDoDia; onSalvo: (itens: ItemContado[]) => void; onDepois?: () => void }) {
  const q = useContar(userId, c, onSalvo);
  const [pegouMais, setPegouMais] = useState(false);
  const { resumo } = q;
  const esperado = resumo.levou - c.lancadas;
  return (
    <div>
      <p className="text-[19px] font-extrabold leading-tight">O que voltou na caixa?</p>
      <p className="text-[13px] mt-1" style={{ color: "#c9c3b6" }}>Conte cada sabor. A VANT dá a baixa.</p>
      <ul className="mt-3">
        {c.itens.map((i) => {
          const k = chaveDe(i);
          return <LinhaSabor key={k} nome={i.nome} levou={levouDe(i, q.r)} voltou={q.r[k]?.voltou ?? null} pegouMais={pegouMais}
            onVoltou={(n) => q.mudar(k, { voltou: n })} onLevou={(n) => q.mudar(k, { levou: Math.max(n, q.r[k]?.voltou ?? 0) })} />;
        })}
      </ul>
      <div className="mt-1">
        {resumo.diferenca != null
          ? <AvisoDiferenca diferenca={resumo.diferenca} saiu={resumo.saiu} motivo={q.motivo} onMotivo={q.setMotivo} pegouMais={pegouMais} onPegouMais={() => setPegouMais(true)} />
          : esperado >= 0 && <p className="text-[12.5px] py-2" style={{ color: "#a19b90" }}>Vendeu {c.lancadas}. Pela conta, devem ter voltado <b style={{ color: "#F4F1EA" }}>{esperado}</b> no total.</p>}
      </div>
      <button type="button" disabled={!q.itens || q.salvando} onClick={() => void q.gravar()}
        className="w-full h-[52px] mt-3 rounded-[16px] text-[15.5px] font-extrabold flex items-center justify-center disabled:opacity-40 active:scale-[.98]" style={{ background: "#F5B800", color: "#1A1200" }}>
        {q.salvando ? <Loader2 className="w-5 h-5 animate-spin" /> : "Dar baixa no estoque"}
      </button>
      {q.falhou && <p role="alert" className="text-[12.5px] mt-2 text-center" style={{ color: "#FF8A7E" }}>Não consegui salvar. O que você contou está guardado aqui: tente de novo com internet.</p>}
      {onDepois && <button type="button" onClick={onDepois} className="w-full h-11 mt-1 text-[13px] font-semibold" style={{ color: "#a19b90" }}>Contar depois</button>}
    </div>
  );
}
