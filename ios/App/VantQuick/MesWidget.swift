import SwiftUI
import WidgetKit

/// Home screen: the MONTH goal (Rick, 02/12/2026): sold this month, the goal, what is left and the pace
/// per remaining working day to make it. Works with or without a DEFCON.
/// The month comes from the app (QuickArmazem.mes); today's live figure is the same one the "Hoje"
/// widget shows (server panel for Quick-interactive accounts), so a lock-screen sale counts at once.
struct MesEntrada: TimelineEntry {
    let date: Date
    let conta: String?
    let mes: QuickArmazem.Mes?
    let hojeAoVivo: Double?
}

struct MesProvedor: TimelineProvider {
    func placeholder(in context: Context) -> MesEntrada {
        let hoje = Estilo.hojeNoBrasil()
        return MesEntrada(date: Date(), conta: "x", mes: .init(conta: "x", mes: String(hoje.prefix(7)), dia: hoje, ateOntem: 1215, doDia: 25, meta: 6000,
                                                             diasTrabalho: [2, 3, 4, 5, 6, 7], atualizadoEm: Date().timeIntervalSince1970 * 1000),
                          hojeAoVivo: 25)
    }
    func getSnapshot(in context: Context, completion: @escaping (MesEntrada) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : agora())
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MesEntrada>) -> Void) {
        // the app reloads it when its numbers change; this refreshes the pace after midnight and every 15 min.
        // Interactive: ask the server first (display only), like the Hoje widget: today's sales (or a reset
        // DEFCON) show here even when the Hoje widget is not on the screen (02/12)
        let proxima = min(Date().addingTimeInterval(15 * 60), MesProvedor.proximaMeiaNoite())
        guard QuickArmazem.interativo, let conta = QuickArmazem.conta else {
            return completion(Timeline(entries: [agora()], policy: .after(proxima)))
        }
        Task {
            if case .confirmada(let p) = await QuickServidor.enviar(acao: "painel", id: nil, origem: "widget"), let p, QuickArmazem.conta == conta {
                QuickArmazem.guardarPainelServidor(conta: conta, p)
            }
            completion(Timeline(entries: [agora()], policy: .after(proxima)))
        }
    }
    private func agora() -> MesEntrada {
        let conta = QuickArmazem.conta
        let m = QuickArmazem.mes.flatMap { $0.conta == conta ? $0 : nil }
        // today's live figure: the same choice as the "Hoje" widget (no DEFCON today = nothing added)
        let hoje = painelDeHoje(conta: conta).flatMap { $0.conta == conta && $0.data == Estilo.hojeNoBrasil() ? $0.faturamento : nil }
        return MesEntrada(date: Date(), conta: conta, mes: m, hojeAoVivo: hoje)
    }
    static func proximaMeiaNoite() -> Date {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "America/Sao_Paulo")!
        return cal.nextDate(after: Date(), matching: DateComponents(hour: 0, minute: 1), matchingPolicy: .nextTime) ?? Date().addingTimeInterval(3600)
    }
}

struct MesVista: View {
    @Environment(\.widgetFamily) private var familia
    let e: MesEntrada

    private static let nomes = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"]
    private var nomeDoMes: String {
        let n = Int(Estilo.hojeNoBrasil(e.date).dropFirst(5).prefix(2)) ?? 1
        return Self.nomes[max(0, min(11, n - 1))]
    }

    var body: some View {
        Group {
            if !QuickArmazem.disponivel {
                Aviso(titulo: "VANT", texto: "Widget sem acesso aos dados da VANT. Reinstale o app.")
            } else if e.conta == nil {
                Aviso(titulo: "VANT", texto: "Abra a VANT com sua conta para ver seu mês aqui.")
            } else if let m = e.mes, m.meta <= 0 {
                Aviso(titulo: "Meta do mês", texto: "Defina sua meta do mês na VANT para acompanhar aqui.")
            } else if let m = e.mes, let c = MesConta.calcular(m, hojeAoVivo: e.hojeAoVivo, agora: e.date) {
                cheia(c)
            } else {
                Aviso(titulo: nomeDoMes, texto: "Abra a VANT para atualizar seu mês.")
            }
        }
        .containerBackground(for: .widget) { Color.black }
    }

    private func cheia(_ c: MesConta) -> some View {
        let pequeno = familia == .systemSmall
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(nomeDoMes).font(.system(size: 10, weight: .black)).tracking(1.6).foregroundStyle(Estilo.ouro)
                Spacer()
                if !pequeno {
                    Text(c.diasRestantes == 1 ? "1 dia restante" : "\(c.diasRestantes) dias restantes")
                        .font(.system(size: 10, weight: .semibold)).foregroundStyle(Estilo.apagado)
                }
            }
            Text(Estilo.reaisCurto(c.vendido)).font(.system(size: pequeno ? 26 : 32, weight: .black, design: .rounded))
                .foregroundStyle(Estilo.texto).minimumScaleFactor(0.6).lineLimit(1)
            // profit mission ("lucro no bolso"): the goal is the revenue it asks for, and says what for
            Text(c.lucroAlvo.map { !pequeno ? "meta do mês \(Estilo.reaisCurto(c.meta)) · lucro \(Estilo.reaisCurto($0))" : "meta \(Estilo.reaisCurto(c.meta))" }
                 ?? "meta do mês \(Estilo.reaisCurto(c.meta))")
                .font(.system(size: 12, weight: .bold)).foregroundStyle(Estilo.apagado)
                .lineLimit(1).minimumScaleFactor(0.8)
            BarraOuro(valor: c.progresso)
            if c.restante > 0 {
                HStack(alignment: .firstTextBaseline) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Faltam").font(.system(size: 10, weight: .bold)).foregroundStyle(Estilo.apagado)
                        Text(Estilo.reaisCurto(c.restante)).font(.system(size: 15, weight: .black)).foregroundStyle(Estilo.texto)
                            .lineLimit(1).minimumScaleFactor(0.7)
                    }
                    Spacer()
                    VStack(alignment: .trailing, spacing: 1) {
                        Text(pequeno ? "Por dia" : "Ritmo pra bater").font(.system(size: 10, weight: .bold)).foregroundStyle(Estilo.apagado)
                        Text("\(Estilo.reaisBotao(c.ritmo ?? 0))/dia").font(.system(size: 15, weight: .black)).foregroundStyle(Estilo.ouro)
                            .lineLimit(1).minimumScaleFactor(0.7)
                    }
                }
            } else {
                Text(c.acima > 0 ? "Meta batida · +\(Estilo.reaisCurto(c.acima)) acima" : "Meta batida")
                    .font(.system(size: 13, weight: .black)).foregroundStyle(Estilo.verde).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
    }
}

struct MesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "VantMes", provider: MesProvedor()) { MesVista(e: $0) }
            .configurationDisplayName("VANT — Meta do mês")
            .description("Quanto você vendeu no mês, quanto falta e quanto vender por dia para bater a meta.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
