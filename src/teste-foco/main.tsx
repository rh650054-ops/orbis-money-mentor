import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import "@/index.css";
import "@fontsource/inter";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { DefconRunning as Depois } from "@/components/defcon/DefconRunning";
import { DefconRunning as Antes } from "./antes/DefconRunning";

const p = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(p.get(k) ?? d);
const NOMES = ["Bruno", "Caio", "Davi", "Edu", "Fabi", "Gabi", "Hugo", "Iara", "Joca"];
const nop = () => {};

function tela() {
  const n = num("n", 6), eu = num("eu", 4), st = num("st", 59), sb = num("sb", 34), rap = num("rap", 4), feito = num("feito", 627);
  localStorage.setItem(`orbis_venda_rapida_treino_${getBrazilDate()}`, JSON.stringify([20, 25, 40, 15, 60, 110].slice(0, rap).map((amount) => ({ amount, method: "pix" }))));
  const css = document.createElement("style");
  css.textContent = `.pt-safe{padding-top:${st}px!important}.pb-safe{padding-bottom:${sb}px!important}button[aria-label^="Tema"]{top:${st + 10}px!important}*{animation:none!important}`;
  document.head.append(css);
  let j = 0;
  const grupo = Array.from({ length: n }, (_, i) => { const m = i + 1 === eu; return { id: `p${i}`, nome: m ? "Você" : (NOMES[j++ % 9] ?? ""), avatar: null, total: feito + (eu - 1 - i) * 42, eu: m, pos: i + 1, subindo: i === 1 && p.get("sub") === "1" }; });
  const x1: any = n === 0 ? undefined : { hasDuel: true, oppName: "Bruno", oppAvatar: null, myAvatar: null, myName: "Você", my: feito, opp: feito + 42, stakes: 0, lead: "opp", grupo: n >= 3 ? grupo : null, event: null, dismissEvent: nop };
  const C = p.get("v") === "antes" ? Antes : Depois;
  const inicio = new Date(Date.now() - 24 * 60_000 - 9000);
  const bloco: any = { target_amount: 70.07, valor_dinheiro: 115, valor_cartao: 0, valor_pix: 0, valor_calote: 0 };
  const foco = p.get("foco") === "1" ? <button type="button" className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary">Apps bloqueados · Liberar</button> : undefined;
  return <C userId="" dailyGoal={500} totalSold={feito} currentBlock={bloco} currentBlockIndex={2} totalBlocks={6} remainingSeconds={2100} blockStartedAt={inicio}
    blockEndTime={new Date(inicio.getTime() + 3600_000)} lunchPauseUsed={false} blockApproaches={7} totalApproaches={12} totalSalesCount={9} blockSalesCount={4}
    onAddSale={nop} onAddApproach={nop} onAddOccurrence={nop} onEnd={nop} onLunchPause={nop} x1Live={x1} ticket={20} foco={foco} />;
}

const raiz = document.getElementById("root")!;
const prov = (x: React.ReactNode) => <QueryClientProvider client={new QueryClient()}><ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}><MemoryRouter>{x}</MemoryRouter></ThemeProvider></QueryClientProvider>;

/** ?tela=1 is one phone. Otherwise: ?f=<phones> draws them side by side; ?medir=1 measures every combination. */
const quadro = (q: string, w: number, h: number) => { const f = document.createElement("iframe"); f.src = `/?tela=1&${q}`; f.width = String(w); f.height = String(h); f.style.cssText = "border:0;border-radius:28px;flex:none;outline:1px solid #444"; return f; };

