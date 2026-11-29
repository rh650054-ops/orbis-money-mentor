/* The statement's movements, by day, in the Raio-X look (Rick, 29/11 18:02): day header with the
   day's net, one row per movement (who, time, Raio-X category, value). */
import { Cartao, COR } from "@/components/financas/planejar/ui";
import { nomeDoMovimento, porDia, rotuloDia, type Movimento } from "../lib/extrato";
import { dinheiro } from "../lib/ocultar";

const sinal = (v: number, oculto: boolean) => (oculto ? dinheiro(v, true) : `${v >= 0 ? "+ " : "− "}${dinheiro(Math.abs(v), false)}`);

interface Props { lista: Movimento[]; rotulos: Record<string, string>; oculto: boolean; carregando: boolean; erro: boolean; vazio: string }

export function ExtratoMovimentos({ lista, rotulos, oculto, carregando, erro, vazio }: Props) {
  if (carregando) {
    return <Cartao className="py-2">{[0, 1, 2, 3].map((i) => <div key={i} aria-busy="true" className="h-11 my-2 rounded-lg animate-pulse" style={{ background: "#17161a" }} />)}</Cartao>;
  }
  if (erro) return <Cartao><p className="text-[14px]" style={{ color: COR.sub }}>Não deu para abrir o extrato agora. Tente de novo em instantes.</p></Cartao>;
  if (lista.length === 0) return <Cartao><p className="text-[14px]" style={{ color: COR.sub }}>{vazio}</p></Cartao>;
  return (
    <div className="space-y-4" aria-label="Movimentações">
      {porDia(lista.slice(0, 400)).map((g) => (
        <section key={g.dia} aria-label={rotuloDia(g.dia)}>
          <div className="flex items-baseline justify-between px-1 mb-1.5">
            <p className="text-[12px] font-black uppercase tracking-[.1em]" style={{ color: COR.mute }}>{rotuloDia(g.dia)}</p>
            <p className="text-[12.5px] font-bold tabular-nums" style={{ color: COR.mute }}>{sinal(g.liquido, oculto)}</p>
          </div>
          <Cartao className="py-1">
            {g.itens.map((m, i) => {
              const cat = m.movimento === "entre_contas" ? "Entre suas contas" : m.categoria ? rotulos[m.categoria] ?? null : null;
              return (
                <div key={m.id} className="flex items-center gap-3 py-3" style={{ borderTop: i === 0 ? "none" : "1px solid rgba(255,255,255,.06)" }}>
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold truncate" style={{ color: COR.texto }}>{nomeDoMovimento(m)}</p>
                    <p className="text-[12.5px] truncate mt-0.5" style={{ color: COR.mute }}>{[m.hora, cat].filter(Boolean).join(" · ") || " "}</p>
                  </div>
                  <p className="text-[16px] font-bold tabular-nums shrink-0" style={{ color: m.tipo === "entrada" ? COR.verde : COR.texto }}>
                    {sinal(m.tipo === "entrada" ? m.valor : -m.valor, oculto)}
                  </p>
                </div>
              );
            })}
          </Cartao>
        </section>
      ))}
    </div>
  );
}
