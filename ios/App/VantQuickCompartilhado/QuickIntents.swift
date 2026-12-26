import AppIntents
import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif
import UserNotifications

/// The sale and approach buttons of the home screen widget and of the lock screen Live Activity.
/// They run IN THE BACKGROUND, without opening the VANT (LiveActivityIntent: iOS runs perform() in
/// the app's process, invisibly), and only after the iPhone is unlocked (authenticationPolicy).
/// The tap is registered by the SERVER (vant-quick → SQL), with the account of the device credential
/// in the Keychain, and shown as done only when the server confirms it. A sale with no answer is kept
/// on the phone (written before the network is tried) and sent later with the same id.
@available(iOS 17.0, *)
struct RegistrarVendaIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Registrar venda rápida"
    static var description = IntentDescription("Registra a venda rápida do VANT Quick no bloco do DEFCON em andamento.")
    static var isDiscoverable: Bool = false
    static var openAppWhenRun: Bool = false
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    @Parameter(title: "Origem") var origem: String
    /// V2: the server's option this button shows ("p:<produto>:<qtd>", "v:<centavos>", "c") and its
    /// price. The server rebuilds its options and charges ITS copy; a changed price is refused.
    @Parameter(title: "Opção") var opcao: String
    @Parameter(title: "Valor") var valor: Double
    init() { origem = "widget"; opcao = ""; valor = 0 }
    init(origem: String, opcao: String = "", valor: Double = 0) { self.origem = origem; self.opcao = opcao; self.valor = valor }
    func perform() async throws -> some IntentResult {
        await QuickAcao.executar("venda", origem: origem, opcao: opcao.isEmpty ? nil : opcao, valor: valor > 0 ? valor : nil)
        return .result()
    }
}

@available(iOS 17.0, *)
struct RegistrarAbordagemIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Registrar abordagem"
    static var description = IntentDescription("Registra uma abordagem no bloco do DEFCON em andamento.")
    static var isDiscoverable: Bool = false
    static var openAppWhenRun: Bool = false
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    @Parameter(title: "Origem") var origem: String
    init() { origem = "widget" }
    init(origem: String) { self.origem = origem }
    func perform() async throws -> some IntentResult { await QuickAcao.executar("abordagem", origem: origem); return .result() }
}

/// "Pix da confiança" on the lock screen card (26/12/2026): the one button that opens the VANT, on the
/// keypad. iOS asks for the unlock, brings the app to the front and runs perform() in the app. It
/// registers nothing. The rest of the card has no address: a tap there opens the VANT as it was.
@available(iOS 17.0, *)
struct AbrirConfiancaIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Pix da confiança"
    static var description = IntentDescription("Abre a VANT no teclado que anota o zap do cliente.")
    static var isDiscoverable: Bool = false
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    @MainActor func perform() async throws -> some IntentResult {
        QuickConfianca.pedido.pedir()
        NotificationCenter.default.post(name: QuickConfianca.pediu, object: nil)
        return .result()
    }
}

