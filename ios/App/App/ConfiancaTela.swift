import UIKit
import WidgetKit

/// Pix da confiança (test build, 25/12/2026): the keypad a tap on the Quick opens. Native, in a window
/// of its own over the web app, so it is ready as soon as the app is on screen, without waiting for
/// the web view. The keys answer when the finger touches them, not when it leaves.
final class ConfiancaTela: UIViewController {
    private static var janela: UIWindow?

    /// Opens on a tap of the Quick. A second delivery of the same tap changes nothing.
    static func abrir(em cena: UIWindowScene) {
        guard janela == nil else { return }
        #if !targetEnvironment(simulator)
        guard QuickArmazem.conta != nil else { return }   // signed out: the VANT's own login
        #endif
        let j = UIWindow(windowScene: cena)
        j.windowLevel = .normal + 1
        j.rootViewController = ConfiancaTela()
        j.makeKeyAndVisible()
        janela = j
    }
    /// The VANT left the screen: the keypad goes with it, at once. Before (26/12), left open without the
    /// X, it was still there the next time the VANT was opened, by any way.
    static func sairDaTela() {
        guard let j = janela else { return }
        janela = nil
        let cena = j.windowScene
        j.isHidden = true
        cena?.windows.first { $0 !== j && !$0.isHidden }?.makeKey()
    }
    private static func fechar() {
        guard let j = janela else { return }
        janela = nil
        UIView.animate(withDuration: 0.18, animations: { j.alpha = 0 }, completion: { _ in
            let cena = j.windowScene
            j.isHidden = true
            cena?.windows.first { $0 !== j && !$0.isHidden }?.makeKey()
        })
    }

    private static let ouro = UIColor(red: 245 / 255, green: 184 / 255, blue: 0, alpha: 1)
    private static let texto = UIColor(red: 244 / 255, green: 241 / 255, blue: 234 / 255, alpha: 1)
    private static let apagado = UIColor(red: 163 / 255, green: 157 / 255, blue: 143 / 255, alpha: 1)
    private static let verde = UIColor(red: 73 / 255, green: 217 / 255, blue: 138 / 255, alpha: 1)

    private var teclado = QuickTeclado()
    private var pronto = Date()
    private var anotado = false
    private let numero = UILabel(), dica = UILabel(), ok = Tecla(), chamar = Tecla()
    private var valor: Double?
    private let leve = UIImpactFeedbackGenerator(style: .light)

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let titulo = rotulo("Pix da confiança", 24, .heavy, Self.ouro)
        let agora = Date().timeIntervalSince1970 * 1000
        valor = QuickArmazem.conta.flatMap { QuickConfianca.valorDaVenda(QuickArmazem.ultimaVenda, conta: $0, agora: agora) }
        let sub = rotulo(valor.map { "Venda de \(QuickAcao.reais($0))" } ?? "Zap do cliente", 15, .semibold, Self.apagado)
        let cabeca = UIStackView(arrangedSubviews: [titulo, sub]); cabeca.axis = .vertical; cabeca.spacing = 2

