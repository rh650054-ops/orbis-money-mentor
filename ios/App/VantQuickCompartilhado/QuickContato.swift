import Foundation

/// "Pix da confiança" (Rick, 24-25/12/2026) — TEST BUILD ONLY: the customer took the product and pays
/// later; the seller writes down the WhatsApp. One tap on the Quick (home screen or lock screen) opens
/// the VANT straight on a native keypad (ConfiancaTela).
/// Build 52 had the keypad inside the widget: every digit made iOS run the button, rebuild and redraw
/// the whole widget, and it was too slow on the street (Rick, 25/12). A widget cannot do better: it has
/// no live view, only pictures redrawn by the system.
/// Plain Swift, so the rules run as tests (ios/VantQuickTestes). Everything stays on this iPhone (App
/// Group): nothing is sent to the server in this test.

/// The number being typed. The field starts empty.
struct QuickTeclado: Equatable {
    /// completes a number typed without the area code
    static let dddPadrao = "11"
    private(set) var digitos = ""

    mutating func digitar(_ c: Character) { if ("0"..."9").contains(c), digitos.count < 11 { digitos.append(c) } }
    mutating func apagar() { if !digitos.isEmpty { digitos.removeLast() } }
    mutating func limpar() { digitos = "" }

    /// The whole number (11 digits) that OK writes down; nil = not a complete mobile yet.
    ///  - 11 digits: area code included;
    ///  - 9 digits starting with 9: the area code is filled in;
    ///  - 8 digits NOT starting with 9: the 9 and the area code are filled in. Starting with 9 it could
    ///    be a nine-digit number with one digit missing: never guessed.
    var completo: String? {
        let n: String
        switch digitos.count {
        case 11: n = digitos
        case 9 where digitos.hasPrefix("9"): n = Self.dddPadrao + digitos
        case 8 where !digitos.hasPrefix("9"): n = Self.dddPadrao + "9" + digitos
        default: return nil
        }
        return Self.valido(n) ? n : nil
    }

    /// What is typed, spaced to be read back to the customer.
    var escrito: String {
        let d = Array(digitos)
        func junta(_ a: ArraySlice<Character>, _ corte: Int) -> String {
            a.count > corte ? String(a.prefix(corte)) + " " + String(a.dropFirst(corte)) : String(a)
        }
        if d.count > 9 { return "(" + String(d[0..<2]) + ") " + junta(d[2...], 5) }
        return junta(d[...], digitos.hasPrefix("9") ? 5 : 4)
    }

    /// "(11) 90000 1234"
    static func bonito(_ n: String) -> String {
        let d = Array(n)
        guard d.count == 11 else { return n }
        return "(" + String(d[0..<2]) + ") " + String(d[2..<7]) + " " + String(d[7...])
    }

    private static let ddds: Set<Int> = [
        11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49,
        51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89,
        91, 92, 93, 94, 95, 96, 97, 98, 99]
    /// A Brazilian mobile: an area code that exists, then 9 and eight digits.
    static func valido(_ n: String) -> Bool {
        let d = Array(n)
        guard d.count == 11, d.allSatisfy({ ("0"..."9").contains($0) }), let ddd = Int(String(d[0..<2])) else { return false }
        return ddds.contains(ddd) && d[2] == "9"
    }
}

/// One contact written down, on this iPhone only.
struct QuickContato: Codable, Equatable {
    let id: String
    let conta: String
    let numero: String
    /// the last sale of a Quick tap, when it was a moment ago
    let valor: Double?
    let quando: Double
    /// keypad on screen → OK
    let duracaoMs: Double?
    /// the seller went on to WhatsApp right away
    var chamou: Bool? = nil
}

/// A tap on the lock screen's "Pix da confiança" button, waiting for the VANT to be on screen (26/12).
/// It opens the keypad ONCE and only right after the tap. Kept in memory, never on disk: a request the
/// app did not get to serve must not open the keypad the next time the seller opens the VANT.
struct QuickPedido {
    /// tap → unlock (Face ID or the code) → the app on screen
    static let vale: TimeInterval = 20
    private var quando: Date?
    mutating func pedir(agora: Date = Date()) { quando = agora }
    /// true once, for a tap of a moment ago; the request ends here either way
    mutating func usar(agora: Date = Date()) -> Bool {
        defer { quando = nil }
        guard let q = quando else { return false }
        let idade = agora.timeIntervalSince(q)
        return idade >= 0 && idade < Self.vale
    }
}

enum QuickConfianca {
    /// Written by the button's intent, read by the app's scene; main thread only.
    static var pedido = QuickPedido()
    static let pediu = Notification.Name("vant.confianca.pediu")

    /// The address of the keypad, used by the home screen widget's link. The lock screen card does not
    /// carry it: there an address belongs to the WHOLE card, and any tap opened the keypad (Rick, 26/12).
    static let endereco = URL(string: "vant://confianca")!
    static func ehDela(_ u: URL) -> Bool { u.scheme == endereco.scheme && u.host == endereco.host }

    /// a sale older than this is not "the sale just made"
    static let vendaVale: Double = 600_000
    static func valorDaVenda(_ v: QuickArmazem.UltimaVenda?, conta: String, agora: Double) -> Double? {
        guard let v, v.conta == conta, agora - v.quando < vendaVale else { return nil }
        return v.valor
    }

    /// iOS can deliver the same tap twice; the same number again within this time is the same OK.
    static func anotar(_ numero: String, conta: String, duracaoMs: Double?, chamou: Bool = false, agora: Double = Date().timeIntervalSince1970 * 1000) {
        guard QuickTeclado.valido(numero) else { return }
        if let u = QuickArmazem.contatos.first, u.numero == numero, agora - u.quando < 3_000 { return }
        let valor = valorDaVenda(QuickArmazem.ultimaVenda, conta: conta, agora: agora)
        QuickArmazem.adicionarContato(.init(id: UUID().uuidString.lowercased(), conta: conta, numero: numero, valor: valor, quando: agora, duracaoMs: duracaoMs, chamou: chamou ? true : nil))
    }

    /// The message ready in WhatsApp; the seller is the one who sends it. The customer is driving:
    /// it asks for the Pix only once the car has stopped.
    static func mensagem(valor: Double?) -> String {
        let produto = valor.map { "o produto de \(QuickEstado.reais($0))" } ?? "o produto"
        return "Oi! Aqui é do sinal. Você levou \(produto) no Pix da confiança. Quando parar o carro, é só fazer o Pix. Valeu!"
    }
    /// The WhatsApp app first, then its web address when the app is not there.
    static func zap(_ numero: String, valor: Double?) -> [URL] {
        guard QuickTeclado.valido(numero) else { return [] }
        return [("whatsapp://send", "phone"), ("https://wa.me/55\(numero)", nil)].compactMap { base, fone in
            var c = URLComponents(string: base)
            c?.queryItems = (fone.map { [URLQueryItem(name: $0, value: "55" + numero)] } ?? []) + [URLQueryItem(name: "text", value: mensagem(valor: valor))]
            return c?.url
        }
    }
}
