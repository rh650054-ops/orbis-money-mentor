import Foundation

/// The call to the vant-quick edge function. The SERVER decides and answers; this only carries the
/// tap (its id, its type) and reports exactly what came back:
///  - .confirmada: the server answered ok, with its own totals (the only case shown as done);
///  - .recusada: the server refused (no DEFCON, paused, no value, limits...), nothing was written;
///  - .inconclusiva: no valid answer (no signal, timeout, server error). The SAME id is resent a
///    couple of times right away (the server applies an id once); if it is still unknown, the widget
///    says "não confirmada" and nothing is shown as done. No queue for later.
enum QuickServidor {
    struct Painel: Codable {
        var sessao: String?
        var data: String?
        var faturamento: Double?
        var meta: Double?
        var restante: Double?
        var progresso: Double?
        var vendas: Int?
        var abordagens: Int?
        var conversao: Double?
        var bloco: Int?
        var totalBlocos: Int?
        var blocoEstado: String?
        var blocoInicio: String?
        var blocoFim: String?
        var rapida: Rapida?
        struct Rapida: Codable { var valor: Double; var metodo: String }
        /// the current block (what the Dynamic Island draws), from the DEFCON's own columns
        var faturamentoBloco: Double?
        var metaHora: Double?
        var vendasBloco: Int?
        /// the server's clock when this panel was built (ms): orders answers that arrive out of order
        var geradoEm: Double?
        /// V2: the quick sale options the SERVER built (today's products and tiers, today's values,
        /// the VANT Quick config), best first. A tap names one; the server charges its own copy.
        var opcoes: [Opcao]?
    }
    struct Opcao: Codable, Hashable {
        var id: String
        var valor: Double
        var qtd: Int?
        var nome: String?
        var metodo: String?
        var fonte: String?
        /// the server's label: "1 unidade", "2 unidades"; "Trufa · 1 un" when two products are listed
        /// (two products at the same price must never look the same); "Venda rápida" otherwise
        var rotulo: String? = nil
        var legenda: String {
            if let rotulo, !rotulo.isEmpty { return rotulo }
            guard fonte == "produto", let q = qtd else { return "Venda rápida" }
            return q == 1 ? "1 unidade" : "\(q) unidades"
        }
    }
    private struct Resposta: Codable { var ok: Bool; var motivo: String?; var aplicado: Bool?; var repetido: Bool?; var existe: Bool?; var painel: Painel? }

    /// A refusal may bring the server's fresh panel (e.g. the option changed): the widget redraws.
    enum Resultado { case confirmada(Painel?), recusada(String, Painel?), inconclusiva }
    enum Situacao { case existe(Painel?), naoExiste(Painel?), desconhecida }

    /// Asks the server about a tap whose answer never arrived. "não existe" also CLOSES the id on
    /// the server, so the original request can never land later: the answer shown never changes.
    static func situacao(id: String) async -> Situacao {
        guard let url = endereco(), let token = QuickKeychain.ler(),
              let dados = try? JSONSerialization.data(withJSONObject: ["acao": "status", "id": id, "origem": "widget"]) else { return .desconhecida }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.httpBody = dados
        guard let (resp, http) = try? await URLSession.shared.data(for: req), let h = http as? HTTPURLResponse, h.statusCode == 200,
              let r = try? JSONDecoder().decode(Resposta.self, from: resp), r.ok, let existe = r.existe else { return .desconhecida }
        return existe ? .existe(r.painel) : .naoExiste(r.painel)
    }

    /// Base URL of the project (public, written by the app). Only https on supabase.co is accepted.
    static func endereco() -> URL? {
        guard let s = QuickArmazem.servidor, let u = URL(string: s), u.scheme == "https",
              let host = u.host, host.hasSuffix(".supabase.co") else { return nil }
        return u.appendingPathComponent("functions/v1/vant-quick")
    }

