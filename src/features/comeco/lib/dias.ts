/* Which days a new vendor can mark as the first selling day (25/12/2026).
   The free trial is the sign-up day + 3 days, so only those 3 days are offered: a day outside the
   trial would send the person to the paywall instead of the street. */
export interface DiaDeVenda {
  data: string; // YYYY-MM-DD
  curto: string; // "sáb 26"
  semana: string; // "sábado"
  quando: string; // "amanhã"
}

export const DIAS_DE_TESTE = 3;
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
const QUANDO = ["amanhã", "depois", "em 3 dias"] as const;

export function diasPraVender(hoje: string): DiaDeVenda[] {
  const base = new Date(`${hoje}T12:00:00Z`);
  return QUANDO.map((quando, i) => {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + i + 1);
    const semana = SEMANA[d.getUTCDay()] ?? "";
    return { data: d.toISOString().slice(0, 10), curto: `${semana.slice(0, 3)} ${d.getUTCDate()}`, semana, quando };
  });
}

export const reais = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Math.round(n));

export interface Aviso { titulo: string; corpo: string; url: string }

export function avisoDaHora(hora: number, diaria: number): Aviso {
  return {
    titulo: "Hoje é o dia que você marcou",
    corpo: `Você começa às ${hora}h. Meta de ${reais(diaria)}. Toca pra abrir pronto.`,
    url: "/teste-comeco?passo=foco",
  };
}

/** Only one follow-up, for whoever did not open the first notice. After it VANT goes quiet. */
export function avisoDeQuemNaoAbriu(hora: number): Aviso {
  return {
    titulo: "Ainda dá tempo de começar",
    corpo: `Você marcou ${hora}h. Se hoje não deu, escolhe outro dia.`,
    url: "/teste-comeco?passo=inicio",
  };
}
