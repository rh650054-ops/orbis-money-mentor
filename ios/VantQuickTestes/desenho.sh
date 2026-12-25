#!/bin/bash
# Draws the extra large widget (test build 25/12/2026) to PNG on the Mac runner, with the real view
# code, at the content sizes of three iPhones. No simulator, no signing. Usage: desenho.sh <out dir>
set -euo pipefail
S="$1"; mkdir -p "$S"; T=$(mktemp -d); C=ios/App/VantQuickCompartilhado
# one file, so the drawing code below reaches the widget's private views; the intents are stand-ins
{
  echo 'import ImageIO'
  cat ios/App/VantQuick/VendaRapidaWidget.swift
  cat <<'SWIFT'
struct RegistrarVendaIntent: AppIntent { static var title: LocalizedStringResource = "v"; init() {}; init(origem: String, opcao: String = "", valor: Double = 0) {}; func perform() async throws -> some IntentResult { .result() } }
struct RegistrarAbordagemIntent: AppIntent { static var title: LocalizedStringResource = "a"; init() {}; init(origem: String) {}; func perform() async throws -> some IntentResult { .result() } }
struct TeclaContatoIntent: AppIntent { static var title: LocalizedStringResource = "t"; init() {}; init(_ t: String) {}; func perform() async throws -> some IntentResult { .result() } }
enum QuickAcao { static func resolverDuvida() async {} }
struct Aviso: View { let titulo: String, texto: String; var body: some View { Text(titulo) } }
@MainActor func desenhar(_ nome: String, _ w: CGFloat, _ h: CGFloat, _ e: VendaEntrada) {
    let v = Maior(e: e).frame(width: w - 32, height: h - 32).padding(16).background(Color.black).environment(\.colorScheme, .dark)
    let r = ImageRenderer(content: v); r.scale = 2
    guard let g = r.cgImage else { print("sem imagem \(nome)"); exit(1) }
    let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: CommandLine.arguments[1] + "/\(nome).png") as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(d, g, nil); guard CGImageDestinationFinalize(d) else { exit(1) }
    print("\(nome) \(g.width)x\(g.height)")
}
@main struct Desenho { @MainActor static func main() {
    var d = DiaQuick(faturamento: 330, meta: 600, restante: 270, progresso: 0.55, vendas: 20, abordagens: 52, conversao: 0.38)
    d.bloco = 3; d.inicio = Date().addingTimeInterval(-1440); d.fim = Date().addingTimeInterval(2160)
    d.opcoes = [.init(id: "a", valor: 15, qtd: nil, nome: nil, metodo: nil, fonte: nil), .init(id: "b", valor: 30, qtd: 2, nome: nil, metodo: nil, fonte: "produto")]
    let u = QuickArmazem.Ultima(id: "x", tipo: "venda", estado: "confirmada", texto: "Venda de R$ 15,00 confirmada", quando: 0)
    var t = QuickTeclado(); var a = 1_000_000.0
    for c in "00001234" { _ = t.tocar(String(c), agora: a); a += 300 }
    var ok = t; _ = ok.tocar("ok", agora: a)
    var falta = QuickTeclado(); for c in "000012" { _ = falta.tocar(String(c), agora: a) }; _ = falta.tocar("ok", agora: a)
    let e = { (k: QuickTeclado) in VendaEntrada(date: Date(), conta: "x", ultima: u, interativo: true, dia: d, teclado: k, valorDaVenda: 15) }
    desenhar("393-digitando", 338, 550, e(t)); desenhar("393-anotado", 338, 550, e(ok)); desenhar("393-falta", 338, 550, e(falta))
    desenhar("430-digitando", 364, 594, e(t)); desenhar("375-digitando", 321, 500, e(t))
    desenhar("393-sem-defcon", 338, 550, VendaEntrada(date: Date(), conta: "x", ultima: nil, interativo: true, dia: nil, teclado: t))
} }
SWIFT
} > "$T/tela.swift"
xcrun swiftc -parse-as-library -swift-version 5 -target arm64-apple-macos27.0 -o "$T/desenho" \
  "$T/tela.swift" ios/App/VantQuick/Estilo.swift $C/QuickServidor.swift $C/QuickArmazem.swift $C/QuickKeychain.swift $C/QuickContato.swift
"$T/desenho" "$S"
