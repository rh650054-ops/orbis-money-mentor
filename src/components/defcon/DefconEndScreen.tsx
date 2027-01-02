import { ConfirmarZerarDia } from "./confirmar-zerar-dia";
import { useEffect, useMemo, useState } from "react";
import { Share2, AlertTriangle, Sparkles, FileDown, Coins, RotateCcw, ArrowLeft, Instagram, Check, Loader2, Pencil, X, ChevronDown, Lock, Trophy, RefreshCw } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { CobradorCard } from "@/components/cobranca/CobradorCard";
import { toast } from "@/shared/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { getBrazilDate, getBrazilDateLabel, getBrazilDateDaysAgo } from "@/shared/lib/date-utils";
import { SobrouHoje } from "@/features/objetivo-lucro";
import { FechamentoDoDia, argsDoFechamento, semRespostas, useFechamentoCustos, useSalvarFechamentoCustos, type Respostas } from "@/features/fechamento-custos";
import { ContagemDoDiaCard, sobrouPorProduto, temCaixa, useContagemDoDia } from "@/features/contagem-do-dia";
import { SobrouHojeNoBolso } from "@/features/comeco";
import { PassoDinheiro, PassoFormas, PassosDoFechamento, contaDasFormas, somaDinheiroMarcado, somaSemForma, useBancoSemLeitura, type Formas } from "@/features/fechamento-dinheiro";
import { OfertaDoDia } from "@/components/jornada/OfertaDoDia";
import { useMarcarPasso } from "@/components/jornada/useJornada";
import jsPDF from "jspdf";
import orbisLogo from "@/assets/vant-logo-share.png";
import pixLogo from "@/assets/pix-logo.png";
import { readThemeColor, BRAND_COLORS } from "@/shared/lib/theme-colors";
import { DefconShareCarousel } from "./DefconShareCarousel";
import { faltou, sobra } from "@/shared/lib/dinheiro";
import { CaixinhaMeta } from "@/components/defcon/CaixinhaMeta";
import { usePixDoBanco, puxarBancoAgora, horaDaLeitura } from "@/components/conectar/banco-pix";
import { CaiuNoBolso } from "@/components/relatorio/CaiuNoBolso";
import { compartilharArquivo, baixarArquivo } from "@/shared/lib/compartilhar";
import { DepoisDaPermissao } from "@/features/consentimento-ia";

// Revisitar cada HORA (bloco) do dia: helpers de horário/duração do bloco.
function fmtHora(s: string): string {
  return new Date(s).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
}
function faixaHora(ini: string | null, fim: string | null): string {
  if (!ini) return "";
  return fim ? `${fmtHora(ini)}–${fmtHora(fim)}` : `desde ${fmtHora(ini)}`;
}

interface DefconEndScreenProps {
  phase: "finished" | "abandoned";
  totalSold: number;
  dailyGoal: number;
  totalBlocks: number;
  totalApproaches?: number;
  totalSalesCount?: number;
  workedMinutes?: number;
  distanceMeters?: number;
  userId?: string;
  onSaveBreakdown: (dinheiro: number, cartao: number, pix: number) => Promise<void>;
  onExit: () => void;
  onExtend?: () => Promise<void>;
  onRestart?: () => Promise<void>;
  /** 27/12: account on the new start — "sobrou no seu bolso" on top; the offer comes after "Finalizar dia" */
  comecoNovo?: boolean;
}

