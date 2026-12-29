import ActivityKit
import SwiftUI
import WidgetKit

/// The DEFCON Live Activity: the current block's countdown, its revenue against the goal per hour,
/// its sales, on the lock screen and in the Dynamic Island. Started, updated and ended by the app
/// with the real DEFCON session; the countdown runs by itself (no update needed every second).
/// 09/12: what it says (active, block concluded, break, next block, pause, over) comes from
/// QuickEstado.momento. `ctx.isStale` is iOS telling that the countdown reached its end: the state's
/// stale date is that instant, and iOS redraws these views there without the app running.
struct DefconAtividade: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: QuickAtributos.self) { ctx in
            TelaBloqueada(s: ctx.state, venceu: ctx.isStale)
                // no widgetURL here: on the lock screen it belongs to the WHOLE card, so every tap outside
                // the buttons opened the Pix da confiança keypad (Rick, 26/12). Without it, a tap on the
                // card opens the VANT as it was, and the keypad has its own button (AbrirConfiancaIntent).
                .activityBackgroundTint(Color.black)
                .activitySystemActionForegroundColor(Estilo.ouro)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("BLOCO \(ctx.state.bloco)").font(.system(size: 10, weight: .black)).foregroundStyle(Estilo.ouro)
                        Text(Estilo.reaisCurto(ctx.state.faturamentoBloco)).font(.system(size: 22, weight: .black, design: .rounded)).foregroundStyle(Estilo.texto)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Cronometro(s: ctx.state, venceu: ctx.isStale, tamanho: 22).frame(maxWidth: 90, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 6) {
                        BarraOuro(valor: progresso(ctx.state), altura: 6)
                        HStack {
                            LinhaDaIlha(s: ctx.state, venceu: ctx.isStale)
                            Spacer()
                            Text("\(ctx.state.vendasBloco) \(ctx.state.vendasBloco == 1 ? "venda" : "vendas")")
                        }
                        .font(.system(size: 12, weight: .bold)).foregroundStyle(Estilo.apagado)
                    }
                }
            } compactLeading: {
                Text(Estilo.reaisCurto(ctx.state.faturamentoBloco)).font(.system(size: 13, weight: .black)).foregroundStyle(Estilo.ouro)
            } compactTrailing: {
                Cronometro(s: ctx.state, venceu: ctx.isStale, tamanho: 13).frame(maxWidth: 48)
            } minimal: {
                Cronometro(s: ctx.state, venceu: ctx.isStale, tamanho: 11)
            }
            .keylineTint(Estilo.ouro)
        }
    }
}

private func progresso(_ s: QuickAtributos.ContentState) -> Double {
    s.metaHora > 0 ? min(1, s.faturamentoBloco / s.metaHora) : 0
}

private func momento(_ s: QuickAtributos.ContentState, _ venceu: Bool) -> QuickMomento {
    QuickEstado.momento(s.vista, agora: Date(), venceu: venceu)
}

/// What is counting down (the block's hour, the break before the next block, a timed pause); when
/// nothing is, a fixed text: "0:00" once the block is concluded, "Pausa", "Fim".
struct Cronometro: View {
    let s: QuickAtributos.ContentState
    var venceu = false
    let tamanho: CGFloat
    var body: some View {
        let m = momento(s, venceu)
        if let fim = m.relogio {
            Text(timerInterval: min(s.blocoInicio, fim)...fim, countsDown: true)
                .font(.system(size: tamanho, weight: .black, design: .rounded)).monospacedDigit()
                .foregroundStyle(Estilo.texto).multilineTextAlignment(.trailing)
        } else {
            Text(m.semRelogio).font(.system(size: tamanho, weight: .black, design: .rounded)).foregroundStyle(Estilo.apagado)
        }
    }
}

/// Dynamic Island, expanded: the goal per hour while the block runs; otherwise what is going on.
private struct LinhaDaIlha: View {
    let s: QuickAtributos.ContentState
    let venceu: Bool
    var body: some View {
        let m = momento(s, venceu)
        if m.tela == .ativo {
            Text("meta/hora \(Estilo.reaisCurto(s.metaHora))")
        } else {
            Text(m.titulo).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(m.tela == .concluido ? Estilo.verde : Estilo.apagado)
        }
    }
}

