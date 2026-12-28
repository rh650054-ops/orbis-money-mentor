/* The iPhone app compiles `.ios.ts(x)` files in place of the modules next to them (scripts/irmaos-iphone.ts). */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { arquivoDoIphone, nomesDoIphone } from "../../scripts/irmaos-iphone";

const SRC = resolve(__dirname, "..");
const todos = (readdirSync(SRC, { recursive: true }) as string[]).map((p) => p.replaceAll("\\", "/"));
const irmaos = todos.filter((p) => /\.ios\.tsx?$/.test(p));

describe("iPhone files", () => {
  it("every .ios file stands for a module that exists", () => {
    expect(irmaos.length).toBeGreaterThan(10);
    for (const p of irmaos) {
      const base = join(SRC, p.replace(/\.ios\.tsx?$/, ""));
      expect([".ts", ".tsx"].some((f) => existsSync(base + f)), p).toBe(true);
    }
  });

  it("the iPhone build takes the .ios file; who asks for it from inside that file gets the original", () => {
    const original = join(SRC, "shared/lib/checkout.ts"), irmao = join(SRC, "shared/lib/checkout.ios.ts");
    expect(arquivoDoIphone(original, join(SRC, "pages/Auth.tsx"))).toBe(irmao);
    expect(arquivoDoIphone(original, irmao)).toBe(original);
    expect(arquivoDoIphone(irmao)).toBe(irmao);
    expect(arquivoDoIphone(join(SRC, "pages/Auth.tsx"))).toBe(join(SRC, "pages/Auth.tsx"));
  });

  it("nothing of the site names a .ios file, so the site never carries one", () => {
    const quem = todos.filter((p) => /\.tsx?$/.test(p) && !/\.(ios|test)\.tsx?$/.test(p)).filter((p) => /from "[^"]+\.ios"/.test(readFileSync(join(SRC, p), "utf8")));
    expect(quem).toEqual([]);
  });

  it("two screens are named after what the person sees", () => {
    expect(nomesDoIphone({ name: "Rewards" })).toBe("assets/Patentes-[hash].js");
    expect(nomesDoIphone({ name: "Chat" })).toBe("assets/[name]-[hash].js");
  });
});

/** Addresses of the site that the iPhone app does not have, and why. */
const FORA = [
  "/admin/*", "/caixa", "/bilhete",                     // team and partners
  "/assinar", "/payment", "/benefits", "/install",      // the site's sale and installation
  "/mp/retorno", "/pb/retorno", "/cobrar",              // payment returns and Pix charges
  "/entrar", "/suporte", "/excluir-conta",              // pages the stores and the old address open in a browser
  "/transactions", "/meu-extrato", "/bank-connections", "/products/ficha", // old screens with no button
];

describe("iPhone addresses", () => {
  const rotas = (f: string) => new Set([...readFileSync(join(SRC, "app", f), "utf8").matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]));
  const site = rotas("router.tsx"), iphone = rotas("router.ios.tsx");
  it("a new address of the site has to be put in the iPhone app or in the list of what stays out", () => {
    expect([...site].filter((r) => !iphone.has(r)).sort()).toEqual([...FORA].sort());
    expect([...iphone].filter((r) => !site.has(r))).toEqual([]);
  });
});