export function DefconEndScreen({
  phase,
  totalSold,
  dailyGoal,
  totalBlocks,
  totalApproaches = 0,
  totalSalesCount = 0,
  workedMinutes,
  distanceMeters = 0,
  userId,
  onSaveBreakdown,
  onExit,
  onExtend,
  onRestart,
  comecoNovo = false,
}: DefconEndScreenProps) {
  const [pix, setPix] = useState("");
  // Jornada do teste: terminar um Foco de verdade (fora do treino) cumpre o passo "foco"
  useMarcarPasso("foco", !!userId && !/[?&]treino=1/.test(typeof window !== "undefined" ? window.location.search : ""));
  // PIX TRAVADO (Open Finance; religado 03/10 a pedido do Rick): com banco
  // ligado, o Pix do dia é o que o banco diz — cadeado, sem digitar.
  // Ao finalizar: pede UMA leitura na hora (pluggy-sync importa o que já está
  // na Pluggy e, se passou 1 h, pede atualização ao banco) e relê assim que
  // ela volta. Depois só relê o que o servidor já tem (1x por minuto, sem
  // chamar o banco). TRAVAS 08/10: a leitura de ~1 h depois do Foco é do robot
  // (pluggy-hora) — antes esta tela pedia leitura nova a cada 5 min.
  const { pix: pixBanco, recarregar: relerBanco } = usePixDoBanco(!!userId, 60_000);
  const [lendoBanco, setLendoBanco] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    const puxar = async () => {
      if (vivo) setLendoBanco(true);
      await puxarBancoAgora();
      if (!vivo) return;
      await relerBanco();
      if (vivo) setLendoBanco(false);
    };
    void puxar();
    const t1 = setTimeout(() => { if (vivo) void relerBanco(); }, 20_000);
    const t2 = setTimeout(() => { if (vivo) void relerBanco(); }, 50_000);
    return () => { vivo = false; clearTimeout(t1); clearTimeout(t2); };
  }, [userId, relerBanco]);
  const [cartao, setCartao] = useState("");
  const [dinheiro, setDinheiro] = useState("");
  const [dinheiroLancado, setDinheiroLancado] = useState("");
  const [pixLancadoNoDia, setPixLancadoNoDia] = useState(0);   // with the VANT Quick sales, which sit in the Pix bucket
  const [dinheiroInformado, setDinheiroInformado] = useState<string | null>(null);
  // O vendedor encostou nos campos de recebimento? Sem isso não dá pra
  // diferenciar "ainda não carregou" de "ele zerou porque ninguém pagou".
  const [mexeu, setMexeu] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [caloteAcknowledged, setCaloteAcknowledged] = useState(false);
  const [caloteUnits, setCaloteUnits] = useState(0);
  const [savingUnits, setSavingUnits] = useState(false);
  const [extending, setExtending] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [clientsCount, setClientsCount] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingTx, setExportingTx] = useState(false);
  const [daySales, setDaySales] = useState<{ amount: number; method: string; late: boolean; created_at: string; forma_aberta?: boolean | null }[]>([]);
  // Blocos de hora do dia: cada bloco tem hora de início/fim e as abordagens daquela
  // hora — é o que permite mostrar a conversão hora a hora, e não só a do dia inteiro.
  // 29/10: a venda mais comum do dia = o preço que o cadastro de 1 minuto já sabe
  const precoMaisComum = useMemo(() => {
    const n = new Map<number, number>();
    for (const v of daySales) { if (v.late || v.method === "gorjeta") continue; const a = Math.round((Number(v.amount) || 0) * 100) / 100; if (a > 0) n.set(a, (n.get(a) ?? 0) + 1); }
    let melhor = 0, vezes = 0;
    for (const [a, c] of n) if (c > vezes || (c === vezes && a < melhor)) { melhor = a; vezes = c; }
    return melhor;
  }, [daySales]);
  const [dayBlocks, setDayBlocks] = useState<{ started_at: string; ended_at: string | null; approaches_count: number; sales_count: number }[]>([]);
  const [horasAbertas, setHorasAbertas] = useState(true);
  // Faixa de ritmo (min entre vendas) dos MELHORES DIAS por faturamento — pra comparar com hoje.
  const [bestPace, setBestPace] = useState<{ min: number; max: number; dias: number } | null>(null);
  const [totalTips, setTotalTips] = useState(0);
  // 04/12 (Rick): Financial Core accounts close the day's costs here, in the journey they know.
  // null = account not released: the screen stays exactly as before (Sobrou pra você).
  const qFech = useFechamentoCustos(userId, getBrazilDate());
  const fech = qFech.data ?? null;
  const [respFech, setRespFech] = useState<Respostas>(semRespostas);
  const [diaDaCaixa] = useState(getBrazilDate);   // does not change if midnight passes with the screen open
  const qCaixa = useContagemDoDia(userId ?? undefined, diaDaCaixa);
  const caixa = qCaixa.data;
  const salvarFech = useSalvarFechamentoCustos();
  // reopened day (one more hour): read the costs and the box again when the screen comes back
  useEffect(() => { if (userId) { void qFech.refetch(); void qCaixa.refetch(); } }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editingTip, setEditingTip] = useState(false);
  const [tipInput, setTipInput] = useState("");
  const [savingTip, setSavingTip] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const [selectedTemplate, setSelectedTemplate] = useState<1 | 2 | 3>(2);
  const [generatingPreviews, setGeneratingPreviews] = useState(false);
  const [aiTip, setAiTip] = useState<string | null>(null);
  const [aiTipLoading, setAiTipLoading] = useState(false);
  const [aiTipError, setAiTipError] = useState(false);
  // Revisitar as horas anteriores: blocos da sessão que acabou de encerrar + qual está sendo visto (0 = dia).
  const [blocks, setBlocks] = useState<{ i: number; sold: number; ab: number; vn: number; ini: string | null; fim: string | null }[]>([]);
  const [reportView, setReportView] = useState(0);
  // Folga do dia (pausas com motivo): total em segundos + quebra por motivo. "Relatórios exatos" (Rick, 11/09).
  const [folga, setFolga] = useState<{ total: number; porMotivo: { motivo: string; vezes: number; seg: number }[] } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let cancel = false;
    (async () => {
      const { data: sess } = await supabase
        .from("challenge_sessions")
        .select("id, paused_seconds")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancel || !(sess as any)?.id) return;
      const sid = (sess as any).id;
      const [blRes, vendasRes, pausasRes] = await Promise.all([
        supabase.from("challenge_blocks")
          .select("block_index, sold_amount, approaches_count, sales_count, started_at, ended_at")
          .eq("session_id", sid).order("block_index", { ascending: true }),
        supabase.from("defcon_sales").select("block_index, amount, method").eq("session_id", sid),
        (supabase.from("defcon_pausas") as any).select("motivo, segundos, fim").eq("session_id", sid),
      ]);
      if (!cancel) {
        const porMotivo: Record<string, { vezes: number; seg: number }> = {};
        let somaPausas = 0;
        for (const pz of ((pausasRes?.data as any[]) || [])) {
          if (!pz.fim) continue;
          const seg = Number(pz.segundos) || 0;
          const k = String(pz.motivo || "outro");
          porMotivo[k] = { vezes: (porMotivo[k]?.vezes || 0) + 1, seg: (porMotivo[k]?.seg || 0) + seg };
          somaPausas += seg;
        }
        const total = Math.max(somaPausas, Number((sess as any).paused_seconds) || 0);
        setFolga({
          total,
          porMotivo: Object.entries(porMotivo).map(([motivo, v]) => ({ motivo, ...v })).sort((a, b) => b.seg - a.seg),
        });
      }
      const bl = blRes.data;
      if (cancel || !bl) return;
      // Valor EXATO por hora: soma as vendas LIGADAS ao block_index (exclui gorjeta).
      // Nao depende do horario da venda — pega tudo que foi registrado naquela hora.
      const soldPorBloco: Record<number, number> = {};
      for (const v of (vendasRes.data as any[]) || []) {
        if (v.method === "gorjeta") continue;
        const k = Number(v.block_index);
        if (!Number.isFinite(k)) continue;
        soldPorBloco[k] = (soldPorBloco[k] || 0) + (Number(v.amount) || 0);
      }
      setBlocks((bl as any[]).map((b) => {
        const k = Number(b.block_index) || 0;
        return {
          i: k,
          sold: soldPorBloco[k] ?? (Number(b.sold_amount) || 0),
          ab: Number(b.approaches_count) || 0,
          vn: Number(b.sales_count) || 0,
          ini: b.started_at || null,
          fim: b.ended_at || null,
        };
      }));
    })();
    return () => { cancel = true; };
  }, [userId]);

  // Carrega quantidade de clientes salvos hoje pra mostrar/esconder o botão de PDF + gorjetas
  useEffect(() => {
    if (!userId) return;
    const today = getBrazilDate();
    supabase
      .from("defcon_clients")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("date", today)
      .then(({ count }) => setClientsCount(count ?? 0));
    supabase
      .from("daily_sales")
      .select("tip_sales, cash_sales, card_sales, pix_sales, dinheiro_informado")
      .eq("user_id", userId)
      .eq("date", today)
      .maybeSingle()
      .then(({ data }) => {
        setTotalTips(Number((data as any)?.tip_sales || 0));
        // Pré-preenche com o que JÁ foi registrado por forma de pagamento durante as vendas.
        // Assim o usuário só confirma (ou ajusta um Pix que caiu depois) em vez de digitar
        // do zero — o que antes sobrescrevia o split real com valores errados.
        const c = Number((data as any)?.cash_sales || 0);
        const cd = Number((data as any)?.card_sales || 0);
        const px = Number((data as any)?.pix_sales || 0);
        // 18/10 23:10 (Rick): com Open Finance o lançado é só base — o dinheiro ele INFORMA
        // no fechamento. O pré-preenchimento só vale pra quem não tem banco (efeito abaixo).
        setDinheiroLancado(c ? String(c) : "");
        // 24/10: o que ele já informou no fechamento volta preenchido (antes abria vazio)
        const inf = (data as any)?.dinheiro_informado;
        setDinheiroInformado(inf == null ? null : String(Number(inf)));
        if (cd) setCartao(String(cd));
        setPixLancadoNoDia(px);
        if (px) setPix(String(px));
      });
  }, [userId]);

  // Carrega as vendas-linha de hoje (defcon_sales) — pro ritmo de vendas e o PDF de transações.
  useEffect(() => {
    if (!userId) return;
    const today = getBrazilDate();
    const startISO = new Date(`${today}T00:00:00-03:00`).toISOString();
    supabase
      .from("defcon_sales")
      .select("*")   // forma_aberta (02/01/2027) may not exist yet in the database: "*" never breaks the day
      .eq("user_id", userId)
      .gte("created_at", startISO)
      .order("created_at", { ascending: true })
      .then(({ data }) => setDaySales((data as any) || []));

    supabase
      .from("challenge_blocks")
      .select("started_at, ended_at, approaches_count, sales_count")
      .eq("user_id", userId)
      .gte("started_at", startISO)
      .order("started_at", { ascending: true })
      .then(({ data }) => setDayBlocks((data as any) || []));
  }, [userId]);

  // MELHORES DIAS por faturamento (últimos 60 dias): qual a faixa de ritmo deles.
  useEffect(() => {
    if (!userId) return;
    const since = new Date(`${getBrazilDateDaysAgo(60)}T00:00:00-03:00`).toISOString();
    supabase
      .from("defcon_sales")
      .select("amount, method, late, created_at")
      .eq("user_id", userId)
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        const reais = ((data as any[]) || []).filter((s) => s.method !== "gorjeta" && !s.late);
        // Agrupa por dia (fuso BR = UTC−3, sem horário de verão no Brasil desde 2019).
        const porDia = new Map<string, { rev: number; ts: number[] }>();
        for (const s of reais) {
          const ms = new Date(s.created_at).getTime();
          const key = new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
          const g = porDia.get(key) || { rev: 0, ts: [] };
          g.rev += Number(s.amount) || 0;
          g.ts.push(ms);
          porDia.set(key, g);
        }
        const dias = [...porDia.values()]
          .map((g) => {
            const t = g.ts.sort((a, b) => a - b);
            const ritmo = t.length >= 2 ? (t[t.length - 1]! - t[0]!) / (t.length - 1) / 60000 : null;
            return { rev: g.rev, ritmo };
          })
          .filter((d): d is { rev: number; ritmo: number } => d.ritmo != null);
        if (dias.length < 3) return; // precisa de histórico pra valer a comparação
        dias.sort((a, z) => z.rev - a.rev);
        const top = dias.slice(0, Math.max(3, Math.ceil(dias.length * 0.3)));
        const paces = top.map((d) => d.ritmo);
        setBestPace({ min: Math.min(...paces), max: Math.max(...paces), dias: top.length });
      });
  }, [userId]);

  // Só VENDAS REAIS pro ritmo/pace — gorjeta não é venda, e pix-tardio (late) tem horário
  // do lançamento, não da venda, então distorceria os intervalos.
  const vendasReais = useMemo(
    () => daySales.filter((s) => s.method !== "gorjeta" && !s.late),
    [daySales],
  );

  // RITMO ATIVO: média de minutos ENTRE uma venda e a próxima (só durante a venda —
  // da 1ª à última venda). Matematicamente (última − primeira) ÷ (nº vendas − 1).
  const salesRhythmMin = useMemo(() => {
    if (vendasReais.length < 2) return null;
    const t = vendasReais.map((s) => new Date(s.created_at).getTime()).sort((a, b) => a - b);
    let sum = 0;
    for (let i = 1; i < t.length; i++) sum += t[i]! - t[i - 1]!;
    return sum / (t.length - 1) / 60000;
  }, [vendasReais]);

  // PACE DO DIA (estilo Strava, cada venda = 1 "km"): tempo TOTAL trabalhado ÷ nº de vendas.
  const paceDoDia = useMemo(() => {
    const unidades = vendasReais.length || totalSalesCount || 0;
    if (!workedMinutes || workedMinutes <= 0 || unidades <= 0) return null;
    return workedMinutes / unidades;
  }, [workedMinutes, vendasReais.length, totalSalesCount]);

  // VELOCIDADE: vendas por hora (tipo km/h do corredor).

  // Formata minutos decimais como PACE min:seg (ex.: 3.9 → "3:54").
  // ===== COMO FOI CADA HORA =====
  // Cruza os blocos de hora (que sabem as abordagens) com as vendas reais (que
  // sabem o valor e o horário). Assim cada hora tem faturamento E conversão.
  const horas = useMemo(() => {
    if (dayBlocks.length === 0) return [];
    const agora = Date.now();
    const linhas = dayBlocks.map((b) => {
      const ini = new Date(b.started_at).getTime();
      const fim = b.ended_at ? new Date(b.ended_at).getTime() : agora;
      const doBloco = vendasReais.filter((v) => {
        const t = new Date(v.created_at).getTime();
        return t >= ini && t < fim;
      });
      const valor = doBloco.reduce((acc, v) => acc + (Number(v.amount) || 0), 0);
      const vendas = b.sales_count ?? doBloco.length;
      const abordagens = b.approaches_count ?? 0;
      const inicioBR = new Date(ini - 3 * 3600000);
      const h = inicioBR.getUTCHours();
      return {
        chave: b.started_at,
        label: `${String(h).padStart(2, "0")}h`,
        valor,
        vendas,
        abordagens,
        conversao: abordagens > 0 ? (vendas / abordagens) * 100 : null,
      };
    });
    return linhas.filter((l) => l.valor > 0 || l.abordagens > 0);
  }, [dayBlocks, vendasReais]);

  const horaTop = useMemo(() => {
    const comValor = horas.filter((h) => h.valor > 0);
    if (comValor.length < 2) return { melhor: null as (typeof horas)[number] | null, pior: null as (typeof horas)[number] | null, max: 1 };
    const melhor = comValor.reduce((a, b) => (b.valor > a.valor ? b : a));
    const pior = comValor.reduce((a, b) => (b.valor < a.valor ? b : a));
    return { melhor, pior, max: melhor.valor || 1 };
  }, [horas]);

  const paceMMSS = (min: number) => {
    const totalSec = Math.round(min * 60);
    return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, "0")}`;
  };

  // Distância REAL (GPS) do dia e metros andados por venda.
  const kmDia = distanceMeters / 1000;
  const metrosPorVendaDia = totalSalesCount > 0 && distanceMeters > 0 ? distanceMeters / totalSalesCount : null;

  const exportClientsPdf = async () => {
    if (!userId) return;
    setExportingPdf(true);
    try {
      const today = getBrazilDate();
      const { data, error } = await supabase
        .from("defcon_clients")
        .select("amount, method, customer_name, customer_phone, created_at")
        .eq("user_id", userId)
        .eq("date", today)
        .order("created_at", { ascending: true });
      if (error) throw error;
      if (!data || data.length === 0) {
        toast({ title: "Nenhum cliente registrado hoje" });
        return;
      }

      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 40;
      let y = 56;

      // Cabeçalho
      doc.setFillColor(13, 13, 13);
      doc.rect(0, 0, pageWidth, 88, "F");
      doc.setTextColor(244, 161, 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.text("Relatório de Clientes — Vant", margin, 40);
      doc.setTextColor(220, 220, 220);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const dateLabel = getBrazilDateLabel(true);
      doc.text(`Data: ${dateLabel}  •  ${data.length} registro(s)`, margin, 64);

      y = 120;
      doc.setTextColor(40, 40, 40);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("Hora", margin, y);
      doc.text("Cliente", margin + 60, y);
      doc.text("WhatsApp", margin + 230, y);
      doc.text("Pagamento", margin + 360, y);
      doc.text("Valor", pageWidth - margin, y, { align: "right" });
      doc.setDrawColor(200);
      doc.line(margin, y + 6, pageWidth - margin, y + 6);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      y += 22;

      const total = data.reduce((s, r) => s + Number(r.amount || 0), 0);
      for (const r of data) {
        if (y > 780) {
          doc.addPage();
          y = 60;
        }
        const time = new Date(r.created_at as string).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
        doc.setTextColor(80, 80, 80);
        doc.text(time, margin, y);
        doc.setTextColor(20, 20, 20);
        doc.text((r.customer_name || "—").slice(0, 30), margin + 60, y);
        doc.setTextColor(80, 80, 80);
        doc.text(r.customer_phone || "—", margin + 230, y);
        doc.text(String(r.method || "—"), margin + 360, y);
        doc.setTextColor(20, 20, 20);
        doc.setFont("helvetica", "bold");
        doc.text(formatCurrency(Number(r.amount || 0)), pageWidth - margin, y, { align: "right" });
        doc.setFont("helvetica", "normal");
        y += 18;
      }

      // Total
      y += 10;
      doc.setDrawColor(180);
      doc.line(margin, y, pageWidth - margin, y);
      y += 22;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(244, 161, 0);
      doc.text("Total", margin, y);
      doc.setTextColor(20, 20, 20);
      doc.text(formatCurrency(total), pageWidth - margin, y, { align: "right" });

      await baixarArquivo(doc.output("blob"), `orbis-clientes-${today}.pdf`, "Clientes de hoje");
      toast({ title: "PDF gerado", description: `${data.length} cliente(s) exportado(s).` });
    } catch (err) {
      console.error(err);
      toast({ title: "Erro ao gerar PDF", variant: "destructive" });
    } finally {
      setExportingPdf(false);
    }
  };

  const exportTransactionsPdf = async () => {
    if (!userId) return;
    setExportingTx(true);
    try {
      const today = getBrazilDate();
      if (!daySales || daySales.length === 0) {
        toast({ title: "Nenhuma transação hoje" });
        return;
      }
      const metodoLabel = (m: string) => (m === "pix" ? "Pix" : m === "cartao" ? "Cartão" : "Dinheiro");

      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 40;
      let y = 56;

      doc.setFillColor(13, 13, 13);
      doc.rect(0, 0, pageWidth, 88, "F");
      doc.setTextColor(244, 161, 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.text("Relatório de Transações — Vant", margin, 40);
      doc.setTextColor(220, 220, 220);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const dateLabel = getBrazilDateLabel(true);
      doc.text(`Data: ${dateLabel}  •  ${daySales.length} transação(ões)`, margin, 64);

      y = 120;
      doc.setTextColor(40, 40, 40);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("Hora", margin, y);
      doc.text("Forma", margin + 80, y);
      doc.text("Obs", margin + 220, y);
      doc.text("Valor", pageWidth - margin, y, { align: "right" });
      doc.setDrawColor(200);
      doc.line(margin, y + 6, pageWidth - margin, y + 6);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      y += 22;

      let totalDin = 0, totalPix = 0, totalCard = 0, totalSemForma = 0;
      for (const r of daySales) {
        if (y > 780) { doc.addPage(); y = 60; }
        const amt = Number(r.amount || 0);
        const m = String(r.method || "dinheiro");
        if (r.forma_aberta) totalSemForma += amt; else if (m === "pix") totalPix += amt; else if (m === "cartao") totalCard += amt; else totalDin += amt;
        const time = new Date(r.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
        doc.setTextColor(80, 80, 80);
        doc.text(time, margin, y);
        doc.setTextColor(20, 20, 20);
        doc.text(r.forma_aberta ? "Vant Quick" : metodoLabel(m), margin + 80, y);
        doc.setTextColor(120, 120, 120);
        doc.text(r.late ? "Pix caiu depois" : "—", margin + 220, y);
        doc.setTextColor(20, 20, 20);
        doc.setFont("helvetica", "bold");
        doc.text(formatCurrency(amt), pageWidth - margin, y, { align: "right" });
        doc.setFont("helvetica", "normal");
        y += 18;
      }

      // Resumo: split por forma + ritmo + total
      y += 10;
      doc.setDrawColor(180);
      doc.line(margin, y, pageWidth - margin, y);
      y += 22;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(40, 40, 40);
      doc.text(`Dinheiro: ${formatCurrency(totalDin)}    Pix: ${formatCurrency(totalPix)}    Cartão: ${formatCurrency(totalCard)}${totalSemForma > 0 ? `    Vant Quick: ${formatCurrency(totalSemForma)}` : ""}`, margin, y);
      y += 20;
      if (paceDoDia != null || salesRhythmMin != null) {
        doc.setFont("helvetica", "normal");
        doc.setTextColor(80, 80, 80);
        const partes: string[] = [];
        // "Pace" e "velocidade" saíram do relatório (jargão de corrida): o vendedor
        // entende "tempo médio por venda", que é a mesma conta em português de gente.
        const tempoMedio = paceDoDia ?? salesRhythmMin;
        if (tempoMedio != null) partes.push(`Tempo médio por venda: ${paceMMSS(tempoMedio)}`);
        doc.text(partes.join("    "), margin, y);
        y += 20;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(244, 161, 0);
      doc.text("Total", margin, y);
      doc.setTextColor(20, 20, 20);
      doc.text(formatCurrency(totalDin + totalPix + totalCard + totalSemForma), pageWidth - margin, y, { align: "right" });

      await baixarArquivo(doc.output("blob"), `orbis-transacoes-${today}.pdf`, "Transações de hoje");
      toast({ title: "PDF gerado", description: `${daySales.length} transação(ões).` });
    } catch (err) {
      console.error(err);
      toast({ title: "Erro ao gerar PDF", variant: "destructive" });
    } finally {
      setExportingTx(false);
    }
  };

  const dinheiroNum = parseFloat(dinheiro) || 0;
  // Pix travado: entra o que o banco leu, até o limite do que foi vendido. O que
  // caiu a mais (Pix sem venda lançada) aparece à parte e não vira venda.
  // 03/10 13:34 (Rick): volta a travar. Quem tem banco (Pro/teste do Open
  // Finance) vê só o que CAIU; o que ele lançou e ainda não caiu aparece como
  // "ainda não caiu", não como calote. Sem banco, segue digitando como sempre.
  // 09/10 18:46 (Rick): Pix E maquininha travados pra todo Pro com banco, sem
  // exceção (o "destravar" dos sócios saiu em 01/11 — ninguém usou).
  // 02/01/2027: a bank that dropped or was not read today shows zero; then the three are typed, as with no bank.
  const bancoSemLeitura = useBancoSemLeitura(userId, diaDaCaixa, pixBanco.temBanco);
  const travado = pixBanco.temBanco && !bancoSemLeitura;
  // Dinheiro do fechamento: sem banco, vem o que foi lançado no Foco; com banco, começa
  // vazio e o vendedor digita quanto recebeu em dinheiro de verdade (Rick, 18/10 23:10).
  // 02/01/2027 (Rick): what VANT Quick registered has no form. With a bank, the cash is asked here; with no
  // bank, the three are (Pix, card, cash) and nothing is guessed: what was marked in the app comes filled and
  // the rest shows as still to be said. A day launched only in the app stays exactly as it was (semForma = 0).
  const semForma = useMemo(() => somaSemForma(daySales), [daySales]);
  const marcado = useMemo(() => Math.max(0, somaDinheiroMarcado(daySales) - totalTips), [daySales, totalTips]);
  const [pedindoDinheiro, setPedindoDinheiro] = useState(false);
  const [disse, setDisse] = useState(false);
  const [naoPagaram, setNaoPagaram] = useState(false);   // no bank: "what is missing was not paid"
  const tresFormas = !travado && semForma > 0;
  const formas: Formas = { pix: parseFloat(pix) || 0, cartao: parseFloat(cartao) || 0, dinheiro: parseFloat(dinheiro) || 0 };
  const faltaDizer = tresFormas
    ? !naoPagaram && (mexeu || dinheiroInformado == null) && contaDasFormas(totalSold, formas).falta > 0
    : semForma > 0 && !disse && dinheiroInformado == null;
  useEffect(() => {
    if (mexeu) return;
    setDinheiro(travado ? (dinheiroInformado ?? "") : tresFormas ? (dinheiroInformado ?? dinheiroLancado) : dinheiroLancado);
    if (tresFormas) { const p = Math.max(0, Math.round((pixLancadoNoDia - (dinheiroInformado == null ? semForma : 0)) * 100) / 100); setPix(p ? String(p) : ""); }
  }, [travado, tresFormas, semForma, pixLancadoNoDia, dinheiroLancado, dinheiroInformado, mexeu]);
  // maquininha que caiu = cartão (travado), até o que falta depois do dinheiro
  const cartaoNum = travado
    ? Math.max(0, pixBanco.maquininha) // tudo que caiu na maquininha (sem teto — Rick, 18/10)
    : (parseFloat(cartao) || 0);
  // 18/10 23:10 (Rick): com banco, o Pix do dia é TUDO que caiu — sem teto no lançado.
  const pixDoBancoNoDia = { entra: Math.max(0, pixBanco.pix), aMais: 0 };
  // 10/10 15:55 (Rick): no dia, o ranking conta o que ele LANÇOU, pra todo mundo.
  // O Pix travado é o resto do vendido (não se digita); o banco só informa quanto
  // já caiu. À meia-noite banco_reconciliar troca pelo que caiu de verdade.
  const pixLancado = Math.max(0, Math.round((totalSold - dinheiroNum - cartaoNum) * 100) / 100);
  const pixNum = travado ? pixLancado : (parseFloat(pix) || 0);
  const totalRecebido = pixNum + cartaoNum + dinheiroNum;
  // Meio centavo de margem: 10,70 + 5,60 dá 16,299999999999997 em ponto
  // flutuante. Sem isso o app inventava um calote de R$ 0,000000000000004,
  // nunca mostrava "100% recebido" e ainda travava o fechamento do dia.
  const calote = faltou(totalSold, totalRecebido);
  // Com Pix travado, a diferença é Pix que ainda pode cair: não é calote e não
  // segura o "Finalizar".
  const hasCalote = !travado && !faltaDizer && calote > 0 && (totalRecebido > 0 || mexeu);
  // quanto do Pix lançado o banco ainda não mostrou (só informação no dia)
  const aindaNaoCaiu = travado ? Math.max(0, Math.round((pixLancado - pixDoBancoNoDia.entra) * 100) / 100) : 0;
  const fullyReceived = totalSold > 0 && calote === 0;
  // 13/10 14:50 (Rick): a REGRA fica (no dia o ranking conta o lançado, 00h confere),
  // mas a TELA mostra a verdade: no card do Pix e no "total recebido" só o que já
  // caiu no banco. Antes mostrava o lançado como se tivesse caído ("100% recebido"
  // com R$ 0 no banco). O que é salvo e o "Vai pro ranking" não mudam.
  const recebidoNaTela = travado
    ? Math.round((pixDoBancoNoDia.entra + cartaoNum + dinheiroNum) * 100) / 100
    : totalRecebido;

  // Salva a CONTAGEM de kits não pagos na linha do dia (mesma data do sync do DEFCON).
  // O valor do calote já está em total_debt; aqui guardamos só a quantidade pro relatório.
  const saveCaloteUnits = async () => {
    if (!userId) { setCaloteAcknowledged(true); return; }
    setSavingUnits(true);
    try {
      const today = getBrazilDate();
      const { data: row } = await supabase
        .from("daily_sales")
        .select("id")
        .eq("user_id", userId)
        .eq("date", today)
        .order("created_at", { ascending: true })
        .limit(1);
      const { error } = row && row.length > 0
        ? await supabase.from("daily_sales").update({ unpaid_units: caloteUnits } as any).eq("id", row[0]!.id)
        : await supabase.from("daily_sales").insert({ user_id: userId, date: today, unpaid_units: caloteUnits } as any);
      if (error) throw error;
      setCaloteAcknowledged(true);
      toast({ title: "Anotado", description: `${caloteUnits} ${caloteUnits === 1 ? "kit não pago" : "kits não pagos"} no relatório.` });
    } catch (e) {
      avisar.usuario("Não consegui anotar os kits não pagos. Tenta de novo.", e, "DefconEndScreen: salvar calote");
      setCaloteAcknowledged(true);
    } finally {
      setSavingUnits(false);
    }
  };

  // Editar a gorjeta do dia no fim do DEFCON. A gorjeta entra como dinheiro, então
  // ao corrigir o valor ajustamos tip_sales + cash_sales + total_profit pelo delta,
  // mantendo o dia consistente no relatório.
  const startEditTip = () => {
    setTipInput(totalTips ? String(totalTips) : "");
    setEditingTip(true);
  };

  const saveTip = async () => {
    if (!userId) { setEditingTip(false); return; }
    const newTip = Math.max(0, parseFloat(tipInput.replace(",", ".")) || 0);
    const delta = newTip - totalTips;
    setSavingTip(true);
    try {
      const today = getBrazilDate();
      const { data: row } = await supabase
        .from("daily_sales")
        .select("id, cash_sales, total_profit")
        .eq("user_id", userId)
        .eq("date", today)
        .order("created_at", { ascending: true })
        .limit(1);
      let tipErr: unknown = null;
      if (row && row.length > 0) {
        const r = row[0] as any;
        ({ error: tipErr } = await supabase
          .from("daily_sales")
          .update({
            tip_sales: newTip,
            cash_sales: Math.max(0, (Number(r.cash_sales) || 0) + delta),
            total_profit: Math.max(0, (Number(r.total_profit) || 0) + delta),
          } as any)
          .eq("id", r.id));
      } else {
        ({ error: tipErr } = await supabase.from("daily_sales").insert({ user_id: userId, date: today, tip_sales: newTip } as any));
      }
      if (tipErr) throw tipErr;
      setTotalTips(newTip);
      setEditingTip(false);
      toast({ title: "Gorjeta atualizada", description: formatCurrency(newTip) });
    } catch (e) {
      avisar.erro("DefconEndScreen: salvar gorjeta", e);
      toast({ title: "Erro ao salvar gorjeta", variant: "destructive" });
    } finally {
      setSavingTip(false);
    }
  };

  const percentage = dailyGoal > 0 ? (totalSold / dailyGoal) * 100 : 0;
  const goalReached = totalSold >= dailyGoal && totalSold > 0;
  const conversionRate = totalApproaches > 0 ? (totalSalesCount / totalApproaches) * 100 : 0;
  // Tempo REAL trabalhado — não arredonda hora incompleta. Ex.: encerrou faltando
  // 30min => "1h30" (e não "2h"). Cai pro nº de blocos só se não vier o tempo.
  const horasLabel = typeof workedMinutes === "number"
    ? `${Math.floor(workedMinutes / 60)}h${workedMinutes % 60 > 0 ? String(Math.round(workedMinutes % 60)).padStart(2, "0") : ""}`
    : `${totalBlocks}h`;

  const subText = useMemo(() => {
    if (phase === "abandoned") return "Desafio encerrado antes do tempo";
    if (totalSold === 0) return "Nada vendido hoje. Amanhã tem mais.";
    if (goalReached) return `Você bateu ${percentage.toFixed(0)}% da meta`;
    return `Você atingiu ${percentage.toFixed(0)}% da meta`;
  }, [phase, totalSold, goalReached, percentage]);

  const insight = useMemo(() => {
    if (totalApproaches === 0) return null;
    if (conversionRate >= 30) return "Conversão alta. Aumente o número de abordagens para escalar.";
    if (conversionRate >= 15) return "Bom ritmo. Mantenha a frequência de abordagens.";
    return "Conversão baixa. Aborde com mais confiança e firmeza.";
  }, [conversionRate, totalApproaches]);

  // Dica do dia com IA — só roda quando o vendedor toca no botão.
  const generateDayTip = async () => {
    setAiTipLoading(true);
    setAiTipError(false);
    try {
      const { data, error } = await supabase.functions.invoke("generate-insights", {
        body: {
          type: "defcon_day_report",
          approaches: totalApproaches,
          sales: totalSalesCount,
          conversionRate: conversionRate.toFixed(1),
          sold: totalSold,
          goal: dailyGoal,
        },
      });
      if (error) throw error;
      const tip = (data as { tip?: string } | null)?.tip;
      if (!tip) throw new Error("sem dica");
      setAiTip(tip);
    } catch (e) {
      avisar.erro("DefconEndScreen: dica da IA", e);
      setAiTipError(true);
    } finally {
      setAiTipLoading(false);
    }
  };

  // ===== Imagens compartilháveis (3 modelos, estilo Strava) =====
  const loadLogo = (): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = orbisLogo;
    });

  const buildCanvas = async (template: 1 | 2 | 3): Promise<HTMLCanvasElement | null> => {
    const W = 1080, H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, W, H); // FUNDO 100% TRANSPARENTE (PNG sem fundo, tipo Strava)

    const GOLD = "#FFB627", GREEN = "#22C55E", WHITE = "#FFFFFF", MUTED = "#E6A93C";
    const fontStack = `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

    const centerTextAt = (text: string, cx: number, y: number, size: number, weight: string, color: string, ls = 0) => {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px ${fontStack}`;
      ctx.textBaseline = "middle";
      if (ls > 0) {
        const chars = text.split("");
        const widths = chars.map((c) => ctx.measureText(c).width);
        const total = widths.reduce((a, b) => a + b, 0) + ls * (chars.length - 1);
        let x = cx - total / 2;
        ctx.textAlign = "left";
        chars.forEach((c, i) => { ctx.fillText(c, x, y); x += widths[i]! + ls; });
        ctx.textAlign = "center";
      } else {
        ctx.textAlign = "center";
        ctx.fillText(text, cx, y);
      }
    };
    const centerText = (text: string, y: number, size: number, weight: string, color: string, ls = 0) =>
      centerTextAt(text, W / 2, y, size, weight, color, ls);

    const divider = (y: number, color = GOLD) => {
      const g = ctx.createLinearGradient(W / 2 - 360, y, W / 2 + 360, y);
      g.addColorStop(0, "rgba(244,161,0,0)");
      g.addColorStop(0.5, color);
      g.addColorStop(1, "rgba(244,161,0,0)");
      ctx.strokeStyle = g;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 360, y);
      ctx.lineTo(W / 2 + 360, y);
      ctx.stroke();
    };

    const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const pill = (text: string, y: number, color: string) => {
      ctx.font = `800 34px ${fontStack}`;
      const w = ctx.measureText(text).width + 80;
      const h = 70;
      const x = W / 2 - w / 2;
      ctx.fillStyle = color === GREEN ? "rgba(34,197,94,0.15)" : "rgba(244,161,0,0.15)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      roundRect(x, y, w, h, h / 2);
      ctx.fill();
      ctx.stroke();
      centerTextAt(text, W / 2, y + h / 2, 34, "800", color);
    };

    const statCard = (label: string, value: string, cx: number, y: number, cw: number, ch: number) => {
      const x = cx - cw / 2;
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1.5;
      roundRect(x, y, cw, ch, 24);
      ctx.fill();
      ctx.stroke();
      centerTextAt(value, cx, y + ch / 2 - 6, 76, "900", WHITE);
      centerTextAt(label, cx, y + ch / 2 + 58, 28, "700", MUTED, 4);
    };

    const drawLogo = async (y: number, w = 360, alpha = 0.65) => {
      const logo = await loadLogo();
      if (logo) {
        const ratio = logo.height / logo.width;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(logo, W / 2 - w / 2, y, w, w * ratio);
        ctx.restore();
      } else {
        centerText("VANT", y + 40, 80, "900", WHITE, 16);
      }
    };

    const dateLabel = getBrazilDateLabel(false);

    if (template === 1) {
      // Limpo / transparente — adesivo pro story (acompanha o tema)
      const FG = readThemeColor("--foreground");
      const PRIMARY = readThemeColor("--primary");
      const SUCCESS = readThemeColor("--success");
      const DEST = readThemeColor("--destructive");
      centerText("FATURAMENTO", 220, 70, "800", PRIMARY, 12);
      centerText(formatCurrency(totalSold), 380, 150, "900", FG);
      divider(580, PRIMARY);
      centerText("VENDAS", 720, 70, "800", SUCCESS, 12);
      centerText(String(totalSalesCount || 0), 880, 150, "900", FG);
      divider(1090, PRIMARY);
      const cc = conversionRate >= 30 ? SUCCESS : conversionRate >= 15 ? PRIMARY : DEST;
      centerText("CONVERSÃO", 1230, 70, "800", cc, 12);
      centerText(`${conversionRate.toFixed(0)}%`, 1390, 150, "900", FG);
      await drawLogo(1490, 400, 0.7);
    } else if (template === 2) {
      // Card escuro com grade de números
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#141414");
      g.addColorStop(1, "#080808");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const rg = ctx.createRadialGradient(W / 2, 420, 60, W / 2, 420, 720);
      rg.addColorStop(0, "rgba(244,161,0,0.16)");
      rg.addColorStop(1, "rgba(244,161,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, 1000);
      centerText("VANT · DEFCON 4", 170, 36, "800", GOLD, 8);
      centerText(dateLabel.toUpperCase(), 226, 28, "600", MUTED, 4);
      centerText("FATURAMENTO DO DIA", 400, 38, "700", MUTED, 6);
      centerText(formatCurrency(totalSold), 520, 150, "900", WHITE);
      pill(goalReached ? `META BATIDA · ${percentage.toFixed(0)}%` : `${percentage.toFixed(0)}% DA META`, 630, goalReached ? GREEN : GOLD);
      const gw = 420, gh = 230, gap = 40;
      const leftX = W / 2 - gap / 2 - gw / 2, rightX = W / 2 + gap / 2 + gw / 2;
      const topY = 840, botY = 840 + gh + gap;
      statCard("VENDAS", String(totalSalesCount || 0), leftX, topY, gw, gh);
      statCard("ABORDAGENS", String(totalApproaches || 0), rightX, topY, gw, gh);
      statCard("CONVERSÃO", `${conversionRate.toFixed(0)}%`, leftX, botY, gw, gh);
      statCard("HORAS", horasLabel, rightX, botY, gw, gh);
      await drawLogo(1380, 480, 0.85);
    } else {
      // Conquista — fundo dourado quando bate a meta
      const reached = goalReached;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      if (reached) {
        g.addColorStop(0, "#2a1d00");
        g.addColorStop(0.55, "#3a2800");
        g.addColorStop(1, "#0d0900");
      } else {
        g.addColorStop(0, "#161616");
        g.addColorStop(1, "#080808");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const rg = ctx.createRadialGradient(W / 2, 720, 80, W / 2, 720, 820);
      rg.addColorStop(0, reached ? "rgba(244,161,0,0.28)" : "rgba(244,161,0,0.1)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      centerText(reached ? "META BATIDA" : "RESULTADO DO DIA", 470, 60, "900", reached ? GOLD : WHITE, 6);
      centerText(formatCurrency(totalSold), 680, 170, "900", WHITE);
      centerText(`${percentage.toFixed(0)}% DA META`, 850, 44, "800", reached ? GREEN : MUTED, 6);
      divider(990, GOLD);
      const cols: [string, string][] = [["VENDAS", String(totalSalesCount || 0)], ["CONVERSÃO", `${conversionRate.toFixed(0)}%`], ["HORAS", horasLabel]];
      const colW = W / 3;
      cols.forEach((c, i) => {
        const cx = colW * i + colW / 2;
        centerTextAt(c[1], cx, 1140, 84, "900", WHITE);
        centerTextAt(c[0], cx, 1212, 28, "700", MUTED, 3);
      });
      await drawLogo(1380, 480, 0.85);
    }
    return canvas;
  };

  const canvasToBlob = (c: HTMLCanvasElement): Promise<Blob | null> =>
    new Promise((resolve) => c.toBlob((b) => resolve(b), "image/png"));

  const openShare = async () => {
    setShowShare(true);
    if (Object.keys(previews).length === 3) return;
    setGeneratingPreviews(true);
    try {
      const out: Record<number, string> = {};
      for (const t of [1, 2, 3] as const) {
        const c = await buildCanvas(t);
        if (c) out[t] = c.toDataURL("image/png");
      }
      setPreviews(out);
    } finally {
      setGeneratingPreviews(false);
    }
  };

  const handleShare = async () => {
    try {
      setSharing(true);
      const canvas = await buildCanvas(selectedTemplate);
      if (!canvas) throw new Error("Falha ao gerar imagem");
      const blob = await canvasToBlob(canvas);
      if (!blob) throw new Error("Falha ao gerar imagem");
      const file = new File([blob], `orbis-resultado.png`, { type: "image/png" });
      const r = await compartilharArquivo(file, file.name, { titulo: "Meu resultado na Vant", texto: `${formatCurrency(totalSold)} • ${percentage.toFixed(0)}% da meta` });
      if (r === "baixado") {
        toast({
          title: "Imagem baixada",
          description: "Abra o Instagram Stories e poste como adesivo transparente.",
        });
      }
    } catch (err) {
      const error = err as Error;
      if (error.name !== "AbortError") {
        toast({
          title: "Erro ao compartilhar",
          description: error.message || "Tente novamente.",
          variant: "destructive",
        });
      }
    } finally {
      setSharing(false);
    }
  };

  // Guarda o dinheiro informado (só com banco ligado: sem banco o dinheiro já vem do Foco).
  const gravarDinheiroInformado = async (valor: number) => {
    if (!userId || !(travado || semForma > 0)) return;
    const { error } = await supabase.from("daily_sales")
      .update({ dinheiro_informado: valor } as never)
      .eq("user_id", userId).eq("date", getBrazilDate());
    if (error) console.warn("dinheiro_informado:", error.message);
    else setDinheiroInformado(String(valor));
  };

  // 24/10 (Rick): salva sozinho 1,5 s depois de parar de digitar o dinheiro. Antes só
  // salvava no "Finalizar"; saindo pelo celular (início, fechar o app) perdia o valor.
  useEffect(() => {
    if (!mexeu || faltaDizer || !(travado || semForma > 0) || saving) return;
    if (sobra(totalRecebido, totalSold) > 0) return;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          await onSaveBreakdown(dinheiroNum, cartaoNum, pixNum);
          await gravarDinheiroInformado(dinheiroNum);
        } catch (e) { console.warn("salvar dinheiro automático:", e); }
      })();
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dinheiroNum, tresFormas ? pixNum : 0, tresFormas ? cartaoNum : 0, mexeu, faltaDizer, travado, semForma]);

  const handleFinalize = async (depois = false) => {
    // nobody said how much was cash: ask before leaving; "Deixar pra depois" goes out with the day open
    if (faltaDizer && !depois) {
      setPedindoDinheiro(true);
      document.getElementById("passo-dinheiro")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!faltaDizer && sobra(totalRecebido, totalSold) > 0) {
      toast({
        title: "Valor maior que o vendido",
        description: "Confira o que você recebeu. Se faltou lançar uma venda, toque em Voltar e lance.",
        variant: "destructive",
      });
      return;
    }
    if (hasCalote && !caloteAcknowledged) {
      toast({
        title: "Você tem calote pendente",
        description: "Toque em 'Registrar depois' ou 'Ignorar' antes de finalizar.",
      });
      return;
    }
    setSaving(true);
    try {
      // Salva também quando ele zerou tudo de propósito ("ninguém pagou hoje").
      // Antes só gravava com totalRecebido > 0: o dia inteiro fiado era salvo
      // como se tivesse sido recebido, e a dívida sumia sem ninguém ver.
      if ((totalRecebido > 0 || mexeu) && !faltaDizer) {
        await onSaveBreakdown(dinheiroNum, cartaoNum, pixNum);
        await gravarDinheiroInformado(dinheiroNum);
      }
      // the cost answers given on this screen are saved even without "Confirmar fechamento"
      const custos = fech ? argsDoFechamento(fech, respFech) : null;
      if (custos) {
        try { await salvarFech.mutateAsync(custos); } catch (e) {
          avisar.erro("DefconEndScreen: salvar custos do fechamento", e);
          toast({ title: "Não deu pra salvar o custo", description: "Confira a conexão e toque em Finalizar de novo.", variant: "destructive" });
          return;
        }
      }
      onExit();
    } finally {
      setSaving(false);
    }
  };

  const valueColor = goalReached ? "text-success" : totalSold > 0 ? "text-foreground" : "text-muted-foreground";
  const subTextColor = goalReached ? "text-success" : "text-muted-foreground";

  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground select-none"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top) + 20px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)',
      }}
    >
      <div className="max-w-sm mx-auto px-5 flex flex-col gap-5">
        {/* 1. HEADER — RESULTADO */}
        <div className="text-center space-y-2">
          <div className="text-xs font-mono text-muted-foreground tracking-[0.3em] uppercase">
            🔥 Desafio encerrado
          </div>
          {/* Fonte fluida: text-5xl fixo estourava a largura com faturamento de 6 dígitos */}
          <div className={`text-[clamp(2rem,11vw,3rem)] font-black tracking-tight tabular-nums ${valueColor}`}>
            {formatCurrency(totalSold)}
          </div>
          <div className={`text-sm font-medium ${subTextColor}`}>
            {subText}
          </div>
        </div>


        {comecoNovo && userId && <SobrouHojeNoBolso userId={userId} vendeu={totalSold} />}

        {/* Celebração — bateu/ultrapassou a meta */}
        {goalReached && (
          <div className="rounded-2xl bg-gradient-to-br from-success/25 via-success/15 to-success/10 border border-success/40 p-4 text-center space-y-1 shadow-[0_8px_30px_-8px_hsl(var(--success)/0.4)]">
            <div className="text-3xl">🎉</div>
            <div className="text-base font-black text-success tracking-tight">
              {percentage >= 150 ? "VOCÊ EXPLODIU A META!" : percentage >= 110 ? "ULTRAPASSOU A META!" : "META BATIDA!"}
            </div>
            <div className="text-xs text-success/80 font-mono">
              {percentage.toFixed(0)}% · {formatCurrency(Math.max(0, totalSold - dailyGoal))} acima
            </div>
          </div>
        )}

        {/* 2. SHARE — 3 artes transparentes (arraste pra escolher) e posta no Instagram */}
        {totalSold > 0 && (
          <DefconShareCarousel
            stats={{
              faturamento: totalSold,
              vendas: totalSalesCount,
              conversao: conversionRate,
              horas: horasLabel,
            }}
          />
        )}

        {/* Jornada do teste (06/10): a oferta do dia, uma vez por dia, depois da conquista */}
        {userId && !comecoNovo && <DepoisDaPermissao><OfertaDoDia /></DepoisDaPermissao>}

        {/* 3. RECEBIMENTOS */}
        {totalSold > 0 && (
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold text-muted-foreground px-1 uppercase tracking-wider">
              Confira seus recebimentos
            </h2>

            {/* Gorjetas — destaque dourado, editável no fim do dia */}
            <div className="rounded-xl bg-gradient-to-r from-primary/15 via-primary/8 to-transparent border border-primary/35 px-3.5 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
                <Coins className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs uppercase tracking-wider text-primary font-bold">Gorjetas</p>
                <p className="text-xs text-muted-foreground">Já incluídas no dinheiro</p>
              </div>
              {editingTip ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={tipInput}
                    onChange={(e) => setTipInput(e.target.value)}
                    autoFocus
                    placeholder="0"
                    className="w-20 h-9 rounded-lg bg-background border border-primary/40 px-2 text-right text-base font-bold text-primary tabular-nums outline-none focus:border-primary"
                  />
                  <button
                    onClick={saveTip}
                    disabled={savingTip}
                    aria-label="Salvar gorjeta"
                    className="w-9 h-9 rounded-lg bg-primary/20 text-primary flex items-center justify-center active:scale-90 transition"
                  >
                    {savingTip ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => setEditingTip(false)}
                    aria-label="Cancelar"
                    className="w-9 h-9 rounded-lg text-muted-foreground flex items-center justify-center active:scale-90 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={startEditTip}
                  aria-label="Editar gorjeta"
                  className="flex items-center gap-2 active:scale-95 transition"
                >
                  <span className="text-base font-bold text-primary tabular-nums">+{formatCurrency(totalTips)}</span>
                  <Pencil className="w-3.5 h-3.5 text-primary/70" />
                </button>
              )}
            </div>

            {travado ? (
              <div className="rounded-xl bg-success/10 border border-success/35 px-3.5 py-3 flex items-center gap-3">
                <img src={pixLogo} alt="" className="w-9 h-9 rounded-lg object-contain bg-success/15 p-1.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground">Pix</p>
                  <p className="text-[11px] text-success font-semibold flex items-center gap-1 truncate">
                    <Lock className="w-3 h-3 shrink-0" /> o que caiu no banco{/* 06/11: qtd also counts the maquininha, so it only shows when there is none (Rick saw "3 entradas" for 2 Pix) */}{pixBanco.maquininha > 0 ? "" : ` · ${pixBanco.qtd} ${pixBanco.qtd === 1 ? "entrada" : "entradas"}`}
                  </p>
                  {/* 17/10 21:28 (Rick): só a hora que o banco foi lido. Sem "lançado", sem "ao vivo", sem aviso de banco lento. */}
                  <p className="text-[10.5px] text-muted-foreground flex items-center gap-1 truncate">
                    {lendoBanco
                      ? <><RefreshCw className="w-3 h-3 shrink-0 animate-spin" /> conferindo o banco agora…</>
                      : pixBanco.ultimaSync ? `banco lido ${horaDaLeitura(pixBanco.ultimaSync)}` : null}
                  </p>
                </div>
                <span className={`text-base font-black tabular-nums ${pixDoBancoNoDia.entra > 0 ? "text-success" : "text-muted-foreground"}`}>{formatCurrency(pixDoBancoNoDia.entra)}</span>
              </div>
            ) : (
              <>
                {!tresFormas && <PaymentInput iconSrc={pixLogo} label="Pix" value={pix} onChange={(v) => { setMexeu(true); setPix(v); }} accent="text-muted-foreground" />}
                {/* banco ligado sem trava (sócios, 09/10): o banco só informa, o lançado vale */}
                {pixBanco.temBanco && (!bancoSemLeitura || pixBanco.total > 0) && (
                  <p className="text-[11px] text-muted-foreground px-1 leading-relaxed">
                    No banco: <b className="text-success tabular-nums">{formatCurrency(pixBanco.total)}</b>
                    {pixBanco.maquininha > 0 && <> ({formatCurrency(pixBanco.pix)} Pix + {formatCurrency(pixBanco.maquininha)} maquininha)</>}
                    {pixBanco.ultimaSync ? ` · lido ${horaDaLeitura(pixBanco.ultimaSync)}` : ""}
                  </p>
                )}
              </>
            )}
            {travado && pixDoBancoNoDia.aMais > 0 && (
              <p className="text-[11px] text-muted-foreground px-1 leading-relaxed">
                Caiu <b className="text-foreground">{formatCurrency(pixDoBancoNoDia.aMais)}</b> de Pix a mais do que você lançou.
              </p>
            )}
            {travado ? (
              <div className="rounded-xl bg-success/10 border border-success/35 px-3.5 py-3 flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-success/15 flex items-center justify-center text-lg shrink-0">💳</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground">Cartão</p>
                  <p className="text-[11px] text-success font-semibold flex items-center gap-1 truncate">
                    <Lock className="w-3 h-3 shrink-0" /> maquininha que caiu no banco
                  </p>
                </div>
                <span className="text-base font-black text-success tabular-nums">{formatCurrency(cartaoNum)}</span>
              </div>
            ) : !tresFormas && (
              <PaymentInput emoji="💳" label="Cartão" value={cartao} onChange={(v) => { setMexeu(true); setCartao(v); }} accent="text-muted-foreground" />
            )}
            {semForma <= 0 && (
              <PaymentInput emoji="💵" label="Dinheiro" value={dinheiro} onChange={(v) => { setMexeu(true); setDinheiro(v); }} accent="text-muted-foreground" />
            )}
            {/* 02/01/2027: how it was paid (only with VANT Quick sales), then the box: what came back of each flavour settles
                the stock. The box never holds "Finalizar". */}
            <PassosDoFechamento passos={[tresFormas ? {
              id: "formas", titulo: "Como recebeu",
              conteudo: (
                <PassoFormas vendeu={totalSold} formas={formas} preenchido={totalSold - semForma > 0.004} bancoSemLeitura={bancoSemLeitura} pedindo={pedindoDinheiro} naoPagaram={naoPagaram}
                  onFormas={(f) => { setMexeu(true); setNaoPagaram(false); setPix(String(f.pix || "")); setCartao(String(f.cartao || "")); setDinheiro(String(f.dinheiro || "")); }}
                  onNaoPagaram={() => { setMexeu(true); setNaoPagaram(true); }} onDepois={() => void handleFinalize(true)} />
              ),
            } : semForma > 0 && {
              id: "dinheiro", titulo: "Dinheiro",
              conteudo: (
                <PassoDinheiro vendeu={totalSold} cartao={cartaoNum} valor={dinheiroNum} respondeu={!faltaDizer} marcado={marcado} gorjeta={totalTips}
                  caiu={pixDoBancoNoDia.entra + cartaoNum}
                  pedindo={pedindoDinheiro} onValor={(v) => { setMexeu(true); setDisse(true); setDinheiro(String(v)); }} onDepois={() => void handleFinalize(true)} />
              ),
            }, !!userId && temCaixa(caixa) && {
              id: "mercadoria", titulo: "Caixa",
              // the cost step of the same screen ("Quantas sobraram?") comes already answered
              conteudo: <ContagemDoDiaCard userId={userId} dia={diaDaCaixa} onSalvo={(itens) => setRespFech((r) => ({ ...r, sobraram: sobrouPorProduto(itens) }))} />,
            }]} />

            {/* CAIU NO BOLSO — o mesmo bloco do Financeiro (Rick, 17/10 21:29): vendido,
                verde = o que caiu, vermelho = o que não caiu. Com banco, "caiu" é o que o
                banco mostrou; o Pix lançado que ainda não apareceu entra no vermelho. */}
            {(totalSold > 0 || recebidoNaTela > 0) && (
              <CaiuNoBolso vendido={totalSold} caiu={recebidoNaTela} rotuloFaltou={faltaDizer ? "Falta dizer" : travado ? "Falta cair" : "Faltou cair"} compacto />
            )}
            {/* SOBROU PRA VOCÊ (Rick, 29/10): o que é dele de verdade; sem custo cadastrado vira
                "R$ ?" com o cadastro de 1 minuto ali mesmo */}
            {totalSold > 0 && (fech
              ? <FechamentoDoDia e={fech} userId={userId} faturamento={Math.max(0, totalSold - totalTips)} r={respFech} onChange={setRespFech} />
              : !qFech.isLoading && !comecoNovo && <SobrouHoje userId={userId} vendido={totalSold} precoSugerido={precoMaisComum} dia={getBrazilDate()} />)}

            {hasCalote && (
              <div className="rounded-xl bg-destructive/10 border border-destructive/30 px-3.5 py-3 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-destructive/80">
                    <span className="font-semibold">{formatCurrency(calote)}</span> não recebidos
                  </div>
                  {!caloteAcknowledged && (
                    <div className="mt-2">
                      <div className="text-xs text-muted-foreground mb-1.5">Quantos kits ficaram sem pagar?</div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCaloteUnits((n) => Math.max(0, n - 1))}
                            className="w-8 h-8 rounded-md bg-destructive/20 text-destructive font-bold text-lg leading-none active:scale-95 transition-transform"
                          >
                            −
                          </button>
                          <span className="w-7 text-center text-base font-bold tabular-nums text-foreground">{caloteUnits}</span>
                          <button
                            type="button"
                            onClick={() => setCaloteUnits((n) => Math.min(9999, n + 1))}
                            className="w-8 h-8 rounded-md bg-destructive/20 text-destructive font-bold text-lg leading-none active:scale-95 transition-transform"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={savingUnits}
                          onClick={saveCaloteUnits}
                          className="text-xs px-3 py-1.5 rounded-md bg-destructive/20 text-destructive font-medium active:scale-95 transition-transform disabled:opacity-60"
                        >
                          {savingUnits ? "Salvando…" : "Salvar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCaloteAcknowledged(true)}
                          className="text-xs px-3 py-1.5 rounded-md bg-muted text-foreground font-medium active:scale-95 transition-transform"
                        >
                          Ignorar
                        </button>
                      </div>
                    </div>
                  )}
                  {caloteAcknowledged && (
                    <div className="text-xs text-muted-foreground mt-1">
                      {caloteUnits > 0 ? `Anotado: ${caloteUnits} ${caloteUnits === 1 ? "unidade não paga" : "unidades não pagas"}.` : "Anotado."}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VAI PRO RANKING — Pix travado. Só aparece com banco ligado. O servidor
            continua lendo o banco até 23:59, então o número ainda pode subir. */}
        {travado && (
          <div className="rounded-2xl border border-success/40 bg-gradient-to-br from-success/15 via-success/5 to-transparent px-3.5 py-3 ">
            <div className="flex items-center gap-3">
              <Trophy className="w-5 h-5 text-success shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] text-success">Vai pro ranking hoje</p>
                <p className="text-lg font-black text-success tabular-nums leading-tight">{formatCurrency(totalRecebido)}</p>
              </div>
              <span className="text-[9.5px] font-black uppercase tracking-wider rounded-full px-2 py-1 border border-success/40 bg-success/10 text-success shrink-0">banco confere 00h</span>
            </div>
          </div>
        )}

        {/* COBRADOR — depois do "como entrou", e só com calote de verdade (o mesmo
            critério da métrica "Calote"). Com banco ligado, a diferença pode ser Pix
            que o banco ainda não mostrou: o card fala isso em vez de chamar de calote. */}
        <CobradorCard userId={userId} faltouCair={faltaDizer ? 0 : hasCalote ? calote : aindaNaoCaiu} pixAindaPodeCair={travado} />

        {/* GUARDA UM PEDAÇO? — caixinha pela meta (Lote 6): sugestão pelo Pix do dia */}
        {userId && totalSold > 0 && <CaixinhaMeta pixHoje={travado ? pixBanco.total : pixNum} />}

        {/* 5. RELATÓRIO DO DIA — no estilo do relatório de bloco de hora */}
        {(totalApproaches > 0 || totalSalesCount > 0 || totalSold > 0) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 gap-2">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider truncate">
                {reportView === 0
                  ? "Relatório do dia"
                  : `Hora ${reportView}${faixaHora(blocks[reportView - 1]?.ini ?? null, blocks[reportView - 1]?.fim ?? null) ? " · " + faixaHora(blocks[reportView - 1]?.ini ?? null, blocks[reportView - 1]?.fim ?? null) : ""}`}
              </h2>
              {blocks.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => setReportView((v) => (v - 1 + blocks.length + 1) % (blocks.length + 1))} aria-label="Relatório anterior" className="w-7 h-7 rounded-full bg-card border border-border flex items-center justify-center text-base leading-none text-muted-foreground hover:text-foreground active:scale-95 transition">‹</button>
                  <span className="text-[10px] text-muted-foreground w-9 text-center tabular-nums">{reportView === 0 ? "Dia" : `${reportView}/${blocks.length}`}</span>
                  <button type="button" onClick={() => setReportView((v) => (v + 1) % (blocks.length + 1))} aria-label="Próximo relatório" className="w-7 h-7 rounded-full bg-card border border-border flex items-center justify-center text-base leading-none text-muted-foreground hover:text-foreground active:scale-95 transition">›</button>
                </div>
              )}
            </div>
            {reportView > 0 && blocks[reportView - 1] && (() => {
              const b = blocks[reportView - 1];
              if (!b) return null; // already guarded above; narrows for TS
              const conv = b.ab > 0 ? (b.vn / b.ab) * 100 : 0;
              return (
                <div className="rounded-2xl bg-card border border-border divide-y divide-border/60 overflow-hidden">
                  <ReportRow label="💰 Vendido" value={formatCurrency(b.sold)} />
                  <ReportRow label="👤 Abordagens" value={String(b.ab)} />
                  <ReportRow label="🛒 Vendas" value={String(b.vn)} valueClass="text-success" />
                  <ReportRow label="📊 Conversão" value={`${conv.toFixed(0)}%`} valueClass={conv >= 30 ? "text-success" : conv >= 15 ? "text-warning" : "text-destructive"} />
                </div>
              );
            })()}
            {reportView === 0 && (
              <div className="grid grid-cols-3 gap-2">
                <Metrica rotulo="Falou com" valor={String(totalApproaches)} sub="pessoas" />
                <Metrica rotulo="Vendeu pra" valor={String(totalSalesCount)} sub={totalApproaches > 0 ? `${conversionRate.toFixed(0)}% fecharam` : "vendas"} />
                <Metrica rotulo="Ticket" valor={totalSalesCount > 0 ? formatCurrency(totalSold / totalSalesCount) : "—"} sub="por venda" />
                <Metrica rotulo="Na rua" valor={horasLabel} sub={blocks.length > 0 ? `${blocks.length} ${blocks.length === 1 ? "bloco" : "blocos"}` : "trabalhadas"} />
                <Metrica rotulo="Por hora" valor={workedMinutes && workedMinutes > 0 ? formatCurrency(totalSold / (workedMinutes / 60)) : "—"} sub="vendido" />
                <Metrica rotulo="Calote" valor={formatCurrency(hasCalote ? calote : 0)} sub="fiado em aberto" alerta={hasCalote} />
              </div>
            )}
            {reportView === 0 && (
            <div className="rounded-2xl bg-card border border-border divide-y divide-border/60 overflow-hidden">
              <ReportRow label="⏱️ Horas trabalhadas" value={horasLabel} />
              {folga && folga.total >= 60 && (
                <div className="px-4 py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">⏸️ Folga (pausas)</span>
                    <span className="text-lg font-black tabular-nums text-foreground">{fmtFolga(folga.total)}</span>
                  </div>
                  {folga.porMotivo.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-muted-foreground">
                      {folga.porMotivo.map((p) => (
                        <span key={p.motivo}>
                          {EMOJI_PAUSA[p.motivo] ?? "⏸️"} {p.vezes > 1 ? `${p.vezes}× · ` : ""}{fmtFolga(p.seg)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {/* Abordagens, vendas e conversão foram pros quadradinhos acima. */}
              <ReportRow label="💰 Vendido" value={formatCurrency(totalSold)} />
              {(paceDoDia ?? salesRhythmMin) != null && (
                <ReportRow
                  label="⏳ Tempo médio por venda"
                  value={paceMMSS((paceDoDia ?? salesRhythmMin) as number)}
                  valueClass="text-primary"
                />
              )}
              {distanceMeters > 0 && (
                <ReportRow
                  label="🚶 Distância andada (GPS)"
                  value={kmDia < 1 ? `${Math.round(distanceMeters)} m` : `${kmDia.toFixed(2)} km`}
                />
              )}
              {metrosPorVendaDia != null && (
                <ReportRow
                  label="📍 Andou por venda"
                  value={metrosPorVendaDia < 1000 ? `${Math.round(metrosPorVendaDia)} m` : `${(metrosPorVendaDia / 1000).toFixed(2)} km`}
                  valueClass="text-primary"
                />
              )}
            </div>
            )}

            {/* HORA A HORA — recolhível. A conversão por hora é o que mostra em qual
                hora ele converte melhor, não só em qual hora ele vendeu mais. */}
            {reportView === 0 && horas.length > 0 && (
              <div className="rounded-2xl bg-card border border-border overflow-hidden">
                <button
                  onClick={() => setHorasAbertas((v) => !v)}
                  aria-expanded={horasAbertas}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-3 text-left"
                >
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    🕐 Como foi cada hora
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${horasAbertas ? "rotate-180" : ""}`}
                  />
                </button>

                {horasAbertas && (
                  <div className="px-3.5 pb-3.5 space-y-3">
                    {horaTop.melhor && horaTop.pior && (
                      <div className="flex gap-2">
                        <div className="flex-1 rounded-xl border border-success/30 bg-success/10 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Melhor hora</p>
                          <p className="text-base font-bold text-success leading-tight">{horaTop.melhor.label}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatCurrency(horaTop.melhor.valor)}
                            {horaTop.melhor.conversao != null && <> · {horaTop.melhor.conversao.toFixed(0)}% conv.</>}
                          </p>
                        </div>
                        <div className="flex-1 rounded-xl border border-border bg-muted/30 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Hora mais fraca</p>
                          <p className="text-base font-bold leading-tight">{horaTop.pior.label}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatCurrency(horaTop.pior.valor)}
                            {horaTop.pior.conversao != null && <> · {horaTop.pior.conversao.toFixed(0)}% conv.</>}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      {horas.map((h) => {
                        const eMelhor = horaTop.melhor?.chave === h.chave;
                        return (
                          <div key={h.chave} className="flex items-center gap-2.5">
                            <span className={`text-[11px] w-9 shrink-0 font-semibold tabular-nums ${eMelhor ? "text-success" : "text-muted-foreground"}`}>
                              {h.label}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-muted/40 overflow-hidden">
                              {h.valor > 0 && (
                                <div
                                  className={`h-full rounded-full ${eMelhor ? "bg-success" : "bg-primary/50"}`}
                                  style={{ width: `${Math.max(4, (h.valor / horaTop.max) * 100)}%` }}
                                />
                              )}
                            </div>
                            <span className={`text-[11px] font-semibold tabular-nums w-[74px] text-right ${h.valor > 0 ? "text-foreground" : "text-muted-foreground/50"}`}>
                              {h.valor > 0 ? formatCurrency(h.valor) : "—"}
                            </span>
                            <span
                              className={`text-[11px] font-semibold tabular-nums w-[52px] text-right ${
                                h.conversao == null ? "text-muted-foreground/40"
                                : h.conversao >= 30 ? "text-success"
                                : h.conversao >= 15 ? "text-warning"
                                : "text-destructive"
                              }`}
                            >
                              {h.conversao == null ? "—" : `${h.conversao.toFixed(0)}%`}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-end gap-2 text-[10px] text-muted-foreground/70">
                      <span className="w-[74px] text-right">vendido</span>
                      <span className="w-[52px] text-right">conversão</span>
                    </div>

                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      A conversão é quantas das suas abordagens viraram venda naquela hora.
                      Uma hora pode faturar pouco e converter bem — aí o problema não é a
                      abordagem, é a quantidade de gente passando.
                    </p>
                  </div>
                )}
              </div>
            )}
            {reportView === 0 && (paceDoDia ?? salesRhythmMin) != null && (
              <p className="text-[11px] text-muted-foreground px-1 leading-relaxed">
                Hoje você levou, em média,{" "}
                <b className="text-primary">{paceMMSS((paceDoDia ?? salesRhythmMin) as number)}</b> pra fechar
                cada venda. Quanto menor esse tempo, mais venda cabe no mesmo dia de trabalho.
              </p>
            )}
            {reportView === 0 && bestPace && (
              <div className="rounded-xl bg-primary/5 border border-primary/25 px-3 py-2.5">
                <p className="text-[11px] text-foreground leading-relaxed">
                  🏆 Nos seus <b>melhores dias</b> (os de mais faturamento) você leva de{" "}
                  <b className="text-primary">{paceMMSS(bestPace.min)} a {paceMMSS(bestPace.max)}</b> por venda.
                  {(paceDoDia ?? salesRhythmMin) != null && (
                    <> Hoje: <b>{paceMMSS((paceDoDia ?? salesRhythmMin) as number)}</b> —{" "}
                      {((paceDoDia ?? salesRhythmMin) as number) <= bestPace.max ? "tá na sua zona de melhor dia! 🔥" : "mais devagar que os seus melhores dias."}
                    </>
                  )}
                </p>
              </div>
            )}
          </div>
        )}

        {/* 6. INSIGHT rápido (instantâneo) — some quando a dica da IA chega */}
        {insight && !aiTip && (
          <div className="rounded-xl bg-card border border-border px-3.5 py-3 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-primary mt-0.5 shrink-0" />
            <p className="text-xs text-foreground leading-relaxed">{insight}</p>
          </div>
        )}

        {/* 6.1 DICA DO DIA COM IA — botão (gera só quando o vendedor toca) */}
        {(totalApproaches > 0 || totalSalesCount > 0) && (
          aiTip ? (
            <div className="rounded-xl bg-card border border-primary/40 px-3.5 py-3">
              <div className="flex items-center gap-2 mb-1.5">
                <Sparkles className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-primary">Dica do dia · IA</span>
              </div>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{aiTip}</p>
            </div>
          ) : (
            <button
              onClick={generateDayTip}
              disabled={aiTipLoading}
              className="w-full h-11 rounded-xl bg-card border border-primary/40 text-primary font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
            >
              {aiTipLoading ? (
                <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Gerando dica do dia...</>
              ) : (
                <><Sparkles className="w-3.5 h-3.5" /> Gerar dica do dia com IA</>
              )}
            </button>
          )
        )}
        {aiTipError && (
          <p className="text-[11px] text-destructive text-center">Não consegui gerar agora. Tenta de novo daqui a pouco.</p>
        )}

        {/* 6.5 PDF de clientes */}
        {clientsCount > 0 && (
          <button
            onClick={exportClientsPdf}
            disabled={exportingPdf}
            className="w-full h-11 rounded-xl bg-card border border-primary/40 text-primary font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5" />
            {exportingPdf ? "Gerando..." : `PDF de ${clientsCount} cliente(s)`}
          </button>
        )}
        {daySales.length > 0 && (
          <button
            onClick={exportTransactionsPdf}
            disabled={exportingTx}
            className="w-full h-11 rounded-xl bg-card border border-primary/40 text-primary font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5" />
            {exportingTx ? "Gerando..." : `PDF de transações — ${daySales.length} c/ horários`}
          </button>
        )}

        {/* 6.6 Extrato do dia (competições) — só pra participantes de competição ativa */}

        {/* 7. CTA FINAL */}
        <button
          onClick={() => void handleFinalize()}
          disabled={saving}
          className="w-full h-14 rounded-2xl bg-foreground text-background font-bold text-base active:scale-[0.98] transition-transform disabled:opacity-50 mt-1"
        >
          {saving ? "Finalizando..." : "Finalizar dia"}
        </button>

        {/* 8. VOLTAR / REINICIAR — sempre visíveis ao finalizar */}
        <div className="grid grid-cols-2 gap-3 pb-2">
          {onExtend && (
            <button
              onClick={async () => {
                setExtending(true);
                // no bank: the sales of the next hour are still to be said, so the day is asked again at the end
                if (tresFormas && userId && dinheiroInformado != null) await supabase.from("daily_sales").update({ dinheiro_informado: null } as never).eq("user_id", userId).eq("date", getBrazilDate());
                await onExtend();
                setExtending(false);
              }}
              disabled={extending || restarting}
              className="flex flex-col items-center justify-center gap-1 h-16 rounded-2xl bg-card border border-primary/40 text-primary font-semibold text-xs active:scale-[0.97] transition-transform disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
              {extending ? "Voltando..." : "Voltar (+1h)"}
            </button>
          )}

          {onRestart && !confirmRestart && (
            <button
              onClick={() => setConfirmRestart(true)}
              disabled={extending || restarting}
              className="flex flex-col items-center justify-center gap-1 h-16 rounded-2xl bg-card border border-border text-muted-foreground font-semibold text-xs active:scale-[0.97] transition-transform disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              Reiniciar do zero
            </button>
          )}

          {onRestart && confirmRestart && (
            <ConfirmarZerarDia total={totalSold}
              onCancelar={() => setConfirmRestart(false)}
              onConfirmar={async () => {
                setRestarting(true);
                try { await onRestart(); } finally { setRestarting(false); setConfirmRestart(false); }
              }} />
          )}
        </div>
      </div>
    </div>
  );
}

