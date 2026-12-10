import ManagedSettings
import ManagedSettingsUI
import UIKit

/// VANT Focus shield (the screen iOS shows over a blocked app), VANT Focus 2.0 (Rick, 01/12/2026, build 41 look).
/// What Apple lets a shield have: a blur, a background color, one icon, a title, a subtitle, a primary
/// button (label + color) and a secondary button (label). No custom font, no animation, no live timer:
/// the text is fixed when iOS draws the shield, so it says nothing that would go stale.
@available(iOS 16.0, *)
final class FocoEscudo: ShieldConfigurationDataSource {
    private static let ouro = UIColor(red: 1, green: 0.78, blue: 0, alpha: 1)        // #FFC700
    private static let fundo = UIColor(red: 0.031, green: 0.031, blue: 0.031, alpha: 1) // #080808

    /// VANT arrow on a graphite disc with a thin gold rim and a gold halo (foco-marca.png @1x/@2x/@3x in this
    /// extension's bundle). The halo lives inside the image: a shield background is one flat color.
    /// Falls back to the gold lock if the image is ever missing, so the shield never comes up without an icon.
    private static var icone: UIImage? {
        if let marca = UIImage(named: "foco-marca", in: Bundle(for: FocoEscudo.self), with: nil) { return marca }
        let cfg = UIImage.SymbolConfiguration(pointSize: 46, weight: .bold)
        return UIImage(systemName: "lock.fill", withConfiguration: cfg)?.withTintColor(ouro, renderingMode: .alwaysOriginal)
    }

    // Shared with the app through the App Group; same literal keys as FocoArmazem (not compiled in here).
    private static var grupo: UserDefaults? { UserDefaults(suiteName: "group.app.vant.vendas") }
    private static func chave(_ t: ApplicationToken?) -> String? { t.flatMap { try? JSONEncoder().encode($0) }?.base64EncodedString() }

    /// Secondary button, build 41: active / sent (the tap was in the last 3 min, for this app) / unavailable
    /// (VANT notifications off, so a request would reach nobody). iOS redraws the shield after each tap.
    private static func secundario(_ t: ApplicationToken?) -> ShieldConfiguration.Label {
        let g = grupo
        if (g?.object(forKey: "focus.avisos") as? Bool) == false {
            return .init(text: "Peça acesso no app VANT", color: UIColor(white: 0.74, alpha: 1))
        }
        if let quando = g?.object(forKey: "focus.pedidoAcesso") as? Date, Date().timeIntervalSince(quando) < 180,
           t == nil || g?.data(forKey: "focus.pedidoApp").map({ $0.base64EncodedString() }) == chave(t) {
            return .init(text: "Pedido enviado · veja a notificação", color: ouro)
        }
        return .init(text: "Pedir acesso", color: .white)
    }

    /// Remembers the name for the notification title (the action extension only gets the token). Best effort.
    private static func lembrar(_ nome: String?, _ t: ApplicationToken?) {
        guard let nome, let k = chave(t), let g = grupo else { return }
        var mapa = g.dictionary(forKey: "focus.nomes") as? [String: String] ?? [:]
        if mapa[k] == nome { return }
        if mapa.count > 60 { mapa.removeAll() }
        mapa[k] = nome
        g.set(mapa, forKey: "focus.nomes")
    }

    /// Solid deep black (no blur: the material blur let the blurred app show through as gray).
    private func escudo(_ nome: String?, _ t: ApplicationToken? = nil) -> ShieldConfiguration {
        Self.lembrar(nome, t)
        let sujeito = nome.map { "\($0) está bloqueado" } ?? "Este app está bloqueado"
        return ShieldConfiguration(
            backgroundBlurStyle: nil,
            backgroundColor: Self.fundo,
            icon: Self.icone,
            title: ShieldConfiguration.Label(text: "Sua missão ainda não terminou", color: .white),
            subtitle: ShieldConfiguration.Label(text: "\(sujeito) enquanto o DEFCON estiver ativo.", color: UIColor(white: 0.85, alpha: 1)),
            primaryButtonLabel: ShieldConfiguration.Label(text: "Voltar a vender", color: .black),
            primaryButtonBackgroundColor: Self.ouro,
            secondaryButtonLabel: Self.secundario(t)
        )
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration {
        escudo(application.localizedDisplayName, application.token)
    }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
        escudo(application.localizedDisplayName, application.token)
    }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { escudo(webDomain.domain) }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { escudo(webDomain.domain) }
}
