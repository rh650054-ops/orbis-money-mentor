/* The connected banks are over the plan's limit. The add-on is not sold on the iPhone: only the fact. */
export function BancoAdicionalApple({ usados, onFechar }: { usados: number; onFechar: () => void }) {
  return (
    <div className="rounded-[20px] p-4 text-center text-[#F4F1EA]" style={{ background: "linear-gradient(170deg,#1a1305,#0e0e10 70%)", border: "1px solid rgba(245,184,0,.42)" }}>
      <p className="text-[10px] font-black tracking-[.16em]" style={{ color: "#F5B800" }}>LIMITE DE BANCOS</p>
      <p className="text-[12.5px] mt-1.5 leading-relaxed" style={{ color: "#b9b3a6" }}>
        Você já usou os bancos do seu plano ({usados} ligado{usados === 1 ? "" : "s"}). Pra ligar outro, desligue um dos que estão na lista.
      </p>
      <button type="button" onClick={onFechar} className="mt-2 w-full h-10 text-[12.5px] font-extrabold" style={{ color: "#8f897c" }}>Fechar</button>
    </div>
  );
}
