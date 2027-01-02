/* State of one count: what was typed (kept on the phone), the math, and saving. */
import { useState } from "react";
import { avisar } from "@/shared/lib/avisar";
import { useSalvarContagem } from "../api/use-contagem";
import { chaveDe, paraSalvar, resumoDaContagem, type Respostas } from "../lib/conta";
import { guardarRascunho, lerRascunho } from "../lib/rascunho";
import type { ContagemDoDia, ItemContado, Motivo } from "../types";

const doServidor = (c: ContagemDoDia): Respostas =>
  Object.fromEntries((c.contagem?.itens ?? []).map((i) => [chaveDe(i), { voltou: i.voltou, levou: i.levou }]));

export function useContar(userId: string, c: ContagemDoDia, onSalvo?: (itens: ItemContado[]) => void) {
  const [r, setR] = useState<Respostas>(() => ({ ...doServidor(c), ...lerRascunho(userId, c.dia) }));
  const [motivo, setMotivo] = useState<Motivo | null>(c.contagem?.motivo ?? null);
  const salvar = useSalvarContagem();
  const resumo = resumoDaContagem(c.itens, r, c.lancadas);
  const itens = paraSalvar(c.itens, r);

  const mudar = (chave: string, m: { voltou?: number; levou?: number }) => {
    const antes = r[chave] ?? { voltou: null };
    const novo = { ...r, [chave]: { ...antes, ...m } };
    setR(novo);
    guardarRascunho(userId, c.dia, novo);
  };
  const gravar = async (lista: ItemContado[] | null = itens) => {
    if (!lista) return false;
    const saiu = lista.reduce((t, i) => t + i.levou - i.voltou, 0);
    try {
      await salvar.mutateAsync({ dia: c.dia, itens: lista, motivo: saiu > c.lancadas ? motivo ?? "nao_sei" : null });
      guardarRascunho(userId, c.dia, null);
      onSalvo?.(lista);
      return true;
    } catch (e) { avisar.erro("contagem do dia: salvar", e); return false; }
  };
  return { r, mudar, motivo, setMotivo, resumo, itens, gravar, salvando: salvar.isPending, falhou: salvar.isError };
}
