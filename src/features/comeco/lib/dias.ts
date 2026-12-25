/* Which days a new vendor can mark, and until when the free test goes (rule under test, 25/12/2026):
   the 3 free days count from the MARKED day (it is day 1), and nothing goes past 7 days after the
   sign-up. Dates are Brasília calendar days (yyyy-mm-dd); the test ends at 23:59 of the last one. */
export interface DiaDeVenda {
  data: string; // YYYY-MM-DD
  curto: string; // "sáb 26"
  semana: string; // "sábado"
  quando: string; // "amanhã"
}

export const DIAS_GRATIS = 3;
export const LIMITE_DO_CADASTRO = 7;
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

/** Calendar arithmetic at noon UTC: no timezone or daylight saving can move the day. */
export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const distancia = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const semanaDe = (dia: string) => SEMANA[new Date(`${dia}T12:00:00Z`).getUTCDay()] ?? "";
export const curto = (dia: string) => `${semanaDe(dia).slice(0, 3)} ${Number(dia.slice(8))}`;

export function diaDeVenda(hoje: string, data: string): DiaDeVenda {
  const n = distancia(hoje, data);
  return { data, curto: curto(data), semana: semanaDe(data), quando: n === 0 ? "hoje" : n === 1 ? "amanhã" : n === 2 ? "depois" : `em ${n} dias` };
}
/** From tomorrow to a given last day. */
export const diasAte = (hoje: string, ultimo: string): DiaDeVenda[] =>
  Array.from({ length: Math.max(0, distancia(hoje, ultimo)) }, (_, i) => diaDeVenda(hoje, somarDias(hoje, i + 1)));

/** From tomorrow to the sign-up limit. */
export const diasPraVender = (hoje: string, cadastro: string = hoje): DiaDeVenda[] => diasAte(hoje, somarDias(cadastro, LIMITE_DO_CADASTRO));

/** Last free day (until 23:59 in Brasília). */
export function fimDoTeste(cadastro: string, marcado: string): string {
  const cheio = somarDias(marcado, DIAS_GRATIS - 1);
  const limite = somarDias(cadastro, LIMITE_DO_CADASTRO);
  return cheio < limite ? cheio : limite;
}

/** How many free selling days the marked day really gives (3, or fewer near the limit). */
export const diasQueSobram = (cadastro: string, marcado: string) => Math.max(0, distancia(marcado, fimDoTeste(cadastro, marcado)) + 1);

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
