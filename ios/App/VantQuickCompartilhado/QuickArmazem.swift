import Foundation

/// VANT Quick's storage shared by the app and the widget extension (App Group container).
/// Display numbers and the taps waiting for the app only: NO token, NO session, NO password.
/// Wiped when the account signs out or changes (QuickArmazem.limpar, called by the app).
///
/// Why files and not UserDefaults(suiteName:) (fix 28/11/2026, build 29): the widget runs in another
/// process, and a suite read there goes through the preferences cache, which can hand the widget an
/// old copy (the widget showed "Entre na VANT" while the app had the account). A small JSON file per
/// key, written atomically in the shared container and read from disk on every timeline, has no cache
/// between the two processes. And when the container is missing (App Group not granted) the code
/// says so (`disponivel == false`) instead of silently using a private, unshared store.
enum QuickArmazem {
    static let grupo = "group.app.vant.vendas"

    /// The shared folder; nil when this process has no App Group (then nothing is shared).
    static var pasta: URL? {
        if let pastaDeTeste { return pastaDeTeste }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: grupo)?
            .appendingPathComponent("vant-quick", isDirectory: true)
    }
    /// Only the plain-Swift tests set it (ios/VantQuickTestes): the app never does.
    static var pastaDeTeste: URL? = nil
    static var disponivel: Bool { pasta != nil }

    private enum Chave {
        static let conta = "conta", painel = "painel", config = "config"
        static let pendentes = "pendentes", ultima = "ultima", leitura = "leitura"
        static let servidor = "servidor", interativo = "interativo", painelServidor = "painel-servidor", duvida = "duvida"
        static let mes = "mes", blocoDoApp = "bloco-do-app"
        /// Pix da confiança (test build, 25/12): the keypad, the contacts, the last confirmed sale
        static let teclado = "teclado", contatos = "contatos", ultimaVenda = "ultima-venda", escapes = "escapes"
        static let todas = [conta, painel, config, pendentes, ultima, leitura, servidor, interativo, painelServidor, duvida, mes, blocoDoApp, teclado, contatos, ultimaVenda, escapes]
        /// not in `todas`: the phone owner's taste, not account data (sign-out keeps it)
        static let preferencias = "preferencias"
    }

    /// One tap on the widget. It carries no amount: the app uses its own configuration.
    struct Acao: Codable, Equatable {
        let id: String
        let tipo: String          // "venda" | "abordagem"
        let criadoEm: Double      // ms since epoch
        let conta: String?        // the account stamped by the app when the tap happened
    }

    struct Painel: Codable {
        let conta: String, data: String
        let faturamento: Double, meta: Double, restante: Double, progresso: Double
        let vendas: Int, abordagens: Int
        let conversao: Double?
        let atualizadoEm: Double
    }

    struct Config: Codable { let valor: Double; let rotulo: String }

    /// "Meta do mês" widget (Rick, 02/12/2026), written by the app: the month as the app knows it on
    /// `dia`. The widget adds today's live figure (the "Hoje" panel), so a Quick-button sale counts at once.
    struct Mes: Codable {
        let conta: String, mes: String, dia: String
        let ateOntem: Double, doDia: Double, meta: Double
        let diasTrabalho: [Int]       // Calendar weekdays, 1 = Sunday ... 7 = Saturday
        /// 02/12: with an active profit mission, its work dates (YYYY-MM-DD) from the day written on,
        /// which replace the weekdays, and its profit target (the goal is then the mission's revenue)
        var datasTrabalho: [String]? = nil
        var lucroAlvo: Double? = nil
        let atualizadoEm: Double
    }

    /// What the quick sale widget says about the last tap.
    struct Ultima: Codable {
        let id: String, tipo: String
        let estado: String        // "registrando" | "pendente_sync" | "confirmada" | "recusada"
        let texto: String?
        let quando: Double
    }

    /// Written by the WIDGET each time it builds a timeline: what it saw. The app shows it in
    /// Minha Conta, so the shared channel can be checked on the phone itself.
    struct Leitura: Codable {
        let quando: Double
        let viuConta: String?
        let painelData: String?
    }

    private struct Texto: Codable { let v: String }

    private static func arquivo(_ chave: String) -> URL? { pasta?.appendingPathComponent(chave + ".json") }

    /// Serialises this process's writes (the app finishing a tap while another tap lands).
    /// No NSFileCoordinator: Apple's TN2408 warns it can deadlock in a shared container when one of
    /// the processes is suspended. An atomic write (temp file + rename) is enough: a reader sees the
    /// old file or the new one, never half of it. Duplicates stay impossible anyway: the app executes
    /// each tap id once (vant_quick_feitos + the sale id), whatever the queue says.
    private static let trava = NSLock()

    private static func ler<T: Decodable>(_ tipo: T.Type, _ chave: String) -> T? {
        guard let url = arquivo(chave), let dados = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(T.self, from: dados)
    }

    private static func escrever<T: Encodable>(_ valor: T?, _ url: URL) {
        if let valor, let dados = try? JSONEncoder().encode(valor) {
            // readable after the first unlock: the lock screen widget must read it with the phone locked
            try? dados.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } else {
            try? FileManager.default.removeItem(at: url)
        }
    }

    private static func gravar<T: Encodable>(_ valor: T?, _ chave: String) {
        guard let url = arquivo(chave), let pasta else { return }
        trava.lock(); defer { trava.unlock() }
        try? FileManager.default.createDirectory(at: pasta, withIntermediateDirectories: true)
        escrever(valor, url)
    }

    /// Read, change and write one file as a single step of this process.
    private static func alterar<T: Codable>(_ chave: String, _ padrao: T, _ f: (inout T) -> Void) {
        guard let url = arquivo(chave), let pasta else { return }
        trava.lock(); defer { trava.unlock() }
        try? FileManager.default.createDirectory(at: pasta, withIntermediateDirectories: true)
        var v = (try? Data(contentsOf: url)).flatMap { try? JSONDecoder().decode(T.self, from: $0) } ?? padrao
        f(&v)
        escrever(v, url)
    }

    private static func alterarPendentes(_ f: ([Acao]) -> [Acao]) {
        guard let url = arquivo(Chave.pendentes), let pasta else { return }
        trava.lock(); defer { trava.unlock() }
        try? FileManager.default.createDirectory(at: pasta, withIntermediateDirectories: true)
        let atuais = (try? Data(contentsOf: url)).flatMap { try? JSONDecoder().decode([Acao].self, from: $0) } ?? []
        escrever(f(atuais), url)
    }

    static var conta: String? {
        get { ler(Texto.self, Chave.conta)?.v }
        set { gravar(newValue.map(Texto.init(v:)), Chave.conta) }
    }
    static var painel: Painel? { get { ler(Painel.self, Chave.painel) } set { gravar(newValue, Chave.painel) } }
    static var config: Config? { get { ler(Config.self, Chave.config) } set { gravar(newValue, Chave.config) } }
    static var mes: Mes? { get { ler(Mes.self, Chave.mes) } set { gravar(newValue, Chave.mes) } }
    static var ultima: Ultima? { get { ler(Ultima.self, Chave.ultima) } set { gravar(newValue, Chave.ultima) } }
    static var leitura: Leitura? { get { ler(Leitura.self, Chave.leitura) } set { gravar(newValue, Chave.leitura) } }
    static var pendentes: [Acao] { ler([Acao].self, Chave.pendentes) ?? [] }

    /// Project URL (public) for the vant-quick call, written by the app.
    static var servidor: String? {
        get { ler(Texto.self, Chave.servidor)?.v }
        set { gravar(newValue.map(Texto.init(v:)), Chave.servidor) }
    }
    /// The server allows this account to register from the widget / Live Activity (both switches on).
    static var interativo: Bool {
        get { ler(Texto.self, Chave.interativo)?.v == "1" }
        set { gravar(Texto(v: newValue ? "1" : "0"), Chave.interativo) }
    }
    /// The newest panel the SERVER returned for the signed-in account (source of the totals).
    ///
    /// Review 28/11: the app, its intents and the widget extension write it from different
    /// processes. A read-compare-write of one file could let an older answer land last. So each
    /// answer is its own file, named by the server's time ("geradoEm", microseconds), created
    /// atomically; readers take the newest file of the account. No lock is needed (Apple's TN2408
    /// rules out NSFileCoordinator here, see `trava`), and no interleaving can make an older
    /// answer win. Old files are swept best-effort; the newest few always stay.
    struct PainelDoServidor: Codable { let conta: String; let quando: Double; let painel: QuickServidor.Painel }
    static var painelServidor: PainelDoServidor? {
        let conta = self.conta
        let candidatos = paineis().filter { conta == nil || $0.nome.conta == conta }
        for c in candidatos.sorted(by: { $0.nome > $1.nome }) {
            if let p = (try? Data(contentsOf: c.url)).flatMap({ try? JSONDecoder().decode(PainelDoServidor.self, from: $0) }),
               conta == nil || p.conta == conta { return p }
        }
        // before this review there was one file: still read until the first new answer arrives
        if let antigo = ler(PainelDoServidor.self, Chave.painelServidor), conta == nil || antigo.conta == conta { return antigo }
        return nil
    }

    /// Stores a server answer for the widgets; false when a newer one of the account is already there.
    @discardableResult
    static func guardarPainelServidor(conta: String, _ p: QuickServidor.Painel) -> Bool {
        guard self.conta == conta, let dir = pastaPaineis else { return false }   // the account changed meanwhile
        guard QuickOrdem.substituiCache(p, conta: conta, atual: painelServidor) else { return false }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let nome = NomePainel(carimbo: Int64(((p.geradoEm ?? 0) * 1000).rounded()), conta: conta, unico: UUID().uuidString)
        escrever(PainelDoServidor(conta: conta, quando: Date().timeIntervalSince1970 * 1000, painel: p), dir.appendingPathComponent(nome.arquivo))
        varrerPaineis(conta: conta, manter: 4)
        if let antigo = arquivo(Chave.painelServidor) { try? FileManager.default.removeItem(at: antigo) }
        return true
    }

    static func apagarPainelServidor() {
        if let dir = pastaPaineis { try? FileManager.default.removeItem(at: dir) }
        gravar(Optional<Texto>.none, Chave.painelServidor)
    }

    private static var pastaPaineis: URL? { pasta?.appendingPathComponent("paineis-servidor", isDirectory: true) }
    /// "<server time, µs>_<account>_<unique>.json": the account is in the name, so a reader and the
    /// sweep never mix accounts (a fresh account's answer is never swept by another's newer ones).
    struct NomePainel: Comparable {
        let carimbo: Int64, conta: String, unico: String
        var arquivo: String { String(format: "%020lld", carimbo) + "_" + conta + "_" + unico + ".json" }
        init(carimbo: Int64, conta: String, unico: String) { self.carimbo = carimbo; self.conta = conta; self.unico = unico }
        init?(arquivo: String) {
            guard arquivo.hasSuffix(".json") else { return nil }
            let partes = arquivo.dropLast(5).split(separator: "_", omittingEmptySubsequences: false)
            guard partes.count == 3, let c = Int64(partes[0]) else { return nil }
            carimbo = c; conta = String(partes[1]); unico = String(partes[2])
        }
        static func < (a: NomePainel, b: NomePainel) -> Bool { a.carimbo != b.carimbo ? a.carimbo < b.carimbo : a.unico < b.unico }
    }
    private static func paineis() -> [(nome: NomePainel, url: URL)] {
        guard let dir = pastaPaineis,
              let itens = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else { return [] }
        return itens.compactMap { u in NomePainel(arquivo: u.lastPathComponent).map { ($0, u) } }
    }
    /// Keeps the newest few answers of the account; another account's answers are removed (they
    /// are never shown to this one, and they should not stay on the phone).
    private static func varrerPaineis(conta: String, manter: Int) {
        let todos = paineis()
        for outro in todos where outro.nome.conta != conta { try? FileManager.default.removeItem(at: outro.url) }
        let daConta = todos.filter { $0.nome.conta == conta }.sorted { $0.nome > $1.nome }
        for velho in daConta.dropFirst(manter) { try? FileManager.default.removeItem(at: velho.url) }
    }
    /// "Sons" and "Vibração" of the app's Configurações (09/12), for what the native side plays by
    /// itself: the sale sound of a lock screen tap and the sound of the block-end notification.
    struct Preferencias: Codable, Equatable { var som = true; var vibracao = true }
    static var preferencias: Preferencias {
        get { ler(Preferencias.self, Chave.preferencias) ?? Preferencias() }
        set { gravar(newValue, Chave.preferencias) }
    }

    /// The running block's money as the APP last reported it (09/12), kept for the block-end
    /// notification. For an account with the buttons the Live Activity shows the server's figure,
    /// and a sale made in the app without a connection is not there yet: the app's figure has it.
    /// Account data: wiped on sign-out (in `Chave.todas`).
    struct BlocoDoApp: Codable, Equatable { let conta: String; let sessao: String?; let bloco: Int; let faturamento: Double }
    static var blocoDoApp: BlocoDoApp? { get { ler(BlocoDoApp.self, Chave.blocoDoApp) } set { gravar(newValue, Chave.blocoDoApp) } }

    /// The last tap whose answer never arrived: asked about later (QuickAcao.resolverDuvida).
    struct Duvida: Codable { let id: String; let tipo: String; let conta: String; let quando: Double }
    static var duvida: Duvida? { get { ler(Duvida.self, Chave.duvida) } set { gravar(newValue, Chave.duvida) } }

    // MARK: Pix da confiança (test build, 25/12/2026): on this iPhone only, wiped with the account

    /// The last sale the server confirmed for a Quick tap: the one a contact typed now belongs to.
    struct UltimaVenda: Codable, Equatable { let conta: String; let valor: Double; let quando: Double }
    static var ultimaVenda: UltimaVenda? { get { ler(UltimaVenda.self, Chave.ultimaVenda) } set { gravar(newValue, Chave.ultimaVenda) } }

    static var teclado: QuickTeclado { ler(QuickTeclado.self, Chave.teclado) ?? QuickTeclado() }
    static func mudarTeclado(_ f: (inout QuickTeclado) -> Void) { alterar(Chave.teclado, QuickTeclado(), f) }

    /// Newest first. Contacts older than 30 days are dropped, 200 at most.
    static var contatos: [QuickContato] { (ler([QuickContato].self, Chave.contatos) ?? []).filter { $0.conta == conta } }
    static func adicionarContato(_ c: QuickContato) {
        let limite = c.quando - 30 * 86_400_000
        alterar(Chave.contatos, [QuickContato]()) { l in l = Array(([c] + l.filter { $0.quando > limite && $0.conta == c.conta }).prefix(200)) }
    }
    static func apagarContatos() { gravar(Optional<Texto>.none, Chave.contatos); gravar(Optional<Texto>.none, Chave.escapes) }

    /// How many times the VANT came to the front in the middle of the typing (the test counts it).
    static var escapes: Int { ler([Int].self, Chave.escapes)?.first ?? 0 }
    static func contarEscape() { alterar(Chave.escapes, [0]) { $0 = [($0.first ?? 0) + 1] } }

    /// A new tap. Each tap has its own id (two real sales in a row are two taps). Taps older than
    /// a day are dropped and the queue is capped, so a forgotten widget never piles up actions.
    static func adicionar(_ a: Acao) {
        let limite = Date().timeIntervalSince1970 * 1000 - 86_400_000
        alterarPendentes { fila in Array((fila.filter { $0.criadoEm > limite && $0.id != a.id } + [a]).suffix(50)) }
    }

    static func remover(_ id: String) { alterarPendentes { $0.filter { $0.id != id } } }

    // MARK: sales kept on the phone without a connection (homologation build 46, 05/12/2026)
    //
    // A quick sale tapped with no answer from the server (no signal, airplane mode) is written HERE
    // before the widget says anything: the price, product, quantity, method, session and block of the
    // moment of the tap, its own id and its original time. It is sent again (same id: the server applies
    // an id once, never twice) when the app comes to the front, and before the next tap. It is never
    // dropped: a refusal moves it to "revisao" (kept, shown); only a confirmed sync removes it.
    // Its own file, outside `Chave.todas`: signing out does not erase it (each sale carries its
    // account and is sent only with that account's credential).
    struct VendaGuardada: Codable, Equatable {
        let id: String
        let conta: String
        let quando: Double            // ms since epoch, the moment of the tap
        let origem: String
        let opcao: String?
        let valor: Double             // the price at the moment of the tap (Rick, 05/12)
        let metodo: String?
        let produto: String?
        let qtd: Double?
        let sessao: String?
        let bloco: Int?
        var estado: String            // "guardada" | "revisao"
        var motivo: String? = nil
        var tentativas: Int = 0
    }
    private static let chaveFila = "fila-offline"
    static var vendasGuardadas: [VendaGuardada] { ler([VendaGuardada].self, chaveFila) ?? [] }

    private static func alterarFila(_ f: ([VendaGuardada]) -> [VendaGuardada]) {
        guard let url = arquivo(chaveFila), let pasta else { return }
        trava.lock(); defer { trava.unlock() }
        try? FileManager.default.createDirectory(at: pasta, withIntermediateDirectories: true)
        let atuais = (try? Data(contentsOf: url)).flatMap { try? JSONDecoder().decode([VendaGuardada].self, from: $0) } ?? []
        let novas = f(atuais)
        if novas.isEmpty { try? FileManager.default.removeItem(at: url) } else { escrever(novas, url) }
    }
    /// Keeps a sale (a second write of the same id replaces it: never two copies of one tap).
    static func guardarVenda(_ v: VendaGuardada) { alterarFila { fila in fila.filter { $0.id != v.id } + [v] } }
    static func vendaSincronizada(_ id: String) { alterarFila { $0.filter { $0.id != id } } }
    static func vendaParaRevisao(_ id: String, motivo: String) {
        alterarFila { fila in fila.map { v in
            guard v.id == id else { return v }
            var n = v; n.estado = "revisao"; n.motivo = motivo; n.tentativas += 1; return n
        } }
    }
    static func vendaTentada(_ id: String) {
        alterarFila { fila in fila.map { v in v.id == id ? { var n = v; n.tentativas += 1; return n }() : v } }
    }

    // 10/12/2026 (homologation of build 48, P0): the tap is written HERE before the phone tries the
    // network. Before, a tap first sent the kept sales and asked about the last lost answer, then tried
    // the sale up to 3 times (8 s each) and only then kept it: with a weak signal (radio on, no data)
    // that is more time than iOS gives a lock screen button, the button's work was stopped before the
    // write and the sale was lost without a trace. Now:
    //  - "enviando": on disk, the live send is running. Never sent by the queue (the live send could
    //    still land) until it is a minute old: then the button's work was surely stopped and the sale
    //    goes to the queue ("guardada") — same id, so the server applies it once whatever happened;
    //  - the server answered (confirmed or refused): it leaves the queue (written, or nothing written);
    //  - no answer: it becomes "guardada", as before.
    static let esperaDoToqueMs: Double = 60_000
    static func guardarEnviando(_ v: VendaGuardada) { var n = v; n.estado = "enviando"; guardarVenda(n) }
    /// The live send got an answer from the server: this tap is not the queue's any more.
    static func toqueRespondido(_ id: String) { alterarFila { $0.filter { !($0.id == id && $0.estado == "enviando") } } }
    /// No answer: the tap waits in the queue, in its original order.
    static func toqueSemResposta(_ id: String) {
        alterarFila { fila in fila.map { v in v.id == id && v.estado == "enviando" ? { var n = v; n.estado = "guardada"; return n }() : v } }
    }
    /// The sales of the account to send now, oldest first. A tap left "enviando" for over a minute
    /// (its button's work was stopped by iOS) joins them; a newer one is still being sent live.
    static func filaParaEnviar(conta: String, agora: Double) -> [VendaGuardada] {
        alterarFila { fila in fila.map { v in
            v.estado == "enviando" && agora - v.quando >= esperaDoToqueMs ? { var n = v; n.estado = "guardada"; return n }() : v
        } }
        return vendasGuardadas.filter { $0.conta == conta && $0.estado == "guardada" }.sorted { $0.quando < $1.quando }
    }

    /// Sign-out or account switch: everything of VANT Quick goes (also the old UserDefaults keys of build 29).
    static func limpar() {
        for c in Chave.todas { gravar(Optional<Texto>.none, c) }
        apagarPainelServidor()
        QuickKeychain.apagar()
        let antigo = UserDefaults(suiteName: grupo)
        for c in ["quick.conta", "quick.painel", "quick.config", "quick.pendentes", "quick.ultima"] { antigo?.removeObject(forKey: c) }
    }
}

