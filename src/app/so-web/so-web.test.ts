/* The iPhone stand-in must offer exactly the same names as the web module, or the iOS build would break. */
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import * as web from "./index";
import * as ios from "./index.ios";

describe("so-web (web-only modules)", () => {
  it("the iPhone stand-in exports the same names as the web module", () => {
    expect(Object.keys(ios).sort()).toEqual(Object.keys(web).sort());
  });

  it("the iPhone has no X1, clan, Competitions, Indica or prize: no address, nothing drawn", () => {
    expect([ios.TEM_X1, ios.TEM_COMPETICOES, ios.TEM_INDICA, ios.TEM_CLA, ios.TEM_PREMIO, ios.TEM_BILHETE, ios.TEM_CAIXA]).toEqual(Array(7).fill(false));
    expect(ios.rotasSoWeb()).toBeNull();
    expect([ios.IndicaAtalho(), ios.X1ConviteGlobal(), ios.ClaLinkPendente(), ios.WeeklyChallengeTicket()]).toEqual([null, null, null, null]);
    expect(ios.isWeeklyTicketPending()).toBe(false);
  });

  it("the web keeps the X1, the Competitions page and Indica routes", () => {
    expect(web.TEM_X1).toBe(true);
    const paths = web.rotasSoWeb().map((r) => (r.props as { path: string }).path);
    expect(paths).toEqual(expect.arrayContaining(["/x1", "/x1/carteira", "/competitions", "/indica"]));
  });
});
