import BackButton from "@/shared/components/back-button";
import { TERMOS, TERMOS_VERSAO } from "../lib/termos";

export default function TermosIndicaPage() {
  const [a, m, d] = TERMOS_VERSAO.split("-");
  return (
    <div className="max-w-2xl mx-auto pb-10 space-y-5">
      <BackButton />
      <div>
        <h1 className="text-2xl font-bold">Termos do VANT Indica</h1>
        <p className="text-xs text-muted-foreground">Versão de {d}/{m}/{a}</p>
      </div>
      {TERMOS.map((s) => (
        <section key={s.t} className="space-y-2">
          <h2 className="text-base font-bold">{s.t}</h2>
          {s.p.map((x) => <p key={x} className="text-sm text-muted-foreground leading-relaxed">{x}</p>)}
        </section>
      ))}
    </div>
  );
}
