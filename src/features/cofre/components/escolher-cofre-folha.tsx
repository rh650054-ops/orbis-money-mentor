/* "Qual é o seu cofre?": one option per account, each with the honest note about it, and what changes before the yes. */
import { useEffect, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { BotaoPrimario, COR, Folha, haptic } from "@/components/financas/planejar/ui";
import type { OpcaoCofre } from "../types";
import { nomeDoCofre } from "../lib/opcoes";
import { reais } from "./faixa-cofre";

const chave = (o: { tipo: string; conexao: string | null }) => `${o.tipo}:${o.conexao}`;
const pode = (o: OpcaoCofre) => !o.desconectado && o.saldo !== null;
function nota(o: OpcaoCofre): { texto: string; alerta: boolean } {
  if (o.desconectado) return { texto: "Banco desconectado. Autorize de novo pra usar.", alerta: true };
  if (o.saldo === null) return { texto: "O banco ainda não mandou o saldo.", alerta: true };
  if (o.tipo === "caixinha") return { texto: "Só guardado. O saldo chega 1 vez por dia.", alerta: false };
  if (o.recebeVenda) return { texto: "Cai venda aqui. Um gasto do guardado pode passar escondido.", alerta: true };
  return { texto: "Não cai venda aqui. Boa pra cofre.", alerta: false };
}

function Opcao({ o, ativa, onClick }: { o: OpcaoCofre; ativa: boolean; onClick: () => void }) {
  const n = nota(o);
  const Icone = n.alerta ? TriangleAlert : Check;
  const selo = o.tipo === "caixinha" ? { texto: o.banco, cor: "#8cc4ff" } : o.papel === "trabalho" ? { texto: "Trabalho", cor: COR.ouro } : o.papel === "pessoal" ? { texto: "Pessoal", cor: COR.sub } : null;
  return (
    <button type="button" role="radio" aria-checked={ativa} disabled={!pode(o)} onClick={() => { haptic(); onClick(); }}
      className="w-full text-left flex items-center gap-3 rounded-[16px] border px-3.5 py-3 transition-transform duration-100 active:scale-[0.99] disabled:opacity-55"
      style={ativa ? { background: "#221d10", borderColor: COR.ouro } : { background: COR.surface2, borderColor: COR.borda }}>
      <span aria-hidden className="w-6 h-6 rounded-full shrink-0 border-2 flex items-center justify-center" style={{ borderColor: ativa ? COR.ouro : "#57534c" }}>
        {ativa && <i className="w-3 h-3 rounded-full" style={{ background: COR.ouro }} />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate text-[16px] font-bold" style={{ color: COR.texto }}>{o.tipo === "caixinha" ? "Caixinha" : o.banco}
            {selo && <b className="ml-2 text-[12px] font-black" style={{ color: selo.cor }}>{selo.texto}</b>}</span>
          <b className="shrink-0 text-[16px] font-black tabular-nums" style={{ color: COR.texto }}>{o.saldo === null ? "—" : reais(o.saldo)}</b>
        </span>
        <span className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug" style={{ color: n.alerta ? "#F0A83A" : COR.verde }}>
          <Icone className="w-3.5 h-3.5 shrink-0 mt-[2px]" strokeWidth={2.6} aria-hidden /><span>{n.texto}</span>
        </span>
      </span>
    </button>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  opcoes: OpcaoCofre[];
  atual: { tipo: string; conexao: string | null } | null;
  /** everything marked today, to say beforehand what the choice changes */
  marcado: number;
  salvando: boolean;
  onEscolher: (tipo: "conta" | "caixinha" | "nenhum", conexao: string | null) => void;
}

export function EscolherCofreFolha({ open, onOpenChange, opcoes, atual, marcado, salvando, onEscolher }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const atualK = atual && atual.tipo !== "nenhum" ? chave(atual) : null;
  const primeira = opcoes.find(pode);
  const padrao = atualK && opcoes.some((o) => chave(o) === atualK) ? atualK : primeira ? chave(primeira) : null;
  useEffect(() => { if (open) setSel(null); }, [open]);
  const marcada = opcoes.find((o) => chave(o) === (sel ?? padrao)) ?? null;
  const falta = marcada && marcada.saldo !== null ? marcado - Math.max(0, marcada.saldo) : 0;
  return (
    <Folha open={open} onOpenChange={onOpenChange} titulo="Qual é o seu cofre?" subtitulo="Onde fica o que você separa pras contas e objetivos." alta>
      {opcoes.length === 0
        ? <p className="text-[14px]" style={{ color: COR.sub }}>Nenhuma conta do banco chegou ainda. Tente daqui a pouco.</p>
        : <div role="radiogroup" aria-label="Contas" className="flex flex-col gap-2.5">{opcoes.map((o) => <Opcao key={chave(o)} o={o} ativa={o === marcada} onClick={() => setSel(chave(o))} />)}</div>}
      {falta > 0.5 && marcada && (
        <p className="rounded-[12px] px-3.5 py-3 text-[13.5px] leading-snug" style={{ background: "rgba(245,184,0,.1)", color: COR.texto }}>
          Você marcou <b>{reais(marcado)}</b> e aqui tem <b>{reais(Math.max(0, marcada.saldo ?? 0))}</b>. O guardado passa a valer {reais(Math.max(0, marcada.saldo ?? 0))}.
        </p>
      )}
      {marcada && (
        <BotaoPrimario disabled={!pode(marcada)} estado={salvando ? "carregando" : "normal"} onClick={() => onEscolher(marcada.tipo, marcada.conexao)}>
          Usar {nomeDoCofre(marcada.tipo, marcada.banco)}
        </BotaoPrimario>
      )}
      <button type="button" disabled={salvando} onClick={() => onEscolher("nenhum", null)} className="min-h-11 rounded-[12px] text-[14px] font-bold active:bg-white/[.05]" style={{ color: COR.sub }}>
        {atualK ? "Parar de usar o cofre" : "Não tenho conta separada"}
      </button>
    </Folha>
  );
}
