import Foundation
import DeviceActivity
import FamilyControls
import ManagedSettings

/// VANT Focus (base, 29/11/2026): the state the app and its Screen Time extensions share through the
/// App Group, and the only place that puts the shield on or takes it off.
///
/// One rule decides the shield, wherever it runs (app, monitor extension, action extension):
///   shield ON  <=> a focus session is active AND no temporary access is running.
/// The app turns the session on and off (DEFCON); a temporary access ends by itself, because the
/// monitor extension re-evaluates the rule when its interval ends, even with the app closed.
/// Behaviour on top of this (progressive unlock 5 s / 1 min / 5 min, 5-30 min access, emergency exit)
/// is decided by the app and only uses these primitives.
@available(iOS 16.0, *)
public enum FocoArmazem {
    public static let grupo = "group.app.vant.vendas"
    public static let loja = ManagedSettingsStore(named: ManagedSettingsStore.Name("vant.focus"))
    public static let pausa = DeviceActivityName("vant.focus.pausa")
    /// 01/12: the session's hard end, scheduled when it starts. The system calls the monitor extension
    /// when it ends even with the app closed or after a restart, so no shield outlives duracaoMaxima.
    public static let limite = DeviceActivityName("vant.focus.limite")

    private static var padroes: UserDefaults? { UserDefaults(suiteName: grupo) }
    private enum Chave {
        static let selecao = "focus.selecao"
        static let ativo = "focus.ativo"
        static let ativoDesde = "focus.ativoDesde"
        static let liberadoAte = "focus.liberadoAte"
        static let pedidoAcesso = "focus.pedidoAcesso"
        static let pedidoApp = "focus.pedidoApp"
        static let liberadoApp = "focus.liberadoApp"
        static let eventos = "focus.eventos"
        static let jaAprovado = "focus.jaAprovado"
        static let avisos = "focus.avisos"   // read by the shield (VantFocusEscudo) by this literal key
        static let nomes = "focus.nomes"     // written by the shield: token (base64 JSON) -> app name
    }

    /// 01/12: the Screen Time permission was approved at least once on this phone. iOS says "denied"
    /// both for a refusal and for a permission taken away later; this tells the two apart.
    public static var jaAprovado: Bool {
        get { padroes?.bool(forKey: Chave.jaAprovado) ?? false }
        set { padroes?.set(newValue, forKey: Chave.jaAprovado) }
    }

    // MARK: what the seller chose to block (opaque Apple tokens: the app never sees app names)

    public static func salvarSelecao(_ s: FamilyActivitySelection) {
        guard let dados = try? JSONEncoder().encode(s) else { return }
        padroes?.set(dados, forKey: Chave.selecao)
    }

    public static func selecao() -> FamilyActivitySelection {
        guard let dados = padroes?.data(forKey: Chave.selecao),
              let s = try? JSONDecoder().decode(FamilyActivitySelection.self, from: dados) else { return FamilyActivitySelection() }
        return s
    }

    // MARK: session and temporary access

    public static var ativo: Bool {
        get { padroes?.bool(forKey: Chave.ativo) ?? false }
        set {
            padroes?.set(newValue, forKey: Chave.ativo)
            if newValue { padroes?.set(Date(), forKey: Chave.ativoDesde) } else { padroes?.removeObject(forKey: Chave.ativoDesde) }
        }
    }

    /// A session never blocks for more than this, even if the app never told it the DEFCON ended
    /// (phone off, app deleted from memory): the seller is never locked out of his phone.
    public static let duracaoMaxima: TimeInterval = 16 * 60 * 60

    public static var liberadoAte: Date? {
        get { padroes?.object(forKey: Chave.liberadoAte) as? Date }
        set { if let d = newValue { padroes?.set(d, forKey: Chave.liberadoAte) } else { padroes?.removeObject(forKey: Chave.liberadoAte) } }
    }

    /// Set by the shield's "ask for access" button; the app reads and clears it when it opens.
    public static var pedidoAcesso: Date? {
        get { padroes?.object(forKey: Chave.pedidoAcesso) as? Date }
        set { if let d = newValue { padroes?.set(d, forKey: Chave.pedidoAcesso) } else { padroes?.removeObject(forKey: Chave.pedidoAcesso) } }
    }

    /// Build 41: whether VANT notifications can show. The shield's "ask for access" depends on one, so with
    /// them off the shield says to ask inside the app instead. Unknown (never checked) counts as on.
    public static var avisosLigados: Bool {
        get { padroes?.object(forKey: Chave.avisos) as? Bool ?? true }
        set { padroes?.set(newValue, forKey: Chave.avisos) }
    }

    /// The app name the shield showed for this token, for the notification title. The action extension only
    /// gets the token, never the name; nil when the shield could not record it (then a generic title).
    public static func nome(de t: ApplicationToken?) -> String? {
        guard let t, let d = try? JSONEncoder().encode(t) else { return nil }
        return (padroes?.dictionary(forKey: Chave.nomes) as? [String: String])?[d.base64EncodedString()]
    }

    /// The app whose shield got "ask for access" (Rick, 19:20: one app per request when possible).
    public static var pedidoApp: ApplicationToken? {
        get { token(Chave.pedidoApp) }
        set { guardar(newValue, Chave.pedidoApp) }
    }

