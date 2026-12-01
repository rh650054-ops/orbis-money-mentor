import ManagedSettings
import ManagedSettingsUI
import UIKit

/// VANT Focus shield (the screen iOS shows over a blocked app), VANT Focus 2.0 (Rick, 01/12/2026).
/// What Apple lets a shield have: a blur, a background color, one icon, a title, a subtitle, a primary
/// button (label + color) and a secondary button (label). No custom font, no animation, no live timer:
/// the text is fixed when iOS draws the shield, so it says nothing that would go stale.
@available(iOS 16.0, *)
final class FocoEscudo: ShieldConfigurationDataSource {
    private static let ouro = UIColor(red: 0.96, green: 0.72, blue: 0, alpha: 1)

    private static var icone: UIImage? {
        let cfg = UIImage.SymbolConfiguration(pointSize: 46, weight: .bold)
        return UIImage(systemName: "lock.fill", withConfiguration: cfg)?.withTintColor(ouro, renderingMode: .alwaysOriginal)
    }

    private func escudo(_ nome: String?) -> ShieldConfiguration {
        let sujeito = nome.map { "O \($0) está bloqueado" } ?? "Este app está bloqueado"
        return ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: UIColor(red: 0.02, green: 0.02, blue: 0.025, alpha: 0.96),
            icon: Self.icone,
            title: ShieldConfiguration.Label(text: "Sua missão ainda não terminou.", color: .white),
            subtitle: ShieldConfiguration.Label(text: "\(sujeito) enquanto seu DEFCON está ativo.", color: UIColor(white: 0.7, alpha: 1)),
            primaryButtonLabel: ShieldConfiguration.Label(text: "Voltar a vender", color: UIColor(red: 0.08, green: 0.06, blue: 0.02, alpha: 1)),
            primaryButtonBackgroundColor: Self.ouro,
            secondaryButtonLabel: ShieldConfiguration.Label(text: "Pedir acesso", color: UIColor(white: 0.62, alpha: 1))
        )
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration {
        escudo(application.localizedDisplayName)
    }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
        escudo(application.localizedDisplayName)
    }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { escudo(webDomain.domain) }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { escudo(webDomain.domain) }
}