function olha(f: HTMLIFrameElement, w: number, h: number) {
  const d = f.contentDocument!, sb = new URLSearchParams(f.contentWindow!.location.search).get("sb") ?? "34";
  const ok = (t: string) => { const b = [...d.querySelectorAll("button")].find((x) => x.textContent?.trim() === t); if (!b) return false; const r = b.getBoundingClientRect(); const e = d.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= h - Number(sb) + 0.5 && r.left >= 0 && r.right <= w && !!e && b.contains(e); };
  const faltam = ["Ocorrência", "Pausar", "Encerrar", "Venda", "Abordagem", "Gorjeta"].filter((t) => !ok(t));
  const m = d.querySelector<HTMLElement>('[data-testid="foco-miolo"]');
  let custo = "-";
  if (m) { m.scrollTop = 99999; custo = ok("Custo") ? "ok" : "NAO"; }
  const largo = d.documentElement.scrollWidth > w || !!m && m.scrollWidth > m.clientWidth;
  return { faltam, rola: m ? m.scrollHeight - m.clientHeight : 0, visivel: m?.clientHeight ?? 0, custo, largo };
}

async function medir() {
  const out = document.createElement("pre"); out.style.cssText = "color:#fff;font:12px monospace;white-space:pre-wrap;padding:8px"; raiz.append(out);
  const cel: [number, number, number, number][] = [[320, 568, 20, 0], [360, 640, 24, 0], [375, 667, 20, 0], [360, 800, 24, 0], [393, 852, 59, 34], [402, 874, 62, 34], [440, 956, 62, 34], [844, 390, 0, 21]];
  const linhas: string[] = []; let total = 0, ruim = 0;
  const v = p.get("v") ?? "depois";
  const espera = (f: HTMLIFrameElement) => new Promise<void>((r) => { f.onload = () => setTimeout(r, 350); });
  for (const [w, h, st, sb] of cel) for (const extra of ["rap=0&pix=0&foco=0&feito=100", "rap=4&pix=0&foco=0&feito=627", "rap=6&pix=1&foco=1&feito=100012"]) {
    const fs = [0, 2, 3, 6, 8, 30].flatMap((n) => (n > 3 ? [1, Math.min(4, n), n] : [1]).map((eu) => ({ n, eu })));
    const res = await Promise.all(fs.map(async ({ n, eu }) => { const f = quadro(`v=${v}&n=${n}&eu=${eu}&st=${st}&sb=${sb}&${extra}`, w, h); f.style.cssText += ";position:fixed;left:-3000px;top:0"; const c = espera(f); document.body.append(f); await c; const r = olha(f, w, h); f.remove(); return { n, eu, ...r }; }));
    for (const r of res) { total++; if (r.faltam.length || r.custo === "NAO" || r.largo) ruim++; }
    const bad = res.filter((r) => r.faltam.length || r.custo === "NAO" || r.largo).map((r) => `n${r.n}/eu${r.eu}: fora=[${r.faltam}] custo=${r.custo} largo=${r.largo}`);
    linhas.push(`${w}x${h} ${extra} | rola: ${res.filter((r) => r.eu === 1 || r.eu === 4).map((r) => `n${r.n}:${r.rola}/${r.visivel}`).join(" ")} | ${bad.length ? "RUIM " + bad.join("; ") : "OK"}`);
    out.textContent = linhas.join("\n");
  }
  out.textContent += `\nFIM ${v}: ${total} casos, ${ruim} com problema`;
}

if (p.get("tela") === "1") flushSync(() => createRoot(raiz).render(prov(tela())));
else if (p.get("medir")) void medir();
else {
  document.body.style.cssText = "background:#26262b;margin:0"; raiz.style.cssText = "display:flex;gap:28px;padding:16px;align-items:flex-start;justify-content:center;min-height:0;width:max-content";
  for (const f of (p.get("f") ?? "").split("~").filter(Boolean)) { const [w, h, rotulo, q] = f.split("|"); const c = document.createElement("div"); const t = document.createElement("p"); t.textContent = rotulo ?? ""; t.style.cssText = "color:#fff;font:700 18px sans-serif;margin:0 0 10px;text-align:center"; c.append(t, quadro((q ?? "").replace(/;/g, "&"), Number(w), Number(h))); raiz.append(c); }
}
