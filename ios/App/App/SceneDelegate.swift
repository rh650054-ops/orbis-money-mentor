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
        // CI: the app opens its own address, the same delivery a tap on the Quick makes with the app open
        if ProcessInfo.processInfo.arguments.contains("-endereco"), let u = URL(string: QuickConfianca.endereco) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { UIApplication.shared.open(u) }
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
