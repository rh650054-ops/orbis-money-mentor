/* TEST ONLY: waits a few seconds and hands an already signed, empty push to Apple/Google.
   Holds no key and stores nothing. Answers 404 in production. */
export const config = { maxDuration: 60 };

const SERVICOS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/];

function destino(endpoint) {
  try {
    const url = new URL(String(endpoint));
    return url.protocol === "https:" && !url.port && SERVICOS.some((s) => s.test(url.hostname)) ? url : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === "production") return res.status(404).end();
  if (req.method !== "POST") return res.status(405).end();
  const { endpoint, jwt, chave, segundos } = req.body ?? {};
  const url = destino(endpoint);
  if (!url || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt ?? "") || !/^[\w-]{80,100}$/.test(chave ?? "")) return res.status(400).end();

  const espera = Math.min(40, Math.max(0, Number(segundos) || 0));
  await new Promise((pronto) => setTimeout(pronto, espera * 1000));
  const resposta = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers: { TTL: "600", Urgency: "high", Authorization: `vapid t=${jwt}, k=${chave}` },
  });
  console.log("[teste-aviso]", url.hostname, resposta.status, resposta.ok ? "" : (await resposta.text()).slice(0, 200));
  return res.status(resposta.ok ? 200 : 502).json({ status: resposta.status });
}
