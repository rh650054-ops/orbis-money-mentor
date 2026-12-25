/* The iPhone stand-in must offer exactly the same names as the web module, or the iOS build would break. */
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import * as web from "./index";
import * as ios from "./index.ios";

describe("so-web (web-only modules)", () => {
  it("the iPhone stand-in exports the same names as the web module", () => {
    expect(Object.keys(ios).sort()).toEqual(Object.keys(web).sort());
  });

  it("the iPhone has the same X1 as the web, and no Competitions, Indica or clan", () => {
    const rotas = (m: typeof web | typeof ios) => m.rotasSoWeb().map((r) => (r.props as { path: string }).path);
    expect([ios.TEM_X1, ios.TEM_COMPETICOES, ios.TEM_INDICA, ios.TEM_CLA, ios.TEM_PREMIO]).toEqual([true, false, false, false, false]);
    expect(rotas(ios)).toEqual(rotas(web).filter((p) => p.startsWith("/x1")));
    expect([ios.X1ConviteGlobal, ios.DefconX1Live, ios.VizinhosCard, ios.useX1DefconAlert]).toEqual([web.X1ConviteGlobal, web.DefconX1Live, web.VizinhosCard, web.useX1DefconAlert]);
    expect(ios.IndicaAtalho()).toBeNull();
    expect([ios.ClaAvisoHome({ userId: "u" }), ios.ClaFaixaFoco({ userId: "u", vendido: 0 }), ios.ClaLinkPendente(), ios.ClaSelo({ userId: "u" })]).toEqual([null, null, null, null]);
  });

  it("the web keeps the X1, the Competitions page and Indica routes", () => {
    expect(web.TEM_X1).toBe(true);
    const paths = web.rotasSoWeb().map((r) => (r.props as { path: string }).path);
    expect(paths).toEqual(expect.arrayContaining(["/x1", "/x1/carteira", "/competitions", "/indica", "/cla", "/cla/ranking"]));
  });
});
