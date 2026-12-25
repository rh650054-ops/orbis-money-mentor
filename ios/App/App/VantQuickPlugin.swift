import Capacitor
import Foundation
import Network
import UIKit
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit
#endif

/// VANT Quick's bridge (iPhone): App Group storage for the widgets, widget reloads and the DEFCON
/// Live Activity. It only translates calls: what a tap may do is decided by the app
/// (src/features/vant-quick) through the DEFCON's own code. Registered by MainViewController.
@objc(VantQuickPlugin)
public class VantQuickPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VantQuickPlugin"
    public let jsName = "VantQuick"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "definirConta", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "salvarConfig", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "salvarPainel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "salvarMes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "guardarCredencial", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "definirInterativo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "atividade", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "preferencias", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "vibrar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "confianca", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "retomarContato", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "anotarContato", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "zerarContatos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "limpar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "filaOffline", returnType: CAPPluginReturnPromise)
    ]

    /// Performance widget reloads: at most one per 30 s (WidgetKit budget), but never dropped. A change
    /// inside the window is reloaded when the window ends (build 29 dropped it: a sale right after the
    /// DEFCON started never reached the widget), and at once when the app goes to the background.
    private var ultimoRecarregarPainel = Date.distantPast
    private var recargaPendente: DispatchWorkItem?
    private var observador: NSObjectProtocol?
    private var observadorFundo: NSObjectProtocol?

    override public func load() {
        // coming back to the app: the widgets and the Live Activity re-read the SERVER's totals
        // 05/12 (build 46): and the quick sales kept on the phone without a connection go up first
        // (iOS gives no guaranteed background run: this, the app's start and the next tap are the moments)
        observador = NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { _ in
            Task { await VantQuickPlugin.sincronizarComInsistencia(depois: { await VantQuickPlugin.puxarDoServidor() }) }
        }
        Task { await VantQuickPlugin.sincronizarComInsistencia() }
        // 10/12 (homologation of build 48): the connection coming back while the VANT is open sends the
        // kept sales too (before, only the app's start, its return and the next tap did; switching the
        // airplane mode off from the Control Center is neither). With the app closed or in the
        // background iOS runs nothing: they go up at the next opening or the next tap.
        monitor.pathUpdateHandler = { caminho in
            let voltou = caminho.status == .satisfied && VantQuickPlugin.ultimoCaminho != .satisfied
            VantQuickPlugin.ultimoCaminho = caminho.status
            guard voltou else { return }
            DispatchQueue.main.async {
                guard UIApplication.shared.applicationState != .background else { return }
                Task { await VantQuickPlugin.sincronizarComInsistencia(depois: { await VantQuickPlugin.puxarDoServidor() }) }
            }
        }
        monitor.start(queue: DispatchQueue(label: "vant.quick.rede"))
        // leaving the app (home screen, lock): the widgets get the last numbers right away
        observadorFundo = NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            if let pendente = self.recargaPendente { pendente.cancel(); self.recargaPendente = nil; self.recarregarPainelAgora() }
            Task { await VantQuickPlugin.puxarDoServidor() }
        }
    }

    private let monitor = NWPathMonitor()
    private static var ultimoCaminho: NWPath.Status = .satisfied

    /// The kept sales go up; when some are still kept (the network is not up yet right after the
    /// airplane mode or a tunnel), tried again a few times while the VANT stays open: 3 s, 8 s, 20 s.
    /// `depois`: runs right after the first try (the panel pull), never held by the retries.
    static func sincronizarComInsistencia(depois: (@Sendable () async -> Void)? = nil) async {
        await QuickAcao.sincronizarFila()
        if let depois { await depois() }
        for espera in [3, 8, 20] as [UInt64] {
            let conta = QuickArmazem.conta
            let restam = QuickArmazem.vendasGuardadas.contains { $0.conta == conta && ($0.estado == "guardada" || $0.estado == "enviando") }
            guard restam else { return }
            try? await Task.sleep(nanoseconds: espera * 1_000_000_000)
            let ativo = await MainActor.run { UIApplication.shared.applicationState == .active }
            guard ativo else { return }
            await QuickAcao.sincronizarFila()
        }
    }

    deinit {
        monitor.cancel()
        if let observador { NotificationCenter.default.removeObserver(observador) }
        if let observadorFundo { NotificationCenter.default.removeObserver(observadorFundo) }
    }

    private func recarregarPainelAgora() {
        ultimoRecarregarPainel = Date()
        WidgetCenter.shared.reloadTimelines(ofKind: "VantPainel")
        WidgetCenter.shared.reloadTimelines(ofKind: "VantMes")   // the month adds today's figure
    }

    private func recarregarPainel() {
        let espera = 30 - Date().timeIntervalSince(ultimoRecarregarPainel)
        if espera <= 0 { recargaPendente?.cancel(); recargaPendente = nil; recarregarPainelAgora(); return }
        guard recargaPendente == nil else { return }   // one trailing reload already scheduled
        let item = DispatchWorkItem { [weak self] in self?.recargaPendente = nil; self?.recarregarPainelAgora() }
        recargaPendente = item
        DispatchQueue.main.asyncAfter(deadline: .now() + espera, execute: item)
    }

    @objc func definirConta(_ call: CAPPluginCall) {
        // always written and always reloaded (once per app start / account change): build 29 reloaded
        // only when the value changed, so a widget that had read "no account" never asked again
        QuickArmazem.conta = call.getString("conta")
        DispatchQueue.main.async { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }

    @objc func salvarConfig(_ call: CAPPluginCall) {
        if let valor = call.getDouble("valor"), valor > 0, let rotulo = call.getString("rotulo") {
            QuickArmazem.config = QuickArmazem.Config(valor: valor, rotulo: rotulo)
        } else {
            QuickArmazem.config = nil
        }
        WidgetCenter.shared.reloadTimelines(ofKind: "VantVendaRapida")
        call.resolve()
    }

    /// The server's panel of this account (display only, no limit counted), into the widgets and
    /// the Live Activity. Only when this account may use VANT Quick interactive.
    /// Batched (QuickAgrupador): a burst of DEFCON changes asks for one or two pulls, never one per
    /// change; the last request is always followed by a pull that started after it.
    private static let agrupador = QuickAgrupador(intervaloMs: 700) { await VantQuickPlugin.puxarAgora() }
    static func puxarDoServidor() async { await agrupador.pedir() }

    private static func puxarAgora() async {
        guard QuickArmazem.interativo, let conta = QuickArmazem.conta else { return }
        await QuickAcao.resolverDuvida()
        if case .confirmada(let p) = await QuickServidor.enviar(acao: "painel", id: nil, origem: "widget"), let p, QuickArmazem.conta == conta {
            QuickArmazem.guardarPainelServidor(conta: conta, p)
            WidgetCenter.shared.reloadAllTimelines()
            #if canImport(ActivityKit)
            if #available(iOS 16.2, *) { await QuickAtividadeServidor.aplicar(conta: conta, painel: p, aviso: nil, avisoOk: false) }
            #endif
        }
    }

    /// The device credential (shown once by the server) goes to the Keychain; the project URL (public)
    /// to the App Group. Never to UserDefaults, never logged.
    @objc func guardarCredencial(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), token.hasPrefix("vq1_"), token.count == 68,
              let servidor = call.getString("servidor"), servidor.hasPrefix("https://") else { return call.reject("dados") }
        guard QuickKeychain.guardar(token) else { return call.reject("keychain") }
        QuickArmazem.servidor = servidor
        call.resolve()
    }

    @objc func definirInterativo(_ call: CAPPluginCall) {
        let ativo = call.getBool("ativo") ?? false
        if QuickArmazem.interativo != ativo {
            QuickArmazem.interativo = ativo
            if !ativo { QuickArmazem.apagarPainelServidor() }
            DispatchQueue.main.async { WidgetCenter.shared.reloadAllTimelines() }
        }
        if ativo { Task { await VantQuickPlugin.puxarDoServidor() } }
        call.resolve()
    }

    @objc func salvarPainel(_ call: CAPPluginCall) {
        // interactive: the server's panel is the one shown (the screen may not know a widget sale yet), so
        // the app's numbers are not stored; but a change on the screen (a sale, an ended and reset DEFCON)
        // asks the server again at once, or the widgets kept the last answer until the next pull (02/12)
        if QuickArmazem.interativo {
            call.resolve()
            Task { await VantQuickPlugin.puxarDoServidor() }
            return
        }
        guard let bruto = call.getObject("painel"), let dados = try? JSONSerialization.data(withJSONObject: bruto),
              let painel = try? JSONDecoder().decode(QuickArmazem.Painel.self, from: dados),
              painel.conta == QuickArmazem.conta else { return call.resolve() }
        QuickArmazem.painel = painel
        DispatchQueue.main.async { [weak self] in self?.recarregarPainel() }
        call.resolve()
    }

    /// "Meta do mês" widget (02/12): the month as the app knows it. Written for interactive accounts too
    /// (unlike the day panel): the server has no month figure; the widget adds the server's today.
    @objc func salvarMes(_ call: CAPPluginCall) {
        guard let bruto = call.getObject("mes"), let dados = try? JSONSerialization.data(withJSONObject: bruto),
              let mes = try? JSONDecoder().decode(QuickArmazem.Mes.self, from: dados),
              mes.conta == QuickArmazem.conta else { return call.resolve() }
        QuickArmazem.mes = mes
        DispatchQueue.main.async { WidgetCenter.shared.reloadTimelines(ofKind: "VantMes") }
        call.resolve()
    }

    /// "Sons" and "Vibração" of Configurações, for what the native side plays by itself.
    @objc func preferencias(_ call: CAPPluginCall) {
        QuickArmazem.preferencias = .init(som: call.getBool("som") ?? true, vibracao: call.getBool("vibracao") ?? true)
        call.resolve()
    }

    /// The sale's light tap and the block-end's stronger one (the web view has no vibration API).
    /// Only with the app on screen: iOS plays no haptic for an app in the background. The phone's
    /// own "System Haptics" switch still rules.
    @objc func vibrar(_ call: CAPPluginCall) {
        let bloco = call.getString("tipo") == "bloco"
        DispatchQueue.main.async {
            guard QuickArmazem.preferencias.vibracao, UIApplication.shared.applicationState == .active else { return }
            if bloco { UINotificationFeedbackGenerator().notificationOccurred(.success) } else { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
        }
        call.resolve()
    }

    /// The app's copy of the DEFCON, as the Live Activity and the block-end notification read it.
    private static func vista(_ d: JSObject) -> QuickVista? {
        guard let inicio = d["inicio"] as? Double, let fim = d["fim"] as? Double else { return nil }
        return QuickVista(
            sessao: d["sessao"] as? String, versao: nil, bloco: d["bloco"] as? Int ?? 1, totalBlocos: d["totalBlocos"] as? Int ?? 1,
            blocoInicio: Date(timeIntervalSince1970: inicio / 1000), blocoFim: Date(timeIntervalSince1970: fim / 1000),
            pausado: d["pausado"] as? Bool ?? false, faturamentoBloco: d["faturamentoBloco"] as? Double ?? 0, metaHora: d["metaHora"] as? Double ?? 0,
            vendasBloco: d["vendasBloco"] as? Int ?? 0, faturamentoDia: d["faturamentoDia"] as? Double ?? 0, metaDia: d["metaDia"] as? Double ?? 0,
            vendasDia: d["vendasDia"] as? Int ?? 0, abordagensDia: d["abordagensDia"] as? Int ?? 0, rapidaValor: d["rapidaValor"] as? Double,
            fase: d["fase"] as? String, ate: (d["ate"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) })
    }

    @objc func atividade(_ call: CAPPluginCall) {
        let encerrar = call.getString("acao") == "encerrar"
        let dados = call.getObject("dados")
        let conta = dados?["conta"] as? String
        let app = conta != nil && conta == QuickArmazem.conta ? dados.flatMap(VantQuickPlugin.vista) : nil
        // the app's own figure of the running block, for the block-end notification (QuickEstado.faturamentoParaAviso)
        if encerrar { QuickArmazem.blocoDoApp = nil }
        else if let conta, let app { QuickArmazem.blocoDoApp = .init(conta: conta, sessao: app.sessao, bloco: app.bloco, faturamento: app.faturamentoBloco) }
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
            if encerrar {
                Task {
                    await QuickFila.atividade.rodar {
                        // DEFCON over: the day's result stays on the lock screen for a few minutes.
                        // Sign-out, account change, no session: everything leaves at once.
                        if let conta, let app, let viva = QuickAtividadeServidor.viva(conta) {
                            var e = viva.content.state
                            e.usar(QuickOrdem.comApp(e.vista, app, interativo: QuickArmazem.interativo))
                            e.fase = QuickFase.encerrado.rawValue; e.ate = nil; e.pausado = true; e.aviso = nil
                            await GerenteAtividade.encerrar(conta: conta, ultimo: e)
                        } else {
                            await GerenteAtividade.encerrar()
                        }
                    }
                    call.resolve()
                }
                return
            }
            guard let conta, let app else { return call.resolve() }
            let estado: QuickAtributos.ContentState = {
                var e = QuickAtributos.ContentState(
                    blocoInicio: app.blocoInicio, blocoFim: app.blocoFim, bloco: app.bloco, totalBlocos: app.totalBlocos,
                    faturamentoBloco: app.faturamentoBloco, metaHora: app.metaHora, vendasBloco: app.vendasBloco, pausado: app.pausado,
                    interativo: QuickArmazem.interativo)
                e.usar(app)   // day numbers, quick sale value, session, phase and its clock
                return e
            }()
            Task {
                let interativo = QuickArmazem.interativo
                // one read-modify-write at a time with the taps' answers (QuickFila)
                await QuickFila.atividade.rodar {
                    var e = estado
                    // review 28/11: the app's copy may be older than a tap it has not seen yet. Interactive:
                    // QuickOrdem keeps the server's numbers of the same session and block; the app moves
                    // the timing, the block, the phase and the session. Not interactive: the app's copy, as always.
                    if interativo, let atual = QuickAtividadeServidor.viva(conta)?.content.state {
                        e.usar(QuickOrdem.comApp(atual.vista, estado.vista, interativo: true))
                        if e.sessao == atual.sessao { e.botoes = atual.botoes }
                    }
                    await GerenteAtividade.atualizar(conta: conta, estado: e)
                }
                call.resolve()
                // then the server's numbers, fresh (never the cached copy: it can be older than the app);
                // answers that cross each other are ordered by QuickOrdem
                if interativo { await VantQuickPlugin.puxarDoServidor() }
            }
            return
        }
        #endif
        // before iOS 16.2 there is no Live Activity; the block-end notification still works
        Task { await QuickAviso.acertarEmOrdem(encerrar ? nil : app, doApp: true); call.resolve() }
    }

    /// Diagnosis for Minha Conta: is the App Group there, what the app wrote, what the widget last saw.
    @objc func estado(_ call: CAPPluginCall) {
        let conta = QuickArmazem.conta
        var r: [String: Any] = ["grupo": QuickArmazem.disponivel, "temConta": conta != nil]
        if let p = QuickArmazem.painel { r["painelData"] = p.data; r["painelEm"] = p.atualizadoEm }
        if let l = QuickArmazem.leitura {
            r["widgetLeuEm"] = l.quando
            r["widgetViuConta"] = l.viuConta != nil && l.viuConta == conta
            if let d = l.painelData { r["widgetPainelData"] = d }
        }
        call.resolve(r)
    }

    // MARK: Pix da confiança (test build, 25/12/2026): read from and written to this iPhone only

    /// The contacts typed on the widget and how many times the app opened in the middle of the typing.
    @objc func confianca(_ call: CAPPluginCall) {
        let itens: [[String: Any]] = QuickArmazem.contatos.map { c in
            var o: [String: Any] = ["id": c.id, "numero": c.numero, "quando": c.quando]
            if let v = c.valor { o["valor"] = v }
            if let d = c.duracaoMs { o["duracaoMs"] = d }
            return o
        }
        call.resolve(["itens": itens, "escapes": QuickArmazem.escapes])
    }

    /// The app came to the front: were digits being typed on the widget? They move to the app's
    /// keypad (and leave the widget), counted once.
    @objc func retomarContato(_ call: CAPPluginCall) {
        let agora = Date().timeIntervalSince1970 * 1000
        var achado: QuickTeclado?
        QuickArmazem.mudarTeclado { t in
            guard t.interrompido(agora) else { return }
            achado = t
            t = QuickTeclado()
        }
        guard let achado else { return call.resolve([:]) }
        QuickArmazem.contarEscape()
        WidgetCenter.shared.reloadTimelines(ofKind: "VantVendaRapida")
        call.resolve(["numero": achado.numero])
    }

    @objc func anotarContato(_ call: CAPPluginCall) {
        guard let numero = call.getString("numero"), QuickTeclado.valido(numero), let conta = QuickArmazem.conta else { return call.reject("dados") }
        QuickConfianca.anotar(numero, conta: conta, duracaoMs: nil)
        call.resolve()
    }

    @objc func zerarContatos(_ call: CAPPluginCall) { QuickArmazem.apagarContatos(); call.resolve() }

    /// 05/12 (build 46): the quick sales kept on the phone, for the app to show. Sends them first when
    /// asked to ("sincronizar"), then answers what is still kept ("guardada") or waits for review.
    @objc func filaOffline(_ call: CAPPluginCall) {
        let enviar = call.getBool("sincronizar") ?? false
        Task {
            if enviar { await QuickAcao.sincronizarFila() }
            let conta = QuickArmazem.conta
            let fila = QuickArmazem.vendasGuardadas
            let daConta = fila.filter { $0.conta == conta }
            call.resolve([
                "guardadas": daConta.filter { $0.estado == "guardada" }.count,
                "revisao": daConta.filter { $0.estado == "revisao" }.count,
                "valorGuardado": daConta.filter { $0.estado == "guardada" }.reduce(0) { $0 + $1.valor },
                "outraConta": fila.count - daConta.count,
                "itens": daConta.map { ["id": $0.id, "quando": $0.quando, "valor": $0.valor, "estado": $0.estado, "motivo": $0.motivo ?? ""] as [String: Any] },
            ])
        }
    }

    @objc func limpar(_ call: CAPPluginCall) {
        QuickArmazem.limpar()
        WidgetCenter.shared.reloadAllTimelines()
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) { Task { await QuickFila.atividade.rodar { await GerenteAtividade.encerrar() }; call.resolve() }; return }
        #endif
        call.resolve()
    }
}

