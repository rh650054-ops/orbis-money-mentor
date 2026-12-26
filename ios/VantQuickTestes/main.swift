// Behavioural tests of the Live Activity / widget ordering rules (review of 28/11/2026).
// Plain Swift, run on the macOS CI runner (ios-compila.yml), outside the Xcode project:
//   swiftc QuickServidor.swift QuickArmazem.swift QuickKeychain.swift main.swift && ./a.out
// They run the SAME QuickOrdem code the app and the widget extension use, with panels decoded
// from JSON exactly as the server sends them.
import Foundation

var falhas = 0, total = 0
func checar(_ nome: String, _ ok: Bool) {
    total += 1
    if ok { print("ok      \(nome)") } else { falhas += 1; print("FALHOU  \(nome)") }
}

let t0 = Date(timeIntervalSince1970: 1_795_800_000)
func hora(_ s: Double) -> String {
    let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f.string(from: t0.addingTimeInterval(s))
}
/// A panel as the server sends it.
func painel(sessao: String? = "S1", gerado: Double, bloco: Int = 1, dia: Double, fatBloco: Double, vendasBloco: Int = 0,
            vendas: Int = 0, inicio: Double = 0, estado: String = "running") -> QuickServidor.Painel {
    var o: [String: Any] = ["opcoes": [], "geradoEm": gerado]
    if let sessao {
        o.merge(["sessao": sessao, "data": "2026-11-28", "faturamento": dia, "meta": 270, "vendas": vendas, "abordagens": vendas * 2,
                 "bloco": bloco, "totalBlocos": 8, "blocoEstado": estado, "blocoInicio": hora(inicio), "blocoFim": hora(inicio + 3600),
                 "faturamentoBloco": fatBloco, "metaHora": 33.75, "vendasBloco": vendasBloco]) { $1 }
    }
    let dados = try! JSONSerialization.data(withJSONObject: o)
    return try! JSONDecoder().decode(QuickServidor.Painel.self, from: dados)
}
/// What the app writes (its own copy of the DEFCON).
func doApp(sessao: String? = "S1", bloco: Int = 1, dia: Double, fatBloco: Double, inicio: Double = 0, pausado: Bool = false) -> QuickVista {
    QuickVista(sessao: sessao, versao: nil, bloco: bloco, totalBlocos: 8, blocoInicio: t0.addingTimeInterval(inicio),
               blocoFim: t0.addingTimeInterval(inicio + 3600), pausado: pausado, faturamentoBloco: fatBloco, metaHora: 33.75,
               vendasBloco: 0, faturamentoDia: dia, metaDia: 270, vendasDia: 0, abordagensDia: 0, rapidaValor: nil)
}
func servidor(_ v: QuickVista, _ p: QuickServidor.Painel) -> QuickVista { QuickOrdem.comServidor(v, p) ?? v }

// 0. the 28/11 bug: after a tap, the island (block) and the lock screen (day) agree
var v = doApp(dia: 0, fatBloco: 0)
v = servidor(v, painel(gerado: 1000, dia: 120, fatBloco: 120, vendasBloco: 6, vendas: 6))
checar("0  tap answer: island R$ 120 (block) = lock screen R$ 120 (day), 6 sales in the block",
       v.faturamentoBloco == 120 && v.faturamentoDia == 120 && v.vendasBloco == 6)

// 1. answers out of order
v = doApp(dia: 0, fatBloco: 0)
v = servidor(v, painel(gerado: 2000, dia: 160, fatBloco: 160))     // the 2nd tap's answer arrives first
v = servidor(v, painel(gerado: 1000, dia: 140, fatBloco: 140))     // the 1st tap's answer arrives late
checar("1  out of order: the late older answer (R$ 140) never replaces the newer one (R$ 160)",
       v.faturamentoDia == 160 && v.faturamentoBloco == 160 && v.versao == 2000)

// 2. legitimate reversal: a NEWER answer with less money is drawn
v = servidor(v, painel(gerado: 3000, dia: 140, fatBloco: 140))
checar("2  sale reversed: the newer answer with R$ 20 less is drawn (newer wins, not higher)",
       v.faturamentoDia == 140 && v.faturamentoBloco == 140)

// 3. confirmed sale, then an outdated write of the app
v = doApp(dia: 100, fatBloco: 100)
v = servidor(v, painel(gerado: 1000, dia: 120, fatBloco: 120, vendasBloco: 6))
v = QuickOrdem.comApp(v, doApp(dia: 100, fatBloco: 100), interativo: true)   // the app had not seen the tap yet
checar("3  app writes its older copy after a confirmed tap: R$ 120 stays (day and block)",
       v.faturamentoDia == 120 && v.faturamentoBloco == 120 && v.vendasBloco == 6 && v.versao == 1000)

// 4. block change with an old cached answer
v = doApp(dia: 120, fatBloco: 120, inicio: 0)
v = servidor(v, painel(gerado: 1000, bloco: 1, dia: 120, fatBloco: 120))
v = QuickOrdem.comApp(v, doApp(bloco: 2, dia: 120, fatBloco: 0, inicio: 3600), interativo: true)   // app starts block 2
checar("4a block 2 started in the app: block 2's money (R$ 0) with block 2's countdown",
       v.bloco == 2 && v.faturamentoBloco == 0 && v.blocoInicio == t0.addingTimeInterval(3600) && v.faturamentoDia == 120)
v = servidor(v, painel(gerado: 900, bloco: 1, dia: 120, fatBloco: 120, inicio: 0))   // an old block-1 answer arrives
checar("4b an older answer of block 1 is dropped: never block 1's money/time over block 2",
       v.bloco == 2 && v.faturamentoBloco == 0 && v.blocoInicio == t0.addingTimeInterval(3600))
v = servidor(v, painel(gerado: 1100, bloco: 1, dia: 120, fatBloco: 120, inicio: 0))  // even a newer read that still says block 1
checar("4c a block-1 answer is dropped once block 2 is shown, even if stamped later",
       v.bloco == 2 && v.faturamentoBloco == 0)
