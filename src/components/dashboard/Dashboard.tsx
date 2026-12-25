/* ============================================================
   DASHBOARD v9.1 — "padrão Opal" (pedido do Rick, 01/09).

   O que mudou em relação ao v9:
   - TOPO ENXUTO: data em 10px, "Boa tarde, Rick" em 15px. Quem manda na
     tela é o número da meta, não o cabeçalho. À direita: a CHAMA (dias
     trabalhados) + o avatar — igual o Opal põe.
   - A CHAMA saiu do meio da tela. Acende quando ele fecha o DEFCON 4 e a
     Home abre: cor entra, brilho pulsa, o número desliza pra cima.
   - SEMANA colada no card da meta, por fora. Folga = lua (não quebra a
     sequência, mantém o lugar dela). Sem texto explicando embaixo.
   - CONTEXTO = BORDA: todo assunto mora num card com a mesma borda e o
     mesmo fundo. O único diferente é o da meta, dourado de propósito.
   - RÉGUA DE ESPAÇO com 4 valores: 28 entre blocos, 20 dentro do herói,
     16 do título pro conteúdo, 7 do rótulo pro número dele.
   - ESCALA DE FONTE com 6 tamanhos, nada além (ver as classes abaixo).
   Componentes de APRESENTAÇÃO; o Index passa os números.
   ============================================================ */
import { FotoConta } from "@/features/conta/components/foto-conta";
import { useEffect, useState, type ReactNode } from "react";
import { Zap, ChevronRight, Medal, Moon } from "lucide-react";
import { ClimaChip } from "@/components/clima/ClimaChip";
import { formatCurrency } from "@/shared/lib/utils";
import { AnimatedCurrency, Ring, FillBar, useCountUp } from "@/shared/motion";

const fmtCurto = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Math.round(n));

/* A CHAMA saiu daqui (05/11/2026): agora é a chama da CONSTÂNCIA, em @/features/constancia
   (ChamaTopo + o painel + a tela de fim do dia). O cabeçalho só recebe o chip pronto. */

