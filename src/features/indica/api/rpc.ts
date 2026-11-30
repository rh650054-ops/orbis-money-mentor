import { supabase } from "@/shared/api";

type Rpc = (fn: string, args?: object) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;

/** The Indica functions are not in the generated types yet: one typed door for all of them. */
export async function chamar(fn: string, args?: object): Promise<unknown> {
  const rpc = supabase.rpc as unknown as Rpc;
  const { data, error } = await rpc.call(supabase, fn, args);
  if (error) throw new Error(error.message ?? "erro");
  return data;
}

/** Server error codes (raise exception '...') turned into what the seller reads. */
const MENSAGENS: Record<string, string> = {
  precisa_assinatura_ativa: "O VANT Indica é para assinantes ativos.",
  em_homologacao: "O VANT Indica ainda está em teste e abre em breve.",
  termos_desatualizados: "Os termos mudaram. Abra de novo para ler a versão atual.",
  ja_e_parceiro: "Você já tem um contrato de parceiro com a VANT. Fale com a equipe.",
  saque_aberto: "Você já tem um saque em andamento.",
  abaixo_do_minimo: "Seu saldo ainda não chegou ao saque mínimo.",
  pix_invalido: "Confira a chave Pix: ela não parece válida para esse tipo.",
  afiliado_bloqueado: "Sua participação está suspensa. Fale com a equipe.",
  nao_participa: "Você ainda não participa do VANT Indica.",
};

export function mensagemDoErro(e: unknown): string {
  const m = String((e as Error)?.message ?? "");
  const chave = Object.keys(MENSAGENS).find((k) => m.includes(k));
  return chave ? MENSAGENS[chave]! : "Não deu certo agora. Tente de novo em instantes.";
}