/// The month figures the "Meta do mês" widget shows (02/12/2026). Pure, here in the shared file so the
/// plain-Swift tests on CI (ios/VantQuickTestes) run the same code the widget does.
struct MesConta {
    let vendido: Double, meta: Double, restante: Double, progresso: Double
    let diasRestantes: Int, ritmo: Double?, acima: Double
    let lucroAlvo: Double?
    let atualizado: Bool

    static func calcular(_ m: QuickArmazem.Mes, hojeAoVivo: Double?, agora: Date) -> MesConta? {
        let hoje = diaNoBrasil(agora)
        guard m.mes == String(hoje.prefix(7)) else { return nil }
        // the day the app wrote is today: its recorded figure and the live one are the same day (take
        // the larger). An older day is past now: it counts whole, and today is the live figure alone.
        let vendido = m.dia == hoje ? m.ateOntem + max(m.doDia, hojeAoVivo ?? 0) : m.ateOntem + m.doDia + (hojeAoVivo ?? 0)
        let restante = max(0, m.meta - vendido)
        // the mission's own work days when there is one (same as the app's month card), else the weekdays
        let dias = m.datasTrabalho.map { ds in ds.filter { $0 >= hoje }.count } ?? diasDeTrabalho(desde: agora, semana: Set(m.diasTrabalho))
        // per day rounded to R$ 10, like the month card ("precisa por dia"); never R$ 0 while something is left
        let ritmo = restante > 0 ? max(10, (restante / Double(max(1, dias)) / 10).rounded() * 10) : nil
        return MesConta(vendido: vendido, meta: m.meta, restante: restante,
                        progresso: m.meta > 0 ? min(1, vendido / m.meta) : 0, diasRestantes: dias,
                        ritmo: ritmo, acima: max(0, vendido - m.meta), lucroAlvo: m.lucroAlvo, atualizado: m.dia == hoje)
    }

    static func diaNoBrasil(_ agora: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "America/Sao_Paulo"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: agora)
    }

    /// Working days left in this month, today included (Brazil time).
    static func diasDeTrabalho(desde agora: Date, semana: Set<Int>) -> Int {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "America/Sao_Paulo")!
        guard let fim = cal.range(of: .day, in: .month, for: agora)?.count else { return 0 }
        let hoje = cal.component(.day, from: agora)
        let inicio = cal.startOfDay(for: agora)
        return (0...(fim - hoje)).reduce(0) { n, k in
            guard let d = cal.date(byAdding: .day, value: k, to: inicio) else { return n }
            return semana.contains(cal.component(.weekday, from: d)) ? n + 1 : n
        }
    }
}
