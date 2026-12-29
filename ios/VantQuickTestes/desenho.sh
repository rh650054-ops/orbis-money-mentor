#!/bin/bash
# Pictures of the test build (25/12/2026) from the real view code, made-up numbers: the extra large
# widget and the lock screen card (a small program run inside the iPhone simulator, which must be
# booted). Usage: desenho.sh <out dir>
set -euo pipefail
S="$1"; mkdir -p "$S"; T=$(mktemp -d); C=ios/App/VantQuickCompartilhado
# one file, so the drawing code reaches the widget's private views
{
  echo 'import ImageIO'; cat ios/App/VantQuick/VendaRapidaWidget.swift
  cat <<'SWIFT'
@MainActor func desenhar<V: View>(_ nome: String, _ v: V) {
    let r = ImageRenderer(content: v.environment(\.colorScheme, .dark)); r.scale = 2
    guard let g = r.cgImage, let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: CommandLine.arguments[1] + "/\(nome).png") as CFURL, "public.png" as CFString, 1, nil) else { print("sem imagem \(nome)"); return }
    CGImageDestinationAddImage(d, g, nil); print("\(nome) \(g.width)x\(g.height) \(CGImageDestinationFinalize(d))")
}
@main struct Desenho { @MainActor static func main() {
    let agora = Date()
    var d = DiaQuick(faturamento: 330, meta: 600, restante: 270, progresso: 0.55, vendas: 20, abordagens: 52, conversao: 0.38)
    d.bloco = 3; d.inicio = agora.addingTimeInterval(-1440); d.fim = agora.addingTimeInterval(2160)
    d.opcoes = [.init(id: "a", valor: 15, qtd: nil, nome: nil, metodo: nil, fonte: nil), .init(id: "b", valor: 30, qtd: 2, nome: nil, metodo: nil, fonte: "produto")]
    let u = QuickArmazem.Ultima(id: "x", tipo: "venda", estado: "confirmada", texto: "Venda de R$ 15,00 confirmada", quando: 0)
    let c = { (n: String, v: Double?, m: Double) in QuickContato(id: n, conta: "x", numero: n, valor: v, quando: (agora.timeIntervalSince1970 - m * 60) * 1000, duracaoMs: 3000) }
    let tres = [c("11900001234", 15, 2), c("11900005678", 30, 14), c("11900004321", nil, 31), c("11900008765", 15, 40)]
    for (n, w, h) in [("393", 338.0, 550.0), ("430", 364.0, 594.0)] {
        desenhar("\(n)-maior", Maior(e: VendaEntrada(date: agora, conta: "x", ultima: u, interativo: true, dia: d, contatos: tres))
            .frame(width: w - 32, height: h - 32).padding(16).background(Color.black))
    }
    desenhar("393-maior-vazio", Maior(e: VendaEntrada(date: agora, conta: "x", ultima: nil, interativo: true, dia: nil)).frame(width: 306, height: 518).padding(16).background(Color.black))
    var s = QuickAtributos.ContentState(blocoInicio: agora.addingTimeInterval(-1440), blocoFim: agora.addingTimeInterval(2160), bloco: 3, totalBlocos: 6,
                                        faturamentoBloco: 60, metaHora: 100, vendasBloco: 4, pausado: false)
    s.faturamentoDia = 330; s.metaDia = 600; s.vendasDia = 20; s.abordagensDia = 52; s.interativo = true
    s.botoes = [.init(id: "a", valor: 15, rotulo: "Venda rápida"), .init(id: "b", valor: 30, rotulo: "2 unidades")]
    for w in [371.0, 408.0] { desenhar("bloqueada-\(Int(w))", TelaBloqueada(s: s).frame(width: w).background(Color.black)) }
    s.botoes = [.init(id: "a", valor: 12.5, rotulo: "Venda rápida")]
    desenhar("bloqueada-um-valor", TelaBloqueada(s: s).frame(width: 371).background(Color.black))
    s.interativo = false
    desenhar("bloqueada-sem-botoes", TelaBloqueada(s: s).frame(width: 371).background(Color.black))
    exit(0)
} }
SWIFT
} > "$T/tela.swift"
SDK=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun swiftc -parse-as-library -swift-version 5 -sdk "$SDK" -target arm64-apple-ios27.0-simulator -o "$T/desenho" \
  "$T/tela.swift" ios/App/VantQuick/{Estilo,PainelWidget,DefconAtividade}.swift "$C"/*.swift
codesign --force --sign - "$T/desenho"
xcrun simctl spawn booted "$T/desenho" "$S"