v = servidor(v, painel(gerado: 1200, bloco: 2, dia: 140, fatBloco: 20, vendasBloco: 1, inicio: 3600))
checar("4d the first block-2 answer is drawn whole: R$ 20 in the block, R$ 140 the day, block-2 time",
       v.bloco == 2 && v.faturamentoBloco == 20 && v.faturamentoDia == 140 && v.blocoInicio == t0.addingTimeInterval(3600))
// the same block number: money and timing never come from two different blocks
v = QuickOrdem.comApp(v, doApp(bloco: 2, dia: 140, fatBloco: 20, inicio: 3600), interativo: true)
checar("4e every state drawn has money and countdown of the same block", v.bloco == 2 && v.blocoInicio == t0.addingTimeInterval(3600))

// 5. pause and resume
v = doApp(dia: 120, fatBloco: 120)
v = servidor(v, painel(gerado: 1000, dia: 120, fatBloco: 120))
v = QuickOrdem.comApp(v, doApp(dia: 120, fatBloco: 120, pausado: true), interativo: true)
checar("5a pause in the app (even offline) shows at once, the server's money stays", v.pausado && v.faturamentoDia == 120)
v = servidor(v, painel(gerado: 1100, dia: 120, fatBloco: 120, estado: "paused"))
checar("5b the server's answer agrees (paused)", v.pausado)
v = QuickOrdem.comApp(v, doApp(dia: 120, fatBloco: 120, inicio: 600, pausado: false), interativo: true)
checar("5c resume: running again with the resumed countdown", !v.pausado && v.blocoInicio == t0.addingTimeInterval(600))
v = servidor(v, painel(gerado: 1050, dia: 120, fatBloco: 120, estado: "paused"))
checar("5d a late 'paused' answer from before the resume is dropped", !v.pausado)

// 6. session ended and a new one started (restart, new day)
v = doApp(sessao: "S1", dia: 120, fatBloco: 120)
v = servidor(v, painel(sessao: "S1", gerado: 1000, dia: 120, fatBloco: 120))
v = QuickOrdem.comApp(v, doApp(sessao: "S2", dia: 0, fatBloco: 0), interativo: true)   // the app starts session S2
checar("6a new session: the app's S2 numbers (R$ 0), not S1's", v.sessao == "S2" && v.faturamentoDia == 0 && v.versao == nil)
v = servidor(v, painel(sessao: "S1", gerado: 5000, dia: 120, fatBloco: 120))
checar("6b a late answer of the old session S1 never updates S2 (even stamped later)", v.sessao == "S2" && v.faturamentoDia == 0)
v = servidor(v, painel(sessao: "S2", gerado: 5100, dia: 20, fatBloco: 20))
checar("6c S2's own answers are drawn", v.sessao == "S2" && v.faturamentoDia == 20)
checar("6d a panel with no DEFCON today changes nothing on the activity",
       QuickOrdem.comServidor(v, painel(sessao: nil, gerado: 9000, dia: 0, fatBloco: 0)) == nil)

// 7. not interactive: the app's copy, exactly as before the review (other accounts unchanged)
let antes = servidor(doApp(dia: 0, fatBloco: 0), painel(gerado: 1000, dia: 120, fatBloco: 120))
let app = doApp(dia: 50, fatBloco: 50)
checar("7  not interactive: the app's write is drawn as is", QuickOrdem.comApp(antes, app, interativo: false) == app)

// 8. the widgets' cached panel (App Group)
let c1 = QuickArmazem.PainelDoServidor(conta: "A", quando: 0, painel: painel(gerado: 2000, dia: 160, fatBloco: 160))
checar("8a cache: an older answer of the same account does not replace a newer one",
       !QuickOrdem.substituiCache(painel(gerado: 1000, dia: 140, fatBloco: 140), conta: "A", atual: c1))
checar("8b cache: a newer answer with less money (reversal) replaces it",
       QuickOrdem.substituiCache(painel(gerado: 3000, dia: 140, fatBloco: 140), conta: "A", atual: c1))
checar("8c account switch: another account's cached panel is always replaced",
       QuickOrdem.substituiCache(painel(gerado: 1, dia: 0, fatBloco: 0), conta: "B", atual: c1))
checar("8d cache: a newer answer of a new session (restart / new day) replaces the old one",
       QuickOrdem.substituiCache(painel(sessao: "S2", gerado: 2500, dia: 0, fatBloco: 0), conta: "A", atual: c1))
checar("8e server answers without a stamp (old server) are still accepted (compatibility)",
       QuickOrdem.substituiCache(painel(gerado: 0, dia: 1, fatBloco: 1), conta: "A",
                                 atual: .init(conta: "A", quando: 0, painel: { var p = painel(gerado: 0, dia: 1, fatBloco: 1); p.geradoEm = nil; return p }())))

// 9. block change while the app's own copy is behind (review 28/11, 2nd round)
v = doApp(dia: 100, fatBloco: 100)
v = servidor(v, painel(gerado: 1000, bloco: 1, dia: 120, fatBloco: 120, vendasBloco: 6))   // a tap the app has not seen
v = QuickOrdem.comApp(v, doApp(bloco: 2, dia: 100, fatBloco: 0, inicio: 3600), interativo: true)
checar("9a app starts block 2 with a stale day (R$ 100): the day stays the server's R$ 120",
       v.bloco == 2 && v.faturamentoDia == 120 && v.faturamentoBloco == 0 && v.blocoInicio == t0.addingTimeInterval(3600))
v = servidor(v, painel(gerado: 1100, bloco: 2, dia: 120, fatBloco: 0))
checar("9b the pull after it confirms block 2 at R$ 0 and the day at R$ 120", v.bloco == 2 && v.faturamentoDia == 120)
v = servidor(v, painel(gerado: 1200, bloco: 2, dia: 100, fatBloco: 0))
checar("9c a later reversal of R$ 20 is drawn (reductions are never blocked)", v.faturamentoDia == 100)

