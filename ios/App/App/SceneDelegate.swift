import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        // MainViewController, not CAPBridgeViewController: it registers VANT Quick and the back gesture
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        // Pix da confiança (test build, 25/12): the app was closed and a tap on the Quick opened it
        if connectionOptions.urlContexts.contains(where: { QuickConfianca.ehDela($0.url) }) { ConfiancaTela.abrir(em: windowScene) }
        #if targetEnvironment(simulator)
        if ProcessInfo.processInfo.arguments.contains("-confianca") { ConfiancaTela.abrir(em: windowScene) }   // CI's picture
        if ProcessInfo.processInfo.arguments.contains("-atividade") { CartaoDeTeste.comecar() }   // CI's taps (VantQuickTestes/toque)
        // CI: the app opens its own address, the same delivery a tap on the Quick makes with the app open
        if ProcessInfo.processInfo.arguments.contains("-endereco") {
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { UIApplication.shared.open(QuickConfianca.endereco) }
        }
        #endif

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // Pix da confiança: the keypad is native; the web app is not told about this address
        if URLContexts.contains(where: { QuickConfianca.ehDela($0.url) }) {
            if let cena = scene as? UIWindowScene { ConfiancaTela.abrir(em: cena) }
            return
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

#if targetEnvironment(simulator)
import ActivityKit

/// CI only: the DEFCON card on the lock screen with made-up numbers, for the tap tests.
enum CartaoDeTeste {
    static func comecar() {
        guard #available(iOS 16.2, *) else { return }
        let agora = Date()
        var s = QuickAtributos.ContentState(blocoInicio: agora.addingTimeInterval(-600), blocoFim: agora.addingTimeInterval(3000), bloco: 3, totalBlocos: 6,
                                            faturamentoBloco: 60, metaHora: 100, vendasBloco: 4, pausado: false)
        s.faturamentoDia = 330; s.metaDia = 600; s.vendasDia = 20; s.abordagensDia = 52; s.interativo = true
        s.botoes = [.init(id: "a", valor: 15, rotulo: "Venda rápida"), .init(id: "b", valor: 30, rotulo: "2 unidades")]
        let estado = s
        Task {
            for a in Activity<QuickAtributos>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            do { _ = try Activity.request(attributes: QuickAtributos(conta: "teste"), content: .init(state: estado, staleDate: nil), pushType: nil) }
            catch { print("CARTAO", error) }
        }
    }
}
#endif