    /// `tentativas` / `prazo`: a lock screen tap uses 2 tries of 6 s (10/12), so its answer — or the
    /// "kept on the phone" — always comes well inside the time iOS gives the button.
    static func enviar(acao: String, id: String?, origem: String, opcao: String? = nil, valor: Double? = nil,
                       tentativas maximo: Int? = nil, prazo: TimeInterval = 8) async -> Resultado {
        guard let url = endereco(), let token = QuickKeychain.ler() else { return .recusada("credencial_invalida", nil) }
        var corpo: [String: Any] = ["acao": acao, "origem": origem]
        if let id { corpo["id"] = id }
        if acao == "venda", let opcao, !opcao.isEmpty { corpo["opcao"] = opcao }
        if acao == "venda", let valor, valor > 0 { corpo["valor"] = valor }
        guard let dados = try? JSONSerialization.data(withJSONObject: corpo) else { return .inconclusiva }
        let tentativas = maximo ?? (acao == "painel" ? 1 : 3)
        for n in 0..<tentativas {
            if n > 0 { try? await Task.sleep(nanoseconds: UInt64(n) * 700_000_000) }
            var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: prazo)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            req.httpBody = dados
            guard let (resp, http) = try? await URLSession.shared.data(for: req), let h = http as? HTTPURLResponse else { continue }
            guard let r = try? JSONDecoder().decode(Resposta.self, from: resp) else { continue }
            if h.statusCode == 200 && r.ok { return .confirmada(r.painel) }
            // the server answered with a refusal: final, and nothing was written
            if h.statusCode < 500 || r.motivo == "desativado" { return .recusada(r.motivo ?? "recusada", r.painel) }
            // 5xx: outcome unknown -> resend the same id
        }
        return .inconclusiva
    }

    /// 05/12 (build 46): a sale kept on the phone goes up with everything of the moment of the tap.
    enum Sincronia: Equatable { case sincronizada, revisao(String), inconclusiva }
    static func sincronizar(_ v: QuickArmazem.VendaGuardada) async -> (Sincronia, Painel?) {
        guard let url = endereco(), let token = QuickKeychain.ler() else { return (.inconclusiva, nil) }
        var corpo: [String: Any] = ["acao": "sincronizar", "id": v.id, "origem": v.origem, "quando": v.quando, "valor": v.valor]
        if let x = v.opcao { corpo["opcao"] = x }
        if let x = v.metodo { corpo["metodo"] = x }
        if let x = v.produto { corpo["produto"] = x }
        if let x = v.qtd { corpo["qtd"] = x }
        if let x = v.sessao { corpo["sessao"] = x }
        if let x = v.bloco { corpo["bloco"] = x }
        guard let dados = try? JSONSerialization.data(withJSONObject: corpo) else { return (.inconclusiva, nil) }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.httpBody = dados
        guard let (resp, http) = try? await URLSession.shared.data(for: req), let h = http as? HTTPURLResponse,
              let r = try? JSONDecoder().decode(Resposta.self, from: resp) else { return (.inconclusiva, nil) }
        return (situacaoDaSincronia(status: h.statusCode, ok: r.ok, motivo: r.motivo), r.painel)
    }
    /// Pure, for the tests: an answer of the server decides; nothing else ever removes a kept sale.
    /// A credential problem is not the sale's fault: it stays kept and is sent again later.
    static func situacaoDaSincronia(status: Int, ok: Bool, motivo: String?) -> Sincronia {
        if status == 200 && ok { return .sincronizada }
        if status >= 500 || status == 0 { return .inconclusiva }
        switch motivo ?? "" {
        case "credencial_invalida", "credencial_expirada", "desativado", "bloqueado": return .inconclusiva
        default: return .revisao(motivo ?? "recusada")
        }
    }

    /// The seller's words for each refusal: short, about what to do, never a technical code.
    /// Shown only as the discreet "last operation" line, never as a fixed part of the layout.
    static func frase(_ motivo: String) -> String {
        switch motivo {
        case "sem_defcon": return "Comece o DEFCON para registrar"
        case "bloco_parado": return "Bloco em pausa — não registrada"
        case "bloco_concluido": return "Bloco concluído — abra a VANT"
        case "sem_valor": return "Faça a 1ª venda no DEFCON"
        case "rapido_demais": return "Toque de novo"
        case "limite_do_dia": return "Limite do dia atingido"
        case "opcao_mudou", "opcao_indisponivel": return "Preço atualizado — toque de novo"
        case "atualize_outro_aparelho": return "Atualize a VANT no outro aparelho"
        case "defcon_nao_habilitado", "desativado", "bloqueado": return "Registro rápido indisponível"
        case "credencial_invalida", "credencial_expirada": return "Abra a VANT para reconectar"
        case "encerrada": return "Não registrada — toque de novo"
        case "revisao_mais_de_48h", "revisao_horario", "revisao_sessao", "revisao_ranking_encerrado", "revisao_valor", "revisao_produto", "revisao_nao_gravada",
             "revisao_bloco_concluido":   // 09/12: kept by an older build after its block's hour was over
            return "Venda guardada precisa de revisão"
        default: return "Não registrada"
        }
    }
}