// 10. ties and microseconds
v = servidor(doApp(dia: 0, fatBloco: 0), painel(gerado: 1000.250, dia: 40, fatBloco: 40))
checar("10a microseconds order two answers of the same millisecond (1000.249 is older)",
       QuickOrdem.comServidor(v, painel(gerado: 1000.249, dia: 20, fatBloco: 20)) == nil)
checar("10b an exact tie is accepted (never treated as older): the later arrival is drawn",
       QuickOrdem.comServidor(v, painel(gerado: 1000.250, dia: 60, fatBloco: 60))?.faturamentoDia == 60)

// 11. Live Activity updates run one at a time (QuickFila)
final class Caixa: @unchecked Sendable { var valor = 0; var dentro = 0; var maxDentro = 0; let trava = NSLock() }
let caixa = Caixa()
await withTaskGroup(of: Void.self) { g in
    for _ in 0..<40 {
        g.addTask {
            await QuickFila.atividade.rodar {
                caixa.trava.lock(); caixa.dentro += 1; caixa.maxDentro = max(caixa.maxDentro, caixa.dentro); let lido = caixa.valor; caixa.trava.unlock()
                try? await Task.sleep(nanoseconds: UInt64.random(in: 100_000...2_000_000))   // an await, like activity.update
                caixa.trava.lock(); caixa.valor = lido + 1; caixa.dentro -= 1; caixa.trava.unlock()
            }
        }
    }
}
checar("11 40 concurrent read-modify-writes: none lost (40) and never two at once", caixa.valor == 40 && caixa.maxDentro == 1)

// 12. batched pulls (QuickAgrupador)
final class Contador: @unchecked Sendable { var n = 0; var inicios: [Date] = []; let trava = NSLock() }
let cont = Contador()
let agrupador = QuickAgrupador(intervaloMs: 50) {
    cont.trava.lock(); cont.n += 1; cont.inicios.append(Date()); cont.trava.unlock()
    try? await Task.sleep(nanoseconds: 30_000_000)
}
var ultimoPedido = Date()
await withTaskGroup(of: Void.self) { g in
    for k in 0..<25 {
        g.addTask { try? await Task.sleep(nanoseconds: UInt64(k) * 2_000_000); await agrupador.pedir() }
    }
    ultimoPedido = Date().addingTimeInterval(0.048)
}
try? await Task.sleep(nanoseconds: 300_000_000)
checar("12a 25 requests in 50 ms become at most 3 pulls (\(cont.n))", cont.n >= 1 && cont.n <= 3)
checar("12b a pull started after the last request (no change is left without a fresh read)",
       (cont.inicios.last ?? .distantPast) >= ultimoPedido.addingTimeInterval(-0.05))

// 13. the widgets' cache under concurrent writers (files per answer, no lock)
let pastaTeste = FileManager.default.temporaryDirectory.appendingPathComponent("vant-quick-teste-\(UUID().uuidString)", isDirectory: true)
QuickArmazem.pastaDeTeste = pastaTeste
QuickArmazem.conta = "A"
let carimbos = (1...300).map { _ in Double(Int.random(in: 1_000_000...9_999_999)) / 1000 }
DispatchQueue.concurrentPerform(iterations: carimbos.count) { k in
    _ = QuickArmazem.guardarPainelServidor(conta: "A", painel(gerado: carimbos[k], dia: carimbos[k], fatBloco: 0))
}
checar("13a 300 answers written by 8+ threads at once: the newest one is the one read",
       QuickArmazem.painelServidor?.painel.geradoEm == carimbos.max())
_ = QuickArmazem.guardarPainelServidor(conta: "A", painel(gerado: 1, dia: 1, fatBloco: 0))
checar("13b an older answer written afterwards does not replace it", QuickArmazem.painelServidor?.painel.geradoEm == carimbos.max())
QuickArmazem.conta = "B"
checar("13c account switch: B never reads A's cached panel", QuickArmazem.painelServidor == nil)
checar("13d a late answer of A after the switch is not stored", !QuickArmazem.guardarPainelServidor(conta: "A", painel(gerado: 99_999, dia: 1, fatBloco: 0)))
_ = QuickArmazem.guardarPainelServidor(conta: "B", painel(gerado: 5, dia: 7, fatBloco: 0))
checar("13e B's own answer is read, even with an older stamp than A's (A's files are not B's)", QuickArmazem.painelServidor?.painel.faturamento == 7)
checar("13g A's answers are no longer on the phone once B stores its own", (try? FileManager.default.contentsOfDirectory(atPath: pastaTeste.appendingPathComponent("paineis-servidor").path))?.allSatisfy { $0.contains("_B_") } == true)
QuickArmazem.limpar()
checar("13f sign-out wipes every cached answer", QuickArmazem.painelServidor == nil)
try? FileManager.default.removeItem(at: pastaTeste)

