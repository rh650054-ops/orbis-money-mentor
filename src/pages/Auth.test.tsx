/* Sign-up with a phone or an e-mail that already has an account (Rick, 01/01/2027): it says so at once and no login is
   created. The owner, with the right CPF and password, goes into the account they already have. Fictional data. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Auth from "./Auth";

const m = vi.hoisted(() => ({
  checagem: { data: null as string | null, error: null as { message: string } | null },
  dono: null as { id: string } | null, perfil: null as { cpf: string } | null,
  rpc: vi.fn(), signUp: vi.fn(), entrar: vi.fn(), gravou: vi.fn(), toast: vi.fn(), erro: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => { m.rpc(fn, args); return Promise.resolve(m.checagem); },
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      getSession: () => Promise.resolve({ data: { session: null } }),
      signUp: (v: unknown) => { m.signUp(v); return Promise.resolve({ data: { user: { id: "nova" } }, error: null }); },
      signInWithPassword: (v: unknown) => { m.entrar(v); return Promise.resolve({ data: { user: m.dono }, error: m.dono ? null : { message: "Invalid login credentials" } }); },
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: m.perfil }) }) }),
      upsert: (v: unknown) => { m.gravou(v); return Promise.resolve({ error: null }); },
    }),
  },
}));
vi.mock("@/shared/hooks/use-toast", () => ({ useToast: () => ({ toast: m.toast }) }));
vi.mock("@/shared/hooks/use-brazil-cities", () => ({ useBrazilCities: () => ({ cities: ["Cotia"], loading: false }) }));
vi.mock("@/shared/lib/avisar", () => ({ avisar: { erro: m.erro, silencioso: vi.fn(), usuario: vi.fn() } }));
vi.mock("@/features/comeco", () => ({ lerEstadoDoComeco: () => Promise.resolve(null) }));
vi.mock("@/components/jornada/conta-teste", () => ({ zerarSeContaTeste: () => Promise.resolve(false) }));
vi.mock("@/shared/lib/demo-primeiro-acesso", () => ({ demoNoPrimeiroAcesso: () => Promise.resolve(false) }));

const cadastrar = () => {
  const { container } = render(
    <MemoryRouter initialEntries={["/auth"]}>
      <Routes><Route path="/auth" element={<Auth />} /><Route path="/" element={<p>início</p>} /><Route path="/onboarding-novo" element={<p>começo</p>} /></Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText(/Cadastre-se/));
  const por = (id: string, v: string) => fireEvent.change(container.querySelector(`#${id}`)!, { target: { value: v } });
  por("name", "Vendedor Teste"); por("cpf", "52998224725"); por("password", "senha-de-teste"); por("phone", "11955550105");
  fireEvent.change(screen.getByLabelText("Estado (UF)"), { target: { value: "SP" } });
  fireEvent.change(screen.getByLabelText("Cidade"), { target: { value: "Cotia" } });
  fireEvent.submit(container.querySelector("form")!);
};
const aviso = () => m.toast.mock.calls.map((c) => (c[0] as { description?: string }).description).join(" ");

describe("cadastro: telefone ou e-mail que já tem conta", () => {
  beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); localStorage.clear(); m.checagem = { data: null, error: null }; m.dono = null; m.perfil = null; });

  it.each([["phone", "telefone"], ["email", "e-mail"]])("%s repetido: avisa na hora e não cria o login", async (campo, nome) => {
    m.checagem = { data: campo, error: null };
    cadastrar();
    await waitFor(() => expect(aviso()).toContain(`Já existe uma conta com esse ${nome}`));
    expect(m.signUp).not.toHaveBeenCalled();
    expect(m.gravou).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("orbis_signup_novo")).toBeNull();
  });

  it("é o dono, com CPF e senha certos: entra na conta que já tem", async () => {
    m.checagem = { data: "phone", error: null }; m.dono = { id: "antiga" }; m.perfil = { cpf: "52998224725" };
    cadastrar();
    expect(await screen.findByText("início")).toBeInTheDocument();
    expect(m.signUp).not.toHaveBeenCalled();
    expect(m.gravou).not.toHaveBeenCalled();
  });

  it("login certo mas sem cadastro completo: o telefone é de outra pessoa, então avisa", async () => {
    m.checagem = { data: "phone", error: null }; m.dono = { id: "sem-perfil" };
    cadastrar();
    await waitFor(() => expect(aviso()).toContain("Já existe uma conta com esse telefone"));
    expect(m.gravou).not.toHaveBeenCalled();
  });

  it("dados novos: cria a conta, com a pergunta que o banco entende", async () => {
    cadastrar();
    expect(await screen.findByText("começo")).toBeInTheDocument();
    expect(m.rpc).toHaveBeenCalledWith("check_signup_available", { p_phone: "11955550105", p_email: null });
    expect(m.signUp).toHaveBeenCalledTimes(1);
    expect(m.gravou).toHaveBeenCalledTimes(1);
  });

  it("a checagem falhou: o cadastro segue, mas a falha fica registrada", async () => {
    m.checagem = { data: null, error: { message: "Could not choose the best candidate function" } };
    cadastrar();
    expect(await screen.findByText("começo")).toBeInTheDocument();
    expect(m.erro).toHaveBeenCalledWith(expect.stringContaining("repetidos"), m.checagem.error);
  });
});