const EMOJI_PAUSA: Record<string, string> = { banheiro: "🚻", conversar: "💬", almoco: "🍽️" };
/** 48s → "1min"; 6min; 1h05 */
function fmtFolga(seg: number) {
  const min = Math.max(1, Math.round(seg / 60));
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r > 0 ? `${h}h${String(r).padStart(2, "0")}` : `${h}h`;
}

/** Quadradinho de métrica do relatório (Falou com / Vendeu pra / Ticket…). */
function Metrica({ rotulo, valor, sub, alerta = false }: { rotulo: string; valor: string; sub: string; alerta?: boolean }) {
  return (
    <div className={`rounded-xl border px-2.5 py-2 min-w-0 ${alerta ? "border-destructive/35 bg-card" : "border-border bg-card"}`}>
      <p className={`text-[9px] font-black uppercase tracking-[0.12em] truncate ${alerta ? "text-destructive/80" : "text-muted-foreground"}`}>{rotulo}</p>
      <p className={`text-[15px] font-black tabular-nums leading-tight mt-0.5 truncate ${alerta ? "text-destructive/90" : "text-foreground"}`}>{valor}</p>
      <p className="text-[9.5px] text-muted-foreground truncate">{sub}</p>
    </div>
  );
}

function ReportRow({ label, value, valueClass = "text-foreground" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-lg font-black tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}

interface PaymentInputProps {
  emoji?: string;
  iconSrc?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  accent: string;
}

function PaymentInput({ emoji, iconSrc, label, value, onChange, accent }: PaymentInputProps) {
  const hasIcon = !!emoji || !!iconSrc;
  // Máscara BR ao vivo (estilo banco): digita só números, 2 últimos são centavos.
  const num = parseFloat(value) || 0;
  const display = num ? num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
  return (
    <div className="relative h-11 rounded-lg bg-card border border-border focus-within:border-muted-foreground transition-colors">
      {iconSrc ? (
        <img
          src={iconSrc}
          alt=""
          className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 object-contain"
        />
      ) : emoji ? (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base">
          {emoji}
        </span>
      ) : null}
      <span className={`absolute ${hasIcon ? 'left-10' : 'left-3'} top-1/2 -translate-y-1/2 text-xs font-medium ${accent}`}>
        {label}
      </span>
      <span className="absolute right-[72px] top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
        R$
      </span>
      <input
        type="text"
        inputMode="numeric"
        value={display}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, "");
          onChange(d ? String(parseInt(d, 10) / 100) : "");
        }}
        placeholder="0,00"
        className="w-full h-full bg-transparent text-right text-base font-bold text-foreground pr-3 pl-28 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded placeholder:text-muted-foreground"
      />
    </div>
  );
}