// ---- 14. "Meta do mês" widget (02/12/2026): month total, what is left and the pace per working day ----
do {
    let quarta = ISO8601DateFormatter().date(from: "2026-12-02T15:00:00Z")!   // Wed 02/12, 12:00 in Brazil
    func mes(dia: String = "2026-12-02", mes: String = "2026-12", ateOntem: Double, doDia: Double, meta: Double = 6000,
             semana: [Int] = [2, 3, 4, 5, 6, 7]) -> QuickArmazem.Mes {
        .init(conta: "c", mes: mes, dia: dia, ateOntem: ateOntem, doDia: doDia, meta: meta, diasTrabalho: semana, atualizadoEm: 0)
    }
    let a = MesConta.calcular(mes(ateOntem: 1215, doDia: 25), hojeAoVivo: 25, agora: quarta)!
    checar("14a today written and live are the same day: counted once", abs(a.vendido - 1240) < 0.001 && abs(a.restante - 4760) < 0.001)
    checar("14b Mon-Sat from 02/12 to 31/12 = 26 working days (4 Sundays out)", a.diasRestantes == 26)
    checar("14c pace = left / working days left, rounded to R$ 10 like the month card", a.ritmo == 180)
    let b = MesConta.calcular(mes(ateOntem: 1215, doDia: 25), hojeAoVivo: 40, agora: quarta)!
    checar("14d a Quick-button sale (live > recorded) counts at once", abs(b.vendido - 1255) < 0.001)
    let c = MesConta.calcular(mes(dia: "2026-12-01", ateOntem: 1000, doDia: 200), hojeAoVivo: 50, agora: quarta)!
    checar("14e written yesterday: yesterday counts whole, plus today's live", abs(c.vendido - 1250) < 0.001 && !c.atualizado)
    checar("14f another month: nothing shown (open the app)", MesConta.calcular(mes(mes: "2026-11", ateOntem: 5000, doDia: 0), hojeAoVivo: nil, agora: quarta) == nil)
    let d = MesConta.calcular(mes(ateOntem: 6100, doDia: 25), hojeAoVivo: nil, agora: quarta)!
    checar("14g goal reached: nothing left, no pace, shows the amount above", d.restante == 0 && d.ritmo == nil && abs(d.acima - 125) < 0.001)
    checar("14h every day set: 30 days left", MesConta.calcular(mes(ateOntem: 0, doDia: 0, semana: [1, 2, 3, 4, 5, 6, 7]), hojeAoVivo: nil, agora: quarta)!.diasRestantes == 30)
    // 14j profit mission (Rick 02/12): goal = mission revenue, days = the mission's work dates from today
    var comMissao = mes(ateOntem: 0, doDia: 25, meta: 14205)
    comMissao.datasTrabalho = (1...21).map { String(format: "2026-12-%02d", $0) }   // 01/12 is past; 20 from today
    comMissao.lucroAlvo = 10000
    let e = MesConta.calcular(comMissao, hojeAoVivo: 25, agora: quarta)!
    checar("14j mission: goal is its revenue, profit target carried", abs(e.meta - 14205) < 0.001 && e.lucroAlvo == 10000 && abs(e.restante - 14180) < 0.001)
    checar("14k mission: days are its work dates from today (past ones out), pace per those days", e.diasRestantes == 20 && e.ritmo == 710)
    let ultimo = ISO8601DateFormatter().date(from: "2026-12-31T15:00:00Z")!
    checar("14i last day of the month (a working day) = 1 day, pace = all that is left",
           MesConta.diasDeTrabalho(desde: ultimo, semana: [2, 3, 4, 5, 6, 7]) == 1)
}

// 15. sales kept on the phone without a connection (homologation build 46, 05/12/2026)
do {
    let pastaFila = FileManager.default.temporaryDirectory.appendingPathComponent("vq-fila-\(UUID().uuidString)")
    QuickArmazem.pastaDeTeste = pastaFila
    defer { try? FileManager.default.removeItem(at: pastaFila); QuickArmazem.pastaDeTeste = nil }
    func venda(_ id: String, conta: String = "A", quando: Double, valor: Double = 20) -> QuickArmazem.VendaGuardada {
        .init(id: id, conta: conta, quando: quando, origem: "atividade", opcao: "p:prod1:1", valor: valor, metodo: "pix",
              produto: "prod1", qtd: 1, sessao: "S1", bloco: 2, estado: "guardada")
    }
    QuickArmazem.guardarVenda(venda("v1", quando: 1000))
    QuickArmazem.guardarVenda(venda("v2", quando: 2000, valor: 35))
    QuickArmazem.guardarVenda(venda("v1", quando: 1000))
    checar("15a a kept sale is written once per tap id (a second write of the same tap never duplicates)", QuickArmazem.vendasGuardadas.count == 2)
    let lida = QuickArmazem.vendasGuardadas.first { $0.id == "v2" }!
    checar("15b price, product, quantity, method, session, block and original time survive on disk",
           lida.valor == 35 && lida.produto == "prod1" && lida.qtd == 1 && lida.metodo == "pix" && lida.sessao == "S1" && lida.bloco == 2 && lida.quando == 2000)
    QuickArmazem.vendaTentada("v1")
    checar("15c no answer: kept, one more attempt counted", QuickArmazem.vendasGuardadas.first { $0.id == "v1" }?.tentativas == 1)
    QuickArmazem.vendaParaRevisao("v2", motivo: "revisao_mais_de_48h")
    let rev = QuickArmazem.vendasGuardadas.first { $0.id == "v2" }
    checar("15d a refusal never drops the sale: it waits for review with the reason", rev?.estado == "revisao" && rev?.motivo == "revisao_mais_de_48h")
    QuickArmazem.vendaSincronizada("v1")
    checar("15e only a confirmed sync removes it", QuickArmazem.vendasGuardadas.map(\.id) == ["v2"])
    QuickArmazem.guardarVenda(venda("b1", conta: "B", quando: 3000))
    QuickArmazem.limpar()
    checar("15f signing out keeps the kept sales (each one carries its account)", QuickArmazem.vendasGuardadas.count == 2)
    checar("15g server confirmed (200, ok) = synced", QuickServidor.situacaoDaSincronia(status: 200, ok: true, motivo: nil) == .sincronizada)
    checar("15h a duplicate resend answered ok (the server applies an id once) = synced", QuickServidor.situacaoDaSincronia(status: 200, ok: true, motivo: "repetido") == .sincronizada)
    checar("15i server error / no signal = still kept", QuickServidor.situacaoDaSincronia(status: 503, ok: false, motivo: nil) == .inconclusiva)
    checar("15j expired credential is not the sale's fault = still kept", QuickServidor.situacaoDaSincronia(status: 200, ok: false, motivo: "credencial_expirada") == .inconclusiva)
    checar("15k older than 48 h = review, never dropped", QuickServidor.situacaoDaSincronia(status: 200, ok: false, motivo: "revisao_mais_de_48h") == .revisao("revisao_mais_de_48h"))
}

