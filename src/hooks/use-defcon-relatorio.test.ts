import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* Rick, 31/12/2026: "Quando fecha a hora no VantClick, eu clico para entrar, eu quero ver o relatório.
   Ele já está abrindo direto nos 5 minutos de pausa." The real DEFCON hook, with a made-up server. */
type Linha = Record<string, unknown>;
const srv = vi.hoisted(() => ({ tabelas: {} as Record<string, Record<string, unknown>[]>, fila: [] as { id: string; patch: Record<string, unknown> }[], sinal: true, trava: false }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = (tabela: string) => {
    const filtros: [string, unknown][] = [];
    const ler = () => (srv.tabelas[tabela] ?? []).filter((l) => filtros.every(([c, v]) => !(c in l) || l[c] === v));
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order", "limit", "not", "is", "gte", "lte", "in", "neq", "update", "insert", "upsert", "delete"]) q[m] = () => q;
    q.eq = (c: string, v: unknown) => { filtros.push([c, v]); return q; };
    q.maybeSingle = q.single = async () => ({ data: ler()[0] ?? null, error: null });
    q.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: ler(), error: null }).then(ok);
    return q;
  };
  const canal = { on: () => canal, subscribe: () => canal };
  return { supabase: { from: consulta, rpc: async () => ({ data: null, error: null }), channel: () => canal, removeChannel: () => undefined, auth: { getUser: async () => ({ data: { user: null } }) } } };
});
vi.mock("@/shared/lib/fila-defcon", async (original) => ({
  ...(await original<typeof import("@/shared/lib/fila-defcon")>()),
  temSinal: async () => srv.sinal,
  filaAtualizar: async (_: string, id: string, patch: Linha) => { srv.fila.push({ id, patch }); if (srv.trava) await new Promise(() => undefined); },
  filaContadoresBloco: async (p: Linha) => { srv.fila.push({ id: "contadores", patch: p }); },
  lerFilaDoDia: async () => ({ blocos: new Map(), contadores: new Map(), vendas: [] }),
  contarPendentes: async () => 0,
}));
vi.mock("@/shared/lib/offline-sync", () => ({ enviarFila: () => undefined }));
vi.mock("@/shared/lib/livro-defcon", async (original) => ({ ...(await original<typeof import("@/shared/lib/livro-defcon")>()), lancamentosPendentes: async () => [] }));
vi.mock("@/shared/lib/feedback-venda", () => ({ blocoEncerrado: () => true, preparar: () => undefined, vendaSalva: () => true }));

import { getBrazilDate } from "@/shared/lib/date-utils";
import { useDefconChallenge } from "./useDefconChallenge";

const U = "u1";
const montarDia = (passou_s: number, atual = 0) => {
  const inicio = new Date(Date.now() - passou_s * 1000).toISOString(), hoje = getBrazilDate();
  srv.tabelas = {
    daily_goal_plans: [{ id: "p1", user_id: U, date: hoje, daily_goal: 600 }],
    hourly_goal_blocks: [0, 1].map((i) => ({ id: `b${i}`, plan_id: "p1", hour_index: i, hour_label: `${11 + i}h`, target_amount: 300, achieved_amount: i ? 0 : 372, is_completed: false,
      valor_dinheiro: i ? 0 : 140, valor_cartao: 0, valor_pix: i ? 0 : 232, valor_calote: 0, valor_gorjeta: 0, timer_status: i === atual ? "running" : "idle", timer_started_at: i <= atual ? inicio : null })),
    challenge_sessions: [{ id: "s1", user_id: U, date: hoje, status: "active", current_block_index: atual, started_at: inicio, ended_at: null, totais_servidor: false }],
    challenge_blocks: [{ session_id: "s1", block_index: 0, approaches_count: 20, sales_count: 9 }, { session_id: "s1", block_index: 1, approaches_count: 5, sales_count: 2 }],
  };
};
const abrir = async () => { const h = renderHook(() => useDefconChallenge(U)); await waitFor(() => expect(h.result.current.loading).toBe(false)); return h; };
beforeEach(() => { localStorage.clear(); srv.fila = []; srv.sinal = true; srv.trava = false; });

describe("the hour ended with the app closed", () => {
  it("opens on the report of that block, with its numbers, and closes the block", async () => {
    montarDia(3609);
    const { result } = await abrir();
    await waitFor(() => expect(result.current.blockReportData).toEqual({ blockIndex: 0, approaches: 20, sales: 9, soldAmount: 372 }));
    expect(result.current.phase).toBe("block_report");
    await waitFor(() => expect(srv.fila.find((f) => f.id === "b0")?.patch).toMatchObject({ is_completed: true, timer_status: "finalizado" }));
    expect(srv.fila.find((f) => f.id === "contadores")?.patch).toMatchObject({ block_index: 0, approaches_count: 20, status: "done" });
  });
  it("stays on the report until the seller leaves it; only then the 5 minutes start", async () => {
    montarDia(3609 + 200);
    const { result } = await abrir();
    await waitFor(() => expect(result.current.blockReportData).not.toBeNull());
    await new Promise((ok) => setTimeout(ok, 1300));
    expect(result.current.phase).toBe("block_report");
    await act(async () => { await result.current.dismissBlockReport(); });
    expect(result.current.phase).toBe("break");
    expect(result.current.breakRemaining).toBe(300);
  });
  it("closed during the break: comes back to the same break, not to the report", async () => {
    montarDia(3609);
    const a = await abrir();
    await waitFor(() => expect(a.result.current.blockReportData).not.toBeNull());
    await act(async () => { await a.result.current.dismissBlockReport(); });
    a.unmount();
    const b = await abrir();
    expect(b.result.current.phase).toBe("break");
    expect(b.result.current.breakRemaining).toBeGreaterThan(290);
  });
  it("last block: the report too, before the end of the day", async () => {
    montarDia(3609, 1);
    const { result } = await abrir();
    await waitFor(() => expect(result.current.blockReportData).toMatchObject({ blockIndex: 1, sales: 2 }));
    expect(result.current.phase).toBe("block_report");
  });
  it("no signal: the report comes from what the phone kept", async () => {
    montarDia(3590);
    const a = await abrir();
    expect(a.result.current.phase).toBe("running");
    a.unmount();
    const r = JSON.parse(localStorage.getItem(`orbis_defcon_retrato_${U}`)!) as Linha;
    localStorage.setItem(`orbis_defcon_retrato_${U}`, JSON.stringify({ ...r, blocoIniciouEm: new Date(Date.now() - 3609_000).toISOString() }));
    srv.sinal = false;
    const b = await abrir();
    await waitFor(() => expect(b.result.current.blockReportData).toMatchObject({ blockIndex: 0, soldAmount: 372 }));
    expect(b.result.current.phase).toBe("block_report");
  });
  it("a write that hangs does not hold the report back", async () => {
    srv.trava = true; montarDia(3609);
    const { result } = await abrir();
    await waitFor(() => expect(result.current.blockReportData).not.toBeNull());
    expect(result.current.phase).toBe("block_report");
  });
});

it("app open when the hour ends: the report, as always", async () => {
  montarDia(3599);
  const { result } = await abrir();
  expect(result.current.phase).toBe("running");
  await waitFor(() => expect(result.current.phase).toBe("block_report"), { timeout: 4000 });
  expect(result.current.blockReportData).toMatchObject({ blockIndex: 0, soldAmount: 372 });
});
