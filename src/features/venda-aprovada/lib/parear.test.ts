import { describe, expect, it } from "vitest";
import { novasAprovadas, parear, vendasPixDaSessao } from "./parear";

const v = (id: string, valor: number, hhmm: string) => ({ id, valor, em: `2026-12-18T${hhmm}:00-03:00` });

describe("parear: a Pix of the same value approves the oldest waiting sale", () => {
  it("approves a R$ 20 sale when R$ 20 lands 40 min later", () => {
    const p = parear([v("a", 20, "14:00")], [v("pix1", 20, "14:40")]);
    expect(p.get("a")).toBe("pix1");
  });

  it("never pairs different values", () => {
    expect(parear([v("a", 20, "14:00")], [v("pix1", 25, "14:10")]).size).toBe(0);
    expect(parear([v("a", 20, "14:00")], [v("pix1", 20.01, "14:10")]).size).toBe(0);
  });

  it("two R$ 20 sales and one R$ 20 Pix: only the earlier sale is approved", () => {
    const p = parear([v("b", 20, "14:30"), v("a", 20, "14:00")], [v("pix1", 20, "14:45")]);
    expect([...p.entries()]).toEqual([["a", "pix1"]]);
  });

  it("same-value Pix are not duplicates: two Pix approve two sales", () => {
    const p = parear([v("a", 20, "14:00"), v("b", 20, "14:05")], [v("p1", 20, "14:20"), v("p2", 20, "14:21")]);
    expect(p.get("a")).toBe("p1");
    expect(p.get("b")).toBe("p2");
  });

  it("ignores a Pix from long before the sale, or more than 6 h after", () => {
    expect(parear([v("a", 20, "14:00")], [v("p", 20, "13:40")]).size).toBe(0);
    expect(parear([v("a", 20, "08:00")], [v("p", 20, "14:30")]).size).toBe(0);
  });

  it("accepts a Pix up to 10 min before the tap (vendor taps after the customer paid)", () => {
    expect(parear([v("a", 20, "14:00")], [v("p", 20, "13:52")]).get("a")).toBe("p");
  });
});

describe("novasAprovadas: plim-plim only for sales approved since the last look", () => {
  it("returns only the new ones", () => {
    expect(novasAprovadas(new Set(["a"]), new Map([["a", "p1"], ["b", "p2"]]))).toEqual(["b"]);
  });
});

describe("vendasPixDaSessao", () => {
  it("keeps only Pix sales with an id, a value and a time", () => {
    const linhas = [
      { id: "1", amount: 20, method: "pix", created_at: "2026-12-18T17:00:00Z" },
      { id: "2", amount: 15, method: "dinheiro", created_at: "2026-12-18T17:01:00Z" },
      { id: "3", amount: 0, method: "pix", created_at: "2026-12-18T17:02:00Z" },
      null,
    ];
    expect(vendasPixDaSessao(linhas)).toEqual([{ id: "1", valor: 20, em: "2026-12-18T17:00:00Z" }]);
  });
});
