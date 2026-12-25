/* App Store 2.5.19 (09/12/2026): scripts/pacote-ios.mjs removes the team web sites from the iPhone
   package and fails the build if any of them, or any X1 money code, is still inside. */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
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
  it("a package with the CRM site or X1 money code fails the check", () => {
    const dir = pacote({ "index.html": "<html></html>", "crm-admin-cofre.js": "cofre", "assets/a.js": 'from("x1_wallets")' });
    const r = rodar("conferir", dir);
    expect(r.ok).toBe(false);
    expect(r.out).toContain("crm-admin-cofre.js");
    expect(r.out).toContain("x1_wallet");
  });

  it.each(["x1_deposit_requests", "x1_request_withdraw", "x1_mark_paid", "x1_mp_payments", "x1-proofs", "stakes_amount", "prize_amount", "verificar-deposito", "valendo dinheiro"])("the X1 is allowed, but not with money: %s", (nome) => {
    expect(rodar("conferir", pacote({ "index.html": "<html></html>", "assets/x1.js": 'rpc("x1_lutar");from("x1_challenges")' })).ok).toBe(true);
    expect(rodar("conferir", pacote({ "index.html": "<html></html>", "assets/x1.js": `a("${nome}")` })).ok).toBe(false);
  });

  it("limpar removes the team sites and keeps the app", () => {
    const dir = pacote({ "index.html": "<html></html>", "crm.html": "", "crm-admin-reembolsos.js": "", "parceiro.html": "", "equipe/paulo.jpg": "", "assets/app.js": "ok" });
    expect(rodar("limpar", dir).ok).toBe(true);
    expect(existsSync(join(dir, "crm.html"))).toBe(false);
    expect(existsSync(join(dir, "crm-admin-reembolsos.js"))).toBe(false);
    expect(existsSync(join(dir, "equipe/paulo.jpg"))).toBe(false);
    expect(existsSync(join(dir, "index.html"))).toBe(true);
    expect(rodar("conferir", dir).ok).toBe(true);
  });
});
