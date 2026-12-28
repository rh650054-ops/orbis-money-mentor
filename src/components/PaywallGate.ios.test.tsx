/* Who gets in on the iPhone. The access rule is the site's own (real hooks here, only the server is fake):
 * a plan bought outside the app has to keep working, and who has none sees Apple's plans. */
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ perfil: {} as Record<string, unknown>, assinatura: null as Record<string, unknown> | null, admin: false, lidas: 0 }));
vi.mock("@/integrations/supabase/client", () => {
  const linha = (tabela: string) => async () => { if (tabela === "subscriptions") banco.lidas++; return { data: tabela === "subscriptions" ? banco.assinatura : banco.perfil, error: null }; };
  const consulta = (tabela: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "update", "limit", "order"]) q[m] = () => q;
    q.maybeSingle = linha(tabela); q.single = linha(tabela);
    q.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(ok);
    return q;
  };
  return {
    supabase: {
      from: consulta, rpc: async (f: string) => ({ data: f === "is_orbis_admin" ? banco.admin : null, error: null }),
      functions: { invoke: async () => ({ data: null, error: null }) },
      auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    },
  };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, loading: false }) }));
vi.mock("@/components/TrialExpiredModal", () => ({ default: () => <p>PLANOS DA APPLE</p> }));

import PaywallGate from "./PaywallGate.ios";

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
const abrir = (em = "/") => render(<MemoryRouter initialEntries={[em]}><PaywallGate /></MemoryRouter>);
const bloqueou = () => screen.findByText("PLANOS DA APPLE");
const liberou = async () => { await waitFor(() => expect(banco.lidas).toBeGreaterThan(0)); await new Promise((r) => setTimeout(r, 30)); expect(screen.queryByText("PLANOS DA APPLE")).toBeNull(); };

describe("iPhone: who gets in", () => {
  beforeEach(() => {
    banco.perfil = { plan_status: "expired", is_demo: false, billing_exempt: false, is_trial_active: false, trial_end: "2026-01-04", created_at: dia(-300) };
    banco.assinatura = null; banco.admin = false; banco.lidas = 0;
  });

  it("plan bought on the site: straight in", async () => {
    banco.perfil.plan_status = "active";
    banco.assinatura = { provider: "hotmart", status: "active", grace_until: dia(20) };
    abrir(); await liberou();
  });
  it("plan bought on the site, the profile not updated yet: the subscription decides, in", async () => {
    banco.assinatura = { provider: "hotmart", status: "active", grace_until: dia(20) };
    abrir(); await liberou();
  });
  it("plan bought through Apple: in", async () => {
    banco.assinatura = { provider: "apple", status: "active", grace_until: dia(3) };
    abrir(); await liberou();
  });
  it("trial over and no plan: Apple's plans", async () => {
    abrir(); expect(await bloqueou()).toBeInTheDocument();
  });
  it("plan of the site that ended: Apple's plans", async () => {
    banco.assinatura = { provider: "hotmart", status: "past_due", grace_until: dia(-1) };
    abrir(); expect(await bloqueou()).toBeInTheDocument();
  });
  it("the account, the plans and the legal texts open even without a plan", async () => {
    for (const em of ["/my-account", "/planos", "/privacidade", "/termos", "/settings"]) { banco.lidas = 0; const { unmount } = abrir(em); await liberou(); unmount(); }
  });
});