#if canImport(ActivityKit)
/// One DEFCON Live Activity at a time, of the signed-in account.
@available(iOS 16.2, *)
enum GerenteAtividade {
    static func atualizar(conta: String, estado: QuickAtributos.ContentState) async {
        // the block-end notification follows the same state (also with Live Activities turned off).
        // Not awaited: the first time, iOS asks the permission, and the Live Activity must not wait for the answer.
        let vista = estado.vista
        Task { await QuickAviso.acertarEmOrdem(vista, doApp: true) }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        // 09/12: stale exactly when what is counting down ends (the block's hour, the break, the
        // pause). iOS redraws the lock screen at that instant by itself, and the view then says
        // "BLOCO N CONCLUÍDO" instead of staying on "DEFCON ATIVO" at 0:00 (it was blocoFim + 15 min,
        // and the view did not look at it).
        let conteudo = ActivityContent(state: estado, staleDate: QuickEstado.prazo(estado.vista, agora: Date()))
        let atuais = Activity<QuickAtributos>.activities
        // only one still on: an activity iOS already ended (8 h limit) or the last card of an ended
        // DEFCON cannot be updated, a new one is started instead
        if let daConta = QuickAtividadeServidor.viva(conta) {
            await daConta.update(conteudo)
            for outra in atuais where outra.id != daConta.id { await outra.end(nil, dismissalPolicy: .immediate) }
            return
        }
        for outra in atuais { await outra.end(nil, dismissalPolicy: .immediate) }
        _ = try? Activity.request(attributes: QuickAtributos(conta: conta), content: conteudo, pushType: nil)
    }

    /// `ultimo`: the DEFCON of `conta` is over. Its activity shows "DEFCON ENCERRADO" with the day's
    /// result and leaves the lock screen by itself 10 minutes later; a card already ended stays as it
    /// is. Without `ultimo` (sign-out, account change, no session) everything leaves at once.
    static func encerrar(conta: String? = nil, ultimo: QuickAtributos.ContentState? = nil) async {
        await QuickAviso.acertarEmOrdem(nil, doApp: true)
        for a in Activity<QuickAtributos>.activities {
            guard let ultimo, let conta, a.attributes.conta == conta else {
                await a.end(nil, dismissalPolicy: .immediate)
                continue
            }
            guard a.activityState == .active || a.activityState == .stale else { continue }
            await a.end(ActivityContent(state: ultimo, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(10 * 60)))
        }
    }
}
#endif
