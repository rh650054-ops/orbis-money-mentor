import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* "Tô vendendo, mas não entrei no rank" (Rick, 02/01/2027). Na sessão do VANT Quick o celular só
   manda a venda: quem escreve o dia e o ranking é o servidor. Este teste segura as duas pontas. */
const chamadas = vi.hoisted(() => ({ rpc: [] as string[], tabelas: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: vi.fn(async (nome: string) => { chamadas.rpc.push(nome); return { error: null }; }),
    from: vi.fn((t: string) => { chamadas.tabelas.push(t); throw new Error(`escreveu em ${t}`); }),
  },
}));
import { subirLancamento } from "@/shared/lib/livro-defcon";

const migracao = readFileSync(resolve(__dirname, "../../supabase/migrations/20270102150000_ranking_entra_com_a_venda.sql"), "utf8");

beforeEach(() => { chamadas.rpc = []; chamadas.tabelas = []; });

describe("a venda põe o vendedor no ranking", () => {
  it("na sessão do Quick o app só lança a venda: não toca no dia nem no ranking", async () => {
    const ok = await subirLancamento({ id: "v1", tipo: "venda", sessao: "s1", plano: "p1", bloco: 0, valor: 25, metodo: "dinheiro", criadoEm: "2027-01-02T12:00:00Z" });
    expect(ok).toBe(true);
    expect(chamadas).toEqual({ rpc: ["defcon_lancar"], tabelas: [] });
  });

  it("por isso o servidor cria o lugar do mês a cada venda, em qualquer versão do app", () => {
    expect(migracao).toMatch(/create trigger trg_ranking_venda_entrou after insert or update[\s\S]*on public\.daily_sales/);
    expect(migracao).toMatch(/not coalesce\(p\.ranking_hidden, false\) and not coalesce\(p\.ranking_oculto, false\)/);
  });
});
