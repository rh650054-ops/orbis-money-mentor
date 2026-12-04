import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* 03/12 (Rick): popups whose content is taller than a small phone (or a phone with the keyboard
   open) must scroll, or their buttons end up off-screen. The shared dialog already scrolls
   (max-h 88dvh + overflow-y-auto); a screen that passes overflow-hidden switches that off. */
const ler = (f: string) => readFileSync(f, "utf8");
const classeDoConteudo = (src: string) =>
  [...src.matchAll(/<DialogContent\b[\s\S]*?className="([^"]*)"/g)].map((m) => m[1]);

describe("popups rolam em celular pequeno", () => {
  it.each([
    "src/components/EditPlanningModal.tsx",
    "src/components/CardRegistrationModal.tsx",
    "src/components/DayStartPopup.tsx",
  ])("%s não desliga a rolagem do popup", (f) => {
    const classes = classeDoConteudo(ler(f));
    expect(classes.length).toBeGreaterThan(0);
    for (const c of classes) {
      expect(c).not.toMatch(/(^|\s)overflow-hidden(\s|$)/);
      expect(c).toMatch(/overflow-y-auto/);
    }
  });

  it("aceite dos Termos: a camada rola e o cartão não fica preso ao rodapé", () => {
    const src = ler("src/components/AceiteTermosModal.tsx");
    expect(src).toMatch(/fixed inset-0 z-\[95\][^"]*overflow-y-auto/);
    expect(src).toMatch(/max-w-md mt-auto sm:my-auto shrink-0/);
  });
});
