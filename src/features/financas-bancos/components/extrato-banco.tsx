/* Statement of one bank (Rick, 28/11 and 29/11 18:02), in the Raio-X look: the bank and its
   balance, a period filter, entries / exits / result of the period, the movements by day and the
   way to manage the connection. Movements are the ones already imported (no new read of the bank). */
import { useState } from "react";
import { Settings2 } from "lucide-react";
import { Folha } from "@/shared/components/vant-ui";
import { Pilula } from "@/shared/components/vant-status";
import { Cartao, Chip, COR, haptic } from "@/components/financas/planejar/ui";
import { statusDoBanco } from "@/features/vender";
import { hora } from "@/features/financas-resumo";
import { useExtratoQuery, useRotulosCategorias } from "../api/use-extrato-query";
import { doBanco, noPeriodo, periodos, porTipo, totais, type TipoFiltro } from "../lib/extrato";
import { dinheiro } from "../lib/ocultar";
import { diaCurto, type ContaNoSaldo } from "../lib/saldo";
import { Logo } from "./grupo-contas";
import { ExtratoMovimentos } from "./extrato-movimentos";

const PAPEL = { trabalho: { t: "Trabalho", c: COR.ouro }, pessoal: { t: "Pessoal", c: "#7FB2FF" }, sem: { t: "Sem classificação", c: COR.sub } } as const;
const TIPOS: { id: TipoFiltro; t: string }[] = [{ id: "tudo", t: "Tudo" }, { id: "entrada", t: "Entradas" }, { id: "saida", t: "Saídas" }];
const ROT = "text-[11px] font-black tracking-[.14em] uppercase";

function Numero({ rotulo, valor, cor }: { rotulo: string; valor: string; cor: string }) {
  return (
    <div className="min-w-0">
      <p className={ROT} style={{ color: COR.mute }}>{rotulo}</p>
      <p className="text-[17px] font-extrabold tabular-nums leading-tight whitespace-nowrap mt-0.5" style={{ color: cor }}>{valor}</p>
    </div>
  );
}

interface Props { conta: ContaNoSaldo | null; userId: string | undefined; oculto: boolean; onFechar: () => void; onGerenciar: () => void }

export function ExtratoBanco({ conta, userId, oculto, onFechar, onGerenciar }: Props) {
  const opcoes = periodos();
  const [pid, setPid] = useState(opcoes[1]!.id);  // opens on "Este mês"
  const [tipo, setTipo] = useState<TipoFiltro>("tudo");
  const periodo = opcoes.find((p) => p.id === pid) ?? opcoes[1]!;
  const q = useExtratoQuery(userId, periodo.meses, !!conta);
  const rotulos = useRotulosCategorias(!!conta).data ?? {};
  if (!conta) return null;
  const st = conta.conexao ? statusDoBanco(conta.conexao.status, conta.conexao.last_synced_at) : null;
  const doPeriodo = noPeriodo(doBanco(q.data ?? [], conta.banco), periodo);
  const t = totais(doPeriodo);
  const resultado = Math.round((t.entradas - t.saidas) * 100) / 100;
  const lida = conta.conexao?.last_synced_at ?? null;
  const papel = PAPEL[conta.papel];
  const carregando = q.isLoading;

  return (
    <Folha aberta={!!conta} onFechar={onFechar} titulo={conta.banco} sub="Extrato da conta">
      <Cartao>
        <div className="flex items-center gap-3">
          <Logo l={conta} />
          <div className="flex-1 min-w-0">
            <p className="text-[16px] font-black truncate" style={{ color: COR.texto }}>{conta.banco}</p>
            <p className="flex flex-wrap items-center gap-1.5 mt-1">
              <span className="text-[11px] font-black rounded-full px-2 py-[3px]" style={{ color: papel.c, border: `1px solid ${papel.c}55` }}>{papel.t}</span>
              {st && <Pilula tom={st.tom}>{st.rotulo}</Pilula>}
            </p>
          </div>
        </div>
        <p className={`${ROT} mt-4`} style={{ color: COR.mute }}>{conta.estado === "sem_confirmacao" ? "Último saldo conhecido" : "Saldo"}</p>
        <p className="mt-1.5 text-[30px] font-black tabular-nums leading-none tracking-tight whitespace-nowrap"
          style={{ color: conta.estado !== "recente" ? COR.mute : (conta.saldo ?? 0) < 0 && !oculto ? COR.coral : COR.texto }}>
          {dinheiro(conta.saldo, oculto)}
        </p>
        <p className="text-[12.5px] mt-1.5" style={{ color: conta.estado === "recente" ? COR.mute : "#F2B43A" }}>
          {!lida ? "Ainda sem leitura" : conta.estado === "recente" ? `Atualizado às ${hora(lida)}` : `Sem confirmação recente · desde ${diaCurto(lida)}`}
        </p>
      </Cartao>

      <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-0.5" role="group" aria-label="Período">
        {opcoes.map((p) => <Chip key={p.id} ativo={p.id === periodo.id} onClick={() => setPid(p.id)}>{p.rotulo}</Chip>)}
      </div>

      <Cartao>
        <div className="grid grid-cols-3 gap-3">
          <Numero rotulo="Entradas" valor={carregando ? "…" : dinheiro(Math.round(t.entradas), oculto)} cor={COR.verde} />
          <Numero rotulo="Saídas" valor={carregando ? "…" : dinheiro(Math.round(t.saidas), oculto)} cor={COR.coral} />
          <Numero rotulo="Resultado" valor={carregando ? "…" : oculto ? dinheiro(resultado, true) : `${resultado < 0 ? "− " : ""}${dinheiro(Math.round(Math.abs(resultado)), false)}`}
            cor={COR.texto} />
        </div>
        {!carregando && <p className="text-[12.5px] mt-3 pt-3 border-t" style={{ color: COR.mute, borderColor: "rgba(255,255,255,.06)" }}>
          {t.qtd === 1 ? "1 movimentação" : `${t.qtd} movimentações`} · {periodo.id === "7d" ? "últimos 7 dias" : periodo.rotulo.toLowerCase()}
        </p>}
      </Cartao>

      <div className="flex gap-2" role="group" aria-label="Tipo">
        {TIPOS.map((x) => <Chip key={x.id} ativo={tipo === x.id} onClick={() => setTipo(x.id)}>{x.t}</Chip>)}
      </div>

      <ExtratoMovimentos lista={porTipo(doPeriodo, tipo)} rotulos={rotulos} oculto={oculto} carregando={carregando} erro={q.isError}
        vazio={`Nenhuma movimentação ${tipo === "entrada" ? "de entrada " : tipo === "saida" ? "de saída " : ""}${periodo.id === "7d" ? "nos últimos 7 dias" : `em ${periodo.rotulo.toLowerCase()}`}.`} />

      <button type="button" onClick={() => { haptic(); onGerenciar(); }}
        className="w-full min-h-12 rounded-[14px] text-[14px] font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
        style={{ border: "1px solid rgba(245,184,0,.45)", color: COR.ouro }}>
        <Settings2 className="w-4 h-4" aria-hidden /> Gerenciar conexão
      </button>
    </Folha>
  );
}
