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

// 14. what the lock screen says at each moment (09/12/2026: at 0:00 it kept "DEFCON ATIVO")
func noBloco(_ fase: String?, bloco: Int = 3, pausado: Bool = false, fat: Double = 120, ate: Double? = nil) -> QuickVista {
    var x = doApp(bloco: bloco, dia: 300, fatBloco: fat, pausado: pausado)
    x.fase = fase
    x.ate = ate.map { t0.addingTimeInterval($0) }
    return x
}
let meio = t0.addingTimeInterval(1800), fimB = t0.addingTimeInterval(3600)
var m = QuickEstado.momento(noBloco("bloco"), agora: meio)
checar("14a block running: DEFCON ATIVO, counting down to the block's end, buttons on",
       m.tela == .ativo && m.titulo == "DEFCON ATIVO" && m.relogio == fimB && m.vende && m.dica == nil)
m = QuickEstado.momento(noBloco("bloco"), agora: fimB)
checar("14b THE BUG: at 0:00, with no update from the app, it says BLOCO 3 CONCLUÍDO (not DEFCON ATIVO)",
       m.tela == .concluido && m.titulo == "BLOCO 3 CONCLUÍDO" && m.relogio == nil && m.semRelogio == "0:00" && !m.vende)
checar("14c ...and what to do next", m.dica == "Abra a VANT pra seguir pro bloco 4")
m = QuickEstado.momento(noBloco("bloco"), agora: fimB.addingTimeInterval(-0.5), venceu: true)
checar("14d iOS redraws a moment early (stale): concluded all the same", m.tela == .concluido)
checar("14e the stale date is the block's end; past it there is none",
       QuickEstado.prazo(noBloco("bloco"), agora: meio) == fimB && QuickEstado.prazo(noBloco("bloco"), agora: fimB) == nil)
m = QuickEstado.momento(noBloco("relatorio", pausado: true), agora: fimB.addingTimeInterval(30))
checar("14f block report on the app's screen: BLOCO 3 CONCLUÍDO", m.tela == .concluido && m.titulo == "BLOCO 3 CONCLUÍDO")
m = QuickEstado.momento(noBloco("intervalo", pausado: true, ate: 3900), agora: fimB.addingTimeInterval(60))
checar("14g break: INTERVALO, counting down to the next block, buttons dimmed",
       m.tela == .intervalo && m.relogio == t0.addingTimeInterval(3900) && m.rotulo == "Bloco 4 em" && !m.vende && m.dica == nil)
checar("14g2 ...and the stale date is the break's end", QuickEstado.prazo(noBloco("intervalo", pausado: true, ate: 3900), agora: fimB) == t0.addingTimeInterval(3900))
m = QuickEstado.momento(noBloco("intervalo", pausado: true, ate: 3900), agora: t0.addingTimeInterval(3900))
checar("14h break over with the app closed: PRÓXIMO: BLOCO 4 and 'open the VANT'",
       m.tela == .proximo && m.titulo == "PRÓXIMO: BLOCO 4" && m.dica == "Abra a VANT pra começar o bloco 4")
m = QuickEstado.momento(noBloco("pausa", pausado: true), agora: meio)
checar("14i pause: DEFCON EM PAUSA, no clock, buttons dimmed (as it was before)",
       m.tela == .pausa && m.titulo == "DEFCON EM PAUSA" && m.relogio == nil && m.semRelogio == "Pausa" && m.dica == nil && !m.vende)
m = QuickEstado.momento(noBloco("pausa", pausado: true, ate: 2400), agora: meio)
checar("14j timed pause: counts down to its end", m.tela == .pausa && m.relogio == t0.addingTimeInterval(2400))
m = QuickEstado.momento(noBloco("encerrado", pausado: true), agora: meio)
checar("14k DEFCON over: DEFCON ENCERRADO, nothing to register", m.tela == .encerrado && m.titulo == "DEFCON ENCERRADO" && !m.vende && m.dica != nil)
m = QuickEstado.momento(noBloco(nil), agora: meio)
checar("14l a state written by an older build (no phase), running: DEFCON ATIVO", m.tela == .ativo)
m = QuickEstado.momento(noBloco(nil, pausado: true), agora: meio)
checar("14m a state written by an older build, paused: DEFCON EM PAUSA", m.tela == .pausa)
m = QuickEstado.momento(noBloco("bloco", bloco: 8), agora: fimB)
checar("14n last block concluded: 'fechar o dia' (no block 9)", m.titulo == "BLOCO 8 CONCLUÍDO" && m.dica == "Abra a VANT pra fechar o dia")
m = QuickEstado.momento(noBloco("bloco", pausado: true), agora: meio)
checar("14o the server says the block is stopped (paused on another phone): pause, whatever the app's copy said", m.tela == .pausa)

