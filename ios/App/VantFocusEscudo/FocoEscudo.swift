import ManagedSettings
import ManagedSettingsUI
import UIKit

/// VANT Focus shield (the screen iOS shows over a blocked app). PROVISIONAL look and words: the final
/// design comes with Rick's specification; only this file changes then.
@available(iOS 16.0, *)
final class FocoEscudo: ShieldConfigurationDataSource {
    private func escudo() -> ShieldConfiguration {
        ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: UIColor(red: 0.04, green: 0.04, blue: 0.05, alpha: 1),
            icon: nil,
            title: ShieldConfiguration.Label(text: "Foco no DEFCON", color: .white),
            subtitle: ShieldConfiguration.Label(text: "Este app está bloqueado enquanto você vende.", color: UIColor(white: 0.72, alpha: 1)),
            primaryButtonLabel: ShieldConfiguration.Label(text: "Voltar a vender", color: UIColor(red: 0.08, green: 0.06, blue: 0.02, alpha: 1)),
            primaryButtonBackgroundColor: UIColor(red: 0.96, green: 0.72, blue: 0, alpha: 1),
            secondaryButtonLabel: ShieldConfiguration.Label(text: "Pedir acesso no VANT", color: UIColor(red: 0.96, green: 0.72, blue: 0, alpha: 1))
        )
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration { escudo() }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration { escudo() }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { escudo() }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { escudo() }
}