// MARK: - Which numbers may replace what is shown (review of 28/11/2026)
//
// Taps, pulls and the widgets' own reads answer out of order; the app also writes its own copy of
// the DEFCON. Rules, all decided here so they can run as plain tests (no ActivityKit / WidgetKit):
//  - a newer server answer always wins, even with LESS revenue (a reversed sale is a valid drop):
//    the rule is "newer", never "higher";
//  - an older answer never replaces a newer one ("geradoEm", the server's clock; never the phone's);
//  - an answer of another DEFCON session never updates the shown session (late reply after a restart);
//  - within one session, an answer for an older block never comes back over a newer block;
//  - money and timing of the Live Activity always come from ONE source at a time, so a new block's
//    money is never drawn with an old block's countdown, or the other way round.

/// The Live Activity's numbers, without layout.
struct QuickVista: Equatable {
    var sessao: String? = nil
    /// "geradoEm" of the last server answer drawn (nil: only the app's numbers so far)
    var versao: Double? = nil
    var bloco: Int
    var totalBlocos: Int
    var blocoInicio: Date
    var blocoFim: Date
    var pausado: Bool
    var faturamentoBloco: Double
    var metaHora: Double
    var vendasBloco: Int
    var faturamentoDia: Double
    var metaDia: Double
    var vendasDia: Int
    var abordagensDia: Int
    var rapidaValor: Double?
    /// what the DEFCON is doing, as the app says it (QuickFase); nil = a state written before 09/12
    var fase: String? = nil
    /// when the break / the pause ends (the block's own end is blocoFim); nil = no clock
    var ate: Date? = nil
}

enum QuickOrdem {
    private static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
    static func data(_ s: String?) -> Date? {
        guard let s else { return nil }
        return iso.date(from: s) ?? ISO8601DateFormatter().date(from: s)
    }

    /// The Live Activity after a server answer, or nil when the answer must be dropped.
    static func comServidor(_ atual: QuickVista, _ p: QuickServidor.Painel) -> QuickVista? {
        guard let sessao = p.sessao else { return nil }                             // no DEFCON in it
        if let s = atual.sessao, s != sessao { return nil }                         // another session
        if let va = atual.versao, let vn = p.geradoEm, vn < va { return nil }      // older answer
        if atual.sessao == sessao, let b = p.bloco, b < atual.bloco { return nil }  // older block
        var v = atual
        v.sessao = sessao
        if let g = p.geradoEm { v.versao = max(g, atual.versao ?? g) }
        // one snapshot: day, block money and block timing together
        v.faturamentoDia = p.faturamento ?? v.faturamentoDia
        v.metaDia = p.meta ?? v.metaDia
        v.vendasDia = p.vendas ?? v.vendasDia
        v.abordagensDia = p.abordagens ?? v.abordagensDia
        v.rapidaValor = p.rapida?.valor ?? v.rapidaValor
        // the phase (report, break, pause) is the app's and belongs to ITS block: when the server is
        // already on a later block (the DEFCON moved on another phone), it no longer applies
        if let b = p.bloco, b > atual.bloco { v.fase = nil; v.ate = nil }
        if let b = p.bloco { v.bloco = b }
        if let t = p.totalBlocos { v.totalBlocos = t }
        if let i = data(p.blocoInicio), let f = data(p.blocoFim) { v.blocoInicio = i; v.blocoFim = f }
        if let est = p.blocoEstado { v.pausado = est != "running" }
        if let x = p.faturamentoBloco { v.faturamentoBloco = x }
        if let x = p.metaHora { v.metaHora = x }
        if let x = p.vendasBloco { v.vendasBloco = x }
        return v
    }

