import Foundation

/// "Pix da confiança" (Rick, 24-25/12/2026) — TEST BUILD ONLY: the customer took the product and pays
/// later; the seller types the WhatsApp on the widget's own keypad and presses OK.
/// Plain Swift (no WidgetKit), so the rules run as tests (ios/VantQuickTestes).
/// Everything stays on this iPhone (App Group): nothing is sent to the server in this test.

/// What is being typed. Each key is its own tap and carries only the key, never the whole number:
/// taps that cross each other cannot erase one another.
struct QuickTeclado: Codable, Equatable {
    /// the area code already filled in; typing starts after "(11) 9"
    static let dddPadrao = "11"
    /// a draft left alone this long is forgotten (the next customer starts clean)
    static let abandono: Double = 120_000
    /// "Anotado, final 1234" stays this long
    static let avisoDura: Double = 60_000

    /// digits typed: 8 after "(11) 9", or all 11 when `completo` (another area code)
    var digitos = ""
    var completo = false
    /// first digit of this number (ms): the test measures first digit → OK
    var comecou: Double? = nil
    var ultimoToque: Double = 0
    var aviso: String? = nil
    var avisoOk = false

    var faltam: Int { (completo ? 11 : 8) - digitos.count }
    var numero: String { completo ? digitos : Self.dddPadrao + "9" + digitos }

    enum Efeito: Equatable { case nada, anotar(numero: String, duracaoMs: Double) }

    /// One key: "0"..."9", "apagar", "ddd", "ok".
    mutating func tocar(_ tecla: String, agora: Double) -> Efeito {
        if agora - ultimoToque > Self.abandono { digitos = ""; completo = false; comecou = nil; aviso = nil }
        let anterior = ultimoToque
        ultimoToque = agora
        switch tecla {
        case "apagar":
            aviso = nil
            if digitos.isEmpty { completo = false } else { digitos.removeLast() }
            if digitos.isEmpty { comecou = nil }
        case "ddd":
            aviso = nil; digitos = ""; comecou = nil; completo.toggle()
        case "ok":
            // a second tap on OK right after a saved number is the same OK, not a new, empty one
            if digitos.isEmpty, avisoOk, agora - anterior < 3_000 { return .nada }
            guard faltam == 0 else {
                aviso = faltam == 1 ? "Falta 1 número" : "Faltam \(faltam) números"; avisoOk = false
                return .nada
            }
            guard Self.valido(numero) else { aviso = "Confira o número"; avisoOk = false; return .nada }
            let n = numero, inicio = comecou ?? agora
            digitos = ""; completo = false; comecou = nil
            aviso = "Anotado, final \(n.suffix(4))"; avisoOk = true
            return .anotar(numero: n, duracaoMs: max(0, agora - inicio))
        default:
            guard tecla.count == 1, let c = tecla.first, ("0"..."9").contains(c) else { return .nada }
            aviso = nil
            guard faltam > 0 else { return .nada }
            if digitos.isEmpty { comecou = agora }
            digitos.append(c)
        }
        return .nada
    }

    /// What the widget draws at `agora` (a draft left alone and an old notice are not shown).
    func visto(_ agora: Double) -> QuickTeclado {
        var t = self
        if agora - ultimoToque >= Self.abandono { t.digitos = ""; t.completo = false; t.comecou = nil }
        if agora - ultimoToque >= Self.avisoDura { t.aviso = nil }
        return t
    }

    /// The VANT came to the front in the middle of the typing: iOS can open the app instead of
    /// counting a fast tap on a widget. The app then goes on with the same digits.
    func interrompido(_ agora: Double) -> Bool { !digitos.isEmpty && agora - ultimoToque < 15_000 }

    /// the number's fixed part and typed part, drawn in two colours
    var fixo: String { completo ? "" : "(\(Self.dddPadrao)) 9 " }
    var escrito: String {
        let d = Array(digitos)
        guard completo else { return d.count > 4 ? String(d[0..<4]) + " " + String(d[4...]) : digitos }
        if d.count <= 2 { return "(" + digitos }
        let ddd = "(" + String(d[0..<2]) + ") "
        if d.count <= 7 { return ddd + String(d[2...]) }
        return ddd + String(d[2..<7]) + " " + String(d[7...])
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
    /// the last sale the server confirmed for a Quick tap, when it was a moment ago
    let valor: Double?
    let quando: Double
    /// first digit → OK; nil when it was finished inside the app
    let duracaoMs: Double?
}

enum QuickConfianca {
    /// a sale older than this is not "the sale just made"
    static let vendaVale: Double = 600_000
    static func valorDaVenda(_ v: QuickArmazem.UltimaVenda?, conta: String, agora: Double) -> Double? {
        guard let v, v.conta == conta, agora - v.quando < vendaVale else { return nil }
        return v.valor
    }

    /// One key of the widget. Local and quick: no network here.
    static func tocar(_ tecla: String, agora: Double = Date().timeIntervalSince1970 * 1000) {
        guard let conta = QuickArmazem.conta else { return }
        var efeito = QuickTeclado.Efeito.nada
        QuickArmazem.mudarTeclado { efeito = $0.tocar(tecla, agora: agora) }
        if case .anotar(let numero, let ms) = efeito { anotar(numero, conta: conta, duracaoMs: ms, agora: agora) }
    }

    static func anotar(_ numero: String, conta: String, duracaoMs: Double?, agora: Double = Date().timeIntervalSince1970 * 1000) {
        let valor = valorDaVenda(QuickArmazem.ultimaVenda, conta: conta, agora: agora)
        QuickArmazem.adicionarContato(.init(id: UUID().uuidString.lowercased(), conta: conta, numero: numero, valor: valor, quando: agora, duracaoMs: duracaoMs))
    }
}