    /// During a temporary access for ONE app: that app; nil = the access frees every chosen app.
    public static var liberadoApp: ApplicationToken? {
        get { token(Chave.liberadoApp) }
        set { guardar(newValue, Chave.liberadoApp) }
    }

    private static func token(_ k: String) -> ApplicationToken? {
        guard let d = padroes?.data(forKey: k) else { return nil }
        return try? JSONDecoder().decode(ApplicationToken.self, from: d)
    }

    private static func guardar(_ t: ApplicationToken?, _ k: String) {
        if let t, let d = try? JSONEncoder().encode(t) { padroes?.set(d, forKey: k) } else { padroes?.removeObject(forKey: k) }
    }

    /// The rule above. Idempotent: any part of the app or any extension may call it at any time.
    public static func reavaliar(agora: Date = Date()) {
        if ativo, let desde = padroes?.object(forKey: Chave.ativoDesde) as? Date, agora != .distantFuture,
           agora.timeIntervalSince(desde) > duracaoMaxima {
            ativo = false; liberadoAte = nil; registrar("expirou")
        }
        if let ate = liberadoAte, ate <= agora { liberadoAte = nil; liberadoApp = nil; registrar("rebloqueio") }
        if !ativo { loja.clearAllSettings(); return }
        if liberadoAte == nil { aplicarEscudo(exceto: nil) }
        else if let um = liberadoApp { aplicarEscudo(exceto: um) }   // only that app is free
        else { loja.clearAllSettings() }
    }

    static func aplicarEscudo(exceto um: ApplicationToken?) {
        let s = selecao()
        var apps = s.applicationTokens
        if let um { apps.remove(um) }
        loja.shield.applications = apps.isEmpty ? nil : apps
        // an app blocked through its category is freed as an exception of that category
        loja.shield.applicationCategories = s.categoryTokens.isEmpty ? nil : .specific(s.categoryTokens, except: Set(um.map { [$0] } ?? []))
        loja.shield.webDomains = s.webDomainTokens.isEmpty ? nil : s.webDomainTokens
        loja.shield.webDomainCategories = s.categoryTokens.isEmpty ? nil : .specific(s.categoryTokens)
    }

    /// Short local log of what happened (for the app to send to the server later); last 50 only.
    public static func registrar(_ evento: String, agora: Date = Date()) {
        var lista = padroes?.array(forKey: Chave.eventos) as? [[String: Any]] ?? []
        lista.append(["e": evento, "t": agora.timeIntervalSince1970 * 1000])
        padroes?.set(Array(lista.suffix(50)), forKey: Chave.eventos)
    }

    public static func eventos(limpar: Bool) -> [[String: Any]] {
        let lista = padroes?.array(forKey: Chave.eventos) as? [[String: Any]] ?? []
        if limpar { padroes?.removeObject(forKey: Chave.eventos) }
        return lista
    }

    // MARK: temporary access that ends by itself

    /// DeviceActivity intervals are at least 15 minutes. A shorter access uses a 15-minute interval
    /// whose "will end" warning fires at the access end; the monitor re-evaluates on either callback.
    public static func agendarFimDoAcesso(minutos: Int, agora: Date = Date()) throws {
        let centro = DeviceActivityCenter()
        centro.stopMonitoring([pausa])
        let duracao = max(15, minutos)
        let cal = Calendar.current
        let campos: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        let inicio = cal.dateComponents(campos, from: agora)
        let fim = cal.dateComponents(campos, from: agora.addingTimeInterval(TimeInterval(duracao * 60)))
        let aviso: DateComponents? = minutos < 15 ? DateComponents(minute: 15 - minutos) : nil
        try centro.startMonitoring(pausa, during: DeviceActivitySchedule(intervalStart: inicio, intervalEnd: fim, repeats: false, warningTime: aviso))
    }

    public static func pararAgendamento() { DeviceActivityCenter().stopMonitoring([pausa]) }

    /// Schedules the hard end of a session (duracaoMaxima from now). If iOS refuses it, the session still
    /// runs: the 16 h check in reavaliar() and the DEFCON end keep working, and the refusal is logged.
    public static func agendarLimite(agora: Date = Date()) {
        let centro = DeviceActivityCenter()
        centro.stopMonitoring([limite])
        let cal = Calendar.current
        let campos: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        do {
            try centro.startMonitoring(limite, during: DeviceActivitySchedule(
                intervalStart: cal.dateComponents(campos, from: agora),
                intervalEnd: cal.dateComponents(campos, from: agora.addingTimeInterval(duracaoMaxima)),
                repeats: false))
        } catch { registrar("limite_recusado") }
    }

    public static func pararLimite() { DeviceActivityCenter().stopMonitoring([limite]) }

    /// Ends the session with everything unblocked (DEFCON end, emergency exit, hard end, permission
    /// revoked). Safe from the app and from any extension.
    public static func encerrarTudo(_ evento: String) {
        ativo = false; liberadoAte = nil; liberadoApp = nil; pedidoAcesso = nil; pedidoApp = nil
        DeviceActivityCenter().stopMonitoring([pausa, limite])
        loja.clearAllSettings()
        registrar(evento)
    }
}