// 15b. 10/12/2026 (homologation of build 48, P0): the tap is on disk BEFORE the network is tried
do {
    let pasta = FileManager.default.temporaryDirectory.appendingPathComponent("vq-toque-\(UUID().uuidString)")
    QuickArmazem.pastaDeTeste = pasta
    defer { try? FileManager.default.removeItem(at: pasta); QuickArmazem.pastaDeTeste = nil }
    func venda(_ id: String, quando: Double, estado: String = "guardada") -> QuickArmazem.VendaGuardada {
        .init(id: id, conta: "A", quando: quando, origem: "atividade", opcao: "c", valor: 20, metodo: "pix",
              produto: nil, qtd: 1, sessao: "S1", bloco: 1, estado: estado)
    }
    let agora = 10_000_000.0
    QuickArmazem.guardarVenda(venda("antiga", quando: agora - 600_000))          // kept earlier, offline
    QuickArmazem.guardarEnviando(venda("vivo", quando: agora - 5_000))            // being sent live right now
    QuickArmazem.guardarEnviando(venda("parado", quando: agora - 120_000))        // its button's work was stopped by iOS
    checar("15b-a the tap is written before any network (state 'enviando')",
           QuickArmazem.vendasGuardadas.first { $0.id == "vivo" }?.estado == "enviando")
    let fila = QuickArmazem.filaParaEnviar(conta: "A", agora: agora)
    checar("15b-b the queue never sends a tap still being sent live (under a minute)", !fila.contains { $0.id == "vivo" })
    checar("15b-c a tap stopped by iOS (over a minute) is never lost: it joins the queue, oldest first",
           fila.map(\.id) == ["antiga", "parado"])
    QuickArmazem.toqueSemResposta("vivo")
    checar("15b-d no answer: the tap waits in the queue", QuickArmazem.vendasGuardadas.first { $0.id == "vivo" }?.estado == "guardada")
    QuickArmazem.guardarEnviando(venda("ok", quando: agora - 1_000))
    QuickArmazem.toqueRespondido("ok")
    checar("15b-e the server answered (confirmed or refused): the tap leaves the queue",
           !QuickArmazem.vendasGuardadas.contains { $0.id == "ok" })
    QuickArmazem.toqueRespondido("antiga")
    checar("15b-f an answer to a NEW tap never removes a sale already kept (only 'enviando' is touched)",
           QuickArmazem.vendasGuardadas.contains { $0.id == "antiga" })
    QuickArmazem.guardarVenda(venda("vivo", quando: agora - 5_000))
    checar("15b-g one tap is one entry whatever its state (never two copies)",
           QuickArmazem.vendasGuardadas.filter { $0.id == "vivo" }.count == 1)
}

// ---- 09/12/2026 (PR #464): sale feedback, block end and the lock screen states ----
// 16. what the lock screen says at each moment (09/12/2026: at 0:00 it kept "DEFCON ATIVO")
func noBloco(_ fase: String?, bloco: Int = 3, pausado: Bool = false, fat: Double = 120, ate: Double? = nil) -> QuickVista {
    var x = doApp(bloco: bloco, dia: 300, fatBloco: fat, pausado: pausado)
    x.fase = fase
    x.ate = ate.map { t0.addingTimeInterval($0) }
    return x
}
let meio = t0.addingTimeInterval(1800), fimB = t0.addingTimeInterval(3600)
var m = QuickEstado.momento(noBloco("bloco"), agora: meio)
checar("16a block running: DEFCON ATIVO, counting down to the block's end, buttons on",
       m.tela == .ativo && m.titulo == "DEFCON ATIVO" && m.relogio == fimB && m.vende && m.dica == nil)
m = QuickEstado.momento(noBloco("bloco"), agora: fimB)
checar("16b THE BUG: at 0:00, with no update from the app, it says BLOCO 3 CONCLUÍDO (not DEFCON ATIVO)",
       m.tela == .concluido && m.titulo == "BLOCO 3 CONCLUÍDO" && m.relogio == nil && m.semRelogio == "0:00" && !m.vende)
checar("16c ...and what to do next", m.dica == "Abra a VANT pra seguir pro bloco 4")
m = QuickEstado.momento(noBloco("bloco"), agora: fimB.addingTimeInterval(-0.5), venceu: true)
checar("16d iOS redraws a moment early (stale): concluded all the same", m.tela == .concluido)
checar("16e the stale date is the block's end; past it there is none",
       QuickEstado.prazo(noBloco("bloco"), agora: meio) == fimB && QuickEstado.prazo(noBloco("bloco"), agora: fimB) == nil)
m = QuickEstado.momento(noBloco("relatorio", pausado: true), agora: fimB.addingTimeInterval(30))
checar("16f block report on the app's screen: BLOCO 3 CONCLUÍDO", m.tela == .concluido && m.titulo == "BLOCO 3 CONCLUÍDO")
m = QuickEstado.momento(noBloco("intervalo", pausado: true, ate: 3900), agora: fimB.addingTimeInterval(60))
checar("16g break: INTERVALO, counting down to the next block, buttons dimmed",
       m.tela == .intervalo && m.relogio == t0.addingTimeInterval(3900) && m.rotulo == "Bloco 4 em" && !m.vende && m.dica == nil)
checar("16g2 ...and the stale date is the break's end", QuickEstado.prazo(noBloco("intervalo", pausado: true, ate: 3900), agora: fimB) == t0.addingTimeInterval(3900))
m = QuickEstado.momento(noBloco("intervalo", pausado: true, ate: 3900), agora: t0.addingTimeInterval(3900))
checar("16h break over with the app closed: PRÓXIMO: BLOCO 4 and 'open the VANT'",
       m.tela == .proximo && m.titulo == "PRÓXIMO: BLOCO 4" && m.dica == "Abra a VANT pra começar o bloco 4")
m = QuickEstado.momento(noBloco("pausa", pausado: true), agora: meio)
checar("16i pause: DEFCON EM PAUSA, no clock, buttons dimmed (as it was before)",
       m.tela == .pausa && m.titulo == "DEFCON EM PAUSA" && m.relogio == nil && m.semRelogio == "Pausa" && m.dica == nil && !m.vende)
