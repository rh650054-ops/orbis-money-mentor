import { useState } from "react";
import { Gaveta } from "@/shared/components/gaveta";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { formatCurrency, cn } from "@/shared/lib/utils";
import { mensagemDoErro } from "../api/rpc";
import { usePedirSaque } from "../api/use-indica";
import { TIPOS_PIX, pixValido } from "../lib/pix";
import type { PainelParticipante, TipoPix } from "../types";

type Passo = "chave" | "conferir" | "feito";

/** Three steps: where the Pix goes, check, done. The amount is always the whole available balance. */
export function SaqueFolha({ p, aberto, onFechar }: { p: PainelParticipante; aberto: boolean; onFechar: () => void }) {
  const [passo, setPasso] = useState<Passo>("chave");
  const [usarSalva, setUsarSalva] = useState(!!p.pix?.mascarado);
  const [tipo, setTipo] = useState<TipoPix>("cpf");
  const [chave, setChave] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const pedir = usePedirSaque();
  const valor = p.saldo.disponivel;
  const chaveOk = usarSalva || pixValido(tipo, chave);
  const fechar = () => { setPasso("chave"); setErro(null); onFechar(); };
  const confirmar = () => pedir.mutate(usarSalva ? { tipo: "", chave: "" } : { tipo, chave }, {
    onSuccess: () => setPasso("feito"),
    onError: (e) => setErro(mensagemDoErro(e)),
  });

  return (
    <Gaveta open={aberto} onOpenChange={(o) => !o && fechar()} titulo="Saque do VANT Indica" className="p-5 space-y-4">
      {passo === "chave" && (
        <>
          <h2 className="text-xl font-bold">Para onde vai o seu Pix?</h2>
          <p className="text-sm text-muted-foreground">Valor do saque: <b className="text-foreground">{formatCurrency(valor)}</b> (todo o saldo disponível)</p>
          {p.pix?.mascarado && (
            <button type="button" onClick={() => setUsarSalva(true)} className={cn("w-full text-left rounded-xl border p-3 text-sm", usarSalva ? "border-primary bg-primary/10" : "border-border")}>
              <b className="uppercase">{p.pix.tipo}</b> · {p.pix.mascarado} <span className="block text-xs text-muted-foreground">chave do último saque</span>
            </button>
          )}
          {!usarSalva ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {TIPOS_PIX.map((t) => (
                  <button key={t.id} type="button" onClick={() => setTipo(t.id)} className={cn("h-9 px-3 rounded-lg border text-xs font-bold", tipo === t.id ? "border-primary text-primary bg-primary/10" : "border-border text-muted-foreground")}>{t.nome}</button>
                ))}
              </div>
              <Input value={chave} onChange={(e) => setChave(e.target.value)} placeholder={TIPOS_PIX.find((t) => t.id === tipo)?.dica} aria-label="Chave Pix" autoComplete="off" />
              <p className="text-xs text-muted-foreground">Use uma chave no seu nome. A VANT não paga para chave de outra pessoa.</p>
            </div>
          ) : (
            <button type="button" onClick={() => setUsarSalva(false)} className="text-sm text-primary">+ usar outra chave Pix</button>
          )}
          <Button className="w-full h-12 font-extrabold" disabled={!chaveOk} onClick={() => setPasso("conferir")}>CONTINUAR</Button>
        </>
      )}
      {passo === "conferir" && (
        <>
          <h2 className="text-xl font-bold">Confere antes de pedir</h2>
          <dl className="rounded-xl border border-border divide-y divide-border text-sm">
            {[["Valor", formatCurrency(valor)], ["Chave Pix", usarSalva ? `${p.pix?.tipo?.toUpperCase()} · ${p.pix?.mascarado}` : `${tipo.toUpperCase()} · ${chave}`],
              ["Pagamento", p.regras.proximo_pagamento ? `dia ${p.regras.proximo_pagamento}, por Pix` : "no próximo ciclo mensal"]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 p-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold text-right break-all">{v}</dd></div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">Os saques são pagos uma vez por mês, no dia {p.regras.dia_pagamento ?? 10} (ou no próximo dia útil). Pedidos até o dia {p.regras.dia_corte ?? 5} entram no pagamento do mesmo mês. O valor sai do seu saldo agora e fica reservado até o pagamento. Se o pedido for recusado, ele volta para o saldo.</p>
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <Button className="w-full h-12 font-extrabold" disabled={pedir.isPending} onClick={confirmar}>{pedir.isPending ? "Enviando…" : "CONFIRMAR SAQUE"}</Button>
          <button type="button" onClick={() => setPasso("chave")} className="w-full text-sm text-muted-foreground">Voltar</button>
        </>
      )}
      {passo === "feito" && (
        <>
          <h2 className="text-xl font-bold">Saque pedido</h2>
          <p className="text-3xl font-extrabold tabular-nums">{formatCurrency(valor)}</p>
          <ol className="space-y-1.5 text-sm"><li>✓ Pedido recebido</li><li className="text-muted-foreground">Em processamento pela VANT{p.regras.proximo_pagamento ? ` · pago em ${p.regras.proximo_pagamento}` : ""}</li><li className="text-muted-foreground">Pago · o comprovante aparece no painel</li></ol>
          <Button className="w-full h-12 font-extrabold" onClick={fechar}>Voltar ao painel</Button>
        </>
      )}
    </Gaveta>
  );
}
