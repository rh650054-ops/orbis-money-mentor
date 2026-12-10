import Capacitor
import Foundation
import SwiftUI
import UIKit
import UserNotifications
import FamilyControls
import ManagedSettings

/// VANT Focus bridge (iPhone, base of 29/11/2026). Primitives only: what the seller sees and when the
/// DEFCON calls them is decided by the app (src/shared/lib/vant-focus.ts) after Rick's specification.
/// Needs iOS 16 (individual Screen Time authorization); below that, "disponivel" is false.
@objc(VantFocusPlugin)
public class VantFocusPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VantFocusPlugin"
    public let jsName = "VantFocus"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "autorizar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "escolherApps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "iniciar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liberar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "rebloquear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "encerrar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "eventos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "abrirAjustes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configurar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "escolherUm", returnType: CAPPluginReturnPromise)
    ]

    private var observador: NSObjectProtocol?

    override public func load() {
        // back in the app: an access that ended while the phone slept is closed here too
        observador = NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { _ in
            if #available(iOS 16.0, *) { Self.conferirPermissao(); FocoArmazem.reavaliar() }
        }
        if #available(iOS 16.0, *) { Self.conferirPermissao(); FocoArmazem.reavaliar() }
    }

    deinit { if let o = observador { NotificationCenter.default.removeObserver(o) } }

    @objc func estado(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        Self.conferirPermissao()
        call.resolve(Self.retrato())
    }

    /// 01/12: the seller took the Screen Time permission away (Settings): iOS drops the shield by itself;
    /// the session is closed here too, so it never comes back on its own if the permission is given again.
    @available(iOS 16.0, *)
    static func conferirPermissao() {
        // 05/12 (build 46): only a real refusal ends the session. Right after launch iOS can still report
        // .notDetermined for a permission given before; treating that as "taken away" closed the session
        // and locked the setup screen ("permissão retirada" with the picker disabled).
        if FocoArmazem.ativo && AuthorizationCenter.shared.authorizationStatus == .denied {
            FocoArmazem.encerrarTudo("permissao_revogada")
        }
        // Build 41: keep the shield's "ask for access" honest about notifications (on load / foreground).
        UNUserNotificationCenter.current().getNotificationSettings { cfg in
            FocoArmazem.avisosLigados = [UNAuthorizationStatus.authorized, .provisional, .ephemeral].contains(cfg.authorizationStatus)
        }
    }

    @available(iOS 16.0, *)
    static func retrato() -> [String: Any] {
        let s = FocoArmazem.selecao()
        let aut = Self.autorizacao()
        var r: [String: Any] = [
            "disponivel": true, "autorizacao": aut,
            "apps": s.applicationTokens.count, "categorias": s.categoryTokens.count, "sites": s.webDomainTokens.count,
            "ativo": FocoArmazem.ativo,
        ]
        if let ate = FocoArmazem.liberadoAte { r["liberadoAte"] = ate.timeIntervalSince1970 * 1000 }
        if let p = FocoArmazem.pedidoAcesso { r["pedidoAcesso"] = p.timeIntervalSince1970 * 1000 }
        r["pedidoUmApp"] = FocoArmazem.pedidoApp != nil
        r["liberadoUmApp"] = FocoArmazem.liberadoAte != nil && FocoArmazem.liberadoApp != nil
        return r
    }

    /// 01/12: four states: never asked ("pendente"), given ("aprovado"), refused ("negado") and given
    /// once then taken away in Settings ("revogado").
    @available(iOS 16.0, *)
    static func autorizacao() -> String {
        switch AuthorizationCenter.shared.authorizationStatus {
        case .approved: FocoArmazem.jaAprovado = true; return "aprovado"
        case .denied: return FocoArmazem.jaAprovado ? "revogado" : "negado"
        // 05/12: not decided yet (or not read yet after launch) is never "taken away": asking again is
        // silent when the permission was already given, and shows Apple's prompt otherwise
        default: return "pendente"
        }
    }

    /// 05/12: asks for the Screen Time permission when it is not decided (silent if it was given before)
    /// and answers the new state. A refusal is not asked again here (only Settings can undo it).
    @available(iOS 16.0, *)
    @MainActor static func garantirPermissao() async -> String {
        if AuthorizationCenter.shared.authorizationStatus == .notDetermined {
            try? await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        }
        return autorizacao()
    }

    /// The VANT page in the iPhone Settings (the public way in; Screen Time has no public link).
    @objc func abrirAjustes(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }

    /// 01/12: the setup screen, native so it can show the chosen apps with their real icons and names
    /// (Apple only draws them in native views). "ligado" (the DEFCON switch) comes in and goes back.
    @objc func configurar(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        let ligado = call.getBool("ligado") ?? true
        DispatchQueue.main.async {
            // 10/12: with the Focus on, the setup manages the apps only: it cannot switch the Focus off
            // or save an empty list (both used to drop every shield without a word)
            let emFoco = FocoArmazem.ativo
            let resposta = Resposta(call)
            weak var hostRef: UIViewController?
            let tela = FocoConfiguracao(selecao: FocoArmazem.selecao(), ligado: ligado, autorizacao: Self.autorizacao(), emFoco: emFoco,
                salvar: { s in FocoArmazem.salvarSelecao(s); FocoArmazem.reavaliar() },
                fim: { novo in
                    var r = Self.retrato(); r["ligado"] = emFoco ? true : novo
                    Self.fechar(hostRef) { resposta.resolver(r) }
                })
            let host = UIHostingController(rootView: tela)
            hostRef = host
            host.modalPresentationStyle = .pageSheet
            host.overrideUserInterfaceStyle = .dark
            host.isModalInPresentation = true   // closes only through its own button, so the call always resolves
            self.apresentar(host, resposta)
        }
    }

    /// 01/12: in the access request, the seller picks ONE of the blocked apps (shown with its icon and
    /// name); the next "liberar" with soApp frees only that one.
    @objc func escolherUm(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["escolhido": false]); return }
        DispatchQueue.main.async {
            let resposta = Resposta(call)
            weak var hostRef: UIViewController?
            let apps = Array(FocoArmazem.selecao().applicationTokens)
            let tela = FocoEscolherUm(apps: apps) { token in
                if let token { FocoArmazem.pedidoApp = token }
                var r = Self.retrato(); r["escolhido"] = token != nil
                Self.fechar(hostRef) { resposta.resolver(r) }
            }
            let host = UIHostingController(rootView: tela)
            hostRef = host
            host.modalPresentationStyle = .pageSheet
            host.overrideUserInterfaceStyle = .dark
            host.isModalInPresentation = true   // closes only through its own button, so the call always resolves
            self.apresentar(host, resposta)
        }
    }

    @objc func autorizar(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        Task { @MainActor in
            do { try await AuthorizationCenter.shared.requestAuthorization(for: .individual) } catch { /* denied or cancelled: the status says it */ }
            // the shield's "ask for access" button reaches the seller through a notification
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            call.resolve(Self.retrato())
        }
    }

    /// Apple's own picker (the app never learns which apps were chosen, only opaque tokens).
    @objc func escolherApps(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        DispatchQueue.main.async {
            let resposta = Resposta(call)
            weak var hostRef: UIViewController?
            let emFoco = FocoArmazem.ativo
            let tela = FocoSeletor(inicial: FocoArmazem.selecao(), exigeAlgum: emFoco) { escolha in
                if let s = escolha {
                    FocoArmazem.salvarSelecao(s)
                    FocoArmazem.reavaliar()  // a running session blocks the new choice at once
                }
                Self.fechar(hostRef) { resposta.resolver(Self.retrato()) }
            }
            let host = UIHostingController(rootView: tela)
            hostRef = host
            host.modalPresentationStyle = .pageSheet
            host.isModalInPresentation = true
            self.apresentar(host, resposta)
        }
    }

    // MARK: - Native sheets that never leave the app waiting (10/12/2026, homologation of build 48)
    //
    // The freeze: the setup was presented on the app's root screen with `present`. When something was
    // still on top of it or still animating — Apple's Screen Time permission sheet that had just closed
    // (the onboarding asks for it and opens the setup right after), a sheet being dismissed — iOS
    // silently refused to present, and the JS call waited forever. The app kept the Focus button
    // "busy" (disabled) until it was closed and reopened. Now the sheet goes on top of whatever is
    // showing, waits for a running transition, and if iOS still refuses, the call answers at once with
    // the current state. Each call answers exactly once, after its sheet is really gone.

    /// Answers a plugin call once (a second answer would be dropped by Capacitor anyway; this makes it explicit).
    final class Resposta {
        private var call: CAPPluginCall?
        init(_ call: CAPPluginCall) { self.call = call }
        func resolver(_ r: [String: Any]) { call?.resolve(r); call = nil }
    }

    private func apresentar(_ host: UIViewController, _ resposta: Resposta, tentativa: Int = 0) {
        guard let raiz = bridge?.viewController else { resposta.resolver(Self.estadoAtual()); return }
        var topo = raiz
        while let p = topo.presentedViewController, !p.isBeingDismissed { topo = p }
        let ocupado = topo.isBeingPresented || topo.isBeingDismissed || topo.transitionCoordinator != nil
            || raiz.presentedViewController?.isBeingDismissed == true
        if ocupado {
            // a transition is running: try again shortly (up to ~3 s), then give up without hanging
            guard tentativa < 20 else { resposta.resolver(Self.estadoAtual()); return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.apresentar(host, resposta, tentativa: tentativa + 1) }
            return
        }
        topo.present(host, animated: true) {
            // iOS refused (another presentation won the race): answer now, the app never stays busy
            if host.presentingViewController == nil { resposta.resolver(Self.estadoAtual()) }
        }
    }

    /// Closes exactly the given sheet (and anything on top of it), then answers.
    static func fechar(_ host: UIViewController?, _ depois: @escaping () -> Void) {
        guard let host, let embaixo = host.presentingViewController else { depois(); return }
        embaixo.dismiss(animated: true, completion: depois)
    }

    static func estadoAtual() -> [String: Any] {
        if #available(iOS 16.0, *) { return retrato() }
        return ["disponivel": false]
    }

    /// The DEFCON started: the chosen apps are blocked.
    @objc func iniciar(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        // never a session without the permission (nothing would be blocked, the screens would lie)
        guard AuthorizationCenter.shared.authorizationStatus == .approved else { call.reject("sem_permissao"); return }
        FocoArmazem.ativo = true
        FocoArmazem.liberadoAte = nil
        FocoArmazem.liberadoApp = nil
        FocoArmazem.pararAgendamento()
        FocoArmazem.agendarLimite()       // hard end in 16 h, even if the app never opens again
        FocoArmazem.reavaliar()
        FocoArmazem.registrar("inicio")
        call.resolve(Self.retrato())
    }

    /// Temporary access for N minutes (1-60 here; the 5-30 min policy is the app's). Re-blocks by itself.
    /// "soApp" (default): when the request came from one app's shield, only that app is freed.
    @objc func liberar(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        let minutos = call.getInt("minutos") ?? 0
        guard (1...60).contains(minutos) else { call.reject("minutos_invalidos"); return }
        guard FocoArmazem.ativo else { call.reject("sem_sessao"); return }
        do {
            try FocoArmazem.agendarFimDoAcesso(minutos: minutos)
        } catch {
            call.reject("agendamento_recusado", nil, error); return  // never unlock without the re-block in place
        }
        FocoArmazem.liberadoApp = (call.getBool("soApp") ?? true) ? FocoArmazem.pedidoApp : nil
        FocoArmazem.liberadoAte = Date().addingTimeInterval(TimeInterval(minutos * 60))
        FocoArmazem.pedidoAcesso = nil
        FocoArmazem.pedidoApp = nil
        FocoArmazem.reavaliar()
        FocoArmazem.registrar("liberou_\(minutos)")
        call.resolve(Self.retrato())
    }

    /// Ends a temporary access now (back to work).
    @objc func rebloquear(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        FocoArmazem.liberadoAte = nil
        FocoArmazem.liberadoApp = nil
        FocoArmazem.pararAgendamento()
        FocoArmazem.reavaliar()
        call.resolve(Self.retrato())
    }

    /// The DEFCON ended, or the emergency exit: everything unblocked, nothing scheduled.
    @objc func encerrar(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["disponivel": false]); return }
        FocoArmazem.encerrarTudo(call.getString("motivo") == "emergencia" ? "saida_emergencia" : "fim")
        call.resolve(Self.retrato())
    }

    @objc func eventos(_ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.resolve(["eventos": []]); return }
        call.resolve(["eventos": FocoArmazem.eventos(limpar: call.getBool("limpar") ?? false)])
    }
}

