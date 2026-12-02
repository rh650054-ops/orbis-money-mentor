// The iPhone shield is native Swift (compiled only on the macOS CI). This pins the approved build 41
// copy and look in the source so a later edit cannot silently drift from what Rick signed off.
import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const escudo = readFileSync("ios/App/VantFocusEscudo/FocoEscudo.swift", "utf8");
const acao = readFileSync("ios/App/VantFocusAcao/FocoAcao.swift", "utf8");
const projeto = readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8");

describe("VANT Focus shield (build 41, approved by Rick on 01/12)", () => {
  it("deep black, no blur, VANT mark", () => {
    expect(escudo).toContain("backgroundBlurStyle: nil");
    expect(escudo).toMatch(/0\.031, green: 0\.031, blue: 0\.031, alpha: 1/);
    for (const f of ["foco-marca.png", "foco-marca@2x.png", "foco-marca@3x.png"]) {
      expect(existsSync(`ios/App/VantFocusEscudo/${f}`)).toBe(true);
      expect(projeto).toContain(`${f} in Resources`);
    }
  });
  it("approved copy", () => {
    expect(escudo).toContain('"Sua missão ainda não terminou"');
    expect(escudo).toContain("enquanto o DEFCON estiver ativo.");
    expect(escudo).toContain('"Voltar a vender"');
  });
  it("secondary button has three states and the action redraws the shield", () => {
    for (const t of ['"Pedir acesso"', '"Pedido enviado · veja a notificação"', '"Peça acesso no app VANT"']) expect(escudo).toContain(t);
    expect(acao).toContain("fim(.defer)");
    expect(acao).toContain("Pedido de acesso · ");
  });
  it("the shield reads the same App Group keys the app writes", () => {
    const armazem = readFileSync("ios/App/VantFocusCompartilhado/FocoArmazem.swift", "utf8");
    for (const k of ["focus.avisos", "focus.pedidoAcesso", "focus.pedidoApp", "focus.nomes"]) {
      expect(armazem).toContain(`"${k}"`);
      expect(escudo).toContain(`"${k}"`);
    }
  });
});
