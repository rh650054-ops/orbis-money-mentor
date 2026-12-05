import DeviceActivity
import Foundation

/// VANT Focus monitor extension: when a temporary access ends (its interval ends, or the warning of a
/// shorter one fires), the shield goes back on, even with the app closed. Nothing else runs here.
@available(iOS 16.0, *)
final class FocoMonitor: DeviceActivityMonitor {
    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        // 01/12: the session's hard end (16 h): everything unblocked, even with the app closed
        if activity == FocoArmazem.limite { FocoArmazem.encerrarTudo("expirou"); return }
        guard activity == FocoArmazem.pausa else { return }
        FocoArmazem.reavaliar(agora: .distantFuture)
    }

    override func intervalWillEndWarning(for activity: DeviceActivityName) {
        super.intervalWillEndWarning(for: activity)
        guard activity == FocoArmazem.pausa else { return }
        FocoArmazem.reavaliar(agora: .distantFuture)
    }
}
