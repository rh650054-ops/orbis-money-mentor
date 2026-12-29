import XCTest

/// Rick, 26/12/2026: "abrindo a VANT pelo Quick aparece esse teclado; é só quando eu clico no Pix da
/// confiança". Real taps, on the real card (made-up numbers), that the keypad opens by its button only.
final class ToqueTestes: XCTestCase {
    private let vant = XCUIApplication(bundleIdentifier: "app.vant.vendas")
    private let tela = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    /// only the keypad has it
    private var teclado: XCUIElement { vant.buttons["Anotar contato"] }

    private static var primeira = true

    override func setUp() {
        continueAfterFailure = false
        // the app opens once, starts the DEFCON card and stays as the seller leaves it
        vant.launchArguments = ["-atividade"]
        vant.launch()
        XCTAssertTrue(vant.wait(for: .runningForeground, timeout: 30))
        sleep(Self.primeira ? 15 : 4); Self.primeira = false   // the first card after installing takes longer
        for b in ["Permitir", "Allow"] where tela.buttons[b].exists { tela.buttons[b].tap() }
        XCTAssertFalse(teclado.exists, "the keypad is not there when the app starts")
        vant.launchArguments = []
        XCUIDevice.shared.press(.home)
        sleep(2)
    }

    // MARK: the card, outside the button

    func testCartaoComAppAberto() { bloquear(); tocarNoCartao(); conferir(teclado: false, "cartao-app-aberto") }
    func testCartaoComAppFechado() { vant.terminate(); bloquear(); tocarNoCartao(); conferir(teclado: false, "cartao-app-fechado") }

    // MARK: the button

    func testBotaoComAppAberto() { bloquear(); tocarNoBotao(); conferir(teclado: true, "botao-app-aberto") }
    func testBotaoComAppFechado() { vant.terminate(); bloquear(); tocarNoBotao(); conferir(teclado: true, "botao-app-fechado") }

    // MARK: the request does not outlive the tap

    /// the keypad was left on screen (no X) and the VANT is opened later by its icon
    func testVoltarPeloIconeDepoisDoBotao() {
        bloquear(); tocarNoBotao(); conferir(teclado: true, "volta-1-botao")
        XCUIDevice.shared.press(.home); sleep(3)
        vant.activate(); conferir(teclado: false, "volta-2-icone")
    }
    func testAbrirDoZeroDepoisDoBotao() {
        bloquear(); tocarNoBotao(); conferir(teclado: true, "zero-1-botao")
        vant.terminate(); vant.activate(); conferir(teclado: false, "zero-2-icone")
    }
    /// button, X, then the card: the app, not the keypad; then the button again: the keypad
    func testFecharTocarNoCartaoEDeNovoNoBotao() {
        bloquear(); tocarNoBotao(); conferir(teclado: true, "ciclo-1-botao")
        vant.buttons["Fechar"].tap(); sleep(1); XCTAssertFalse(teclado.exists)
        bloquear(); tocarNoCartao(); conferir(teclado: false, "ciclo-2-cartao")
        bloquear(); tocarNoBotao(); conferir(teclado: true, "ciclo-3-botao")
    }

    // MARK: the address (what the home screen's extra large widget uses)

    func testEnderecoComAppAberto() { vant.open(URL(string: "vant://confianca")!); conferir(teclado: true, "endereco-app-aberto") }
    func testEnderecoComAppFechado() { vant.terminate(); vant.open(URL(string: "vant://confianca")!); conferir(teclado: true, "endereco-app-fechado") }

    // MARK: what the card shows (29/12: a new account saw no buttons and no reason)

    func testCartaoMostraOsTresBotoes() {
        bloquear()
        for inicio in ["Registrar venda de", "Registrar abordagem", "Pix da confiança"] {
            XCTAssertTrue(rotulo(inicio).waitForExistence(timeout: 5), "\(inicio): on the lock screen")
        }
        XCTAssertFalse(rotulo("Toque pra registrar").exists, "no hint when the buttons are there")
    }
    func testCartaoSemConexaoDizOQueFazer() {
        vant.terminate(); vant.launchArguments = ["-atividade-sem-botoes"]; vant.launch()
        XCTAssertTrue(vant.wait(for: .runningForeground, timeout: 30)); sleep(4)
        vant.launchArguments = []
        XCUIDevice.shared.press(.home); sleep(2)
        bloquear()
        XCTAssertTrue(rotulo("Toque pra registrar").waitForExistence(timeout: 5), "never an empty row")
        XCTAssertFalse(rotulo("Pix da confiança").exists)
        tocarNoCartao(); conferir(teclado: false, "cartao-sem-botoes")
    }
    private func rotulo(_ inicio: String) -> XCUIElement {
        tela.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", inicio)).firstMatch
    }

    // MARK: steps

    private func bloquear() {
        let botao = NSSelectorFromString("pressLockButton")
        for _ in 1...3 {
            XCUIDevice.shared.perform(botao); sleep(2)
            XCUIDevice.shared.perform(botao); sleep(2)
            if titulo.waitForExistence(timeout: 10) { break }
        }
        for b in ["Permitir", "Allow", "Always Allow", "Sempre Permitir"] where tela.buttons[b].exists { tela.buttons[b].tap(); sleep(1) }
        foto("bloqueada")
        if !titulo.exists { print(tela.debugDescription); XCTFail("the card is not on the lock screen") }
    }
    private var titulo: XCUIElement { tela.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'VANT QUICK'")).firstMatch }
    private func tocarNoCartao() { titulo.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    private func tocarNoBotao() {
        let b = tela.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Pix da confiança'")).firstMatch
        if !b.waitForExistence(timeout: 5) { print(tela.debugDescription); XCTFail("no Pix da confiança button") }
        b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    }
    private func conferir(teclado esperado: Bool, _ nome: String) {
        // XCUITest can keep saying "background" for an app opened from the lock screen, so what counts is
        // what is on screen: the lock screen's card gone, and the keypad there or not
        let inicio = Date()
        var saiu = false, visto = false
        while Date().timeIntervalSince(inicio) < 30 {
            saiu = saiu || !titulo.isHittable
            visto = vant.state.rawValue >= XCUIApplication.State.runningBackground.rawValue && teclado.exists
            if saiu, visto || Date().timeIntervalSince(inicio) > 12 { break }
            usleep(500_000)
        }
        print("TOQUE \(nome): saiu=\(saiu) teclado=\(visto) estado=\(vant.state.rawValue) em \(Int(Date().timeIntervalSince(inicio))) s")
        sleep(1); foto(nome)
        XCTAssertTrue(saiu, "\(nome): the VANT opens")
        XCTAssertEqual(visto, esperado, "\(nome): keypad")
    }
    private func foto(_ nome: String) {
        guard let pasta = ProcessInfo.processInfo.environment["SAIDA"] else { return }
        let teste = name.split(separator: " ").last.map { $0.dropLast() } ?? ""
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(pasta)/\(teste)-\(nome).png"))
    }
}
