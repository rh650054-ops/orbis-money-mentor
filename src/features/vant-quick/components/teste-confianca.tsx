import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { abrirLinkExterno } from "@/shared/lib/link-externo";
import { formatCurrency } from "@/shared/lib/utils";
import { Botao, COR } from "@/shared/components/vant-ui";
import { quick } from "../api/ponte";
import { formatarZap, resumoTeste, segundos } from "../lib/confianca";

const CHAVE = ["vant-quick", "confianca"] as const;
const quando = (ms: number) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Minha Conta (iPhone, test build 25/12/2026): the contacts typed on the widget and how fast it went. */
export function TesteConfianca() {
  const qc = useQueryClient();
  // native state, on this iPhone only: re-read while the card is on screen
  const { data } = useQuery({ queryKey: CHAVE, queryFn: quick.confianca, refetchInterval: 5_000, staleTime: 0 });
  const zerar = useMutation({ mutationFn: quick.zerarContatos, onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE }) });
  if (!data) return null;
  const r = resumoTeste(data);
  return (
    <div className="flex flex-col gap-2 pt-3" style={{ borderTop: `1px solid ${COR.borda}` }}>
      <p className="text-[13px] font-black" style={{ color: COR.ouro }}>Teste do Pix da confiança</p>
      {r.anotados === 0 ? (
        <p className="text-[12.5px] leading-snug" style={{ color: COR.suave }}>
          Segure o dedo no Quick da tela de início e puxe o canto até o tamanho maior. Digite o zap no teclado e dê OK. Ele aparece aqui.
        </p>
      ) : (
        <>
          <p role="status" className="text-[12.5px] leading-snug" style={{ color: COR.suave }}>
            {r.anotados} {r.anotados === 1 ? "anotado" : "anotados"}
            {r.media !== null && ` · média de ${segundos(r.media)} · ${r.ateSeis} de ${r.medidos} em até 6 s`}
            {` · a VANT abriu no meio ${r.escapes} ${r.escapes === 1 ? "vez" : "vezes"}`}
          </p>
          <ul className="flex flex-col gap-1.5">
            {data.itens.slice(0, 30).map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-[12px] px-3 h-12 bg-black" style={{ border: `1px solid ${COR.borda}` }}>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-bold tabular-nums" style={{ color: COR.texto }}>{formatarZap(c.numero)}</p>
                  <p className="text-[11px] truncate" style={{ color: COR.apagado }}>
                    {[quando(c.quando), c.valor !== undefined && formatCurrency(c.valor), c.duracaoMs !== undefined ? segundos(c.duracaoMs) : "terminado no app"].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <button type="button" aria-label={`Abrir WhatsApp de ${formatarZap(c.numero)}`} onClick={() => void abrirLinkExterno(`https://wa.me/55${c.numero}`)}
                  className="w-9 h-9 rounded-full grid place-items-center" style={{ color: COR.ok }}><MessageCircle className="w-5 h-5" /></button>
              </li>
            ))}
          </ul>
          <Botao disabled={zerar.isPending} onClick={() => { if (window.confirm("Apagar os contatos do teste deste iPhone?")) zerar.mutate(); }}>Zerar o teste</Botao>
        </>
      )}
      <p className="text-[11px] leading-snug" style={{ color: COR.apagado }}>Só neste iPhone. Nada disso vai pro servidor, e sair da conta apaga.</p>
    </div>
  );
}