/// Apple's FamilyActivityPicker with Cancel / Save. "Cancelar" keeps the previous choice untouched.
/// `exigeAlgum` (10/12): with the Focus on, an empty list cannot be saved (it would drop every shield).
@available(iOS 16.0, *)
struct FocoSeletor: View {
    @State private var escolha: FamilyActivitySelection
    @State private var avisoVazio = false
    let exigeAlgum: Bool
    let fim: (FamilyActivitySelection?) -> Void

    init(inicial: FamilyActivitySelection, exigeAlgum: Bool = false, fim: @escaping (FamilyActivitySelection?) -> Void) {
        _escolha = State(initialValue: inicial)
        self.exigeAlgum = exigeAlgum
        self.fim = fim
    }

    private var vazia: Bool { escolha.applicationTokens.isEmpty && escolha.categoryTokens.isEmpty && escolha.webDomainTokens.isEmpty }

    var body: some View {
        NavigationView {
            FamilyActivityPicker(selection: $escolha)
                .navigationTitle("Apps para bloquear")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { fim(nil) } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Salvar") { if exigeAlgum && vazia { avisoVazio = true } else { fim(escolha) } }
                    }
                }
        }
        .navigationViewStyle(.stack)
        .interactiveDismissDisabled()   // closes only through Cancelar / Salvar, so the caller always hears back
        .alert("Escolha pelo menos um app", isPresented: $avisoVazio) {
            Button("Ok", role: .cancel) {}
        } message: {
            Text("Com o Focus ligado, a lista não pode ficar vazia. Para parar o bloqueio, use a saída de emergência.")
        }
        .preferredColorScheme(.dark)
    }
}