m = QuickEstado.momento(noBloco("pausa", pausado: true, ate: 2400), agora: meio)
checar("16j timed pause: counts down to its end", m.tela == .pausa && m.relogio == t0.addingTimeInterval(2400))
m = QuickEstado.momento(noBloco("encerrado", pausado: true), agora: meio)
checar("16k DEFCON over: DEFCON ENCERRADO, nothing to register", m.tela == .encerrado && m.titulo == "DEFCON ENCERRADO" && !m.vende && m.dica != nil)
m = QuickEstado.momento(noBloco(nil), agora: meio)
checar("16l a state written by an older build (no phase), running: DEFCON ATIVO", m.tela == .ativo)
m = QuickEstado.momento(noBloco(nil, pausado: true), agora: meio)
checar("16m a state written by an older build, paused: DEFCON EM PAUSA", m.tela == .pausa)
m = QuickEstado.momento(noBloco("bloco", bloco: 8), agora: fimB)
checar("16n last block concluded: 'fechar o dia' (no block 9)", m.titulo == "BLOCO 8 CONCLUÍDO" && m.dica == "Abra a VANT pra fechar o dia")
m = QuickEstado.momento(noBloco("bloco", pausado: true), agora: meio)
checar("16o the server says the block is stopped (paused on another phone): pause, whatever the app's copy said", m.tela == .pausa)

// 17. the phase against server answers and the app's own writes
v = noBloco("relatorio", pausado: true)
v = servidor(v, painel(gerado: 1000, bloco: 3, dia: 320, fatBloco: 140, estado: "completed"))
checar("17a a server answer for the SAME block keeps the app's phase (report) and brings the money", v.fase == "relatorio" && v.faturamentoBloco == 140)
v = servidor(v, painel(gerado: 2000, bloco: 4, dia: 320, fatBloco: 0, inicio: 3900))
checar("17b the server already on the NEXT block (the DEFCON moved on another phone): active again",
       v.fase == nil && QuickEstado.momento(v, agora: t0.addingTimeInterval(4000)).tela == .ativo)
v = noBloco("bloco", fat: 100)
v = servidor(v, painel(gerado: 1000, bloco: 3, dia: 320, fatBloco: 120))
var pausa = noBloco("pausa", pausado: true, fat: 100, ate: 2400)
v = QuickOrdem.comApp(v, pausa, interativo: true)
checar("17c the app pauses (same block): its phase and clock are taken, the server's money stays",
       v.fase == "pausa" && v.ate == t0.addingTimeInterval(2400) && v.pausado && v.faturamentoBloco == 120)
pausa.fase = "bloco"; pausa.pausado = false; pausa.ate = nil
v = QuickOrdem.comApp(v, pausa, interativo: true)
checar("17d ...and resumes: active again", QuickEstado.momento(v, agora: meio).tela == .ativo)

// 18. the block-end notification (scheduled when the block starts, works locked and offline)
var av = QuickEstado.avisoFimDoBloco(noBloco("bloco", fat: 120), agora: meio)
checar("18a scheduled for the exact end of the block's hour", av?.quando == fimB && av?.titulo == "Bloco 3 concluído")
checar("18b goal met: the block's result and the next block",
       av?.corpo == "R$ 120,00 no bloco — meta de R$ 33,75 batida. Abra a VANT pra seguir pro bloco 4.")
av = QuickEstado.avisoFimDoBloco(noBloco("bloco", fat: 20), agora: meio)
checar("18c goal missed: how much was left",
       av?.corpo == "R$ 20,00 no bloco — faltaram R$ 13,75 pra meta. Abra a VANT pra seguir pro bloco 4.")
av = QuickEstado.avisoFimDoBloco(noBloco("bloco", bloco: 8, fat: 20), agora: meio)
checar("18d last block: close the day", av?.corpo.hasSuffix("Abra a VANT pra fechar o dia.") == true)
checar("18e pause, report, break, DEFCON over: nothing scheduled (the pending one is cancelled)",
       ["pausa", "relatorio", "intervalo", "encerrado"].allSatisfy { QuickEstado.avisoFimDoBloco(noBloco($0, pausado: true), agora: meio) == nil })
checar("18f the hour already ended: nothing scheduled (no late and no repeated alert)",
       QuickEstado.avisoFimDoBloco(noBloco("bloco"), agora: fimB) == nil)
var retomado = doApp(bloco: 3, dia: 300, fatBloco: 120, inicio: 600)
retomado.fase = "bloco"
checar("18g resumed after a pause (the block's hour moved 10 min): rescheduled for the new end",
       QuickEstado.avisoFimDoBloco(retomado, agora: meio)?.quando == t0.addingTimeInterval(4200))
checar("18h money written the same way everywhere",
       QuickEstado.reais(1234.5) == "R$ 1.234,50" && QuickEstado.reais(0) == "R$ 0,00" && QuickEstado.reais(7.05) == "R$ 7,05")
checar("18i a tap after the block's hour: the seller's words for the server's refusal",
       QuickServidor.frase("bloco_concluido") == "Bloco concluído — abra a VANT")

// 19. "Sons" and "Vibração" for the native side
QuickArmazem.pastaDeTeste = FileManager.default.temporaryDirectory.appendingPathComponent("vant-quick-pref-\(UUID().uuidString)", isDirectory: true)
checar("19a never set: both on", QuickArmazem.preferencias == .init(som: true, vibracao: true))
QuickArmazem.preferencias = .init(som: false, vibracao: true)
QuickArmazem.conta = "A"
QuickArmazem.limpar()
checar("19b sign-out wipes the account's data but keeps the phone owner's choice (sound off)",
       QuickArmazem.conta == nil && QuickArmazem.preferencias == .init(som: false, vibracao: true))

