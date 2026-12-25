/* The notice of the marked day, with the app closed. The server sends an EMPTY push at the marked
   hour; the words stay on the phone, where the service worker reads them. */
import { avisar } from "@/shared/lib/avisar";
import { temSuporte, type RespostaAviso } from "./aviso";
import { reais, type Aviso } from "./dias";

const CACHE = "vant-shell-v1"; // same cache name as public/sw.js, or its activate step would drop it
const GUARDADO = "/__vant-comeco.json";
const FOCO = "/defcon?primeiro=1";

export interface TextosDoAviso { primeiro: Aviso; lembrete: Aviso; lembreteDesde: number }

/** The reminder text replaces the first one from 50 minutes after the marked hour (Brasília). */
export function textosDoAviso(dia: string, hora: number, diaria: number): TextosDoAviso {
  return {
    primeiro: { titulo: "Hoje é o dia que você marcou", corpo: `Você começa às ${hora}h. Meta de ${reais(diaria)}. Toca pra abrir pronto.`, url: FOCO },
    lembrete: { titulo: "Ainda dá tempo de começar", corpo: `Você marcou ${hora}h. Se hoje não deu, escolhe outro dia.`, url: "/" },
    lembreteDesde: Date.parse(`${dia}T${String(hora).padStart(2, "0")}:50:00-03:00`),
  };
}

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