// MARK: - VANT Focus 2.0 native screens (Rick, 01/12/2026): deep black, gold accents, Apple's own
// icons and names for the chosen apps (Label(token) is the only way to show them).

@available(iOS 16.0, *)
enum FocoCor {
    static let ouro = Color(red: 0.96, green: 0.72, blue: 0.0)
    static let fundo = Color(red: 0.02, green: 0.02, blue: 0.025)
    static let cartao = Color(red: 0.075, green: 0.07, blue: 0.065)
    static let linha = Color.white.opacity(0.07)
    static let texto = Color(white: 0.96)
    static let apagado = Color(white: 0.58)
    static let verde = Color(red: 0.2, green: 0.78, blue: 0.45)
    static let coral = Color(red: 0.95, green: 0.42, blue: 0.36)
}

@available(iOS 16.0, *)
private func toque() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }

/// The setup: permission status, the chosen apps (icon + name), add or remove them with Apple's
/// picker, the switch "with the DEFCON", and how the temporary unlock works.
@available(iOS 16.0, *)
struct FocoConfiguracao: View {
    @State var selecao: FamilyActivitySelection
    @State var ligado: Bool
    @State var autorizacao: String
    /// 10/12: the Focus is on right now: apps only (no switch, no empty list)
    let emFoco: Bool
    @State private var escolhendo = false
    @State private var infoPermissao = false
    let salvar: (FamilyActivitySelection) -> Void
    let fim: (Bool) -> Void

