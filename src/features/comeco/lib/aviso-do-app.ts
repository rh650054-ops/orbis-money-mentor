/* The notices of the free days, with the app closed. The server sends an EMPTY push at the marked
   hour; the words stay on the phone, where the service worker reads them. */
import { avisar } from "@/shared/lib/avisar";
import { temSuporte, type RespostaAviso } from "./aviso";
import { reais, somarDias, type Aviso } from "./dias";

const CACHE = "vant-shell-v1"; // same cache name as public/sw.js, or its activate step would drop it
const GUARDADO = "/__vant-comeco.json";
const FOCO = "/defcon?primeiro=1";

export interface AvisoNaHora extends Aviso { desde: number }
export interface TextosDoAviso { lista: AvisoNaHora[] }

const as = (dia: string, hhmm: string) => Date.parse(`${dia}T${hhmm}:00-03:00`);
const cheia = (hora: number, min = "00") => `${String(hora).padStart(2, "0")}:${min}`;

/** One text per notice the server sends (comeco_avisos_pegar), each valid from its own moment on. */
export function textosDoAviso(c: { dia: string; hora: number }, hoje: string, fim: string, diaria: number): TextosDoAviso {
  const lista: AvisoNaHora[] = [];
  if (c.dia > somarDias(hoje, 1)) lista.push({ desde: as(somarDias(c.dia, -1), "18:50"), titulo: "Amanhã é o seu dia", corpo: "Já separou a mercadoria?", url: "/" });
  const primeiro = { titulo: "Hoje é o dia que você marcou", corpo: `Você começa às ${c.hora}h. Meta de ${reais(diaria)}. Toca pra abrir pronto.`, url: FOCO };
  lista.push({ desde: as(somarDias(c.dia, -1), "23:59"), ...primeiro });
  // the reminder replaces the first text from 50 minutes after the marked hour
  lista.push({ desde: as(c.dia, cheia(c.hora, "50")), titulo: "Ainda dá tempo de começar", corpo: `Você marcou ${c.hora}h. Se hoje não deu, escolhe outro dia.`, url: "/" });
  for (let d = somarDias(c.dia, 1); d <= fim; d = somarDias(d, 1)) {
    lista.push({ desde: as(somarDias(d, -1), "23:59"), url: "/", ...(d === fim
      ? { titulo: "Hoje é seu último dia grátis", corpo: "Vende primeiro. A decisão fica pra noite." }
      : { titulo: "Bora vender hoje?", corpo: `Meta de ${reais(diaria)}. Sua lista de hoje já está pronta.` }) });
  }
  lista.push({ desde: as(somarDias(fim, 1), "00:00"), titulo: "Suas vendas estão guardadas", corpo: "Volta de onde parou.", url: "/" });
  return { lista };
}

export const textoDaPergunta = (): TextosDoAviso => ({ lista: [{ desde: 0, titulo: "E aí, vai vender amanhã?", corpo: "Toca pra marcar. Leva 5 segundos.", url: "/" }] });

export async function guardarTextos(textos: TextosDoAviso): Promise<void> {
  try {
    const cache = await caches.open(CACHE);
    await cache.put(GUARDADO, new Response(JSON.stringify(textos), { headers: { "Content-Type": "application/json" } }));
  } catch (e) { avisar.silencioso("começo: guardar o texto do aviso", e); }
}

/** Must run inside a tap: the iPhone only shows the question from a user gesture. */
export async function inscreverNoAviso(chave: string | null | undefined): Promise<{ resposta: RespostaAviso; endpoint?: string }> {
  if (!temSuporte() || !chave) return { resposta: "sem-suporte" };
  if ((await Notification.requestPermission()) !== "granted") return { resposta: "negado" };
  const bytes = Uint8Array.from(atob(chave.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const inscrever = async () => {
    const reg = await navigator.serviceWorker.ready;
    return (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }));
  };
  // never leaves the person stuck on a disabled button if the phone does not answer
  const sub = await Promise.race([inscrever(), new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
  return sub ? { resposta: "liberado", endpoint: sub.endpoint } : { resposta: "sem-suporte" };
}
