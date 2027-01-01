/* The accounts that can be the vault: each bank and, when it has money in savings pots, its pots together (every
   deposit arrives as a separate CDB, so they are one option per bank). Best choice first. */
import type { BancoLigado, Caixinha, ContaVenda } from "@/components/conectar/pluggy";
import { statusDoBanco } from "@/features/vender";
import type { OpcaoCofre } from "../types";

export function opcoesDoCofre(bancos: BancoLigado[], contas: ContaVenda[], caixinhas: Caixinha[]): OpcaoCofre[] {
  const porId = new Map(bancos.map((b) => [b.id, b]));
  const linhas: OpcaoCofre[] = [];
  for (const c of contas) {
    const b = porId.get(c.id);
    const banco = c.banco ?? b?.institution_name ?? "Banco";
    const desconectado = b ? statusDoBanco(b.status, b.last_synced_at).autorizar : false;
    linhas.push({ tipo: "conta", conexao: c.id, banco, papel: c.papel, saldo: c.saldo, recebeVenda: c.conta_venda, desconectado });
    // the pots come by bank name; with the same bank linked twice there is no telling whose they are
    if (contas.filter((o) => o.banco === c.banco).length > 1) continue;
    const daqui = caixinhas.filter((x) => x.banco === c.banco && !x.reserva && x.saldo > 0);
    if (daqui.length === 0) continue;
    linhas.push({ tipo: "caixinha", conexao: c.id, banco, papel: null, saldo: Math.round(daqui.reduce((s, x) => s + x.saldo, 0) * 100) / 100, recebeVenda: false, desconectado });
  }
  const ordem = (o: OpcaoCofre) => (o.desconectado || o.saldo === null ? 3 : o.recebeVenda ? 2 : o.tipo === "caixinha" ? 1 : 0);
  return linhas.sort((a, z) => ordem(a) - ordem(z));
}

export const nomeDoCofre = (tipo: OpcaoCofre["tipo"] | "nenhum", banco: string | null): string =>
  tipo === "caixinha" ? `Caixinha ${banco ?? "do banco"}` : banco ?? "Banco";