enum QuickAcao {
    static func executar(_ tipo: String, origem: String, opcao: String? = nil, valor: Double? = nil) async {
        let nome = tipo == "abordagem" ? "Abordagem" : "Venda"
        let confirmada = tipo == "venda" && valor != nil ? "Venda de \(reais(valor!)) confirmada" : "\(nome) confirmada"
        let agora = Date().timeIntervalSince1970 * 1000
        let id = UUID().uuidString.lowercased()
        guard QuickArmazem.interativo, let conta = QuickArmazem.conta else {
            await anunciar(id: id, tipo: tipo, estado: "recusada", texto: "Registro pelo widget indisponível", ok: false)
            return
        }
        // 10/12 (homologation of build 48, P0): the sale goes to the phone's disk FIRST, before any
        // network. The kept sales and the last lost answer are handled AFTER this tap's answer, and
        // only when the server answered (there is a connection): with a weak signal, doing them first
        // used up the time iOS gives the button and the sale was lost before it was ever kept.
        let guardavel = tipo == "venda" ? retrato(id: id, conta: conta, origem: origem, opcao: opcao, valor: valor, agora: agora) : nil
        if let v = guardavel { QuickArmazem.guardarEnviando(v) }
        QuickArmazem.ultima = .init(id: id, tipo: tipo, estado: "registrando", texto: nil, quando: agora)
        recarregar()
        let resposta = await QuickServidor.enviar(acao: tipo, id: id, origem: origem, opcao: opcao, valor: valor, tentativas: 2, prazo: 6)
        switch resposta {
        case .confirmada(let painel):
            if guardavel != nil { QuickArmazem.toqueRespondido(id) }   // written on the server: not the queue's
            // the account may have changed while waiting: never show one account's numbers to another
            guard QuickArmazem.conta == conta else { return }
            if let painel { QuickArmazem.guardarPainelServidor(conta: conta, painel) }
            // Pix da confiança (test build): the contact typed next belongs to this sale
            if tipo == "venda", let valor { QuickArmazem.ultimaVenda = .init(conta: conta, valor: valor, quando: Date().timeIntervalSince1970 * 1000) }
            // the sale is on the server: only now the sale sound (never on a later re-check or sync)
            await anunciar(id: id, tipo: tipo, estado: "confirmada", texto: confirmada, ok: true, painel: painel, conta: conta, tocar: tipo == "venda")
        case .recusada(let motivo, let painel):
            if guardavel != nil { QuickArmazem.toqueRespondido(id) }   // nothing was written: nothing to send later
            // nothing was written; a fresh panel (new options, e.g. a changed price) still redraws the buttons
            if let painel, QuickArmazem.conta == conta {
                QuickArmazem.guardarPainelServidor(conta: conta, painel)
            }
            await anunciar(id: id, tipo: tipo, estado: "recusada", texto: QuickServidor.frase(motivo), ok: false, painel: painel, conta: conta)
        case .inconclusiva:
            // 09/12 (Rick): the same rule with or without a connection. A sale tapped after the
            // block's hour is over is not kept for later (it would land in the ended block): the
            // seller is told what the server would have answered.
            if guardavel != nil, !QuickEstado.podeGuardarToque(atividade: vistaDaAtividade(conta), painel: painelDaConta(conta),
                                                               toque: Date(timeIntervalSince1970: agora / 1000)) {
                QuickArmazem.toqueRespondido(id)
                await anunciar(id: id, tipo: tipo, estado: "recusada", texto: QuickServidor.frase("bloco_concluido"), ok: false, conta: conta)
            } else if guardavel != nil {
                // kept on the phone since the tap; sent again with the same id later (if the server did
                // get it, the resend is answered "repetido": once)
                QuickArmazem.toqueSemResposta(id)
                if let valor { QuickArmazem.ultimaVenda = .init(conta: conta, valor: valor, quando: agora) }   // Pix da confiança (test build)
                await anunciar(id: id, tipo: tipo, estado: "guardada", texto: "Venda guardada no aparelho — envia quando a internet voltar", ok: true, conta: conta)
            } else {
                // an approach: kept to be asked about later by its id, never shown as done
                QuickArmazem.duvida = .init(id: id, tipo: tipo, conta: conta, quando: Date().timeIntervalSince1970 * 1000)
                await anunciar(id: id, tipo: tipo, estado: "nao_confirmada", texto: "Sem conexão — \(nome.lowercased()) não confirmada", ok: false, conta: conta)
            }
            return
        }
        // the server answered: there is a connection, the earlier kept sales and the lost answer go up now
        await resolverDuvida()
        await sincronizarFila()
    }