/// Lock screen, V2 (Rick's mockup, 28/11/2026): "VANT QUICK | DEFCON ATIVO", the day's revenue and
/// the block countdown, goal progress, what is left, sales · approaches · conversion, and up to three
/// buttons: the server's quick sale options (at most 2) and the approach. One option: sale and
/// approach share the row. iOS caps this view at about 160 pt high, so "Faltam" and the counts share
/// one line. The last operation shows in the header for a moment, never as a fixed line.
struct TelaBloqueada: View {
    let s: QuickAtributos.ContentState
    var venceu = false
    private var m: QuickMomento { momento(s, venceu) }
    private var corDoTitulo: Color {
        switch m.tela {
        case .ativo: return Estilo.ouro
        case .concluido: return Estilo.verde
        default: return Estilo.apagado
        }
    }
    private var progressoDia: Double { s.metaDia > 0 ? min(1, s.faturamentoDia / s.metaDia) : 0 }
    private var conversao: String { s.abordagensDia > 0 ? Estilo.porcento(Double(s.vendasDia) / Double(s.abordagensDia)) : "—" }
    private static let tinta = Color(red: 26 / 255, green: 18 / 255, blue: 0)
    /// the server's options; a build-31 state (no list yet) falls back to its single value
    private var botoes: [QuickAtributos.Botao] {
        if let b = s.botoes { return Array(b.prefix(2)) }
        return s.rapidaValor.map { [.init(id: "", valor: $0, rotulo: "Venda rápida")] } ?? []
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text("VANT QUICK").font(.system(size: 12, weight: .black)).foregroundStyle(Estilo.ouro)
                Spacer()
                if let aviso = s.aviso {
                    Label(aviso, systemImage: s.avisoOk ? "checkmark.circle" : "exclamationmark.circle")
                        .font(.system(size: 10.5, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                        .foregroundStyle(s.avisoOk ? Estilo.verde : Estilo.coral)
                } else {
                    Text(m.titulo).font(.system(size: 10.5, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                        .foregroundStyle(corDoTitulo)
                }
            }
            HStack(alignment: .lastTextBaseline) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Faturamento").font(.system(size: 10, weight: .semibold)).foregroundStyle(Estilo.apagado)
                    Text(Estilo.reais(s.faturamentoDia)).font(.system(size: 22, weight: .heavy, design: .rounded)).foregroundStyle(Estilo.texto)
                        .minimumScaleFactor(0.6).lineLimit(1)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    Text(m.rotulo).font(.system(size: 10, weight: .semibold)).foregroundStyle(Estilo.apagado)
                    Cronometro(s: s, venceu: venceu, tamanho: 21)
                }
            }
            BarraOuro(valor: progressoDia, altura: 5)
            HStack(spacing: 6) {
                Group {
                    if s.metaDia > s.faturamentoDia {
                        Text("Faltam \(Estilo.reais(s.metaDia - s.faturamentoDia)) para a meta")
                    } else {
                        Text("Meta do dia batida ✓").foregroundColor(Estilo.verde)
                    }
                }
                .foregroundStyle(Estilo.texto)
                Spacer(minLength: 4)
                (Text("\(s.vendasDia) \(s.vendasDia == 1 ? "venda" : "vendas") · \(s.abordagensDia) abord. · ").foregroundColor(Estilo.apagado)
                 + Text("\(conversao) conv.").foregroundColor(Estilo.ouro))
            }
            .font(.system(size: 10.5, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
            if let dica = m.dica {
                // block concluded, break over or DEFCON over: nothing can be registered from here
                // (the server refuses it), so the row says what to do. A tap anywhere opens the VANT.
                HStack(spacing: 6) {
                    Image(systemName: m.tela == .encerrado ? "checkmark.circle" : "arrow.up.forward.app").font(.system(size: 13, weight: .bold))
                    Text(dica).font(.system(size: 12.5, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                }
                .foregroundStyle(Estilo.texto)
                .frame(maxWidth: .infinity, minHeight: 36, maxHeight: 36)
                .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
            } else if s.interativo {
                HStack(spacing: 6) {
                    ForEach(botoes, id: \.self) { b in
                        Button(intent: RegistrarVendaIntent(origem: "atividade", opcao: b.id, valor: b.valor)) {
                            VStack(spacing: 0) {
                                Text("+ \(Estilo.reaisBotao(b.valor))").font(.system(size: 16, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
                                Text(b.rotulo).font(.system(size: 9, weight: .semibold)).opacity(0.75).lineLimit(1)
                            }
                            .foregroundStyle(Self.tinta)
                            .frame(maxWidth: .infinity, minHeight: 42, maxHeight: 42)
                            .background(Estilo.ouro, in: RoundedRectangle(cornerRadius: 12))
                            .opacity(m.vende ? 1 : 0.45)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Registrar venda de \(Estilo.reais(b.valor))")
                    }
                    Button(intent: RegistrarAbordagemIntent(origem: "atividade")) {
                        VStack(spacing: 1) {
                            Image(systemName: "person.badge.plus").font(.system(size: 12, weight: .bold))
                            Text("Abordagem").font(.system(size: 11, weight: .bold))
                        }
                        .foregroundStyle(Estilo.texto)
                        .frame(maxWidth: .infinity, minHeight: 42, maxHeight: 42)
                        .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Registrar abordagem")
                    Button(intent: AbrirConfiancaIntent()) {
                        VStack(spacing: 0) {
                            Text("Pix da").font(.system(size: 11, weight: .heavy))
                            Text("confiança").font(.system(size: 11, weight: .heavy))
                        }
                        .lineLimit(1).minimumScaleFactor(0.7)
                        .foregroundStyle(Estilo.ouro)
                        .frame(maxWidth: .infinity, minHeight: 42, maxHeight: 42)
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Estilo.ouro, lineWidth: 2))
                        .contentShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Pix da confiança. Anotar o zap do cliente")
                }
            } else {
                // 29/12: never an empty row (Rick saw the card with no buttons and no reason). Until the
                // phone is connected to the account, a tap anywhere on the card opens the VANT.
                HStack(spacing: 6) {
                    Image(systemName: "arrow.up.forward.app").font(.system(size: 13, weight: .bold))
                    Text("Toque pra registrar na VANT").font(.system(size: 12.5, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                }
                .foregroundStyle(Estilo.texto)
                .frame(maxWidth: .infinity, minHeight: 36, maxHeight: 36)
                .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
            }
        }
        .padding(.horizontal, 13).padding(.vertical, 11)
    }
}
