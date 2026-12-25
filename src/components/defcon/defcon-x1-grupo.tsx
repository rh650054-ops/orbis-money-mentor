/* X1 em grupo dentro do Foco (Rick, 30/10): quando o dia tem 2+ rivais (vários X1 e/ou
   uma sala), a faixa vira um placar com posição, foto, nome e quanto fez. Toca → arena.
   A lista em si (altura limitada, "ver os N") é o PlacarAoVivo. */
import { useNavigate } from "react-router-dom";
import { formatCurrency } from "@/shared/lib/utils";
import type { X1Lutador } from "@/hooks/useX1DefconAlert";
import { PlacarAoVivo } from "./placar-ao-vivo";

const primeiro = (n: string) => (n || "").trim().split(/\s+/)[0] || "Vendedor";

export function DefconX1Grupo({ grupo }: { grupo: X1Lutador[] }) {
  const navigate = useNavigate();
  const eu = grupo.find((g) => g.eu);
  const lider = grupo[0];
  const acima = eu ? grupo.filter((g) => g.total > eu.total).at(-1) : undefined;
  const segundo = grupo.find((g) => !g.eu && g.total < (eu?.total ?? 0));
  const status = !eu || !lider ? "" : eu.pos === 1 && eu.total > (grupo.find((g) => !g.eu)?.total ?? 0)
    ? `Você lidera · +${formatCurrency(eu.total - (segundo?.total ?? 0))} na frente`
    : acima ? `${primeiro(acima.nome)} tá ${formatCurrency(acima.total - eu.total)} na sua frente` : "Tá tudo empatado — a próxima venda decide";

  return (
    <PlacarAoVivo titulo="X1 AO VIVO" grupo={grupo} status={status} statusBom={eu?.pos === 1}
      aoTocar={() => navigate("/x1")} rotuloToque="Abrir arena do X1" />
  );
}
