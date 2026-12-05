import Foundation
import ManagedSettings
import UserNotifications

/// VANT Focus shield buttons. An extension cannot open the app: "ask for access" records the request
/// in the App Group and posts a notification that opens the VANT, where the unlock flow runs
/// (progressive wait, 5-30 min access, emergency exit: decided by the app, not here).
@available(iOS 16.0, *)
final class FocoAcao: ShieldActionDelegate {
    override func handle(action: ShieldAction, for application: ApplicationToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        responder(action, app: application, completionHandler)
    }

    override func handle(action: ShieldAction, for webDomain: WebDomainToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        responder(action, app: nil, completionHandler)
    }

    override func handle(action: ShieldAction, for category: ActivityCategoryToken, completionHandler: @escaping (ShieldActionResponse) -> Void) {
        responder(action, app: nil, completionHandler)
    }

    /// `app`: the blocked app the seller tried to open, so the access can free only that one.
    private func responder(_ action: ShieldAction, app: ApplicationToken?, _ fim: @escaping (ShieldActionResponse) -> Void) {
        switch action {
        case .primaryButtonPressed:
            FocoArmazem.registrar("voltou")
            fim(.close)
        case .secondaryButtonPressed:
            // Build 41: the shield stays up and is redrawn (.defer) with the result of the tap: "Pedido
            // enviado · veja a notificação", or "Peça acesso no app VANT" when notifications are off (the
            // request would reach nobody). The unlock itself is still decided in the app, as before.
            UNUserNotificationCenter.current().getNotificationSettings { cfg in
                let ok = [UNAuthorizationStatus.authorized, .provisional, .ephemeral].contains(cfg.authorizationStatus)
                FocoArmazem.avisosLigados = ok
                guard ok else { FocoArmazem.registrar("pedido_sem_aviso"); fim(.defer); return }
                FocoArmazem.pedidoAcesso = Date()
                FocoArmazem.pedidoApp = app
                FocoArmazem.registrar("pediu_acesso")
                let c = UNMutableNotificationContent()
                c.title = "Pedido de acesso · \(FocoArmazem.nome(de: app) ?? "VANT Focus")"
                c.body = "Toque para abrir o VANT e decidir se libera."
                c.sound = .default
                c.userInfo = ["vantFocus": "pedidoAcesso"]
                UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "vant.focus.pedido", content: c, trigger: nil)) { _ in fim(.defer) }
            }
        @unknown default:
            fim(.close)
        }
    }
}
