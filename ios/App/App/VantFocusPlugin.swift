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
        CAPPluginMethod(name: "eventos", returnType: CAPPluginReturnPromise)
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
        if FocoArmazem.ativo && AuthorizationCenter.shared.authorizationStatus != .approved {
            FocoArmazem.encerrarTudo("permissao_revogada")
        }
    }

    @available(iOS 16.0, *)
    static func retrato() -> [String: Any] {
        let s = FocoArmazem.selecao()
        let aut: String
        switch AuthorizationCenter.shared.authorizationStatus {
        case .approved: aut = "aprovado"
        case .denied: aut = "negado"
        default: aut = "pendente"
        }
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
            guard let vc = self.bridge?.viewController else { call.reject("sem_tela"); return }
            let tela = FocoSeletor(inicial: FocoArmazem.selecao()) { escolha in
                vc.dismiss(animated: true)
                if let s = escolha {
                    FocoArmazem.salvarSelecao(s)
                    FocoArmazem.reavaliar()  // a running session blocks the new choice at once
                }
                call.resolve(Self.retrato())
            }
            let host = UIHostingController(rootView: tela)
            host.modalPresentationStyle = .pageSheet
            vc.present(host, animated: true)
        }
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

/// Apple's FamilyActivityPicker with Cancel / Save. Provisional chrome (design comes with the spec).
@available(iOS 16.0, *)
struct FocoSeletor: View {
    @State private var escolha: FamilyActivitySelection
    let fim: (FamilyActivitySelection?) -> Void

    init(inicial: FamilyActivitySelection, fim: @escaping (FamilyActivitySelection?) -> Void) {
        _escolha = State(initialValue: inicial)
        self.fim = fim
    }

    var body: some View {
        NavigationView {
            FamilyActivityPicker(selection: $escolha)
                .navigationTitle("Apps para bloquear")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { fim(nil) } }
                    ToolbarItem(placement: .confirmationAction) { Button("Salvar") { fim(escolha) } }
                }
        }
        .preferredColorScheme(.dark)
    }
}