    init(selecao: FamilyActivitySelection, ligado: Bool, autorizacao: String, emFoco: Bool = false,
         salvar: @escaping (FamilyActivitySelection) -> Void, fim: @escaping (Bool) -> Void) {
        _selecao = State(initialValue: selecao); _ligado = State(initialValue: ligado)
        _autorizacao = State(initialValue: autorizacao); self.emFoco = emFoco; self.salvar = salvar; self.fim = fim
    }

    private var autorizado: Bool { autorizacao == "aprovado" }
    private var vazio: Bool { selecao.applicationTokens.isEmpty && selecao.categoryTokens.isEmpty && selecao.webDomainTokens.isEmpty }

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(spacing: 14) {
                    permissao
                    apps
                    if emFoco { emFocoAviso } else { comDefcon }
                    comoFunciona
                }
                .padding(.horizontal, 18).padding(.top, 6).padding(.bottom, 30)
            }
            .background(fundo.ignoresSafeArea())
            .toolbar {
                ToolbarItem(placement: .principal) {
                    (Text("VANT ").foregroundColor(FocoCor.texto) + Text("Focus").foregroundColor(FocoCor.ouro))
                        .font(.system(size: 17, weight: .heavy))
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Concluir") { toque(); fim(ligado) }.foregroundColor(FocoCor.ouro).font(.system(size: 16, weight: .bold))
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        // 05/12 (build 46): Apple's picker in our own sheet with "Cancelar" / "Salvar" (pt-BR), the
        // choice saved only on Salvar — the modifier version saved every tap and had no clear way to finish
        .sheet(isPresented: $escolhendo) {
            FocoSeletor(inicial: selecao, exigeAlgum: emFoco) { escolha in
                escolhendo = false
                if let s = escolha { selecao = s; salvar(s) }
            }
        }
        .task { autorizacao = await VantFocusPlugin.garantirPermissao() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in
            Task { @MainActor in autorizacao = await VantFocusPlugin.garantirPermissao() }   // back from Settings
        }
        .confirmationDialog("Tempo de Uso", isPresented: $infoPermissao, titleVisibility: .visible) {
            Button("Abrir Ajustes do iPhone") { abrirAjustes() }
            Button("Fechar", role: .cancel) {}
        } message: {
            Text(autorizado
                 ? "O VANT Focus tem acesso ao Tempo de Uso. Para retirar, vá em Ajustes > Tempo de Uso > Apps com acesso ao Tempo de Uso."
                 : "Sem o acesso ao Tempo de Uso o VANT Focus não bloqueia nada. Ative em Ajustes > Tempo de Uso.")
        }
        .preferredColorScheme(.dark)
    }

    private var fundo: some View {
        ZStack {
            FocoCor.fundo
            RadialGradient(colors: [FocoCor.ouro.opacity(0.16), .clear], center: .top, startRadius: 10, endRadius: 420)
        }
    }

    // MARK: permission

    private var permissao: some View {
        Button {
            toque()
            if autorizacao == "pendente" {
                Task { @MainActor in
                    try? await AuthorizationCenter.shared.requestAuthorization(for: .individual)
                    autorizacao = VantFocusPlugin.autorizacao()
                }
            } else { infoPermissao = true }   // aprovado (info) / negado / revogado (only Settings undoes a refusal)
        } label: {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(corPermissao.opacity(0.16)).frame(width: 40, height: 40)
                    Image(systemName: autorizado ? "checkmark" : autorizacao == "pendente" ? "hourglass" : "exclamationmark")
                        .font(.system(size: 17, weight: .bold)).foregroundColor(corPermissao)
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text("Permissão").font(.system(size: 16, weight: .bold)).foregroundColor(FocoCor.texto)
                    Text(textoPermissao).font(.system(size: 13)).foregroundColor(FocoCor.apagado).multilineTextAlignment(.leading)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundColor(FocoCor.apagado)
            }
            .padding(16).background(cartao)
        }
        .buttonStyle(.plain)
    }

    private var corPermissao: Color { autorizado ? FocoCor.verde : autorizacao == "pendente" ? FocoCor.ouro : FocoCor.coral }
    private var textoPermissao: String {
        switch autorizacao {
        case "aprovado": return "Acesso ao Tempo de Uso concedido."
        case "revogado": return "O acesso foi retirado nos Ajustes. Toque para ativar de novo."
        case "negado": return "Acesso negado. Toque para ativar nos Ajustes."
        default: return "Toque para permitir o acesso ao Tempo de Uso."
        }
    }

    // MARK: apps

    private var apps: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                Image(systemName: "square.stack.3d.up.fill").foregroundColor(FocoCor.ouro).font(.system(size: 17))
                Text("Apps para bloquear").font(.system(size: 16, weight: .bold)).foregroundColor(FocoCor.texto)
            }
            Text("Ficam bloqueados enquanto o DEFCON roda.").font(.system(size: 13)).foregroundColor(FocoCor.apagado)
            if !vazio {
                VStack(spacing: 0) {
                    ForEach(Array(selecao.applicationTokens), id: \.self) { t in linha { Label(t) } }
                    ForEach(Array(selecao.categoryTokens), id: \.self) { t in linha { Label(t) } }
                    ForEach(Array(selecao.webDomainTokens), id: \.self) { t in linha { Label(t) } }
                }
                .background(RoundedRectangle(cornerRadius: 14).fill(Color.black.opacity(0.35)))
            }
            Button { toque(); escolhendo = true } label: {
                HStack(spacing: 6) {
                    Image(systemName: vazio ? "plus" : "slider.horizontal.3")
                    Text(vazio ? "Adicionar apps" : "Adicionar ou remover apps")
                }
                .font(.system(size: 15, weight: .bold)).foregroundColor(FocoCor.ouro)
                .frame(maxWidth: .infinity).frame(height: 46)
                .background(RoundedRectangle(cornerRadius: 14).stroke(FocoCor.ouro.opacity(0.35), lineWidth: 1))
            }
            .buttonStyle(.plain).disabled(!autorizado).opacity(autorizado ? 1 : 0.4)
        }
        .padding(16).background(cartao)
    }

    private func linha<C: View>(@ViewBuilder _ c: () -> C) -> some View {
        HStack {
            c().labelStyle(.titleAndIcon).font(.system(size: 15, weight: .semibold)).foregroundColor(FocoCor.texto)
            Spacer()
            Image(systemName: "lock.fill").font(.system(size: 12)).foregroundColor(FocoCor.ouro)
        }
        .padding(.horizontal, 14).frame(height: 48)
        .overlay(Rectangle().fill(FocoCor.linha).frame(height: 1), alignment: .bottom)
    }

    // MARK: with the DEFCON

    private var comDefcon: some View {
        Toggle(isOn: Binding(get: { ligado }, set: { v in toque(); ligado = v })) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 8) {
                    Image(systemName: "link").foregroundColor(FocoCor.ouro)
                    Text("Ligar junto com o DEFCON").font(.system(size: 16, weight: .bold)).foregroundColor(FocoCor.texto)
                }
                Text("Bloqueia ao começar e libera ao encerrar.").font(.system(size: 13)).foregroundColor(FocoCor.apagado)
            }
        }
        .tint(FocoCor.ouro).padding(16).background(cartao)
    }

    private var emFocoAviso: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "lock.fill").foregroundColor(FocoCor.ouro)
            Text("O Focus está ligado. As mudanças nos apps valem na hora, sem reiniciar o DEFCON. Para parar o bloqueio, use a saída de emergência.")
                .font(.system(size: 13)).foregroundColor(FocoCor.apagado)
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(16).background(cartao)
    }

    private var comoFunciona: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("DESBLOQUEIO TEMPORÁRIO").font(.system(size: 11, weight: .heavy)).tracking(1.6).foregroundColor(FocoCor.apagado)
            Text("Precisa de um app? Peça acesso: a espera cresce a cada pedido (5 s, 1 min, 5 min), o acesso dura de 5 a 30 minutos e o bloqueio volta sozinho.")
                .font(.system(size: 13)).foregroundColor(FocoCor.apagado)
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4)
    }

    private var cartao: some View {
        RoundedRectangle(cornerRadius: 18).fill(FocoCor.cartao)
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(FocoCor.linha, lineWidth: 1))
    }

    private func abrirAjustes() {
        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
    }
}