    /// What the phone knows about the running block without asking the server (podeGuardarToque).
    private static func vistaDaAtividade(_ conta: String) -> QuickVista? {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) { return QuickAtividadeServidor.viva(conta)?.content.state.vista }
        #endif
        return nil
    }
    private static func painelDaConta(_ conta: String) -> QuickServidor.Painel? {
        guard let ps = QuickArmazem.painelServidor, ps.conta == conta else { return nil }
        return ps.painel
    }

    /// Everything of the moment of the tap, from the last server panel the phone has: the option's
    /// price (or the button's), product and quantity ("p:<produto>:<qtd>"), method, session and block.
    /// nil when there is not even a price to keep (then the tap is answered as before).
    static func retrato(id: String, conta: String, origem: String, opcao: String?, valor: Double?, agora: Double) -> QuickArmazem.VendaGuardada? {
        let p = QuickArmazem.painelServidor?.painel
        let op = p?.opcoes?.first(where: { $0.id == opcao }) ?? (opcao == nil ? p?.opcoes?.first(where: { $0.fonte == "config" }) : nil)
        guard let preco = valor ?? op?.valor ?? (opcao == nil ? QuickArmazem.config?.valor : nil), preco > 0 else { return nil }
        let partes = (op?.id ?? opcao ?? "").split(separator: ":").map(String.init)
        let produto = partes.count >= 2 && partes[0] == "p" ? partes[1] : nil
        let qtd = op?.qtd.map(Double.init) ?? (partes.count >= 3 ? Double(partes[2]) : nil)
        return .init(id: id, conta: conta, quando: agora, origem: origem, opcao: op?.id ?? opcao, valor: preco,
                     metodo: op?.metodo ?? p?.rapida?.metodo, produto: produto, qtd: qtd,
                     sessao: p?.sessao, bloco: p?.bloco, estado: "guardada")
    }

    /// The kept sales of the signed-in account go up, oldest first. Stops at the first one without
    /// an answer (still no signal): the rest wait, in order. Never removes a sale the server did not
    /// confirm; a refusal keeps it as "revisao" (shown in the app).
    static func sincronizarFila() async {
        // 10/12: one sync at a time (the app's start, its return, the network coming back, the app's
        // screen and a tap may all ask together); each one reads the queue as the previous left it
        await QuickFila.sincronia.rodar { await sincronizarAgora() }
    }

    private static func sincronizarAgora() async {
        guard let conta = QuickArmazem.conta else { return }
        let fila = QuickArmazem.filaParaEnviar(conta: conta, agora: Date().timeIntervalSince1970 * 1000)
        guard !fila.isEmpty else { return }
        var enviadas = 0, revisao = 0
        var ultimo: QuickServidor.Painel? = nil
        for v in fila {
            let (r, painel) = await QuickServidor.sincronizar(v)
            if let painel { ultimo = painel }
            switch r {
            case .sincronizada: QuickArmazem.vendaSincronizada(v.id); enviadas += 1
            case .revisao(let motivo): QuickArmazem.vendaParaRevisao(v.id, motivo: motivo); revisao += 1
            case .inconclusiva: QuickArmazem.vendaTentada(v.id)
            }
            if r == .inconclusiva { break }
        }
        guard enviadas + revisao > 0, QuickArmazem.conta == conta else { return }
        if let ultimo { QuickArmazem.guardarPainelServidor(conta: conta, ultimo) }
        let texto = revisao > 0
            ? "\(revisao) venda\(revisao == 1 ? "" : "s") guardada\(revisao == 1 ? "" : "s") precisa\(revisao == 1 ? "" : "m") de revisão"
            : "\(enviadas) venda\(enviadas == 1 ? "" : "s") guardada\(enviadas == 1 ? "" : "s") sincronizada\(enviadas == 1 ? "" : "s")"
        await anunciar(id: UUID().uuidString.lowercased(), tipo: "venda", estado: revisao > 0 ? "revisao" : "sincronizada", texto: texto, ok: revisao == 0, painel: ultimo, conta: conta)
    }

    /// Asks the server about the tap whose answer never arrived, by ITS id: "existe" → confirmed with
    /// the server's numbers; "não existe" → not registered (and the server closed that id, so the lost
    /// request can never land later). No answer again → asked again next time. Never registers.
    static func resolverDuvida() async {
        guard let d = QuickArmazem.duvida else { return }
        guard d.conta == QuickArmazem.conta else { QuickArmazem.duvida = nil; return }   // another account now
        let nome = d.tipo == "abordagem" ? "Abordagem" : "Venda"
        switch await QuickServidor.situacao(id: d.id) {
        case .existe(let painel):
            QuickArmazem.duvida = nil
            if let painel { QuickArmazem.guardarPainelServidor(conta: d.conta, painel) }
            await anunciar(id: d.id, tipo: d.tipo, estado: "confirmada", texto: "\(nome) confirmada", ok: true, painel: painel, conta: d.conta)
        case .naoExiste(let painel):
            QuickArmazem.duvida = nil
            await anunciar(id: d.id, tipo: d.tipo, estado: "recusada", texto: "\(nome) não registrada — toque de novo", ok: false, painel: painel, conta: d.conta)
        case .desconhecida:
            return
        }
    }

    private static func anunciar(id: String, tipo: String, estado: String, texto: String, ok: Bool,
                                 painel: QuickServidor.Painel? = nil, conta: String? = nil, tocar: Bool = false) async {
        QuickArmazem.ultima = .init(id: id, tipo: tipo, estado: estado, texto: texto, quando: Date().timeIntervalSince1970 * 1000)
        recarregar()
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *), let conta { await QuickAtividadeServidor.aplicar(conta: conta, painel: painel, aviso: texto, avisoOk: ok, tocar: tocar) }
        #endif
    }

    /// R$ 1.234,50 (here and not Estilo: this file is also compiled into the app, Estilo is not)
    static func reais(_ v: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .currency; f.locale = Locale(identifier: "pt_BR"); f.currencyCode = "BRL"
        f.maximumFractionDigits = 2; f.minimumFractionDigits = 2
        return f.string(from: NSNumber(value: v)) ?? "R$ \(v)"
    }

    static func recarregar() {
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
    }
}

#if canImport(ActivityKit)
/// Brings the running DEFCON Live Activity of the account up to the server's numbers. It never
/// creates one (the app does, with the real session) and never touches another account's.
@available(iOS 16.2, *)
enum QuickAtividadeServidor {
    /// The account's Live Activity still on screen and updatable. iOS ends one by itself after 8 h,
    /// and an ended DEFCON keeps its last card for a few minutes: neither can be updated any more.
    static func viva(_ conta: String) -> Activity<QuickAtributos>? {
        Activity<QuickAtributos>.activities.first { $0.attributes.conta == conta && ($0.activityState == .active || $0.activityState == .stale) }
    }

