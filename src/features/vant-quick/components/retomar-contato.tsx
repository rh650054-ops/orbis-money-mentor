import { useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { COR, Folha } from "@/shared/components/vant-ui";
import { quick } from "../api/ponte";
import { formatarZap, zapCompleto } from "../lib/confianca";

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "apagar", "0", "ok"] as const;

/** Pix da confiança (test build, 25/12/2026). iOS can open the VANT instead of counting a fast tap on
    the widget: when that happens in the middle of a number, the same keypad goes on here, with the
    digits already typed. */
export function RetomarContato() {
  const [numero, setNumero] = useState<string | null>(null);
  useEffect(() => {
    const conferir = () => {
      if (document.visibilityState !== "visible") return;
      void quick.retomarContato().then((n) => { if (n) setNumero(n); });
    };
    conferir();
    document.addEventListener("visibilitychange", conferir);
    return () => document.removeEventListener("visibilitychange", conferir);
  }, []);

  const tocar = async (t: (typeof TECLAS)[number]) => {
    if (numero === null) return;
    if (t === "apagar") return setNumero(numero.slice(0, -1));
    if (t !== "ok") return setNumero((numero + t).slice(0, 11));
    if (!zapCompleto(numero)) return;
    if (await quick.anotarContato(numero)) {
      toast({ title: `Anotado, final ${numero.slice(-4)}` });
      setNumero(null);
    } else {
      toast({ title: "Não anotei", description: "Confira o número e o DDD.", variant: "destructive" });
    }
  };

  return (
    <Folha aberta={numero !== null} onFechar={() => setNumero(null)} titulo="Pix da confiança" sub="Continue o número que você estava digitando no Quick.">
      <p aria-label="Número digitado" className="text-center text-[26px] font-black tabular-nums mb-3" style={{ color: COR.texto }}>{formatarZap(numero ?? "") || "\u00a0"}</p>
      <div className="grid grid-cols-3 gap-2">
        {TECLAS.map((t) => (
          <button key={t} type="button" onClick={() => void tocar(t)} disabled={t === "ok" && !zapCompleto(numero ?? "")}
            aria-label={t === "apagar" ? "Apagar" : t === "ok" ? "Anotar contato" : t}
            className="h-14 rounded-[14px] text-[22px] font-black grid place-items-center disabled:opacity-40"
            style={t === "ok" ? { background: COR.ouro, color: "#1A1200" } : { background: "#262626", color: COR.texto }}>
            {t === "apagar" ? <Delete className="w-6 h-6" /> : t === "ok" ? "OK" : t}
          </button>
        ))}
      </div>
    </Folha>
  );
}
