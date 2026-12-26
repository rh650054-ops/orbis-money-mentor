import XCTest

/// Rick, 26/12/2026: "abrindo a VANT pelo Quick aparece esse teclado; é só quando eu clico no Pix da
/// confiança". Real taps, on the real card (made-up numbers), that the keypad opens by its button only.
final class ToqueTestes: XCTestCase {
    private let vant = XCUIApplication(bundleIdentifier: "app.vant.vendas")
    private let tela = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    /// only the keypad has it
    private var teclado: XCUIElement { vant.buttons["Anotar contato"] }

    override func setUp() {
        continueAfterFailure = false
        // the app opens once, starts the DEFCON card and stays as the seller leaves it
        vant.launchArguments = ["-atividade"]
        vant.launch()
        XCTAssertTrue(vant.wait(for: .runningForeground, timeout: 30))
        sleep(4)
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

    // MARK: steps

    private func bloquear() {
        let botao = NSSelectorFromString("pressLockButton")
        XCUIDevice.shared.perform(botao); sleep(2)
        XCUIDevice.shared.perform(botao); sleep(3)
        for b in ["Permitir", "Allow", "Always Allow", "Sempre Permitir"] where tela.buttons[b].exists { tela.buttons[b].tap(); sleep(1) }
        foto("bloqueada")
        if !titulo.waitForExistence(timeout: 10) { print(tela.debugDescription); XCTFail("the card is not on the lock screen") }
    }
    private var titulo: XCUIElement { tela.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'VANT QUICK'")).firstMatch }
    private func tocarNoCartao() { titulo.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    private func tocarNoBotao() {
        let b = tela.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Pix da confiança'")).firstMatch
        if !b.waitForExistence(timeout: 5) { print(tela.debugDescription); XCTFail("no Pix da confiança button") }
        b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    }
    private func conferir(teclado esperado: Bool, _ nome: String) {
        let abriu = vant.wait(for: .runningForeground, timeout: 15)
        sleep(3); foto(nome)
        if !abriu { print(tela.debugDescription) }
        XCTAssertTrue(abriu, "\(nome): the VANT opens")
        XCTAssertEqual(teclado.exists, esperado, "\(nome): keypad")
    }
    private func foto(_ nome: String) {
        guard let pasta = ProcessInfo.processInfo.environment["SAIDA"] else { return }
        let teste = name.split(separator: " ").last.map { $0.dropLast() } ?? ""
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(pasta)/\(teste)-\(nome).png"))
    }
}
