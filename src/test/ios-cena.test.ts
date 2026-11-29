import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/* With scenes, SceneDelegate builds the iOS window, not Main.storyboard. Builds 29 and 30 shipped
   with SceneDelegate creating a plain CAPBridgeViewController: MainViewController never ran, so the
   VANT Quick plugin was never registered and the edge swipe never existed. This keeps it fixed. */
const ler = (p: string) => readFileSync(resolve(__dirname, "../..", p), "utf8");

describe("iOS window root", () => {
  it("SceneDelegate builds MainViewController (plugin + back gesture), never a plain Capacitor one", () => {
    const cena = ler("ios/App/App/SceneDelegate.swift");
    expect(cena).toMatch(/rootViewController\s*=\s*MainViewController\(\)/);
    expect(cena).not.toMatch(/rootViewController\s*=\s*CAPBridgeViewController\(\)/);
  });

  it("MainViewController registers VANT Quick and turns the back gesture on", () => {
    const vc = ler("ios/App/App/MainViewController.swift");
    expect(vc).toMatch(/registerPluginInstance\(VantQuickPlugin\(\)\)/);
    expect(vc).toMatch(/allowsBackForwardNavigationGestures\s*=\s*true/);
  });

  it("the storyboard agrees (in case a future change moves the root back to it)", () => {
    expect(ler("ios/App/App/Base.lproj/Main.storyboard")).toMatch(/customClass="MainViewController"/);
  });
});

describe("VANT Focus base (29/11/2026)", () => {
  it("MainViewController also registers VANT Focus, VANT Quick stays", () => {
    const vc = ler("ios/App/App/MainViewController.swift");
    expect(vc).toMatch(/registerPluginInstance\(VantQuickPlugin\(\)\)/);
    expect(vc).toMatch(/registerPluginInstance\(VantFocusPlugin\(\)\)/);
  });

  it("app and the three extensions carry Family Controls and the shared App Group; VANT Quick unchanged", () => {
    for (const f of ["App/App.entitlements", "VantFocusMonitor/VantFocusMonitor.entitlements", "VantFocusEscudo/VantFocusEscudo.entitlements", "VantFocusAcao/VantFocusAcao.entitlements"]) {
      const e = ler(`ios/App/${f}`);
      expect(e, f).toMatch(/com\.apple\.developer\.family-controls<\/key>\s*<true\/>/);
      expect(e, f).toMatch(/group\.app\.vant\.vendas/);
    }
    expect(ler("ios/App/VantQuick/VantQuick.entitlements")).not.toMatch(/family-controls/);
  });

  it("each extension declares its Screen Time extension point and principal class", () => {
    const esperado: Record<string, [string, string]> = {
      VantFocusMonitor: ["com.apple.deviceactivity.monitor-extension", "FocoMonitor"],
      VantFocusEscudo: ["com.apple.ManagedSettingsUI.shield-configuration-service", "FocoEscudo"],
      VantFocusAcao: ["com.apple.ManagedSettings.shield-action-service", "FocoAcao"],
    };
    for (const [alvo, [ponto, classe]] of Object.entries(esperado)) {
      const p = ler(`ios/App/${alvo}/Info.plist`);
      expect(p).toContain(`<string>${ponto}</string>`);
      expect(p).toContain(`<string>$(PRODUCT_MODULE_NAME).${classe}</string>`);
    }
  });

  it("the project builds the extensions with their final bundle ids and embeds them in the app", () => {
    const pbx = ler("ios/App/App.xcodeproj/project.pbxproj");
    for (const b of ["app.vant.vendas.focus.monitor", "app.vant.vendas.focus.escudo", "app.vant.vendas.focus.acao"]) expect(pbx).toContain(`PRODUCT_BUNDLE_IDENTIFIER = ${b};`);
    for (const x of ["VantFocusMonitor", "VantFocusEscudo", "VantFocusAcao"]) expect(pbx).toContain(`${x}.appex in Embed Foundation Extensions`);
    expect(pbx).toContain("VantQuick.appex in Embed Foundation Extensions");
  });
});