    /// The Live Activity after the app writes its own copy of the DEFCON. Not interactive: the app's
    /// copy, as always. Interactive, same session and same block as the server answer already drawn:
    /// the server's money and counts stay (the app's copy may be older than a tap it has not seen),
    /// the app's timing of THAT block is taken (pause / resume happen in the app, also offline).
    /// Money and timing then describe the same block number. Another block or another session: the
    /// app's copy entirely (the app moved the DEFCON), keeping the session's answer stamp so an
    /// older answer cannot come back over it.
    static func comApp(_ atual: QuickVista?, _ app: QuickVista, interativo: Bool) -> QuickVista {
        guard interativo, let a = atual else { return app }
        let mesmaSessao = a.sessao != nil && a.sessao == app.sessao
        if mesmaSessao, a.versao != nil, a.bloco == app.bloco {
            var v = a
            v.blocoInicio = app.blocoInicio
            v.blocoFim = app.blocoFim
            v.pausado = app.pausado
            v.fase = app.fase
            v.ate = app.ate
            v.totalBlocos = max(a.totalBlocos, app.totalBlocos)   // "+1h" adds a block to the plan
            return v
        }
        var v = app
        v.versao = mesmaSessao ? a.versao : nil
        // review 28/11: a new block of the same session. The day belongs to the session, not to the
        // block: keep the server's day figures (the app's copy may be behind a tap it has not seen);
        // the block's money, counts and timing are the app's new block. The pull right after this
        // write brings the server's figures of the new block.
        if mesmaSessao, a.versao != nil {
            v.faturamentoDia = a.faturamentoDia
            v.metaDia = a.metaDia
            v.vendasDia = a.vendasDia
            v.abordagensDia = a.abordagensDia
        }
        return v
    }

    /// May a server answer replace the one cached for the widgets? Same account only; then the
    /// newer one wins (also when it is another session: a new day, a restarted DEFCON).
    static func substituiCache(_ novo: QuickServidor.Painel, conta: String, atual: QuickArmazem.PainelDoServidor?) -> Bool {
        guard let a = atual, a.conta == conta else { return true }
        guard let vn = novo.geradoEm, let va = a.painel.geradoEm else { return true }
        return vn >= va
    }
}


// MARK: - What the DEFCON is doing right now (09/12/2026)
//
// The bug: at 0:00 the lock screen kept "DEFCON ATIVO". Nothing redrew the Live Activity when the
// block's hour ended: the app (the only one that moves the DEFCON) is suspended with the phone
// locked, the state's stale date was 15 min AFTER the block's end, and the view never looked at it.
// Now the state carries the DEFCON phase, the stale date IS the end of whatever is counting down,
// and the view asks QuickEstado what to draw. iOS redraws the Live Activity by itself at the stale
// date (no background execution, no push): that redraw is what flips the header at 0:00.
// Decided here, without ActivityKit, so it runs as plain tests.

/// The DEFCON phase as the app reports it.
enum QuickFase: String {
    case bloco        // a block's hour running
    case relatorio    // the hour ended, its report is on the app's screen
    case intervalo    // the break before the next block
    case pausa        // the seller paused the DEFCON
    case encerrado    // the DEFCON is over (the last card before the Live Activity leaves)
}

/// What the lock screen, the Dynamic Island and the notification say at a given moment.
struct QuickMomento: Equatable {
    enum Tela: String { case ativo, concluido, intervalo, proximo, pausa, encerrado }
    var tela: Tela
    /// the header ("DEFCON ATIVO", "BLOCO 3 CONCLUÍDO"...)
    var titulo: String
    /// the label over the clock
    var rotulo: String
    /// what is counting down; nil = no clock running
    var relogio: Date?
    /// drawn in place of the clock when nothing counts down
    var semRelogio: String
    /// what to do next; when set, it takes the place of the sale and approach buttons
    var dica: String?
    /// the buttons can register now (false: dimmed, the server would refuse)
    var vende: Bool
}

enum QuickEstado {
    /// The phase in force. A state from before 09/12 has none: paused or running, as it always was.
    static func fase(_ v: QuickVista) -> QuickFase {
        guard let f = v.fase.flatMap(QuickFase.init(rawValue:)) else { return v.pausado ? .pausa : .bloco }
        // the app said "running" but the server's block is stopped (paused on another phone)
        if f == .bloco && v.pausado { return .pausa }
        return f
    }

