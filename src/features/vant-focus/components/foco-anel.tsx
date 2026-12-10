/* VANT Focus 2.0: the gold ring of the reflection step. It fills as the progressive wait runs out. */
import { OURO } from "./foco-tela";

export function FocoAnel({ pct, centro }: { pct: number; centro: string }) {
  const r = 92, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <div className="relative w-[230px] h-[230px] mx-auto">
      <div className="absolute inset-6 rounded-full motion-safe:animate-pulse" style={{ boxShadow: "0 0 70px 6px rgba(245,184,0,.18)" }} />
      <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90" aria-hidden>
        <defs>
          <linearGradient id="foco-ouro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFD54A" /><stop offset="100%" stopColor={OURO} />
          </linearGradient>
        </defs>
        <circle cx="110" cy="110" r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="8" />
        <circle cx="110" cy="110" r={r} fill="none" stroke="url(#foco-ouro)" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p)} style={{ transition: "stroke-dashoffset .5s linear" }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[32px] font-black tabular-nums" aria-live="polite">{centro}</span>
    </div>
  );
}
