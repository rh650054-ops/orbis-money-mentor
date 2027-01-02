/* The questions of the closing, one under the other on the same screen. With a single one there is no
   number; from two on, each gets its "1 de 2". The next one is the goods that came back, by flavour
   ("Estoque por sabor"): add { id: "mercadoria", titulo: "Mercadoria", conteudo: ... } after the cash. */
import { Fragment, type ReactNode } from "react";

export interface PassoDoFechamento { id: string; titulo: string; conteudo: ReactNode }

export function PassosDoFechamento({ passos }: { passos: (PassoDoFechamento | null | false)[] }) {
  const lista = passos.filter((p): p is PassoDoFechamento => !!p);
  return (
    <>
      {lista.map((p, i) => (
        <Fragment key={p.id}>
          {lista.length > 1 && <p className="text-xs font-semibold text-muted-foreground px-1 pt-1">{i + 1} de {lista.length} · {p.titulo}</p>}
          {p.conteudo}
        </Fragment>
      ))}
    </>
  );
}