// 15. the phase against server answers and the app's own writes
v = noBloco("relatorio", pausado: true)
v = servidor(v, painel(gerado: 1000, bloco: 3, dia: 320, fatBloco: 140, estado: "completed"))
checar("15a a server answer for the SAME block keeps the app's phase (report) and brings the money", v.fase == "relatorio" && v.faturamentoBloco == 140)
v = servidor(v, painel(gerado: 2000, bloco: 4, dia: 320, fatBloco: 0, inicio: 3900))
checar("15b the server already on the NEXT block (the DEFCON moved on another phone): active again",
       v.fase == nil && QuickEstado.momento(v, agora: t0.addingTimeInterval(4000)).tela == .ativo)
v = noBloco("bloco", fat: 100)
v = servidor(v, painel(gerado: 1000, bloco: 3, dia: 320, fatBloco: 120))
var pausa = noBloco("pausa", pausado: true, fat: 100, ate: 2400)
v = QuickOrdem.comApp(v, pausa, interativo: true)
checar("15c the app pauses (same block): its phase and clock are taken, the server's money stays",
       v.fase == "pausa" && v.ate == t0.addingTimeInterval(2400) && v.pausado && v.faturamentoBloco == 120)
pausa.fase = "bloco"; pausa.pausado = false; pausa.ate = nil
v = QuickOrdem.comApp(v, pausa, interativo: true)
checar("15d ...and resumes: active again", QuickEstado.momento(v, agora: meio).tela == .ativo)

// 16. the block-end notification (scheduled when the block starts, works locked and offline)
var av = QuickEstado.avisoFimDoBloco(noBloco("bloco", fat: 120), agora: meio)
checar("16a scheduled for the exact end of the block's hour", av?.quando == fimB && av?.titulo == "Bloco 3 concluído")
checar("16b goal met: the block's result and the next block",
       av?.corpo == "R$ 120,00 no bloco — meta de R$ 33,75 batida. Abra a VANT pra seguir pro bloco 4.")
av = QuickEstado.avisoFimDoBloco(noBloco("bloco", fat: 20), agora: meio)
checar("16c goal missed: how much was left",
       av?.corpo == "R$ 20,00 no bloco — faltaram R$ 13,75 pra meta. Abra a VANT pra seguir pro bloco 4.")
av = QuickEstado.avisoFimDoBloco(noBloco("bloco", bloco: 8, fat: 20), agora: meio)
checar("16d last block: close the day", av?.corpo.hasSuffix("Abra a VANT pra fechar o dia.") == true)
checar("16e pause, report, break, DEFCON over: nothing scheduled (the pending one is cancelled)",
       ["pausa", "relatorio", "intervalo", "encerrado"].allSatisfy { QuickEstado.avisoFimDoBloco(noBloco($0, pausado: true), agora: meio) == nil })
checar("16f the hour already ended: nothing scheduled (no late and no repeated alert)",
       QuickEstado.avisoFimDoBloco(noBloco("bloco"), agora: fimB) == nil)
var retomado = doApp(bloco: 3, dia: 300, fatBloco: 120, inicio: 600)
retomado.fase = "bloco"
checar("16g resumed after a pause (the block's hour moved 10 min): rescheduled for the new end",
       QuickEstado.avisoFimDoBloco(retomado, agora: meio)?.quando == t0.addingTimeInterval(4200))
checar("16h money written the same way everywhere",
       QuickEstado.reais(1234.5) == "R$ 1.234,50" && QuickEstado.reais(0) == "R$ 0,00" && QuickEstado.reais(7.05) == "R$ 7,05")
checar("16i a tap after the block's hour: the seller's words for the server's refusal",
       QuickServidor.frase("bloco_concluido") == "Bloco concluído — abra a VANT")

// 17. "Sons" and "Vibração" for the native side
QuickArmazem.pastaDeTeste = FileManager.default.temporaryDirectory.appendingPathComponent("vant-quick-pref-\(UUID().uuidString)", isDirectory: true)
checar("17a never set: both on", QuickArmazem.preferencias == .init(som: true, vibracao: true))
QuickArmazem.preferencias = .init(som: false, vibracao: true)
QuickArmazem.conta = "A"
QuickArmazem.limpar()
checar("17b sign-out wipes the account's data but keeps the phone owner's choice (sound off)",
       QuickArmazem.conta == nil && QuickArmazem.preferencias == .init(som: false, vibracao: true))

