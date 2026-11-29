/* 4 · Meu negócio from the VANT Financial Core (29/11/2026), same card language as MeuNegocio.
   Lucro operacional = faturamento − CMV (cost frozen at each sale) − despesas operacionais.
   Purchases never leave the profit again. An unknown cost is said, never shown as 100% margin. */
import { useNavigate } from "react-router-dom";
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { AnelMargem, Atalho, Cartao, COR, Divisor, reais, Titulo, Valor } from "./pecas";
import { manchete } from "./meu-negocio-manchete";

export interface HojeProps { vendidoHoje: number; fiadoHoje: number }

function Linha({ rotulo, valor, sub, cor = COR.texto }: { rotulo: string; valor: string; sub?: string; cor?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-3" style={{ borderTop: `1px solid ${COR.linha}` }}>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold" style={{ color: COR.sub }}>{rotulo}</p>
        {sub && <p className="text-[12px] mt-0.5" style={{ color: COR.mute }}>{sub}</p>}
      </div>
      <p className="text-[16px] font-black tabular-nums shrink-0" style={{ color: cor }}>{valor}</p>
    </div>
  );
}

function Selo({ texto }: { texto: string }) {
  return (
    <span className="inline-block text-[10.5px] font-black uppercase tracking-[.12em] rounded-full px-2 py-0.5 mt-2"
      style={{ color: COR.ouro, background: "rgba(245,184,0,.12)", border: "1px solid rgba(245,184,0,.4)" }}>{texto}</span>
  );
}

/** What the heading says under the value, by how much of the cost is known. Exported for the tests. */
export function leitura(f: FinanceiroMes) {
  if (f.status === "sem_custos") return { selo: "Incompleto", nota: "O custo das suas vendas é desconhecido, então o lucro ainda não pode ser calculado." };
  if (f.status === "incompleto") return { selo: "Não apurado", nota: `${reais(f.faturamento_sem_custo)} em vendas sem custo. O lucro real é menor que este teto.` };
  // E5: an expense still to confirm may lower the profit, so it is never shown as measured
  if (f.despesas_pendentes.n > 0) return { selo: "A conferir", nota: `${f.despesas_pendentes.n === 1 ? "1 gasto" : `${f.despesas_pendentes.n} gastos`} do banco esperando você confirmar. O lucro pode ser menor.` };
  return { selo: null, nota: "depois do custo dos produtos vendidos e das despesas" };
}

export function MeuNegocioCore({ f, hoje }: { f: FinanceiroMes; hoje: HojeProps }) {
  const navigate = useNavigate();
  const m = manchete(f, leitura(f)); // E6: measured, estimated or unknown, never mixed
  const caixa = f.resultados?.caixa;
  const media = f.dias_com_venda > 0 ? f.lucro_operacional / f.dias_com_venda : 0;
  const convite = f.produtos.ativos === 0 ? "Cadastrar meus produtos e o custo"
    : f.produtos.com_custo < f.produtos.ativos || f.sem_custo.produto_sem_custo > 0 ? "Informar o custo dos produtos" : null;
  // products with cost exist, the sales just do not say which product: no button, one sentence
  const dica = f.produtos.com_custo > 0 && f.sem_custo.sem_produto > 0
    ? `${reais(f.sem_custo.sem_produto)} vendidos sem escolher o produto. Escolha o produto ao vender no DEFCON e o custo entra sozinho.` : null;
  return (
    <Cartao rotulo="Meu negócio">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Titulo>{m.titulo}</Titulo>
          <p className="text-[30px] font-black tabular-nums leading-none tracking-tight mt-2.5 truncate" style={{ color: m.cor }}>{m.texto}</p>
          {m.selo && <Selo texto={m.selo} />}
          <p className="text-[12.5px] mt-2" style={{ color: COR.mute }}>{m.nota}</p>
        </div>
        {f.margem != null && <AnelMargem pct={f.margem} cor={f.margem >= 50 ? COR.verde : COR.ouro} />}
      </div>
      <Divisor />
      <div className="grid grid-cols-2 gap-4">
        <Valor rotulo="Faturamento" valor={reais(f.faturamento)} />
        <Valor rotulo="Custo dos vendidos" valor={reais(f.cmv)} cor={f.cmv > 0 ? COR.vermelho : COR.texto} />
        <Valor rotulo="Despesas operacionais" valor={reais(f.despesas_operacionais)} cor={f.despesas_operacionais > 0 ? COR.vermelho : COR.texto} />
        <Valor rotulo="Margem" valor={f.margem != null ? `${Math.round(f.margem)}%` : f.margem_vendas_com_custo != null ? `${Math.round(f.margem_vendas_com_custo)}%*` : "—"} />
      </div>
      {f.margem == null && f.margem_vendas_com_custo != null && (
        <p className="text-[11.5px] mt-2" style={{ color: COR.mute }}>* só das vendas com custo conhecido</p>
      )}
      {dica && <p className="text-[12.5px] mt-3" style={{ color: COR.sub }}>{dica}</p>}
      {convite && <Atalho onClick={() => navigate(f.produtos.ativos === 0 ? "/products/novo" : "/products")}>{convite}</Atalho>}
      <div className="mt-4 -mb-3">
        <Linha rotulo="Capital em estoque" valor={reais(f.estoque)} sub="produtos e insumos pelo custo" />
        {caixa && (
          <Linha rotulo="Resultado de caixa" valor={`${caixa.valor < 0 ? "− " : ""}${reais(Math.abs(caixa.valor))}`}
            sub={`recebido ${reais(caixa.recebido)} − despesas ${reais(caixa.despesas)} − compras ${reais(caixa.compras)}${caixa.pendente > 0 ? ` · ${reais(caixa.pendente)} a conferir` : ""}`}
            cor={caixa.valor < 0 ? COR.vermelho : COR.texto} />
        )}
        <Linha rotulo="A receber" valor={reais(f.a_receber)} sub={f.resultados ? "vendido que ainda não foi recebido nem dado como calote" : "vendido que ainda não caiu"} cor={f.a_receber > 0 ? "#F2B43A" : COR.texto} />
        <Linha rotulo="Vendido hoje" valor={reais(hoje.vendidoHoje)} />
        {(f.resultados ? f.resultados.apurado != null : f.status === "completo") && <Linha rotulo="Média diária" valor={reais(media)} sub="de lucro operacional por dia com venda" />}
        {hoje.fiadoHoje > 0 && <Linha rotulo="Fiado hoje" valor={reais(hoje.fiadoHoje)} cor="#F2B43A" sub="entra no caixa quando cair" />}
        {f.divergencia.dias > 0 && (
          <Linha rotulo="Dias salvos" valor={reais(f.divergencia.total_dias_salvos)}
            sub={`diferem das vendas do DEFCON em ${f.divergencia.dias} ${f.divergencia.dias === 1 ? "dia" : "dias"}`} cor={COR.sub} />
        )}
      </div>
    </Cartao>
  );
}
