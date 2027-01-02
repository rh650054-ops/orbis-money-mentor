import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/shared/hooks/use-toast";
import { Botao, COR, Secao } from "@/shared/components/vant-ui";
import { formatCurrency } from "@/shared/lib/utils";
import { quick, temQuick } from "../api/ponte";
import { quickKeys, salvarConfigServidor } from "../api/credencial";
import { lerConfig, salvarConfig } from "../lib/memoria";
import type { ConfigQuick } from "../types";
import { DiagnosticoWidget } from "./diagnostico-widget";

/** Minha Conta (iPhone): the amount of the widget's quick sale (02/01/2027: no payment method, nobody guesses it). */
export function ConfigVendaRapida() {
  const { user } = useAuth();
  const conta = user?.id ?? null;
  if (!temQuick() || !conta) return null;
  return <FormularioVendaRapida conta={conta} />;
}

function FormularioVendaRapida({ conta }: { conta: string }) {
  const atual = lerConfig(conta);
  const [texto, setTexto] = useState(atual ? String(atual.valor).replace(".", ",") : "");
  const qc = useQueryClient();
  // the server's copy is the value a widget tap charges: success is only said once it is saved there
  const servidor = useMutation({
    mutationFn: (c: ConfigQuick) => salvarConfigServidor(c.valor, c.metodo),
    onSuccess: () => qc.invalidateQueries({ queryKey: quickKeys.all }),
  });

  const valor = Number(texto.replace(/\./g, "").replace(",", "."));
  const valido = Number.isFinite(valor) && valor > 0 && valor <= 5000;
  const salvar = () => {
    if (!valido) return;
    const c = salvarConfig(conta, { valor, metodo: "pix" });
    void quick.salvarConfig(c.valor, formatCurrency(c.valor));
    servidor.mutate(c, {
      onSuccess: () => toast({ title: "Venda rápida salva", description: `Sem produto nem venda no dia, o botão registra ${formatCurrency(c.valor)}.` }),
      onError: () => toast({ title: "Não consegui salvar no servidor", description: "Confira a internet e salve de novo. O widget usa o último valor salvo lá.", variant: "destructive" }),
    });
  };

  return (
    <Secao titulo="VANT QUICK" id="sec-vant-quick">
      <div className="rounded-[16px] p-3.5 flex flex-col gap-3" style={{ background: COR.card, border: `1px solid ${COR.borda}` }}>
        <p className="text-[12.5px] leading-snug" style={{ color: COR.suave }}>
          Os botões são de 1 e 2 vendas do produto que você mais vende no dia. Este valor entra quando o dia ainda não tem produto nem venda. Quanto foi em dinheiro, você diz no fim do dia.
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-black tracking-[.12em]" style={{ color: COR.apagado }}>VALOR (R$)</span>
          <input inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="10,00"
            aria-label="Valor da venda rápida" className="h-12 rounded-[12px] px-3 text-[16px] font-bold bg-black outline-none" style={{ border: `1px solid ${COR.borda}`, color: COR.texto }} />
        </label>
        <Botao tipo="ouro" disabled={!valido || servidor.isPending} onClick={salvar}>{servidor.isPending ? "Salvando…" : "Salvar venda rápida"}</Botao>
        <DiagnosticoWidget />
      </div>
    </Secao>
  );
}