    /// `venceu`: iOS says the state passed its stale date (the same instant as `prazo`). It is
    /// checked together with the clock, so a redraw a moment early or late draws the same thing.
    static func momento(_ v: QuickVista, agora: Date, venceu: Bool = false) -> QuickMomento {
        let ultimo = v.bloco >= v.totalBlocos
        let abrir = ultimo ? "Abra a VANT pra fechar o dia" : "Abra a VANT pra seguir pro bloco \(v.bloco + 1)"
        let concluido = QuickMomento(tela: .concluido, titulo: "BLOCO \(v.bloco) CONCLUÍDO", rotulo: "Tempo restante", relogio: nil,
                                     semRelogio: "0:00", dica: abrir, vende: false)
        switch fase(v) {
        case .bloco:
            if venceu || agora >= v.blocoFim { return concluido }
            return QuickMomento(tela: .ativo, titulo: "DEFCON ATIVO", rotulo: "Tempo restante", relogio: v.blocoFim, semRelogio: "0:00", dica: nil, vende: true)
        case .relatorio:
            return concluido
        case .intervalo:
            if let ate = v.ate, !venceu, agora < ate {
                return QuickMomento(tela: .intervalo, titulo: "INTERVALO", rotulo: ultimo ? "Intervalo" : "Bloco \(v.bloco + 1) em",
                                    relogio: ate, semRelogio: "0:00", dica: nil, vende: false)
            }
            return QuickMomento(tela: .proximo, titulo: ultimo ? "INTERVALO ENCERRADO" : "PRÓXIMO: BLOCO \(v.bloco + 1)", rotulo: "Intervalo",
                                relogio: nil, semRelogio: "0:00", dica: ultimo ? abrir : "Abra a VANT pra começar o bloco \(v.bloco + 1)", vende: false)
        case .pausa:
            if let ate = v.ate, !venceu, agora < ate {
                return QuickMomento(tela: .pausa, titulo: "DEFCON EM PAUSA", rotulo: "Volta em", relogio: ate, semRelogio: "Pausa", dica: nil, vende: false)
            }
            // a pause with no clock (or a state from before 09/12): exactly what the lock screen drew before
            return QuickMomento(tela: .pausa, titulo: "DEFCON EM PAUSA", rotulo: "Tempo restante", relogio: nil, semRelogio: "Pausa", dica: nil, vende: false)
        case .encerrado:
            return QuickMomento(tela: .encerrado, titulo: "DEFCON ENCERRADO", rotulo: "DEFCON", relogio: nil, semRelogio: "Fim",
                                dica: "Dia fechado. O resultado está na VANT.", vende: false)
        }
    }

    /// When the lock screen has to redraw by itself: the end of what is counting down (the Live
    /// Activity's stale date). nil = nothing counts down, it stays as drawn until the next update.
    static func prazo(_ v: QuickVista, agora: Date) -> Date? {
        momento(v, agora: agora).relogio
    }

    /// A sale tap that got NO answer from the server: may the phone keep it to send later (the
    /// offline queue of build 46)? Rick, 09/12: the same rule with or without a connection. With a
    /// connection the server refuses a tap once the block's hour is over (bloco_concluido); without
    /// one, the phone used to keep the sale and it landed in the ended block. Now it is not kept:
    /// the seller reads "Bloco concluído — abra a VANT", exactly as online.
    ///  - `atividade`: the Live Activity's state (the app's own timing: it knows a pause or a resume
    ///    made on this phone even offline). Concluded, break, break over or DEFCON over: not kept;
    ///  - `painel`: the last server panel, when there is no Live Activity (turned off in iOS);
    ///  - nothing known about the block: kept, as before (a sale is never lost for lack of information).
    /// A pause is not this rule: a tap during a pause is treated as it was before.
    static func podeGuardarToque(atividade: QuickVista?, painel: QuickServidor.Painel?, toque: Date) -> Bool {
        if let v = atividade {
            switch momento(v, agora: toque).tela {
            case .concluido, .intervalo, .proximo, .encerrado: return false
            case .ativo, .pausa: return true
            }
        }
        if let p = painel {
            if p.blocoEstado == "finalizado" { return false }
            if p.blocoEstado == "running", let fim = QuickOrdem.data(p.blocoFim), toque >= fim { return false }
        }
        return true
    }

    /// The block's money for the notification: the most recent the phone has (verified 09/12 for
    /// the consolidated version, which also carries the offline queue of build 46).
    ///  - `v`: what the Live Activity shows. For an account with the buttons it is the SERVER's figure;
    ///  - `app`: the app's own last figure for the SAME session and block. Larger when a sale was made
    ///    in the app without a connection (not on the server yet). Smaller when the app has not seen a
    ///    lock screen sale: the larger of the two is the newer one;
    ///  - `guardadas`: quick sales tapped without a connection and still kept on the phone, of that
    ///    session and block. They are in neither figure; once synced they leave the queue and arrive
    ///    in the server's figure, so they are never counted twice. A sale waiting for review is not counted.
    static func faturamentoParaAviso(_ v: QuickVista, conta: String?, app: QuickArmazem.BlocoDoApp?,
                                     guardadas: [QuickArmazem.VendaGuardada]) -> (total: Double, noAparelho: Double) {
        let mesmaSessao = { (s: String?) in s == nil || v.sessao == nil || s == v.sessao }
        var base = v.faturamentoBloco
        if let app, app.conta == conta, app.bloco == v.bloco, mesmaSessao(app.sessao) { base = max(base, app.faturamento) }
        let noAparelho = guardadas.filter { $0.conta == conta && $0.estado == "guardada" && $0.bloco == v.bloco && mesmaSessao($0.sessao) }
            .reduce(0) { $0 + $1.valor }
        return (base + noAparelho, noAparelho)
    }