/* ---------- Cabeçalho enxuto: data + saudação · chama · clima ---------- */
export function HeaderV9({ nome, chama, foto, onFoto }: {
  nome: string; chama?: ReactNode;
  /** 25/12 (Rick): "ali tem que ser a foto do usuário do lado do nome". undefined = still loading */
  foto?: string | null; onFoto?: () => void;
}) {
  const agora = new Date();
  const h = Number(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
  const saud = h >= 5 && h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  /* Só o PRIMEIRO nome (Rick, 11/09): "José da Silva Neto" vira "José".
     Se a pessoa digitou tudo minúsculo, sobe a primeira letra — "rick" → "Rick".
     Quem já tem maiúscula fica como está (JP continua JP). */
  const cru = (nome || "").trim().split(/\s+/)[0] || "vendedor";
  const primeiro = cru === cru.toLowerCase() ? cru.charAt(0).toUpperCase() + cru.slice(1) : cru;
  const data = agora.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  return (
    <div className="flex items-center gap-2 pt-1">
      {/* photo, VANT icon, old emoji or the name's initial: the same rule of the Perfil screen */}
      <button type="button" onClick={onFoto} aria-label="Abrir meu perfil" className="orbis-press shrink-0 w-11 h-11 rounded-full grid place-items-center">
        {foto === undefined ? <span className="w-10 h-10 rounded-full" style={{ background: "var(--orbis-surface)" }} /> : <FotoConta url={foto} nome={primeiro} tamanho={40} />}
      </button>
      <div className="flex-1 min-w-0">
        <p className="orbis-mini">{data}</p>
        <p className="font-display font-semibold truncate mt-[3px]" style={{ fontSize: "clamp(14px,4vw,15.5px)", letterSpacing: "-.01em" }}>
          {saud}, <span style={{ color: "var(--orbis-gold)" }}>{primeiro}</span>
        </p>
      </div>
      {/* O ícone de perfil saiu daqui (Rick, 11/09) por repetir a barra de baixo; em 25/12
          ele pediu a FOTO da pessoa ao lado do nome, à esquerda. O clima segue à direita. */}
      {chama}
      <ClimaChip />
    </div>
  );
}

/* ============================================================
   SEMANA — colada no card da meta, por fora.
   Regra do Rick: dia trabalhado = iniciou o DEFCON 4 e vendeu (1 por dia).
   Folga é lua e MANTÉM a sequência: não conta contra nem a favor.
   ============================================================ */
const DIAS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const LETRAS = ["S", "T", "Q", "Q", "S", "S", "D"]; // segunda → domingo
function isoLocal(d: Date) { return d.toLocaleDateString("en-CA"); }

export function SemanaRow({ workingDays, diasTrabalhados, folgaMissao }: {
  workingDays: string[] | null; diasTrabalhados: string[];
  /** 01/11: dias do plano da missão de lucro (data → trabalha?); vale mais que o perfil */
  folgaMissao?: Map<string, boolean> | null;
}) {
  const hojeStr = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const hoje = new Date(`${hojeStr}T12:00:00`);
  const dow = (hoje.getDay() + 6) % 7; // 0 = segunda
  const temHistorico = diasTrabalhados.length > 0;
  const semana = LETRAS.map((letra, i) => {
    const d = new Date(hoje); d.setDate(hoje.getDate() - dow + i);
    const iso = isoLocal(d);
    const planoDia = folgaMissao?.get(iso);
    const folga = planoDia !== undefined ? !planoDia : Array.isArray(workingDays) && workingDays.length > 0 && !workingDays.includes(DIAS_EN[d.getDay()]!);
    const passou = iso < hojeStr;
    const fez = diasTrabalhados.includes(iso);
    return { letra, iso, folga, fez, ehHoje: iso === hojeStr, perdeu: temHistorico && passou && !folga && !fez };
  });
  const base = "w-[25px] h-[25px] rounded-full flex items-center justify-center text-[10px] font-bold not-italic";
  return (
    <div className="flex items-center justify-between px-1 pb-[10px]">
      <p className="orbis-section">Sua semana</p>
      <div className="flex gap-[7px]" aria-label="Sua semana">
        {semana.map((d) => {
          if (d.fez) return <i key={d.iso} className={base} style={{ background: "linear-gradient(180deg,var(--orbis-gold-light),var(--orbis-gold))", color: "#1A1200", boxShadow: "0 0 10px rgba(245,184,0,.28)" }}>{d.letra}</i>;
          if (d.ehHoje) return <i key={d.iso} className={base} style={{ border: "1.6px solid var(--orbis-gold)", color: "var(--orbis-gold)" }}>{d.letra}</i>;
          if (d.folga) return (
            <i key={d.iso} className={base} style={{ border: "1.6px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.03)" }} title="Folga — não quebra a sequência">
              <Moon className="w-[11px] h-[11px]" strokeWidth={2.3} style={{ color: "#5F5A50" }} />
            </i>
          );
          if (d.perdeu) return <i key={d.iso} className={base} style={{ border: "1.6px solid rgba(229,115,127,.6)", color: "var(--orbis-custo)" }}>×</i>;
          return <i key={d.iso} className={base} style={{ border: "1.6px solid rgba(255,255,255,.13)", color: "var(--orbis-fg-3)" }}>{d.letra}</i>;
        })}
      </div>
    </div>
  );
}

/* Valor herói: inteiro grande + centavos pequenos, nunca quebra linha. */
function ValorGrande({ value }: { value: number }) {
  const n = useCountUp(value);
  const inteiro = Math.floor(Math.abs(n));
  const cents = Math.round((Math.abs(n) - inteiro) * 100);
  const digitos = String(inteiro).length;
  const size = digitos >= 6 ? "clamp(24px,6.8vw,30px)" : digitos >= 5 ? "clamp(26px,7.6vw,33px)" : "clamp(29px,8.8vw,37px)";
  return (
    <span className="orbis-num whitespace-nowrap" style={{ fontSize: size, fontWeight: 700, letterSpacing: "-.025em" }}>
      {n < 0 ? "-" : ""}R$ {inteiro.toLocaleString("pt-BR")}
      <span style={{ fontSize: "0.4em", color: "var(--orbis-fg-3)", fontWeight: 700 }}>,{String(cents).padStart(2, "0")}</span>
    </span>
  );
}

/* ---------- O card da meta: o único dourado da tela ---------- */
export function HeroCard({ faturamento, meta, diaria, vendidoHoje, metaHoje, descanso, onEditMeta, onFoco }: {
  faturamento: number; meta: number; diaria: number; vendidoHoje: number; metaHoje: number;
  descanso?: boolean; onEditMeta: () => void; onFoco: () => void;
}) {
  const pct = meta > 0 ? Math.min(100, (faturamento / meta) * 100) : 0;
  const mes = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const bateu = metaHoje > 0 && vendidoHoje >= metaHoje;
  const falta = Math.max(0, metaHoje - vendidoHoje);
  const forte = vendidoHoje <= 0 && !descanso;
  const texto = descanso && vendidoHoje <= 0
    ? "Dia de descanso · abrir mesmo assim"
    : bateu ? "Meta do dia batida · ver placar"
    : vendidoHoje > 0 ? `Voltar pro Foco · faltam ${fmtCurto(falta)}`
    : "Começar a vender";

  return (
    <section
      className="orbis-card-in rounded-[24px] border p-5"
      style={{
        borderColor: "rgba(245,184,0,.22)",
        background: "linear-gradient(165deg,#191308 0%,#101010 58%)",
        boxShadow: "0 24px 54px -32px rgba(245,184,0,.4)",
      }}
    >
      <button type="button" onClick={onEditMeta} className="w-full text-left orbis-press">
        {/* rótulo na linha dele: em 320px "FATURAMENTO DE SETEMBRO" quebrava e batia no anel */}
        <p className="orbis-label">Faturamento de {mes}</p>
        <div className="flex items-center gap-4 mt-3.5">
          <div className="flex-1 min-w-0">
            <p className="font-display leading-none"><ValorGrande value={faturamento} /></p>
            <p className="text-[12px] mt-[11px] leading-snug truncate" style={{ color: "var(--orbis-fg-2)" }}>
              Meta <b style={{ color: "var(--orbis-fg)" }}>{fmtCurto(meta)}</b>
              {diaria > 0 && <> · <b style={{ color: "var(--orbis-fg)" }}>{fmtCurto(diaria)}</b>/dia</>}
            </p>
          </div>
          <div className="shrink-0">
            <Ring pct={pct} size={78} stroke={7} label={<span className="orbis-num text-[15px] font-bold">{Math.round(pct)}%</span>} />
          </div>
        </div>
      </button>

      <div className="h-px my-[18px]" style={{ background: "var(--orbis-line)" }} />

      <div className="flex">
        <div className="flex-1 min-w-0">
          <p className="orbis-mini">Hoje</p>
          <p className="orbis-num mt-[5px] whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontSize: "clamp(14px,4.3vw,17px)", fontWeight: 700, color: vendidoHoje > 0 ? "var(--orbis-ok)" : "var(--orbis-fg)" }}>
            <AnimatedCurrency value={vendidoHoje} />
          </p>
        </div>
        <div className="flex-1 min-w-0 pl-3" style={{ borderLeft: "1px solid var(--orbis-line)" }}>
          <p className="orbis-mini">Meta do dia</p>
          <p className="orbis-num mt-[5px] whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontSize: "clamp(14px,4.3vw,17px)", fontWeight: 700 }}>{fmtCurto(metaHoje)}</p>
        </div>
      </div>

      <button
        type="button" onClick={onFoco}
        className={forte ? "orbis-cta w-full mt-[18px] whitespace-nowrap" : "orbis-press w-full mt-[18px] h-[50px] rounded-[16px] border flex items-center justify-center gap-2 font-semibold whitespace-nowrap"}
        style={forte
          ? { height: 50, fontSize: "clamp(14px,3.9vw,15px)" }
          : { color: "var(--orbis-gold)", background: "rgba(245,184,0,.09)", borderColor: "rgba(245,184,0,.30)", fontSize: "clamp(13px,3.6vw,14.5px)" }}
      >
        <Zap className="w-[17px] h-[17px]" strokeWidth={2.6} /> {texto}
      </button>
    </section>
  );
}

/* ---------- Bloco: a borda que dá CONTEXTO a cada assunto ---------- */
export function Bloco({ titulo, acao, onAcao, children, plano }: {
  titulo?: string; acao?: string; onAcao?: () => void; children: ReactNode; plano?: boolean;
}) {
  return (
    <section className="orbis-card-in rounded-[22px] border"
      style={{ background: "var(--orbis-surf)", borderColor: "var(--orbis-line)", padding: plano ? "16px 18px" : 18 }}>
      {titulo && (
        <div className="flex items-center justify-between mb-4">
          <p className="font-semibold" style={{ fontSize: 15, letterSpacing: "-.005em" }}>{titulo}</p>
          {acao && (
            <button type="button" onClick={onAcao} className="text-[12px] font-semibold inline-flex items-center gap-0.5" style={{ color: "var(--orbis-fg-3)" }}>
              {acao} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- Financeiro: dois números lado a lado ---------- */
// 05/12 (build 46): lucro null = not measured (a cost is unknown): never a number, say what is missing
// 05/12 15:03: "Lucro apurado" / "Lucro estimado" / "Lucro não apurado" — an estimate never reads as definitive
export function FinanceiroFlat({ lucro, custos, falta, tipo = "apurado" }: { lucro: number | null; custos: number; falta?: string | null; tipo?: "apurado" | "estimado" | "nao_apurado" }) {
  return (
    <div className="flex">
      <div className="flex-1 min-w-0">
        <p className="orbis-mini">{lucro == null ? "Lucro líquido" : tipo === "estimado" ? "Lucro estimado" : "Lucro apurado"}</p>
        {lucro == null ? (
          <>
            <p className="mt-[5px] font-semibold" style={{ fontSize: "clamp(13px,3.8vw,15px)", color: "var(--orbis-fg-3)" }}>Lucro não apurado</p>
            {falta && <p className="text-[11.5px] mt-0.5 leading-snug" style={{ color: "var(--orbis-fg-3)" }}>{falta}</p>}
          </>
        ) : (
          <p className="orbis-num mt-[5px] whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontSize: "clamp(14px,4.3vw,17px)", fontWeight: 700, color: lucro < 0 ? "var(--orbis-bad, #f06b5c)" : "var(--orbis-ok)" }}><AnimatedCurrency value={lucro} /></p>
        )}
        {lucro != null && tipo === "estimado" && falta && <p className="text-[11.5px] mt-0.5 leading-snug" style={{ color: "var(--orbis-fg-3)" }}>{falta}</p>}
      </div>
      <div className="flex-1 min-w-0 pl-3" style={{ borderLeft: "1px solid var(--orbis-line)" }}>
        <p className="orbis-mini">Custos</p>
        <p className="orbis-num mt-[5px] whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontSize: "clamp(14px,4.3vw,17px)", fontWeight: 700, color: "var(--orbis-custo)" }}><AnimatedCurrency value={custos} /></p>
      </div>
    </div>
  );
}

/* ---------- Linha de item dentro de um Bloco ---------- */
export function Linha({ icone, titulo, sub, direita, pct, onClick }: {
  icone: ReactNode; titulo: string; sub: ReactNode; direita?: ReactNode; pct?: number; onClick?: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="orbis-press w-full flex items-center gap-3.5 text-left">
      <span className="w-[38px] h-[38px] rounded-[12px] flex items-center justify-center shrink-0"
        style={{ background: "rgba(245,184,0,.09)", color: "var(--orbis-gold)" }}>
        {icone}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold truncate">{titulo}</span>
        <span className="block text-[12px] mt-[3px] truncate" style={{ color: "var(--orbis-fg-3)" }}>{sub}</span>
        {typeof pct === "number" && <span className="block mt-[9px] pr-1"><FillBar pct={pct} color="var(--orbis-gold)" height={3} /></span>}
      </span>
      {direita}
      <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--orbis-fg-3)" }} />
    </button>
  );
}

export function PatenteLinha({ nome, pct, faltam, onClick }: {
  nome: string; pct: number; faltam: number; onClick?: () => void;
}) {
  return (
    <Linha
      icone={<Medal className="w-[17px] h-[17px]" strokeWidth={2.2} />}
      titulo={`Patente ${nome}`}
      sub={<>Faltam <b style={{ color: "var(--orbis-fg-2)" }}>{formatCurrency(faltam)}</b> pra subir</>}
      pct={pct}
      direita={pct > 0 ? <span className="orbis-num text-[13px] font-bold mr-1" style={{ color: "var(--orbis-fg-2)" }}>{Math.round(pct)}%</span> : undefined}
      onClick={onClick}
    />
  );
}

/* ---------- Competição: espadas no quadrado dourado ----------
   (veio do v8 — formato ATUAL, decisão do Rick 01/09: o quadrado dourado
   das espadas fica como está.) */
export function CompeticaoRow({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="orbis-press w-full rounded-2xl border px-3.5 py-2.5 flex items-center gap-3 text-left"
      style={{ borderColor: "var(--orbis-line)", background: "var(--orbis-surface)" }}
    >
      <span
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: "linear-gradient(180deg,var(--orbis-gold-light),var(--orbis-gold))", boxShadow: "0 3px 0 var(--orbis-gold-deep)" }}
      >
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 3.5 15 15M3.5 3.5H6L8 5.5M20.5 3.5 9 15M20.5 3.5H18L16 5.5" stroke="#1A1200" strokeWidth="2.2" />
          <path d="M13.6 13.6 18 18M10.4 13.6 6 18" stroke="#1A1200" strokeWidth="2.2" />
          <path d="M16.2 19.8 19.8 16.2M7.8 19.8 4.2 16.2" stroke="#7A1F1F" strokeWidth="2.4" />
          <circle cx="19" cy="19" r="1.4" fill="#7A1F1F" />
          <circle cx="5" cy="19" r="1.4" fill="#7A1F1F" />
        </svg>
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14.5px] font-bold">Competição</span>
        <span className="block text-[12px]" style={{ color: "var(--orbis-fg-2)" }}>Em breve — as guerras de vendas estão chegando</span>
      </span>
      <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--orbis-fg-3)" }} />
    </button>
  );
}
