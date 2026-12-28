/* App Store 2.5.19 (09/12 and 28/12/2026): scripts/pacote-ios.mjs removes the team web sites from the iPhone
   package and fails the build if any of them, or code of a screen the app does not have, is still inside. */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const rodar = (modo: string, dir: string) => {
  try {
    return { ok: true, out: execFileSync("node", ["scripts/pacote-ios.mjs", modo, dir], { encoding: "utf8", stdio: "pipe" }) };
  } catch (e) {
    return { ok: false, out: String((e as { stderr?: string }).stderr ?? e) };
  }
};

function pacote(arquivos: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "pacote-ios-"));
  for (const [nome, txt] of Object.entries(arquivos)) {
    mkdirSync(join(dir, nome, ".."), { recursive: true });
    writeFileSync(join(dir, nome), txt);
  }
  return dir;
}

describe("pacote-ios", () => {
  it("a package with the CRM site or X1 code fails the check", () => {
    const dir = pacote({ "index.html": "<html></html>", "crm-admin-cofre.js": "cofre", "assets/a.js": 'from("x1_wallets")' });
    const r = rodar("conferir", dir);
    expect(r.ok).toBe(false);
    expect(r.out).toContain("crm-admin-cofre.js");
    expect(r.out).toContain("x1_wallet");
  });

  it.each([
    "https://pay.hotmart.com/N1", "consumer.hotmart.com", "assinatura_caminho", "renovacao_pix_pendente", "mp-callback", "pb-callback", "cobranca-criar",
    "competition_winners", "get_user_winnings", "Total ganho", "LEVA O PRÊMIO", "x1_challenges", "x1_deposit_requests", "x1-proofs", "stakes_amount", "valendo dinheiro",
    "cla_painel", "conta_teste_zerar", "is_orbis_crm", "VantFocus", "com.apple.developer.family-controls",
  ])("code of a screen the iPhone app does not have fails the check: %s", (nome) => {
    expect(rodar("conferir", pacote({ "index.html": "<html></html>", "assets/a.js": `a("${nome}")` })).ok).toBe(false);
  });

  it("the plan bought outside the app is still recognised: its status names are allowed", () => {
    expect(rodar("conferir", pacote({ "index.html": "<html></html>", "assets/a.js": 'case"hotmart_ativa":s.hotmart_subscription_id' })).ok).toBe(true);
  });

  it("app: reads the finished app, binaries and extensions included", () => {
    const limpo = { "public/index.html": "<html></html>", "public/assets/a.js": 'e(R,{path:"/ranking"})', "App": "binary", "PlugIns/VantQuick.appex/VantQuick": "binary" };
    const r = rodar("app", pacote(limpo));
    expect(r.ok).toBe(true);
    expect(r.out).toContain("addresses: /ranking");
    expect(rodar("app", pacote({ ...limpo, "App": "\0\x01VantFocusPlugin\0" })).out).toContain('"VantFocus" found in App');
    expect(rodar("app", pacote({ ...limpo, "PlugIns/Outra.appex/Outra": "x" })).out).toContain("Outra.appex");
    expect(rodar("app", pacote({ ...limpo, "public/crm.html": "" })).out).toContain("web-only file in the package: public/crm.html");
  });

  it("limpar removes the team sites and keeps the app", () => {
    const dir = pacote({ "index.html": "<html><!-- note for the team --></html>", "vant-focus-emblema.png": "", "crm.html": "", "crm-admin-reembolsos.js": "", "parceiro.html": "", "equipe/paulo.jpg": "", "assets/app.js": "ok" });
    expect(rodar("limpar", dir).ok).toBe(true);
    expect(existsSync(join(dir, "crm.html"))).toBe(false);
    expect(existsSync(join(dir, "crm-admin-reembolsos.js"))).toBe(false);
    expect(existsSync(join(dir, "equipe/paulo.jpg"))).toBe(false);
    expect(existsSync(join(dir, "vant-focus-emblema.png"))).toBe(false);
    expect(readFileSync(join(dir, "index.html"), "utf8")).toBe("<html></html>");
    expect(rodar("conferir", dir).ok).toBe(true);
  });
});