    /// The server's answer into the running Live Activity of the account, through QuickOrdem: an
    /// older answer, another session's or an older block's is dropped (the tap's own line still
    /// shows). It never creates an activity and never touches another account's.
    /// `tocar`: a sale the server has just confirmed for a tap. The Live Activity alert is the one
    /// official way to give it a sound from the lock screen (it follows the silent switch and the
    /// app's "Sons"); the app is in the background, so it cannot play audio or haptics itself.
    static func aplicar(conta: String, painel: QuickServidor.Painel?, aviso: String?, avisoOk: Bool, tocar: Bool = false) async {
        // one read-modify-write at a time with the app's own writes (QuickFila)
        await QuickFila.atividade.rodar {
            guard let atividade = viva(conta) else { return }
            var e = atividade.content.state
            if let p = painel, let v = QuickOrdem.comServidor(e.vista, p) {
                e.usar(v)
                if let ops = p.opcoes { e.botoes = ops.prefix(2).map { .init(id: $0.id, valor: $0.valor, rotulo: $0.legenda) } }
            }
            e.interativo = QuickArmazem.interativo
            e.aviso = aviso
            e.avisoOk = avisoOk
            // stale at the end of what is counting down: iOS redraws the lock screen there by itself
            let conteudo = ActivityContent(state: e, staleDate: QuickEstado.prazo(e.vista, agora: Date()))
            if tocar, QuickArmazem.preferencias.som {
                let texto = aviso ?? "Venda confirmada"
                await atividade.update(conteudo, alertConfiguration: AlertConfiguration(title: "Venda confirmada", body: "\(texto)", sound: .named(QuickAviso.somDaVenda)))
            } else {
                await atividade.update(conteudo)
            }
            // the block-end notification carries the block's result: keep it up to this answer
            await QuickAviso.acertarEmOrdem(e.vista)
        }
    }
}
#endif

/// The local notification of the block's end (09/12/2026). Scheduled while a block runs, for the
/// exact end of its hour: iOS delivers it with the phone locked, the app closed and no internet.
/// One request at most (a fixed identifier: scheduling again replaces it), moved on every update
/// and cancelled on pause, break, report and end, so it never repeats and never fires for a block
/// that is no longer running.
enum QuickAviso {
    static let id = "vant.defcon.fim-do-bloco"
    static let somDaVenda = "vant-venda.wav", somDoBloco = "vant-bloco.wav"

    /// One at a time and in the order asked (the app's writes and the taps' answers both come here),
    /// on a queue of its own: the permission question can stay on screen and must hold nothing else.
    static func acertarEmOrdem(_ v: QuickVista?, doApp: Bool = false) async {
        await QuickFila.aviso.rodar { await QuickAviso.acertar(v, doApp: doApp) }
    }

    /// `doApp`: the app itself is writing (it is on screen). Only then the permission may be asked
    /// (the first block of the first DEFCON) and an already delivered notification is cleared: the
    /// seller is looking at the block report it pointed to.
    private static func acertar(_ v: QuickVista?, doApp: Bool) async {
        let centro = UNUserNotificationCenter.current()
        if doApp { centro.removeDeliveredNotifications(withIdentifiers: [id]) }
        // the block's money: the most recent the phone has (server's, the app's own, sales kept offline)
        let feito = v.map { QuickEstado.faturamentoParaAviso($0, conta: QuickArmazem.conta, app: QuickArmazem.blocoDoApp, guardadas: QuickArmazem.vendasGuardadas) }
        guard let v, let feito, let aviso = QuickEstado.avisoFimDoBloco(v, agora: Date(), faturamento: feito.total, noAparelho: feito.noAparelho) else {
            centro.removePendingNotificationRequests(withIdentifiers: [id])
            return
        }
        var permissao = await centro.notificationSettings().authorizationStatus
        if permissao == .notDetermined && doApp {
            _ = try? await centro.requestAuthorization(options: [.alert, .sound])
            permissao = await centro.notificationSettings().authorizationStatus
        }
        guard permissao == .authorized || permissao == .provisional else { return }
        let c = UNMutableNotificationContent()
        c.title = aviso.titulo
        c.body = aviso.corpo
        c.threadIdentifier = "vant.defcon"
        // no sound object = a silent notification; with one, iOS itself follows the silent switch
        if QuickArmazem.preferencias.som { c.sound = UNNotificationSound(named: UNNotificationSoundName(rawValue: somDoBloco)) }
        let quando = UNTimeIntervalNotificationTrigger(timeInterval: max(1, aviso.quando.timeIntervalSinceNow), repeats: false)
        try? await centro.add(UNNotificationRequest(identifier: id, content: c, trigger: quando))
    }
}
