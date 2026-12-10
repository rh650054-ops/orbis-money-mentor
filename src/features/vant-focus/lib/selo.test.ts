import { describe, expect, it } from "vitest";
import { precisaApresentacao, seloFoco } from "./regras";
import type { EstadoFoco } from "../api/ponte";

const base = { disponivel: true, autorizacao: "aprovado", apps: 3, categorias: 0, sites: 0, ativo: true } as unknown as EstadoFoco;
const o = { ligado: true, emergencia: false };

describe("VANT Focus seal during the DEFCON (4 states)", () => {
  it("blocking → ativo; temporary access → temporario", () => {
    expect(seloFoco(base, o)).toBe("ativo");
    expect(seloFoco({ ...base, liberadoAte: Date.now() + 60_000 } as EstadoFoco, o)).toBe("temporario");
  });
  it("permission taken away with Focus on for the account → revogado; Focus off → nothing", () => {
    const r = { ...base, ativo: false, autorizacao: "revogado" } as EstadoFoco;
    expect(seloFoco(r, o)).toBe("revogado");
    expect(seloFoco(r, { ligado: false, emergencia: false })).toBe("inativo");
  });
  it("emergency exit → desligado; web → nothing", () => {
    expect(seloFoco({ ...base, ativo: false } as EstadoFoco, { ligado: true, emergencia: true })).toBe("desligado");
    expect(seloFoco({ ...base, disponivel: false } as EstadoFoco, o)).toBeNull();
  });
  it("the onboarding shows only while the permission was never asked", () => {
    expect(precisaApresentacao({ ...base, autorizacao: "pendente" } as EstadoFoco)).toBe(true);
    expect(precisaApresentacao(base)).toBe(false);
    expect(precisaApresentacao({ ...base, autorizacao: "revogado" } as EstadoFoco)).toBe(false);
  });

  it("10/12: o selo nunca some durante o DEFCON (Focus desligado oferece ativar)", () => {
    const parado = { ...base, ativo: false } as EstadoFoco;
    expect(seloFoco(parado, { ligado: false, emergencia: false })).toBe("inativo");
    expect(seloFoco({ ...parado, apps: 0, categorias: 0, sites: 0 } as EstadoFoco, { ligado: true, emergencia: false })).toBe("inativo");
    expect(seloFoco({ ...parado, autorizacao: "pendente" } as EstadoFoco, { ligado: true, emergencia: false })).toBe("inativo");
    expect(seloFoco(parado, { ligado: true, emergencia: false })).toBe("aguardando");
  });
});