/// Access request, step 1: which ONE blocked app to use (icon + name), or cancel.
@available(iOS 16.0, *)
struct FocoEscolherUm: View {
    let apps: [ApplicationToken]
    let fim: (ApplicationToken?) -> Void

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(spacing: 0) {
                    if apps.isEmpty {
                        Text("Os apps foram escolhidos por categoria. Para liberar só um, toque em “Pedir acesso” na tela de bloqueio dele.")
                            .font(.system(size: 14)).foregroundColor(FocoCor.apagado).padding(20)
                    }
                    ForEach(apps, id: \.self) { t in
                        Button { toque(); fim(t) } label: {
                            HStack {
                                Label(t).labelStyle(.titleAndIcon).font(.system(size: 16, weight: .semibold)).foregroundColor(FocoCor.texto)
                                Spacer()
                                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundColor(FocoCor.ouro)
                            }
                            .padding(.horizontal, 16).frame(height: 54)
                            .overlay(Rectangle().fill(FocoCor.linha).frame(height: 1), alignment: .bottom)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .background(RoundedRectangle(cornerRadius: 18).fill(FocoCor.cartao))
                .padding(18)
            }
            .background(FocoCor.fundo.ignoresSafeArea())
            .navigationTitle("Qual app você precisa?")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { fim(nil) }.foregroundColor(FocoCor.apagado) } }
        }
        .preferredColorScheme(.dark)
    }
}
