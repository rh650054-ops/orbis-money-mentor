/* App Store 2.5.19 (09/12/2026): the iPhone stand-in must offer exactly the same names as the web
   module, with nothing behind them, or the iOS build would break or keep a piece of the X1. */
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import * as web from "./index";
import * as ios from "./index.ios";

describe("so-web (web-only modules)", () => {
  it("the iPhone stand-in exports the same names as the web module", () => {
    expect(Object.keys(ios).sort()).toEqual(Object.keys(web).sort());
  });

  it("on the iPhone there is no X1, no Indica and no route for them", () => {
    expect(ios.TEM_X1).toBe(false);
    expect(ios.TEM_INDICA).toBe(false);
    expect(ios.rotasSoWeb()).toBeNull();
    expect(ios.X1ConviteGlobal()).toBeNull();
    expect(ios.IndicaAtalho()).toBeNull();
    expect(ios.useX1DefconAlert("u", true)).toBeUndefined();
    expect(ios.TEM_CLA).toBe(false);
    expect([ios.ClaAvisoHome({ userId: "u" }), ios.ClaFaixaFoco({ userId: "u", vendido: 0 }), ios.ClaLinkPendente(), ios.ClaSelo({ userId: "u" })]).toEqual([null, null, null, null]);
  });

  it("the web keeps the X1, the Competitions page and Indica routes", () => {
    expect(web.TEM_X1).toBe(true);
    const paths = web.rotasSoWeb().map((r) => (r.props as { path: string }).path);
    expect(paths).toEqual(expect.arrayContaining(["/x1", "/x1/carteira", "/competitions", "/indica", "/cla", "/cla/ranking"]));
  });
});
