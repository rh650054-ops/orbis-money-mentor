import ManagedSettings
import ManagedSettingsUI
import UIKit

/// VANT Focus shield (the screen iOS shows over a blocked app), VANT Focus 2.0 (Rick, 01/12/2026, build 40 look).
/// What Apple lets a shield have: a blur, a background color, one icon, a title, a subtitle, a primary
/// button (label + color) and a secondary button (label). No custom font, no animation, no live timer:
/// the text is fixed when iOS draws the shield, so it says nothing that would go stale.
@available(iOS 16.0, *)
final class FocoEscudo: ShieldConfigurationDataSource {
    private static let ouro = UIColor(red: 1, green: 0.78, blue: 0, alpha: 1)        // #FFC700
    private static let fundo = UIColor(red: 0.031, green: 0.031, blue: 0.031, alpha: 1) // #080808

    /// Official VANT mark with the "VANT FOCUS" identity (foco-marca.png, @2x/@3x, in this extension's bundle).
    /// Falls back to the gold lock if the image is ever missing, so the shield never comes up without an icon.
    private static var icone: UIImage? {
        if let marca = UIImage(named: "foco-marca", in: Bundle(for: FocoEscudo.self), with: nil) { return marca }
        let cfg = UIImage.SymbolConfiguration(pointSize: 46, weight: .bold)
        return UIImage(systemName: "lock.fill", withConfiguration: cfg)?.withTintColor(ouro, renderingMode: .alwaysOriginal)
    }

    /// Build 40 (Rick, 01/12): solid deep black. The earlier gray look came from the blur: a material blur
    /// plus a 96% color let the blurred app show through as gray. No blur and an opaque color now.
    private func escudo(_ nome: String?) -> ShieldConfiguration {
        let sujeito = nome.map { "\($0) está bloqueado" } ?? "Este app está bloqueado"
        return ShieldConfiguration(
            backgroundBlurStyle: nil,
            backgroundColor: Self.fundo,
            icon: Self.icone,
            title: ShieldConfiguration.Label(text: "Sua missão ainda não terminou.", color: .white),
            subtitle: ShieldConfiguration.Label(text: "\(sujeito) durante seu DEFCON.", color: UIColor(white: 0.78, alpha: 1)),
            primaryButtonLabel: ShieldConfiguration.Label(text: "Manter foco", color: .black),
            primaryButtonBackgroundColor: Self.ouro,
            secondaryButtonLabel: ShieldConfiguration.Label(text: "Pedir acesso", color: .white)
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