// 18. Pix da confiança (test build, 25/12): the app's keypad
func digitado(_ s: String) -> QuickTeclado { var t = QuickTeclado(); s.forEach { t.digitar($0) }; return t }
checar("18a the field starts empty and an empty number is not written down", QuickTeclado().digitos.isEmpty && QuickTeclado().completo == nil)
checar("18b 9 digits: the area code is filled in", digitado("900001234").completo == "11900001234")
checar("18c 8 digits: the 9 and the area code are filled in", digitado("83001234").completo == "11983001234")
checar("18d 8 digits starting with 9 may be a number with a digit missing: never guessed", digitado("90000123").completo == nil)
checar("18e all 11 digits, any area code that exists", digitado("51900001234").completo == "51900001234" && digitado("20900001234").completo == nil)
checar("18f 1 to 7 digits, 10 digits, a landline: not a mobile", digitado("9000012").completo == nil && digitado("1190000123").completo == nil && digitado("11300001234").completo == nil)
checar("18g a twelfth digit is ignored", digitado("119000012345").digitos == "11900001234")
var ap = digitado("9000"); ap.apagar(); ap.apagar(); ap.limpar(); ap.apagar()
checar("18h erase one, clear all, erase on an empty field", ap.digitos.isEmpty)
checar("18i spaced to be read back", digitado("900001234").escrito == "90000 1234" && digitado("83001234").escrito == "8300 1234"
       && digitado("11900001234").escrito == "(11) 90000 1234" && digitado("90").escrito == "90" && QuickTeclado.bonito("11900001234") == "(11) 90000 1234")
var pd = QuickPedido()
checar("18k nobody tapped the button: opening the VANT never opens the keypad", !pd.usar(agora: t0))
pd.pedir(agora: t0)
checar("18l the button's tap opens it once, never again on the next opening", pd.usar(agora: t0.addingTimeInterval(3)) && !pd.usar(agora: t0.addingTimeInterval(4)))
pd.pedir(agora: t0)
checar("18m a tap the app did not get to serve is forgotten", !pd.usar(agora: t0.addingTimeInterval(QuickPedido.vale)) && !pd.usar(agora: t0.addingTimeInterval(1)))
checar("18j the Quick's address is recognised, others are not", QuickConfianca.ehDela(QuickConfianca.endereco) && !QuickConfianca.ehDela(URL(string: "vant://outra")!)
       && !QuickConfianca.ehDela(URL(string: "https://confianca")!))

// 19. the contacts on the phone
QuickArmazem.conta = "A"
QuickArmazem.ultimaVenda = .init(conta: "A", valor: 15, quando: 6_000_000)
QuickConfianca.anotar("11900001234", conta: "A", duracaoMs: 3_000, agora: 6_010_000)
QuickConfianca.anotar("11900001234", conta: "A", duracaoMs: 3_100, agora: 6_010_500)
checar("19a kept once, with the sale just made", QuickArmazem.contatos.map(\.numero) == ["11900001234"] && QuickArmazem.contatos.first?.valor == 15)
checar("19b a sale of long ago, or of another account, is not tied to it",
       QuickConfianca.valorDaVenda(QuickArmazem.ultimaVenda, conta: "A", agora: 6_000_000 + QuickConfianca.vendaVale) == nil
       && QuickConfianca.valorDaVenda(QuickArmazem.ultimaVenda, conta: "B", agora: 6_001_000) == nil)
QuickConfianca.anotar("123", conta: "A", duracaoMs: nil, agora: 6_020_000)
checar("19c an invalid number is never kept", QuickArmazem.contatos.count == 1)
let zaps = QuickConfianca.zap("11900001234", valor: 15).map(\.absoluteString)
checar("19f WhatsApp opens on the customer's number with the text ready, the app first",
       zaps.count == 2 && zaps[0].hasPrefix("whatsapp://send?phone=5511900001234&text=Oi!") && zaps[1].hasPrefix("https://wa.me/5511900001234?text=Oi!")
       && zaps[0].contains("15,00") && !QuickConfianca.mensagem(valor: nil).contains("R$") && QuickConfianca.zap("123", valor: nil).isEmpty)
QuickConfianca.anotar("11900005678", conta: "A", duracaoMs: 3_000, chamou: true, agora: 6_030_000)
checar("19g who was called right away is marked", QuickArmazem.contatos.map(\.chamou) == [true, nil])
QuickArmazem.conta = "B"
checar("19d another account never sees them", QuickArmazem.contatos.isEmpty)
QuickArmazem.conta = "A"; QuickArmazem.limpar(); QuickArmazem.conta = "A"
checar("19e sign-out wipes them", QuickArmazem.contatos.isEmpty && QuickArmazem.ultimaVenda == nil)

if let pasta = QuickArmazem.pastaDeTeste { try? FileManager.default.removeItem(at: pasta) }