// 18. Pix da confiança (test build, 25/12): the widget's keypad
func digitar(_ t: inout QuickTeclado, _ s: String, _ de: Double, passo: Double = 400) -> Double {
    var a = de
    for c in s { _ = t.tocar(String(c), agora: a); a += passo }
    return a
}
var k = QuickTeclado(), fimK = digitar(&k, "00001234", 1_000_000)
checar("18a eight digits after (11) 9, drawn as typed", k.fixo + k.escrito == "(11) 9 0000 1234" && k.faltam == 0)
_ = k.tocar("7", agora: fimK)
checar("18b a ninth digit is ignored", k.digitos == "00001234")
checar("18c OK writes the whole number down and measures first digit → OK",
       k.tocar("ok", agora: fimK) == .anotar(numero: "11900001234", duracaoMs: 3_200) && k.digitos.isEmpty && k.aviso == "Anotado, final 1234")
checar("18d a second OK right after is the same OK", k.tocar("ok", agora: fimK + 300) == .nada && k.avisoOk)
k = QuickTeclado(); fimK = digitar(&k, "000012", 2_000_000)
checar("18e OK too soon writes nothing, says what is missing and keeps the digits",
       k.tocar("ok", agora: fimK) == .nada && k.aviso == "Faltam 2 números" && k.digitos == "000012")
_ = k.tocar("apagar", agora: fimK + 100)
checar("18f erase takes one digit", k.digitos == "00001")
_ = k.tocar("3", agora: fimK + 100 + QuickTeclado.abandono + 1)
checar("18g a number left alone is forgotten: the next customer starts clean", k.digitos == "3")
k = QuickTeclado(); _ = k.tocar("ddd", agora: 3_000_000); fimK = digitar(&k, "51900001234", 3_000_100)
checar("18h another area code: all 11 digits typed", k.fixo + k.escrito == "(51) 90000 1234" && k.tocar("ok", agora: fimK) == .anotar(numero: "51900001234", duracaoMs: 4_400))
k = QuickTeclado(); _ = k.tocar("ddd", agora: 4_000_000); fimK = digitar(&k, "20900001234", 4_000_100)
checar("18i an area code that does not exist is not written down", k.tocar("ok", agora: fimK) == .nada && k.aviso == "Confira o número")
k = QuickTeclado(); fimK = digitar(&k, "0000", 5_000_000)
checar("18j the app opened in the middle of the typing is noticed; an old draft is not", k.interrompido(fimK) && !k.interrompido(fimK + 20_000) && !QuickTeclado().interrompido(fimK))
checar("18k the notice and the draft leave the widget by themselves",
       k.visto(fimK + QuickTeclado.abandono).digitos.isEmpty && k.visto(fimK).digitos == "0000")

// 19. the contacts on the phone
QuickArmazem.conta = "A"
QuickArmazem.ultimaVenda = .init(conta: "A", valor: 15, quando: 6_000_000)
var tk = 6_001_000.0
for c in "00001234" { QuickConfianca.tocar(String(c), agora: tk); tk += 300 }
QuickConfianca.tocar("ok", agora: tk)
checar("19a the contact is kept with the sale just made", QuickArmazem.contatos.map(\.numero) == ["11900001234"] && QuickArmazem.contatos.first?.valor == 15)
checar("19b a sale of long ago, or of another account, is not tied to it",
       QuickConfianca.valorDaVenda(QuickArmazem.ultimaVenda, conta: "A", agora: 6_000_000 + QuickConfianca.vendaVale) == nil
       && QuickConfianca.valorDaVenda(QuickArmazem.ultimaVenda, conta: "B", agora: 6_001_000) == nil)
let lote = DispatchGroup()
QuickArmazem.mudarTeclado { $0 = QuickTeclado() }
for _ in 0..<8 { lote.enter(); DispatchQueue.global().async { QuickConfianca.tocar("5", agora: 7_000_000); lote.leave() } }
lote.wait()
checar("19c eight taps at the same time: none is lost", QuickArmazem.teclado.digitos == "55555555")
QuickArmazem.conta = "B"
checar("19d another account never sees them", QuickArmazem.contatos.isEmpty)
QuickArmazem.conta = "A"; QuickArmazem.limpar(); QuickArmazem.conta = "A"
checar("19e sign-out wipes them", QuickArmazem.contatos.isEmpty && QuickArmazem.teclado == QuickTeclado() && QuickArmazem.ultimaVenda == nil)

if let pasta = QuickArmazem.pastaDeTeste { try? FileManager.default.removeItem(at: pasta) }

print("\n\(total - falhas)/\(total) ok")
exit(falhas == 0 ? 0 : 1)