    /// The local notification of the block's end, scheduled while the block runs: it fires with the
    /// phone locked and without internet. nil = nothing to announce (paused, break, over, or the
    /// hour already ended). `faturamento` / `noAparelho` come from faturamentoParaAviso; without
    /// them the money is the Live Activity's. Every sale reschedules it, so it is the block's money
    /// at the last update before the end.
    struct Aviso: Equatable { let quando: Date; let titulo: String; let corpo: String }
    static func avisoFimDoBloco(_ v: QuickVista, agora: Date, faturamento: Double? = nil, noAparelho: Double = 0) -> Aviso? {
        guard fase(v) == .bloco, v.blocoFim.timeIntervalSince(agora) > 1 else { return nil }
        let feito = faturamento ?? v.faturamentoBloco
        var resultado = "\(reais(feito)) no bloco"
        if noAparelho > 0.004 { resultado += " (\(reais(noAparelho)) ainda no aparelho)" }
        if v.metaHora > 0 {
            resultado += feito + 0.004 >= v.metaHora ? " — meta de \(reais(v.metaHora)) batida." : " — faltaram \(reais(v.metaHora - feito)) pra meta."
        } else {
            resultado += "."
        }
        let seguinte = v.bloco >= v.totalBlocos ? "Abra a VANT pra fechar o dia." : "Abra a VANT pra seguir pro bloco \(v.bloco + 1)."
        return Aviso(quando: v.blocoFim, titulo: "Bloco \(v.bloco) concluído", corpo: "\(resultado) \(seguinte)")
    }

    /// R$ 1.234,50, written by hand: the same text on every phone and in the tests (no locale).
    static func reais(_ v: Double) -> String {
        let centavos = Int64((abs(v) * 100).rounded())
        var inteiro = String(centavos / 100)
        var grupos: [String] = []
        while inteiro.count > 3 { grupos.insert(String(inteiro.suffix(3)), at: 0); inteiro = String(inteiro.dropLast(3)) }
        grupos.insert(inteiro, at: 0)
        let resto = centavos % 100
        return (v < 0 && centavos > 0 ? "-" : "") + "R$ " + grupos.joined(separator: ".") + "," + (resto < 10 ? "0" : "") + String(resto)
    }
}


// MARK: - Serial updates and batched pulls (review of 28/11/2026)

/// Runs async operations strictly one after the other, in the order they were asked for. The Live
/// Activity is read-modified-written by the app's mirror and by every tap's answer: without this,
/// one could read the state, the other write a newer one, and the first write back over it.
actor QuickFila {
    static let atividade = QuickFila()
    /// the block-end notification (09/12): scheduled, moved and cancelled in the order asked
    static let aviso = QuickFila()
    /// the kept sales' sync (10/12): the app's start, its return, the network coming back, the app's
    /// screen and a tap can all ask at once; one sync runs at a time and the next one sees what it left
    static let sincronia = QuickFila()
    private var cauda: Task<Void, Never>? = nil
    func rodar(_ op: @escaping @Sendable () async -> Void) async {
        let anterior = cauda
        let t = Task { await anterior?.value; await op() }
        cauda = t
        await t.value
    }
}

/// Batches server pulls: at most one in flight; requests while it runs become ONE more pull after
/// it (so the last request is always followed by a pull that started after it), with a short gap
/// between pulls. A burst of DEFCON changes (a sale moves money, counts and the block at once) is
/// one or two requests, not one per change.
actor QuickAgrupador {
    private var rodando = false
    private var pendente = false
    private let intervalo: UInt64
    private let tarefa: @Sendable () async -> Void
    init(intervaloMs: UInt64, tarefa: @escaping @Sendable () async -> Void) {
        self.intervalo = intervaloMs * 1_000_000
        self.tarefa = tarefa
    }
    func pedir() async {
        if rodando { pendente = true; return }
        rodando = true
        repeat {
            pendente = false
            await tarefa()
            if intervalo > 0 { try? await Task.sleep(nanoseconds: intervalo) }
        } while pendente
        rodando = false
    }
}
