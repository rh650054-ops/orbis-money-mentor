import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/* 28/11/2026 (Rick, iPhone): lock screen R$ 120,00, Dynamic Island R$ 0,00, same session.
   The BEHAVIOUR (out-of-order answers, block change, new session, pause, reversal) is tested in
   plain Swift on the macOS runner: ios/VantQuickTestes/main.swift, run by ios-compila.yml.
   These checks only keep the WIRING in place, which a source scan can see and the Swift tests
   cannot: which code calls the tested rules, and that the names agree on both sides. */
const ler = (p: string) => readFileSync(resolve(__dirname, "../..", p), "utf8");
const atividade = ler("ios/App/VantQuick/DefconAtividade.swift");
const intents = ler("ios/App/VantQuickCompartilhado/QuickIntents.swift");
const servidor = ler("ios/App/VantQuickCompartilhado/QuickServidor.swift");
const plugin = ler("ios/App/App/VantQuickPlugin.swift");
const migracao = ler("supabase/migrations/20261128190000_vant_quick_painel_bloco.sql");
const ci = ler(".github/workflows/ios-compila.yml");

describe("Dynamic Island / lock screen wiring", () => {
  it("the island draws the block, the lock screen the day (layout unchanged)", () => {
    const ilha = atividade.slice(atividade.indexOf("dynamicIsland:"), atividade.indexOf(".keylineTint"));
    expect(ilha).toMatch(/ctx\.state\.faturamentoBloco/);
    expect(ilha).not.toMatch(/faturamentoDia/);
    expect(atividade.slice(atividade.indexOf("struct TelaBloqueada"))).toMatch(/s\.faturamentoDia/);
  });

  it("the server's panel and the iPhone use the same names (block + ordering stamp)", () => {
    for (const k of ["faturamentoBloco", "metaHora", "vendasBloco", "geradoEm"]) {
      expect(migracao).toMatch(new RegExp(`'${k}'`));
      expect(servidor).toMatch(new RegExp(`var ${k}: (Double|Int)\\?`));
    }
  });

  it("every server answer reaches the Live Activity through QuickOrdem.comServidor", () => {
    const aplicar = intents.slice(intents.indexOf("static func aplicar("), intents.indexOf("await atividade.update("));
    expect(aplicar).toMatch(/QuickOrdem\.comServidor\(e\.vista, p\)/);
    expect(aplicar).not.toMatch(/e\.faturamento\w* = p\./); // no field copied around the rules
  });

  it("the app's own write goes through QuickOrdem.comApp, and never lays the cached copy over it", () => {
    expect(plugin).toMatch(/QuickOrdem\.comApp\(atual\.vista, estado\.vista, interativo: true\)/);
    expect(plugin).not.toMatch(/painel: ps\.painel/);
    expect(plugin).toMatch(/sessao: d\["sessao"\] as\? String/);
  });

  it("every write of the widgets' cached panel goes through the ordering guard", () => {
    for (const f of ["ios/App/VantQuickCompartilhado/QuickIntents.swift", "ios/App/App/VantQuickPlugin.swift",
                     "ios/App/VantQuick/PainelWidget.swift", "ios/App/VantQuick/VendaRapidaWidget.swift"]) {
      expect(ler(f)).not.toMatch(/painelServidor = \.init\(/);
    }
  });

  /* 09/12/2026 (Rick): at 0:00 the lock screen kept "DEFCON ATIVO". The rule (what to draw at each
     moment, when to redraw, what the notification says) is QuickEstado, tested in plain Swift. */
  it("the Live Activity goes stale at the end of what counts down, and the views read it (0:00 bug)", () => {
    for (const fonte of [plugin, intents]) {
      expect(fonte).toMatch(/staleDate: QuickEstado\.prazo\(\w+\.vista, agora: Date\(\)\)/);
      expect(fonte).not.toMatch(/addingTimeInterval\(15 \* 60\)/); // the old "block's end + 15 min"
    }
    expect(atividade).toMatch(/TelaBloqueada\(s: ctx\.state, venceu: ctx\.isStale\)/);
    expect(atividade.match(/Cronometro\(s: ctx\.state, venceu: ctx\.isStale/g)).toHaveLength(3);
    expect(atividade).toMatch(/QuickEstado\.momento\(s\.vista, agora: Date\(\), venceu: venceu\)/);
    expect(atividade).not.toMatch(/"DEFCON ATIVO"/); // the header is QuickEstado's, never a fixed text
  });

  it("the block-end notification follows every write of the Live Activity, and its sounds are in the app", () => {
    expect(plugin).toMatch(/let vista = estado\.vista\n\s+Task \{ await QuickAviso\.acertarEmOrdem\(vista, doApp: true\) \}/); // the app's own writes
    expect(plugin).toMatch(/await QuickAviso\.acertarEmOrdem\(nil, doApp: true\)/);        // DEFCON over, sign-out
    expect(intents).toMatch(/await QuickAviso\.acertarEmOrdem\(e\.vista\)/);                // a tap's answer
    // its money is the most recent the phone has: the server's, the app's own, and the sales kept offline
    expect(intents).toMatch(/QuickEstado\.faturamentoParaAviso\(\$0, conta: QuickArmazem\.conta, app: QuickArmazem\.blocoDoApp, guardadas: QuickArmazem\.vendasGuardadas\)/);
    expect(intents).toMatch(/QuickEstado\.avisoFimDoBloco\(v, agora: Date\(\), faturamento: feito\.total, noAparelho: feito\.noAparelho\)/);
    expect(plugin).toMatch(/QuickArmazem\.blocoDoApp = \.init\(conta: conta, sessao: app\.sessao, bloco: app\.bloco, faturamento: app\.faturamentoBloco\)/);
    const projeto = ler("ios/App/App.xcodeproj/project.pbxproj");
    for (const som of ["vant-venda.wav", "vant-bloco.wav"]) {
      expect(intents).toContain(`"${som}"`);
      expect(projeto).toContain(`${som} in Resources`);
      expect(readFileSync(resolve(__dirname, "../..", "ios/App/App", som)).subarray(0, 4).toString()).toBe("RIFF");
    }
  });

  it("the sale sound of a lock screen tap plays only for a sale the server confirmed, and follows 'Sons'", () => {
    expect(intents).toMatch(/estado: "confirmada", texto: confirmada, ok: true, painel: painel, conta: conta, tocar: tipo == "venda"\)/);
    // that call, anunciar's parameter, its hand-over to aplicar and aplicar's parameter: nowhere else
    // (the late "did my tap land?" confirmation and the app's own writes stay silent)
    expect(intents.match(/tocar: /g)).toHaveLength(4);
    expect(intents).toMatch(/if tocar, QuickArmazem\.preferencias\.som \{/);
  });

  // 10/12 (homologation of build 48, P0): the offline sale is on disk before any network is tried
  it("a quick sale is written on the phone BEFORE any network, and nothing slow runs before its own send", () => {
    const toque = intents.slice(intents.indexOf("static func executar("), intents.indexOf("case .confirmada(let painel):"));
    expect(toque).toMatch(/QuickArmazem\.guardarEnviando\(v\)/);
    expect(toque.indexOf("guardarEnviando")).toBeLessThan(toque.indexOf("QuickServidor.enviar("));
    expect(toque).not.toMatch(/sincronizarFila\(\)|resolverDuvida\(\)/);
    expect(toque).toMatch(/tentativas: 2, prazo: 6/);
    const plugin = ler("ios/App/App/VantQuickPlugin.swift");
    expect(plugin).toMatch(/NWPathMonitor\(\)/);                       // connection back with the app open
    expect(plugin).toMatch(/for espera in \[3, 8, 20\]/);               // retries while the network comes up
    expect(intents).toMatch(/QuickFila\.sincronia\.rodar/);             // one sync at a time
  });

  // Rick, 09/12: "a mesma regra independentemente da conexão"
  it("a sale tapped after the block's hour is never kept for later: the phone answers as the server would", () => {
    const sem = intents.slice(intents.indexOf("case .inconclusiva:"), intents.indexOf("static func retrato("));
    expect(sem).toMatch(/if guardavel != nil, !QuickEstado\.podeGuardarToque\(atividade: vistaDaAtividade\(conta\), painel: painelDaConta\(conta\),/);
    // the refusal comes BEFORE the tap could join the queue; the copy written at the tap (10/12, so a
    // tap stopped by iOS is never lost) leaves at once, and anything left behind goes to review on the server
    expect(sem.indexOf("podeGuardarToque")).toBeLessThan(sem.indexOf("QuickArmazem.toqueSemResposta(id)"));
    expect(sem.slice(sem.indexOf("podeGuardarToque"), sem.indexOf("frase(\"bloco_concluido\")"))).toMatch(/QuickArmazem\.toqueRespondido\(id\)/);
    expect(sem).toMatch(/estado: "recusada", texto: QuickServidor\.frase\("bloco_concluido"\), ok: false, conta: conta\)/);
    // and the server sends what an older build did keep to review (never a block)
    const sql = ler("supabase/migrations/20261209140000_vant_quick_guardada_apos_bloco.sql");
    expect(sql).toMatch(/p_quando >= v_inicio \+ interval '1 hour' \+ interval '1 minute' then\s+v_motivo := 'bloco_concluido'/);
  });

  it("the app tells the phase to the iPhone with the names QuickFase knows", () => {
    const regras = ler("src/features/vant-quick/lib/regras.ts");
    for (const fase of ["bloco", "relatorio", "intervalo", "pausa", "encerrado"]) {
      expect(servidor).toMatch(new RegExp(`case ${fase}\\b`));
      expect(regras).toContain(`return "${fase}"`);
    }
    expect(plugin).toMatch(/fase: d\["fase"\] as\? String/);
  });

  it("Pix da confiança (test build): one tap opens the native keypad; no typing in the widget, nothing goes to the server", () => {
    const projeto = ler("ios/App/App.xcodeproj/project.pbxproj");
    expect(projeto.match(/QuickContato\.swift in Sources \*\/,/g)).toHaveLength(2);
    expect(projeto.match(/ConfiancaTela\.swift in Sources \*\/,/g)).toHaveLength(1); // the app only
    expect(ci).toMatch(/VantQuickCompartilhado\/QuickContato\.swift/);
    expect(ler("ios/App/VantQuick/VendaRapidaWidget.swift")).toMatch(/Link\(destination: QuickConfianca\.endereco\)/);
    // the lock screen (Rick, 26/12): the keypad opens by its BUTTON only. An address on the card would
    // belong to all of it, and any tap on the Quick would open the keypad again
    expect(atividade).not.toMatch(/\.widgetURL\(/);
    expect(atividade).toMatch(/Button\(intent: AbrirConfiancaIntent\(\)\)/);
    const abrir = intents.slice(intents.indexOf("struct AbrirConfiancaIntent"), intents.indexOf("enum QuickAcao"));
    expect(abrir).toMatch(/openAppWhenRun: Bool = true/);
    expect(abrir).not.toMatch(/QuickAcao|QuickServidor|QuickArmazem/); // registers nothing, keeps nothing on disk
    const cena = ler("ios/App/App/SceneDelegate.swift");
    expect(cena.match(/ConfiancaTela\.abrir\(em: /g)).toHaveLength(4); // the button; the home widget with the app closed and open; the simulator's picture
    expect(cena).toMatch(/sceneDidEnterBackground[^}]*ConfiancaTela\.sairDaTela\(\)/); // never waits for the next opening
    for (const f of ["ios/App/App/ConfiancaTela.swift", "ios/App/VantQuickCompartilhado/QuickContato.swift"]) expect(ler(f)).not.toMatch(/URLSession|QuickServidor/);
  });

  it("the CI check compiles and runs the Swift behaviour tests from the app's own files", () => {
    expect(ci).toMatch(/ios\/App\/VantQuickCompartilhado\/QuickServidor\.swift/);
    expect(ci).toMatch(/ios\/VantQuickTestes\/main\.swift/);
  });
});