        let x = UIButton(type: .system)
        x.setImage(UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 18, weight: .bold)), for: .normal)
        x.tintColor = Self.apagado; x.accessibilityLabel = "Fechar"
        x.addAction(UIAction { _ in Self.fechar() }, for: .touchUpInside)
        x.widthAnchor.constraint(equalToConstant: 48).isActive = true
        let topo = UIStackView(arrangedSubviews: [cabeca, x]); topo.alignment = .top

        numero.font = Self.redonda(46, .heavy); numero.textColor = Self.texto; numero.textAlignment = .center
        numero.adjustsFontSizeToFitWidth = true; numero.minimumScaleFactor = 0.5
        numero.heightAnchor.constraint(equalToConstant: 60).isActive = true
        dica.font = .systemFont(ofSize: 15, weight: .semibold); dica.textAlignment = .center
        dica.adjustsFontSizeToFitWidth = true; dica.minimumScaleFactor = 0.7
        dica.heightAnchor.constraint(equalToConstant: 22).isActive = true

        // the slower way out, for when the customer is still there: writes it down and opens WhatsApp
        chamar.setTitle("Anotar e chamar no zap", for: .normal); chamar.setTitleColor(Self.verde, for: .normal)
        chamar.setImage(UIImage(systemName: "message.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .bold)), for: .normal)
        chamar.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold); chamar.tintColor = Self.verde
        chamar.titleEdgeInsets.left = 8; chamar.cor = Self.verde.withAlphaComponent(0.14)
        chamar.heightAnchor.constraint(equalToConstant: 50).isActive = true
        // on release, unlike the keys: it leaves the app, so a finger that slips off can still give up
        chamar.addAction(UIAction { [weak self] _ in self?.guardar(chamando: true) }, for: .touchUpInside)

        let linhas = UIStackView(); linhas.axis = .vertical; linhas.spacing = 9; linhas.distribution = .fillEqually
        for l in [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["<", "0", "ok"]] {
            let linha = UIStackView(arrangedSubviews: l.map(tecla)); linha.spacing = 9; linha.distribution = .fillEqually
            linhas.addArrangedSubview(linha)
        }
        // the keys fill the lower part, where the thumb is; never taller than a comfortable key
        let tudo = UIStackView(arrangedSubviews: [topo, UIView(), numero, dica, chamar, linhas]); tudo.axis = .vertical; tudo.spacing = 8
        tudo.setCustomSpacing(12, after: dica); tudo.setCustomSpacing(12, after: chamar)
        tudo.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(tudo)
        let g = view.safeAreaLayoutGuide
        let altura = linhas.heightAnchor.constraint(equalTo: g.heightAnchor, multiplier: 0.56); altura.priority = .defaultHigh
        NSLayoutConstraint.activate([
            tudo.topAnchor.constraint(equalTo: g.topAnchor, constant: 12), tudo.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -10),
            tudo.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 16), tudo.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -16),
            altura, linhas.heightAnchor.constraint(lessThanOrEqualToConstant: 440),
        ])
        leve.prepare()
        #if targetEnvironment(simulator)
        (UserDefaults.standard.string(forKey: "digitos") ?? "").forEach { teclado.digitar($0) }   // CI's picture
        #endif
        mostrar()
    }
    override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); pronto = Date() }

    private func tecla(_ t: String) -> UIView {
        let b = t == "ok" ? ok : Tecla()
        switch t {
        case "<":
            b.setImage(UIImage(systemName: "delete.left", withConfiguration: UIImage.SymbolConfiguration(pointSize: 24, weight: .semibold)), for: .normal)
            b.tintColor = Self.texto; b.cor = UIColor(white: 0.08, alpha: 1); b.accessibilityLabel = "Apagar"
            // holding it clears the field
            b.addGestureRecognizer(UILongPressGestureRecognizer(target: self, action: #selector(limpar)))
        case "ok":
            b.setTitle("OK", for: .normal); b.setTitleColor(UIColor(red: 26 / 255, green: 18 / 255, blue: 0, alpha: 1), for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 28, weight: .black); b.cor = Self.ouro; b.accessibilityLabel = "Anotar contato"
        default:
            b.setTitle(t, for: .normal); b.setTitleColor(Self.texto, for: .normal)
            b.titleLabel?.font = Self.redonda(32, .bold); b.cor = UIColor(white: 0.16, alpha: 1)
        }
        b.addAction(UIAction { [weak self] _ in self?.tocar(t) }, for: .touchDown)
        return b
    }

    private func tocar(_ t: String) {
        guard !anotado else { return }
        leve.impactOccurred(); leve.prepare()
        switch t {
        case "<": teclado.apagar()
        case "ok": return guardar()
        default: teclado.digitar(Character(t))
        }
        mostrar()
    }
    @objc private func limpar(_ g: UILongPressGestureRecognizer) { if g.state == .began, !anotado { teclado.limpar(); mostrar() } }

    private func mostrar() {
        numero.text = teclado.digitos.isEmpty ? " " : teclado.escrito
        ok.alpha = teclado.completo == nil ? 0.35 : 1
        // its place is kept, so the keys never move
        chamar.alpha = teclado.completo == nil ? 0 : 1; chamar.isEnabled = teclado.completo != nil
        // before OK the seller sees exactly what will be written down
        if let n = teclado.completo { dica.textColor = Self.ouro; dica.text = teclado.digitos.count == 11 ? "Pronto, é só dar OK" : "Vai guardar \(QuickTeclado.bonito(n))" }
        else { dica.textColor = Self.apagado; dica.text = teclado.digitos.isEmpty ? "Sem DDD, entra o \(QuickTeclado.dddPadrao)" : " " }
    }

    private func guardar(chamando: Bool = false) {
        guard !anotado else { return }
        guard let n = teclado.completo else {
            dica.textColor = UIColor(red: 1, green: 107 / 255, blue: 91 / 255, alpha: 1)
            dica.text = teclado.digitos.isEmpty ? "Digite o número" : "Confira o número"
            UINotificationFeedbackGenerator().notificationOccurred(.error)
            return
        }
        guard let conta = QuickArmazem.conta else { return Self.fechar() }
        anotado = true
        QuickConfianca.anotar(n, conta: conta, duracaoMs: Date().timeIntervalSince(pronto) * 1000, chamou: chamando)
        WidgetCenter.shared.reloadTimelines(ofKind: "VantVendaRapida")
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        numero.textColor = Self.verde; numero.text = QuickTeclado.bonito(n)
        dica.textColor = Self.verde; dica.text = "Anotado ✓"; chamar.alpha = 0
        UIAccessibility.post(notification: .announcement, argument: "Anotado")
        if chamando { return Self.abrirZap(QuickConfianca.zap(n, valor: valor)) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { Self.fechar() }
    }

    private static func abrirZap(_ enderecos: [URL]) {
        guard let u = enderecos.first else { return fechar() }
        UIApplication.shared.open(u) { $0 ? fechar() : abrirZap(Array(enderecos.dropFirst())) }
    }

    private func rotulo(_ t: String, _ tamanho: CGFloat, _ peso: UIFont.Weight, _ cor: UIColor) -> UILabel {
        let l = UILabel(); l.text = t; l.font = .systemFont(ofSize: tamanho, weight: peso); l.textColor = cor
        return l
    }
    private static func redonda(_ t: CGFloat, _ p: UIFont.Weight) -> UIFont {
        let f = UIFont.monospacedDigitSystemFont(ofSize: t, weight: p)
        return f.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: t) } ?? f
    }

    /// A key that lights up under the finger.
    private final class Tecla: UIButton {
        var cor: UIColor = .darkGray { didSet { backgroundColor = cor } }
        override init(frame: CGRect) { super.init(frame: frame); layer.cornerRadius = 18; layer.cornerCurve = .continuous }
        required init?(coder: NSCoder) { fatalError("not used") }
        override var isHighlighted: Bool {
            didSet { backgroundColor = isHighlighted ? cor.withAlphaComponent(0.55) : cor }
        }
    }
}