// 20. the notification's money is the most recent the phone has (consolidated version, 09/12):
//     the server's figure, the app's own when newer, and the quick sales kept offline (build 46)
do {
    func guardada(_ id: String, valor: Double, bloco: Int? = 3, sessao: String? = "S1", conta: String = "A", estado: String = "guardada") -> QuickArmazem.VendaGuardada {
        .init(id: id, conta: conta, quando: 1000, origem: "atividade", opcao: nil, valor: valor, metodo: "pix",
              produto: nil, qtd: 1, sessao: sessao, bloco: bloco, estado: estado)
    }
    func doAppBloco(_ faturamento: Double, bloco: Int = 3, sessao: String? = "S1", conta: String = "A") -> QuickArmazem.BlocoDoApp {
        .init(conta: conta, sessao: sessao, bloco: bloco, faturamento: faturamento)
    }
    let noServidor = noBloco("bloco", fat: 120)     // the Live Activity (server): R$ 120 in block 3 of session S1
    var r = QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: nil, guardadas: [])
    checar("20a nothing else on the phone: the Live Activity's figure", r.total == 120 && r.noAparelho == 0)
    r = QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: doAppBloco(160), guardadas: [])
    checar("20b a sale made in the app without a connection (app 160, server 120): the app's figure", r.total == 160 && r.noAparelho == 0)
    r = QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: doAppBloco(100), guardadas: [])
    checar("20c the app has not seen a lock screen sale (app 100, server 120): the server's figure", r.total == 120)
    checar("20d the app's figure of another block, session or account is never used",
           QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: doAppBloco(500, bloco: 2), guardadas: []).total == 120
           && QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: doAppBloco(500, sessao: "S0"), guardadas: []).total == 120
           && QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: doAppBloco(500, conta: "B"), guardadas: []).total == 120)
    r = QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: nil, guardadas: [guardada("g1", valor: 20), guardada("g2", valor: 35)])
    checar("20e two quick sales kept offline in this block are added", r.total == 175 && r.noAparelho == 55)
    r = QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: nil, guardadas: [
        guardada("o1", valor: 20, bloco: 2), guardada("o2", valor: 20, sessao: "S0"), guardada("o3", valor: 20, conta: "B"),
        guardada("o4", valor: 20, estado: "revisao"), guardada("o5", valor: 20, bloco: nil)])
    checar("20f kept sales of another block, session or account, with no block, or waiting for review are not added", r.total == 120 && r.noAparelho == 0)
    r = QuickEstado.faturamentoParaAviso(noServidor, conta: "A", app: doAppBloco(160), guardadas: [guardada("g1", valor: 20)])
    checar("20g without a connection in the app AND on the lock screen: both count", r.total == 180 && r.noAparelho == 20)
    let comGuardadas = QuickEstado.avisoFimDoBloco(noServidor, agora: meio, faturamento: 175, noAparelho: 55)
    checar("20h the text gives the total and how much is still on the phone",
           comGuardadas?.corpo == "R$ 175,00 no bloco (R$ 55,00 ainda no aparelho) — meta de R$ 33,75 batida. Abra a VANT pra seguir pro bloco 4.")
    let quaseLa = QuickEstado.avisoFimDoBloco(noBloco("bloco", fat: 10), agora: meio, faturamento: 30, noAparelho: 20)
    checar("20i the goal is compared with the total, kept sales included",
           quaseLa?.corpo == "R$ 30,00 no bloco (R$ 20,00 ainda no aparelho) — faltaram R$ 3,75 pra meta. Abra a VANT pra seguir pro bloco 4.")
    checar("20j no extra figures given: the Live Activity's money, as before",
           QuickEstado.avisoFimDoBloco(noServidor, agora: meio)?.corpo == "R$ 120,00 no bloco — meta de R$ 33,75 batida. Abra a VANT pra seguir pro bloco 4.")
    let pastaAviso = FileManager.default.temporaryDirectory.appendingPathComponent("vq-aviso-\(UUID().uuidString)", isDirectory: true)
    QuickArmazem.pastaDeTeste = pastaAviso
    defer { try? FileManager.default.removeItem(at: pastaAviso); QuickArmazem.pastaDeTeste = nil }
    QuickArmazem.blocoDoApp = doAppBloco(160)
    checar("20k the app's figure survives on disk", QuickArmazem.blocoDoApp == doAppBloco(160))
    QuickArmazem.limpar()
    checar("20l ...and is account data: sign-out wipes it", QuickArmazem.blocoDoApp == nil)
}

// 21. Rick, 09/12: after 0:00 nothing new is registered by the Quick, with or without a connection.
//     A sale tap that got no answer from the server is kept on the phone only inside the block's hour.
do {
    let antes = t0.addingTimeInterval(3000), depois = t0.addingTimeInterval(3700)
    checar("21a block running, tap inside the hour, no answer: kept on the phone (as build 46)",
           QuickEstado.podeGuardarToque(atividade: noBloco("bloco"), painel: nil, toque: antes))
    checar("21b tap after the block's hour, no answer: NOT kept (it would land in the ended block)",
           !QuickEstado.podeGuardarToque(atividade: noBloco("bloco"), painel: nil, toque: depois))
    checar("21c block report on screen, break, break over, DEFCON over: not kept",
           ["relatorio", "intervalo", "encerrado"].allSatisfy { !QuickEstado.podeGuardarToque(atividade: noBloco($0, pausado: true, ate: 3900), painel: nil, toque: depois) }
           && !QuickEstado.podeGuardarToque(atividade: noBloco("intervalo", pausado: true, ate: 3900), painel: nil, toque: t0.addingTimeInterval(4000)))
    checar("21d a pause is not this rule: kept, as before",
           QuickEstado.podeGuardarToque(atividade: noBloco("pausa", pausado: true), painel: nil, toque: antes))
    let painelVelho = painel(gerado: 1000, bloco: 3, dia: 300, fatBloco: 120)   // server: running, its end at 60 min
    checar("21e resumed on this phone without a connection (the hour moved 10 min): a tap at 61 min is inside the block, kept,"
           + " even with the last server panel still showing the old end (the app's own timing wins)",
           QuickEstado.podeGuardarToque(atividade: retomado, painel: painelVelho, toque: depois))
    checar("21f no Live Activity: the server panel decides (past its end: not kept; inside the hour: kept)",
           !QuickEstado.podeGuardarToque(atividade: nil, painel: painelVelho, toque: depois)
           && QuickEstado.podeGuardarToque(atividade: nil, painel: painelVelho, toque: antes))
    checar("21g no Live Activity, block already closed by the app: not kept",
           !QuickEstado.podeGuardarToque(atividade: nil, painel: painel(gerado: 1000, bloco: 3, dia: 300, fatBloco: 120, estado: "finalizado"), toque: antes))
    checar("21h no Live Activity, block paused: kept, as before",
           QuickEstado.podeGuardarToque(atividade: nil, painel: painel(gerado: 1000, bloco: 3, dia: 300, fatBloco: 120, estado: "pausado"), toque: depois))
    checar("21i nothing known about the block: kept (a sale is never lost for lack of information)",
           QuickEstado.podeGuardarToque(atividade: nil, painel: nil, toque: depois))
    checar("21j a sale an older build kept after the hour: the server's answer keeps it on the phone for review, never dropped",
           QuickServidor.situacaoDaSincronia(status: 409, ok: false, motivo: "revisao_bloco_concluido") == .revisao("revisao_bloco_concluido")
           && QuickServidor.frase("revisao_bloco_concluido") == "Venda guardada precisa de revisão")
}

print("\n\(total - falhas)/\(total) ok")
exit(falhas == 0 ? 0 : 1)
