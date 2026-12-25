/* One bubble pointing at the real "Venda" button. Gone while the sale sheet is open. */
import { useEffect, useState } from "react";

export function DicaPrimeiraVenda() {
  const [base, setBase] = useState<number | null>(null);
  useEffect(() => {
    const medir = () => {
      const alvo = document.querySelector<HTMLElement>('[data-tour="defcon-venda"]');
      const folha = document.querySelector('[role="dialog"]');
      setBase(alvo && !folha ? window.innerHeight - alvo.getBoundingClientRect().top + 14 : null);
    };
    medir();
    const id = window.setInterval(medir, 250);
    return () => window.clearInterval(id);
  }, []);
  if (base == null) return null;
  return (
    <div className="fixed left-5 right-5 z-[70] rounded-[18px] p-3.5 text-center pointer-events-none"
      style={{ bottom: base, background: "linear-gradient(160deg,#1C1608,#111 60%)", border: "1px solid rgba(245,184,0,.55)", boxShadow: "0 16px 40px -12px rgba(0,0,0,.9)" }}>
      <p className="text-[16px] font-extrabold" style={{ color: "#F4F1EA" }}>Vendeu? Toca em Venda.</p>
      <p className="text-[13px] mt-0.5" style={{ color: "#B9B3A6" }}>Põe o valor e como a pessoa pagou.</p>
    </div>
  );
}
