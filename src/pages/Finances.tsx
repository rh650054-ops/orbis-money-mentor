import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useGuardarDia } from "@/hooks/useGuardarDia";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { MoneyInput } from "@/shared/ui/money-input";
import { Textarea } from "@/shared/ui/textarea";
import { Label } from "@/shared/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { useToast } from "@/shared/hooks/use-toast";
import { Skeleton } from "@/shared/ui/skeleton";
import { Progress } from "@/shared/ui/progress";
import FeatureErrorBoundary from "@/shared/components/feature-error-boundary";
import ImportPdfDialog from "@/components/ImportPdfDialog";
import {
  Wallet,
  Plus,
  Trash2,
  Target,
  Calendar,
  Check,
  ImagePlus,
  Pencil,
  Sparkles,
  PiggyBank,
 
  AlertTriangle,
  Copy,
  Paperclip,
  FileText,
  Download,
  PartyPopper,
  Loader2,
  CreditCard,
  ChevronDown,
  Lightbulb,
  TrendingUp,
  ChevronRight,
  ShieldCheck,
  Receipt, CalendarDays } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { vendidoDoDia } from "@/shared/lib/vendido";
import { getBrazilDate, getBrazilMonthStart } from "@/shared/lib/date-utils";
import { useRefetchOnFocus } from "@/shared/hooks/use-refetch-on-focus";
import FirstTimeCard from "@/components/FirstTimeCard";
import { NovaContaSheet } from "@/components/financas/NovaContaSheet";
import { NovaCaixinhaSheet } from "@/components/financas/NovaCaixinhaSheet";
import { ContaSheet, type ContaInfo } from "@/components/financas/ContaSheet";
import { DicaDoOrbis, type DicaContexto } from "@/components/financas/DicaDoOrbis";
import { useFinancasHome } from "@/components/financas/FinancasHome";
import { BancosAba, PrimeiroBanco, SaldoHero, useOcultarValores, useSaldoDisponivel } from "@/features/financas-bancos";
import { useContaQuery } from "@/features/conta";
import { useAnalise } from "@/components/financas/analise/use-analise";
import { alertasValidos } from "@/features/raiox";
import { avatarThumb } from "@/shared/lib/avatar";
import { AbasNav, abaValida, ParaResolver, ConviteBanco, type AbaFinancas } from "@/components/financas/FinancasAbas";
import { TopoResumo, MovimentoHojeCard, MesBlindadoResumo, VantPercebeuResumo, useMovimentoHoje, mesBlindado, MeuNegocio, MeuNegocioCore, ResultadoCaixa, useFinanceiroMes, FolegoFinanceiro, FluxoDeCaixa, EsqueletoResumo, SecaoResumo, mesDoResumo } from "@/features/financas-resumo";
import { RaioXAba } from "@/features/raiox";
import { AvisoCofreFolha, ConviteCofre, EscolherCofreFolha, FaixaCofre, aplicarCofre, deveAvisar, deveLembrar, nomeDoCofre, quandoLeu, reaisCofre, somarAoMarcado, useCofre } from "@/features/cofre";
import { proximoVencimento } from "@/components/financas/proximo-vencimento";
import { ToastAction } from "@/shared/ui/toast";
import { MesBlindadoHero } from "@/components/financas/planejar/MesBlindadoHero";
import { VantPercebeuPlanejar, leituraPlanejar } from "@/components/financas/planejar/VantPercebeuPlanejar";
import { GuardarHojeCard } from "@/components/financas/planejar/GuardarHojeCard";
import { VencidasCard } from "@/components/financas/planejar/VencidasCard";
import { ContasDoMes } from "@/components/financas/planejar/ContasDoMes";
import { ObjetivosLista } from "@/components/financas/planejar/ObjetivosLista";
import { DesafioCard, NovoDesafioSheet, TipoObjetivoSheet } from "@/features/objetivo-lucro";
import { BancosTravado, ContasDoBancoPro, LimitePlano, LIMITE_CONTAS_ESSENCIAL, LIMITE_OBJETIVOS_ESSENCIAL, MesFechaPro } from "@/components/financas/pro-financas";
import { travaPro, useAcessoQuery } from "@/shared/api/acesso";
import type { DiaAlvo } from "@/components/financas/planejar/RegistrarValorFolha";
import type { ContaVM, ObjetivoVM } from "@/components/financas/planejar/tipos";

/* Anel de progresso (Opal): trilho cinza, arco colorido, número no centro. Fora do
   componente pra não remontar a cada tecla. */
function Anel({ pct, size = 56, stroke = 7, cor = "#F5B800", children }: { pct: number; size?: number; stroke?: number; cor?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={cor} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} className="orbis-ring-arc" style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,0,0,1)" }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children}</span>
    </span>
  );
}

/** dias até a data (Brasília). negativo = já venceu */
function diasAte(iso: string | null): number | null {
  if (!iso) return null;
  const hoje = new Date(`${getBrazilDate()}T12:00:00`);
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Math.round((d.getTime() - hoje.getTime()) / 86400000);
}
function rotuloVencimento(iso: string | null): string {
  const n = diasAte(iso);
  if (n == null) return "sem data";
  if (n < 0) return `venceu há ${-n} ${-n === 1 ? "dia" : "dias"}`;
  if (n === 0) return "vence hoje";
  if (n === 1) return "vence amanhã";
  if (n <= 7) return `vence em ${n} dias`;
  return `dia ${iso!.slice(8, 10)}/${iso!.slice(5, 7)}`;
}
import { ObjetivoConquistado } from "@/components/financas/ObjetivoConquistado";
import { avisar } from "@/shared/lib/avisar";
import { reduzirImagem } from "@/shared/lib/imagem";
import { ehAppDaLoja } from "@/shared/lib/platform";
import { abrirLinkExterno } from "@/shared/lib/link-externo";
import { useMissaoResumo } from "@/features/objetivo-lucro";

interface PlannedBill {
  id: string;
  name: string;
  amount: number;
  due_date: string | null;
  saved_amount: number;
  paid: boolean;
  recurring: boolean;
  payment_code: string | null;
  file_path: string | null;
  is_credit_card?: boolean;
  installments?: number | null;
  risco?: string; // 'baixo' | 'medio' | 'alto' — o quão perigoso é atrasar
  paid_cycle?: string | null; // 'YYYY-MM' do ciclo em que foi paga (recorrente reseta no próximo)
  /** a Vant viu o pagamento no banco (27/10): { ciclo, valor, data, banco } */
  pago_pelo_banco?: { ciclo?: string; valor?: number; data?: string | null; banco?: string | null } | null;
  duration_months?: number | null; // null = fixa (todo mês); N = dura N meses e acaba
  cycles_paid?: number; // quantos ciclos já foram pagos (pra saber quando a duração acaba)
  plano_quitacao_dias?: number | null; // vencida com plano: quitar em N dias úteis (05/10)
  plano_quitacao_ate?: string | null;  // ...até esta data (YYYY-MM-DD)
}

interface Goal {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline?: string;
  status: string;
  icon: string;
  percentual_distribuicao?: number;
  prazo?: string; // 'curto' | 'medio' | 'longo'
  created_at?: string; // usado pra achar a data-alvo quando a meta não tem deadline
}

interface FinancialSummary {
  totalProfit: number;
  totalReinvestment: number;
  // Hoje
  grossToday: number;
  costToday: number;
  transportToday: number;
  foodToday: number;
  debtToday: number;
  expensesToday: number;
  netToday: number;
  // Mês
  monthlyNetProfit: number;
  mediaDiariaLiquida: number; // lucro líquido médio por dia trabalhado (pra recomendação de metas)
}

export default function Finances() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  // ABAS (04/10): Resumo · Bancos · Planejar · Análise. A aba vive na URL (?aba=)
  // pra "voltar" do Raio-X cair no lugar certo; abrir Finanças sempre começa no Resumo.
  const [abaParams, setAbaParams] = useSearchParams();
  const { h: casa, recarregar: recarregarCasa } = useFinancasHome(user?.id);
  const comBanco = Boolean(casa?.tem_banco);
  // 28/11: ONE definition of "saldo disponível" (recent × unconfirmed × unavailable), Resumo and Bancos
  const saldoC = useSaldoDisponivel(casa, user?.id);
  // 25/10 (Rick): Essencial vê a aba Bancos com cadeado e tem limite de contas/objetivos
  const acessoQ = useAcessoQuery(user?.id);
  // 29/11: VANT Financial Core (null = account not released: keeps the old card)
  const coreQ = useFinanceiroMes(user?.id);
  const essencialTravado = travaPro(acessoQ);
  // 28/11: a Pro account with no bank yet sees the Bancos tab with its empty state (known access only)
  const proSemBanco = !comBanco && acessoQ.data?.recursosPro === true;
  const aba: AbaFinancas = abaValida(abaParams.get("aba"), comBanco, essencialTravado, proSemBanco);
  // 04/12: premium Resumo — hide-values choice shared with the Bancos tab, greeting, today's bank
  // movements and the first Raio-X alert. All existing sources; nothing financial is computed here.
  const { oculto: ocultarValores, alternar: alternarOcultar } = useOcultarValores(user?.id);
  const contaQ = useContaQuery(aba === "resumo" ? user?.id : undefined);
  const movHojeQ = useMovimentoHoje(comBanco && aba === "resumo");
  const analiseResumoQ = useAnalise(getBrazilMonthStart(), !!user?.id && aba === "resumo");
  const irAba = (a: AbaFinancas) => {
    const p = new URLSearchParams(abaParams);
    if (a === "resumo") p.delete("aba"); else p.set("aba", a);
    setAbaParams(p, { replace: true });
    try { window.scrollTo({ top: 0 }); } catch { /* sem scroll */ }
  };
  const { toast } = useToast();
  // COFRE (01/01/2027, Rick): what is in the database is what the person MARKED. `bills`/`goals`, used by the whole
  // page, are the same lists adjusted to the balance of the account chosen as the vault. Without a vault they ARE
  // the marked lists (same arrays), so nothing changes. Writes add to the marked value (somarNaConta/somarNaMeta).
  const [contasMarcadas, setBills] = useState<PlannedBill[]>([]);
  const [metasMarcadas, setGoals] = useState<Goal[]>([]);
  const [escolherCofre, setEscolherCofre] = useState(false);
  const cofre = useCofre(user?.id, comBanco, escolherCofre);
  const limiteCofre = cofre.leitura?.limite ?? null;
  const ajuste = useMemo(() => aplicarCofre(contasMarcadas, metasMarcadas, limiteCofre, (b) => proximoVencimento(b)?.getTime() ?? null), [contasMarcadas, metasMarcadas, limiteCofre]);
  const bills = ajuste.contas;
  const goals = ajuste.metas;
  const marcadoNaConta = (b: PlannedBill) => Number(contasMarcadas.find((x) => x.id === b.id)?.saved_amount ?? b.saved_amount);
  const marcadoNaMeta = (g: Goal) => Number(metasMarcadas.find((x) => x.id === g.id)?.current_amount ?? g.current_amount);
  const somarNaConta = (b: PlannedBill, add: number) =>
    somarAoMarcado(marcadoNaConta(b), Number(b.saved_amount), add);
  const somarNaMeta = (g: Goal, add: number) =>
    somarAoMarcado(marcadoNaMeta(g), Number(g.current_amount), add);
  /** Qual porta está aberta (Rick, 09/09). null = nenhuma; uma por vez. */
  const [porta, setPorta] = useState<"contas" | "objetivos" | null>(null);
  const [summary, setSummary] = useState<FinancialSummary>({
    totalProfit: 0,
    totalReinvestment: 0,
    grossToday: 0,
    costToday: 0,
    transportToday: 0,
    foodToday: 0,
    debtToday: 0,
    expensesToday: 0,
    netToday: 0,
    monthlyNetProfit: 0,
    mediaDiariaLiquida: 0,
  });
  const [isLoadingData, setIsLoadingData] = useState(true);
  // SEQUÊNCIA: memória por dia do "Guardei" (financas_dias) — últimos 90 dias.
  const [diasGuardados, setDiasGuardados] = useState<Record<string, number>>({});
  // Comemoração "objetivo conquistado": ids completados que já vimos (pra detectar o novo).
  const completadosVistosRef = useRef<Set<string> | null>(null);
  const [comemorar, setComemorar] = useState<Goal | null>(null);
  const [objOpcoes, setObjOpcoes] = useState(false);
  const [isAddBillOpen, setIsAddBillOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // "Guardar do dia" (alvo congelado, guardado hoje, "já salvou", último guardei) vive
  // no banco (financas_guardar_dia) — sobrevive a trocar de celular / limpar o navegador.
  const guardar = useGuardarDia(user?.id);
  // Último "Guardei tudo" pra poder DESFAZER (reverte contas, metas e o guardado de hoje).
  const ultimoGuardei = guardar.ultimoGuardei;
  const [isAddGoalOpen, setIsAddGoalOpen] = useState(false);
  // 27/10 (Rick): "Criar objetivo" pergunta o tipo — juntar pra algo (caixinha) ou bater um lucro (desafio)
  const [tipoObjetivoOpen, setTipoObjetivoOpen] = useState(false);
  const [desafioOpen, setDesafioOpen] = useState(false);
  // 29/10: "definir lucro" no Foco chega com ?novo=lucro → abre a missão direto (uma vez)
  useEffect(() => {
    if (abaParams.get("novo") !== "lucro") return;
    setDesafioOpen(true);
    const p = new URLSearchParams(abaParams); p.delete("novo"); setAbaParams(p, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dias de trabalho do perfil — usados pra dividir "guardar por dia" só nos dias úteis
  const [workingDays, setWorkingDays] = useState<string[]>([]);
  // 02/11 (Rick: "não está mostrando minhas folgas com base no planejamento do lucro"):
  // inside an active profit mission the plan says which days are work/rest; outside it,
  // the profile weekdays. One rule for every calendar on this screen.
  const missao = useMissaoResumo();
  const folgasMissao = missao?.folgas ?? null;
  const temEscala = (workingDays && workingDays.length > 0) || !!folgasMissao;
  const ehDiaTrabalho = (d: Date): boolean => {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const t = folgasMissao?.get(k);
    if (t !== undefined) return t;
    if (!workingDays || workingDays.length === 0) return true;
    return workingDays.includes(["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][d.getDay()] ?? "");
  };
  const [weeklyWorkDays, setWeeklyWorkDays] = useState<number>(0);
  // Como as metas entram no "a guardar hoje":
  //  "sobra" (padrão) = contas primeiro; a meta fica com o que sobrar do líquido do dia.
  //  "junto" = a meta pede um valor próprio por dia, somado ao das contas.
  const [metasModo, setMetasModo] = useState<"sobra" | "junto">("sobra");

  // Form state for new planned bill (Contas a pagar)
  const [newBill, setNewBill] = useState({
    name: "",
    amount: "",
    due_date: "",
    recurring: false,
    payment_code: "",
    isCreditCard: false,
    cardMode: "total" as "total" | "parcela",
    installments: "",
    risco: "medio" as "baixo" | "medio" | "alto",
    tipoTempo: "fixa" as "fixa" | "duracao" | "unica", // fixa (todo mês) / com duração (N meses) / única (uma vez só)
    durationMonths: "",
    // Cartão "fatura aberta": entra com R$0 e fica parado (sem pedir pra guardar)
    // até você lançar uma compra nele.
    faturaAberta: false,
  });

  // Form states for new goal
  const [newGoal, setNewGoal] = useState({
    name: "",
    target_amount: "",
    deadline: "",
    icon: "🎯",
    prazo: "medio" as "curto" | "medio" | "longo",
  });
  const [goalImage, setGoalImage] = useState<File | null>(null);
  const [goalImagePreview, setGoalImagePreview] = useState<string>("");
  // Qual recomendação de meta está aberta (id da meta) — pra expandir o texto detalhado.
  // Qual meta está expandida (bloco compacto → abre detalhes ao tocar).
  const [metaAberta, setMetaAberta] = useState<string | null>(null);
  // Qual conta a pagar está expandida.
  const [contaAberta, setContaAberta] = useState<string | null>(null);
  /** Folha da conta (Paguei / código / boleto / editar) — id da conta aberta. Rick, 10/09. */
  const [contaSheet, setContaSheet] = useState<string | null>(null);
  const [pedirCalculo, setPedirCalculo] = useState(0); // 06/12: VANT Percebeu → abre o cálculo do Mês Blindado
  const [contasTodas, setContasTodas] = useState(false);
  /** Planejar: vencida aberta direto pelo "Resolver" da lista de contas (05/10). */
  const [focoVencida, setFocoVencida] = useState<string | null>(null);
  // Editar meta (sem apagar/recriar).
  const [editGoal, setEditGoal] = useState<Goal | null>(null);
  const [editGoalForm, setEditGoalForm] = useState({ name: "", target_amount: "", prazo: "medio" as "curto" | "medio" | "longo", deadline: "", percentual: "" });
  const [savingEditGoal, setSavingEditGoal] = useState(false);

  // Reusable "guardar" deposit dialog — shared por Contas a pagar (Guardei) e Metas (Guardar hoje)
  const [depositTarget, setDepositTarget] = useState<
    | { kind: "bill"; bill: PlannedBill }
    | { kind: "goal"; goal: Goal }
    | null
  >(null);
  const [depositValue, setDepositValue] = useState("");
  // "Guardei outro valor": informar quanto realmente guardou hoje (a mais/a menos)
  const [customSaveOpen, setCustomSaveOpen] = useState(false);
  const [customSaveValue, setCustomSaveValue] = useState("");
  // "Guardar pra quitar vencidas": valor que vai 100% pras contas atrasadas (mais antiga 1º)
  const [vencidasSaveOpen, setVencidasSaveOpen] = useState(false);
  const [vencidasSaveValue, setVencidasSaveValue] = useState("");
  // Planejador "pagar em X dias úteis" por conta vencida (id -> nº de dias úteis).
  const [prazoVencida, setPrazoVencida] = useState<Record<string, number>>({});
  // "Próximos dias": projeção de quanto guardar nos próximos dias de trabalho
  const [showProjecaoMetas, setShowProjecaoMetas] = useState(false);
  const [urgentesAberto, setUrgentesAberto] = useState(false);
  const [vencidasAberto, setVencidasAberto] = useState(false);
  // ANTI TOQUE-DUPLO: enquanto uma ação de guardar/pagar está gravando, toques repetidos
  // são ignorados. Sem isso, tocar 2x num botão lento gravava 2x no banco (guardar em
  // dobro, conta duplicada, pago/reaberto) — uma das principais fontes de valores errados.
  const actingRef = useRef(false);
  const runOnce = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (actingRef.current) return undefined;
    actingRef.current = true;
    try {
      return await fn();
    } finally {
      actingRef.current = false;
    }
  };
  // Ajuste manual do "total guardado nas contas" (redistribui proporcional entre as abertas).
  const [ajusteGuardadoOpen, setAjusteGuardadoOpen] = useState(false);
  const [ajusteGuardadoValor, setAjusteGuardadoValor] = useState(0);
  const [ajusteGuardadoSaving, setAjusteGuardadoSaving] = useState(false);
  // Registrar "guardei X" num dia específico (selecionado na lista de próximos dias)
  const [diaSave, setDiaSave] = useState<{ label: string; isToday: boolean } | null>(null);
  const [diaSaveValue, setDiaSaveValue] = useState("");
  // Data pra lançar/ajustar o guardado num dia ANTERIOR (rever dias passados).
  const [outroDiaData, setOutroDiaData] = useState(getBrazilDate());
  // "Já guardou hoje?" — evita pedir pra guardar de novo se a pessoa vender mais à tarde.
  const savedToday = guardar.salvoEm !== null;
  // "A guardar hoje" = ALVO FIXO do dia − o que já foi guardado hoje. O alvo é
  // congelado no 1º load do dia (senão encolheria a cada depósito por causa da
  // amortização) e o guardado-hoje é somado a cada depósito. Reinicia à meia-noite
  // (a linha do banco é por dia; sem linha = dia novo).
  const savedTodayAmount = guardar.guardado;
  const targetSnapshot = guardar.alvo;
  // O card "Guardar hoje" só aparece quando as finanças E o guardar do dia carregaram.
  const guardarCarregando = isLoadingData || guardar.carregando;

  // Edit bill dialog state
  const [editBill, setEditBill] = useState<PlannedBill | null>(null);
  const [editBillForm, setEditBillForm] = useState({ name: "", amount: "", savedAmount: "", due_date: "", recurring: false, payment_code: "", risco: "medio" as "baixo" | "medio" | "alto", tipoTempo: "fixa" as "fixa" | "duracao" | "unica", durationMonths: "" });

  // Anexo de boleto: id da conta cujo arquivo está subindo (spinner/disabled)
  const [uploadingBillId, setUploadingBillId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
      return;
    }
    if (user) {
      loadFinancialData();
    }
  }, [user, loading, navigate]);

  // Recarrega ao voltar o foco pra tela (ex.: retorno do relatório/lançamento)
  // para nunca mostrar valores antigos.
  useRefetchOnFocus(() => {
    if (user) loadFinancialData();
  });

  const loadFinancialData = async () => {
    if (!user) return;

    setIsLoadingData(true);

    try {
      // Load planned bills (Contas a pagar): não pagas primeiro, depois por vencimento
      const colunasConta = "id, name, amount, due_date, saved_amount, paid, recurring, payment_code, file_path, is_credit_card, installments, risco, paid_cycle, duration_months, cycles_paid";
      const lerContas = (colunas: string) => supabase
        .from("planned_bills")
        .select(colunas)
        .eq("user_id", user.id)
        .order("paid", { ascending: true })
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true });
      // plano de quitação (05/10): se a coluna ainda não existe no banco, lê sem ela
      // pago_pelo_banco (27/10): conta marcada paga pelo Open Finance; sem a coluna, lê sem ela
      let { data: billsData, error: billsError } = await lerContas(`${colunasConta}, plano_quitacao_dias, plano_quitacao_ate, pago_pelo_banco`);
      if (billsError && /pago_pelo_banco/.test(String(billsError.message))) {
        ({ data: billsData, error: billsError } = await lerContas(`${colunasConta}, plano_quitacao_dias, plano_quitacao_ate`));
      }
      if (billsError && /plano_quitacao/.test(String(billsError.message))) {
        ({ data: billsData, error: billsError } = await lerContas(colunasConta));
      }

      if (billsError) throw billsError;

      // Dias guardados (sequência) — leve: 90 linhas no máximo.
      {
        const desde = new Date(getBrazilDate() + "T12:00:00");
        desde.setDate(desde.getDate() - 90);
        const desdeYmd = `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, "0")}-${String(desde.getDate()).padStart(2, "0")}`;
        const { data: fd } = await (supabase as any)
          .from("financas_dias")
          .select("data, guardado")
          .eq("user_id", user.id)
          .gte("data", desdeYmd);
        const mapa: Record<string, number> = {};
        for (const r of (fd as { data: string; guardado: number }[] | null) || []) mapa[r.data] = Number(r.guardado) || 0;
        setDiasGuardados(mapa);
      }

      // MODELO CONTÍNUO das recorrentes: uma conta recorrente NUNCA fica "paga parada".
      // Assim que é paga, ela reabre e volta a guardar um pouco por dia até o próximo
      // vencimento (ex: Aluguel pago dia 8 → já começa a juntar pro dia 8 do mês seguinte).
      // O ciclo pago fica gravado em paid_cycle (pra saber que aquele mês está quitado e
      // não cobrar de novo). Aqui convertemos qualquer recorrente legada marcada como paga
      // pro novo modelo: tira o "paid", zera o guardado e registra o ciclo atual como pago.
      const cicloAtual = getBrazilDate().slice(0, 7); // YYYY-MM
      const bruto = (billsData || []) as unknown as PlannedBill[];
      // Conta com DURAÇÃO já encerrada (pagou todas as parcelas) fica paga de vez — não reabre.
      const duracaoEncerrada = (b: PlannedBill) => b.duration_months != null && (b.cycles_paid || 0) >= b.duration_months;
      const legadas = bruto.filter((b) => b.recurring && b.paid && !duracaoEncerrada(b));
      if (legadas.length > 0) {
        await supabase
          .from("planned_bills")
          .update({ paid: false, saved_amount: 0, paid_cycle: cicloAtual } as never)
          .in("id", legadas.map((b) => b.id));
      }
      const legadaIds = new Set(legadas.map((b) => b.id));
      const billsAjustadas = bruto.map((b) =>
        legadaIds.has(b.id) ? { ...b, paid: false, saved_amount: 0, paid_cycle: cicloAtual } : b,
      );
      setBills(billsAjustadas);

      // Load goals
      const { data: goalsData, error: goalsError } = await supabase
        .from("financial_goals")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false });

      if (goalsError) throw goalsError;
      setGoals((goalsData || []) as Goal[]);

      // Dias de trabalho do perfil (pra dividir "guardar por dia" só nos dias úteis)
      const { data: profileData } = await supabase
        .from("profiles")
        .select("working_days, weekly_work_days, metas_modo")
        .eq("user_id", user.id)
        .maybeSingle();
      setWorkingDays(
        Array.isArray(profileData?.working_days) ? (profileData!.working_days as string[]) : []
      );
      setWeeklyWorkDays(Number(profileData?.weekly_work_days) || 0);
      setMetasModo(profileData?.metas_modo === "junto" ? "junto" : "sobra");

      // Calculate financial summary
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const lastDay = new Date(year, month, 0).getDate(); // Get last day of month
      const currentMonth = `${year}-${String(month).padStart(2, '0')}`;

      const { data: salesData, error: salesError } = await supabase
        .from("daily_sales")
        .select("date, total_profit, cost, reinvestment, cash_sales, pix_sales, card_sales, total_debt, transport_cost, food_cost")
        .eq("user_id", user.id)
        .gte("date", `${currentMonth}-01`)
        .lte("date", `${currentMonth}-${String(lastDay).padStart(2, '0')}`);

      if (salesError) throw salesError;

      // Custos lançados no botão "Custos do dia" (personal_expenses) — do mês inteiro.
      const { data: expData } = await supabase
        .from("personal_expenses")
        .select("amount, date")
        .eq("user_id", user.id)
        .gte("date", `${currentMonth}-01`)
        .lte("date", `${currentMonth}-${String(lastDay).padStart(2, '0')}`);

      // Bruto do mês com o MESMO fallback robusto por dia: Total Vendido,
      // ou soma dos métodos de pagamento quando o Total Vendido vier zerado.
      const totalProfit = salesData?.reduce((sum, s) => {
        const payments =
          (Number(s.cash_sales) || 0) +
          (Number(s.pix_sales) || 0) +
          (Number(s.card_sales) || 0);
        // vendido = caiu + faltou cair (18/10); fallback pros métodos quando o total vier zerado
        const dayGross = vendidoDoDia(s) > 0 ? vendidoDoDia(s) : payments;
        return sum + dayGross;
      }, 0) || 0;
      const totalCostMonth = salesData?.reduce((sum, s) => sum + (Number(s.cost) || 0), 0) || 0;
      const totalTransportMonth = salesData?.reduce((sum, s) => sum + (Number(s.transport_cost) || 0), 0) || 0;
      const totalFoodMonth = salesData?.reduce((sum, s) => sum + (Number(s.food_cost) || 0), 0) || 0;
      const totalReinvestment = salesData?.reduce((sum, s) => sum + (Number(s.reinvestment) || 0), 0) || 0;

      // Hoje (UTC-3)
      const today = getBrazilDate();
      const todaySale = salesData?.find((s) => s.date === today);
      // BRUTO robusto: usa "Total Vendido" (total_profit); se vier zerado, cai
      // pra soma dos métodos de pagamento. Corrige o bug em que lançar só o
      // Total Vendido deixava o bruto em R$0.
      const paymentsToday =
        Number(todaySale?.cash_sales || 0) +
        Number(todaySale?.pix_sales || 0) +
        Number(todaySale?.card_sales || 0);
      const grossToday =
        vendidoDoDia(todaySale) > 0 ? vendidoDoDia(todaySale) : paymentsToday;
      const costToday = Number(todaySale?.cost || 0);
      const transportToday = Number(todaySale?.transport_cost || 0);
      const foodToday = Number(todaySale?.food_cost || 0);
      const debtToday = Number(todaySale?.total_debt || 0);
      // Custos lançados que abatem do líquido (mês inteiro e só hoje).
      const expensesMonth = (expData || []).reduce((sum, e) => sum + (Number((e as any).amount) || 0), 0);
      const expensesToday = (expData || []).filter((e) => (e as any).date === today).reduce((sum, e) => sum + (Number((e as any).amount) || 0), 0);

      // LÍQUIDO = BRUTO − MERCADORIA − TRANSPORTE − ALIMENTAÇÃO − CUSTOS LANÇADOS (calote NÃO entra).
      // Pode ficar negativo (dia de prejuízo), igual à planilha.
      const netToday = grossToday - costToday - transportToday - foodToday - expensesToday;

      // Lucro líquido do mês = faturamento − mercadoria − transporte − alimentação − custos lançados.
      // Calote NÃO entra; permite negativo.
      const monthlyNetProfit = totalProfit - totalCostMonth - totalTransportMonth - totalFoodMonth - expensesMonth;

      // Média diária líquida = lucro do mês ÷ dias que teve venda (pra estimar
      // quanto sobra por dia e recomendar prazo de metas).
      const diasComVenda = (salesData || []).filter((s) => vendidoDoDia(s) > 0).length;
      const mediaDiariaLiquida = diasComVenda > 0 ? monthlyNetProfit / diasComVenda : 0;

      setSummary({
        totalProfit,
        totalReinvestment,
        grossToday,
        costToday,
        transportToday,
        foodToday,
        debtToday,
        expensesToday,
        netToday,
        monthlyNetProfit,
        mediaDiariaLiquida,
      });

    } catch (error) {
      console.error("Error loading financial data:", error);
      toast({
        title: "Erro ao carregar dados",
        description: "Não foi possível carregar suas informações financeiras",
        variant: "destructive"
      });
    } finally {
      setIsLoadingData(false);
    }
  };

  const handleAddBill = () => runOnce(async () => {
    // Cartão em "fatura aberta" entra sem valor (R$0) — só o nome é obrigatório.
    const faturaAberta = newBill.isCreditCard && newBill.faturaAberta;
    if (!user || !newBill.name || (!faturaAberta && !newBill.amount)) {
      toast({
        title: "Campos obrigatórios",
        description: faturaAberta ? "Preencha o nome do cartão" : "Preencha o nome e o valor da conta",
        variant: "destructive"
      });
      return;
    }

    const parcelas = parseInt(newBill.installments) || 0;
    if (!faturaAberta && newBill.isCreditCard && newBill.cardMode === "total" && parcelas < 1) {
      toast({ title: "Informe as parcelas", description: "No cartão por total, diga em quantas vezes dividiu.", variant: "destructive" });
      return;
    }
    // Valor MENSAL no planejamento: fatura aberta → 0 (fica parado até lançar uma compra);
    // cartão por total → divide pelas parcelas; por parcela → é o próprio valor.
    const monthly = faturaAberta
      ? 0
      : newBill.isCreditCard && newBill.cardMode === "total"
      ? parseFloat(newBill.amount) / parcelas
      : parseFloat(newBill.amount);

    // Duração: só quando "com duração". Fixa/única → null.
    const durMeses = parseInt(newBill.durationMonths) || 0;
    const duration_months = newBill.tipoTempo === "duracao" && durMeses > 0 ? durMeses : null;

    try {
      const { error } = await supabase
        .from("planned_bills")
        .insert({
          user_id: user.id,
          name: newBill.name,
          amount: monthly,
          due_date: newBill.due_date || null,
          saved_amount: 0,
          paid: false,
          // Fixa/duração repetem todo mês; ÚNICA = pagamento único (não recorrente, some ao pagar).
          recurring: newBill.tipoTempo !== "unica",
          payment_code: newBill.payment_code.trim() || null,
          file_path: null,
          is_credit_card: newBill.isCreditCard,
          installments: !faturaAberta && newBill.isCreditCard && parcelas > 0 ? parcelas : null,
          risco: newBill.risco,
          duration_months,
          cycles_paid: 0,
        } as never);

      if (error) throw error;

      toast({
        title: "Conta adicionada!",
        description: `${newBill.name} entrou no seu planejamento`,
      });

      setNewBill({ name: "", amount: "", due_date: "", recurring: false, payment_code: "", isCreditCard: false, cardMode: "total", installments: "", risco: "medio", tipoTempo: "fixa", durationMonths: "", faturaAberta: false });
      setIsAddBillOpen(false);
      loadFinancialData();
    } catch (error) {
      console.error("Error adding bill:", error);
      toast({
        title: "Erro ao adicionar conta",
        description: "Tente novamente mais tarde",
        variant: "destructive"
      });
    }
  });

  // Abre o diálogo de depósito ("Guardei" / "Guardar hoje") para uma conta ou meta.
  // prefill (opcional) já preenche o valor sugerido (ex: a sobra de hoje pras metas).
  const openDeposit = (target: NonNullable<typeof depositTarget>, prefill?: number) => {
    setDepositTarget(target);
    setDepositValue(prefill && prefill > 0.005 ? String(Math.round(prefill * 100) / 100) : "");
  };

  // Confirma o depósito do diálogo compartilhado: soma ao saved_amount (conta)
  // ou ao current_amount (meta).
  const handleConfirmDeposit = () => runOnce(async () => {
    if (!depositTarget) return;
    const value = parseFloat(depositValue.replace(",", "."));
    if (isNaN(value) || value <= 0) {
      toast({
        title: "Valor inválido",
        description: "Digite um valor maior que zero",
        variant: "destructive"
      });
      return;
    }

    try {
      if (depositTarget.kind === "bill") {
        const bill = depositTarget.bill;
        const newSaved = somarNaConta(bill, value);
        const { error } = await supabase
          .from("planned_bills")
          .update({ saved_amount: newSaved })
          .eq("id", bill.id);
        if (error) throw error;
        toast({
          title: "Guardado!",
          description: `${formatCurrency(value)} reservado para ${bill.name}`,
        });
      } else {
        const goal = depositTarget.goal;
        const newAmount = Number(goal.current_amount) + value;
        const newStatus = newAmount >= goal.target_amount ? "completed" : "active";
        const { error } = await supabase
          .from("financial_goals")
          .update({ current_amount: somarNaMeta(goal, value), status: newStatus })
          .eq("id", goal.id);
        if (error) throw error;
        if (newStatus === "completed") {
          toast({
            title: "🎉 Meta alcançada!",
            description: `Parabéns! Você completou a meta ${goal.name}!`,
          });
        } else {
          toast({
            title: "Guardado!",
            description: `${formatCurrency(value)} adicionado à meta ${goal.name}`,
          });
        }
      }
      // Conta no "guardado hoje" (abate do alvo do dia). Não fecha o dia à força —
      // deixa o card mostrar o quanto ainda falta.
      await registrarGuardadoHoje(value);
      await cofre.avisarMarca(value);
      setDepositTarget(null);
      setDepositValue("");
      loadFinancialData();
    } catch (error) {
      console.error("Error depositing:", error);
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  });

  // Abre o diálogo de edição de uma conta, pré-preenchido com os valores atuais
  const openEditBill = (bill: PlannedBill) => {
    setEditBill(bill);
    setEditBillForm({
      name: bill.name,
      amount: String(bill.amount ?? ""),
      savedAmount: String(bill.saved_amount ?? 0),
      due_date: bill.due_date ?? "",
      recurring: Boolean(bill.recurring),
      payment_code: bill.payment_code ?? "",
      risco: (bill.risco as "baixo" | "medio" | "alto") || "medio",
      tipoTempo: bill.duration_months != null ? "duracao" : !bill.recurring ? "unica" : "fixa",
      durationMonths: bill.duration_months != null ? String(bill.duration_months) : "",
    });
  };

  // Salva a edição: atualiza nome, valor e vencimento da conta
  // Ajusta o TOTAL guardado nas contas pro valor real que você digitar, redistribuindo
  // proporcionalmente entre as contas abertas (mantém a proporção de cada uma). Se estava
  // tudo zerado, distribui proporcional ao VALOR de cada conta. Cada conta é limitada ao
  // seu próprio valor (não fica "guardado" acima do que ela custa).
  // COFRE: a typed value cannot be more than the vault has (the other bills keep theirs; goals give way).
  const passaDoCofre = (valor: number, outrasContas: number): boolean => {
    if (limiteCofre === null || valor + outrasContas <= limiteCofre + 0.005) return false;
    toast({
      title: `No cofre tem ${reaisCofre(limiteCofre)}`,
      description: outrasContas > 0.005 ? `As outras contas já usam ${reaisCofre(outrasContas)}. Aqui dá pra marcar até ${reaisCofre(Math.max(0, limiteCofre - outrasContas))}.` : "Não dá pra marcar mais do que o saldo.",
      variant: "destructive",
    });
    return true;
  };
  const handleAjustarGuardadoContas = async () => {
    if (!user) return;
    const alvo = Math.max(0, ajusteGuardadoValor);
    const abertas = bills.filter((b) => !b.paid);
    if (abertas.length === 0) { setAjusteGuardadoOpen(false); return; }
    if (passaDoCofre(alvo, 0)) return;
    const somaSaved = abertas.reduce((s, b) => s + (Number(b.saved_amount) || 0), 0);
    const somaAmount = abertas.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const usarSaved = somaSaved > 0.005;
    const baseTotal = usarSaved ? somaSaved : somaAmount;
    if (baseTotal <= 0) { setAjusteGuardadoOpen(false); return; }
    setAjusteGuardadoSaving(true);
    try {
      const novos = abertas.map((b) => {
        const peso = usarSaved ? (Number(b.saved_amount) || 0) : (Number(b.amount) || 0);
        const cap = Number(b.amount) || 0;
        return { b, novo: Math.min(Math.round(((alvo * peso) / baseTotal) * 100) / 100, cap) };
      });
      // Acerto de centavos: joga a diferença nas contas com mais folga (sem passar do valor).
      let resto = Math.round((alvo - novos.reduce((s, x) => s + x.novo, 0)) * 100) / 100;
      if (Math.abs(resto) >= 0.01) {
        const ordenados = [...novos].sort(
          (a, z) => ((Number(z.b.amount) || 0) - z.novo) - ((Number(a.b.amount) || 0) - a.novo),
        );
        for (const x of ordenados) {
          if (Math.abs(resto) < 0.01) break;
          if (resto > 0) {
            const add = Math.min(resto, Math.max(0, (Number(x.b.amount) || 0) - x.novo));
            x.novo = Math.round((x.novo + add) * 100) / 100;
            resto = Math.round((resto - add) * 100) / 100;
          } else {
            const sub = Math.min(-resto, x.novo);
            x.novo = Math.round((x.novo - sub) * 100) / 100;
            resto = Math.round((resto + sub) * 100) / 100;
          }
        }
      }
      await Promise.all(
        novos.map(({ b, novo }) =>
          supabase.from("planned_bills").update({ saved_amount: novo } as never).eq("id", b.id),
        ),
      );
      await cofre.avisarMarca(0);
      toast({ title: "Guardado ajustado ✓", description: `Total agora: ${formatCurrency(alvo)}` });
      setAjusteGuardadoOpen(false);
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao ajustar", variant: "destructive" });
    } finally {
      setAjusteGuardadoSaving(false);
    }
  };

  // Guarda a SOBRA de hoje nas metas preenchendo por PRIORIDADE: completa a 1ª da fila e o
  // que passar do que ela precisa TRANSBORDA pra próxima, e assim por diante. Assim nunca fica
  // "guardado" acima do alvo (era o que confundia: mandava R$666 numa meta de R$600 — os R$66
  // extras eram, na verdade, da meta seguinte).
  const distribuirMetas = async (valor: number): Promise<number> => {
    let resto = Math.round(Math.max(0, valor) * 100) / 100;
    const inicial = resto;
    // Calcula o transbordo primeiro (serial por natureza) e grava tudo em paralelo.
    const writes: PromiseLike<unknown>[] = [];
    for (const g of goalsOrdenadas) {
      if (resto <= 0.005) break;
      if (g.status !== "active") continue;
      const falta = Math.max(0, Number(g.target_amount) - Number(g.current_amount));
      if (falta <= 0.005) continue;
      const add = Math.min(resto, falta);
      const novo = Math.round((Number(g.current_amount) + add) * 100) / 100;
      writes.push(
        supabase
          .from("financial_goals")
          .update({ current_amount: Math.round(somarNaMeta(g, add) * 100) / 100, status: novo >= Number(g.target_amount) ? "completed" : "active" })
          .eq("id", g.id),
      );
      resto = Math.round((resto - add) * 100) / 100;
    }
    await Promise.all(writes);
    return Math.round((inicial - resto) * 100) / 100;
  };
  const handleGuardarSobraMetas = () => runOnce(async () => {
    if (!user || sobraMetasHoje <= 0.005) return;
    try {
      const guardado = await distribuirMetas(sobraMetasHoje);
      await cofre.avisarMarca(guardado);
      toast({ title: "Guardado nas metas ✓", description: `${formatCurrency(guardado)} distribuídos por prioridade.` });
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  });

  // COFRE: "Guardar R$ X também" — money that is already in the vault and nobody marked. Bills first, then goals.
  const handleGuardarSobraCofre = (valor: number) => runOnce(async () => {
    try {
      const nasContas = await distribuirGuardado(valor);
      const nasMetas = await distribuirMetas(valor - nasContas.entrou);
      await registrarGuardadoHoje(nasContas.entrou + nasMetas);
      await cofre.avisarMarca(0); // the bank already shows this money: nothing to wait for
      toast({ title: "Valor registrado ✓", description: `${formatCurrency(nasContas.entrou + nasMetas)} guardado.` });
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  });

  // Troca o modo das metas (contas primeiro × junto com as contas) e salva no perfil.
  const handleSaveMetasModo = async (modo: "sobra" | "junto") => {
    if (!user) return;
    setMetasModo(modo);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ metas_modo: modo } as never)
        .eq("user_id", user.id);
      if (error) throw error;
    } catch {
      toast({ title: "Erro ao salvar preferência", variant: "destructive" });
    }
  };

  const handleSaveEditBill = async () => {
    if (!editBill) return;
    // Cartão pode ficar em R$0 ("fatura aberta") — pra ele o valor não é obrigatório.
    const podeZerar = Boolean(editBill.is_credit_card);
    if (!editBillForm.name || (!podeZerar && !editBillForm.amount)) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha o nome e o valor da conta",
        variant: "destructive"
      });
      return;
    }
    try {
      const novoAmount = parseFloat(editBillForm.amount) || 0;
      // Já guardado: nunca negativo e nunca maior que o valor da conta (senão a conta
      // ficaria "quitada" por engano). O "guardar por dia" é derivado disso — recalcula sozinho.
      const novoSaved = Math.max(0, Math.min(parseFloat(editBillForm.savedAmount) || 0, novoAmount));
      // COFRE: the form shows the adjusted value. Untouched, the value the person marked stays as it is.
      const marcado = Number(contasMarcadas.find((b) => b.id === editBill.id)?.saved_amount ?? editBill.saved_amount);
      const mexeuNoGuardado = Math.abs(novoSaved - Number(editBill.saved_amount)) > 0.005 || marcado > novoAmount;
      const outras = bills.filter((b) => !b.paid && b.id !== editBill.id).reduce((t, b) => t + Math.min(Number(b.saved_amount) || 0, Number(b.amount) || 0), 0);
      if (novoSaved > Number(editBill.saved_amount) + 0.005 && passaDoCofre(novoSaved, outras)) return;
      const { error } = await supabase
        .from("planned_bills")
        .update({
          name: editBillForm.name,
          amount: novoAmount,
          ...(mexeuNoGuardado ? { saved_amount: novoSaved } : {}),
          due_date: editBillForm.due_date || null,
          recurring: editBillForm.tipoTempo !== "unica",
          payment_code: editBillForm.payment_code.trim() || null,
          risco: editBillForm.risco,
          duration_months: editBillForm.tipoTempo === "duracao" && (parseInt(editBillForm.durationMonths) || 0) > 0
            ? parseInt(editBillForm.durationMonths)
            : null,
        } as never)
        .eq("id", editBill.id);
      if (error) throw error;
      if (mexeuNoGuardado) await cofre.avisarMarca(0);
      toast({
        title: "Conta atualizada",
        description: `"${editBillForm.name}" foi salva.`,
      });
      setEditBill(null);
      loadFinancialData();
    } catch (error) {
      console.error("Error updating bill:", error);
      toast({ title: "Erro ao atualizar conta", variant: "destructive" });
    }
  };

  const handleToggleBillPaid = (bill: PlannedBill) => runOnce(async () => {
    try {
      const cicloAtual = getBrazilDate().slice(0, 7);
      let update: Record<string, unknown>;
      let titulo: string;
      let descricao: string;
      if (bill.recurring) {
        // Recorrente: "pagar" fecha o ciclo atual e RECOMEÇA na hora — zera o guardado e
        // volta a juntar um pouco por dia até o próximo vencimento. Tocar de novo desfaz.
        // Se a conta tem DURAÇÃO (N meses), conta os ciclos: ao pagar o último, quita de vez.
        const jaPagaCiclo = bill.paid_cycle === cicloAtual;
        const dur = bill.duration_months;
        if (jaPagaCiclo) {
          update = { paid_cycle: null, paid: false, cycles_paid: Math.max(0, (bill.cycles_paid || 0) - 1) };
          titulo = "Pagamento desfeito";
          descricao = `${bill.name} voltou pro ciclo atual`;
        } else {
          const novoCiclos = (bill.cycles_paid || 0) + 1;
          const acabou = dur != null && novoCiclos >= dur;
          if (acabou) {
            update = { paid_cycle: cicloAtual, cycles_paid: novoCiclos, paid: true };
            titulo = "Conta quitada de vez ✓";
            descricao = `${bill.name}: última parcela paga (${novoCiclos}/${dur}). Não volta mais.`;
          } else {
            update = { paid_cycle: cicloAtual, saved_amount: 0, paid: false, cycles_paid: novoCiclos };
            titulo = "Conta paga ✓";
            descricao = dur != null
              ? `${bill.name} paga (${novoCiclos}/${dur}). Guardando pro próximo.`
              : `${bill.name} paga. Já comecei a guardar pro próximo vencimento.`;
          }
        }
      } else {
        // Não recorrente: pagamento único — pago fica pago.
        update = { paid: !bill.paid };
        titulo = bill.paid ? "Conta reaberta" : "Conta quitada ✓";
        descricao = bill.paid ? `${bill.name} voltou para as contas a pagar` : `${bill.name} marcada como paga`;
      }
      const { error } = await supabase.from("planned_bills").update(update as never).eq("id", bill.id);
      if (error) throw error;
      // COFRE: money of a paid bill may still show in the bank for some hours (undoing takes the note back)
      const pagou = bill.recurring ? bill.paid_cycle !== cicloAtual : !bill.paid;
      await cofre.avisarMarca((pagou ? 1 : -1) * Math.min(Number(bill.saved_amount) || 0, Number(bill.amount) || 0), "pagou");
      toast({ title: titulo, description: descricao });
      loadFinancialData();
    } catch (error) {
      console.error("Error toggling bill paid:", error);
      toast({ title: "Erro ao atualizar conta", variant: "destructive" });
    }
  });

  const handleDeleteBill = async (bill: PlannedBill) => {
    if (!confirm(`Tem certeza que deseja excluir a conta "${bill.name}"?`)) return;
    try {
      const { error } = await supabase
        .from("planned_bills")
        .delete()
        .eq("id", bill.id);

      if (error) throw error;

      toast({ title: "Conta removida", description: `"${bill.name}" foi excluída.` });
      loadFinancialData();
    } catch (error) {
      console.error("Error deleting bill:", error);
      toast({ title: "Erro ao remover conta", variant: "destructive" });
    }
  };

  // Copia o código de pagamento (linha digitável do boleto ou chave Pix) pra área
  // de transferência. Usa a Clipboard API async; se não houver (contexto inseguro
  // ou navegador antigo), cai num fallback com <textarea> + execCommand("copy").
  const handleCopyPaymentCode = async (bill: PlannedBill) => {
    const code = (bill.payment_code ?? "").trim();
    if (!code) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement("textarea");
        ta.value = code;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("execCommand copy failed");
      }
      toast({
        title: "Copiado!",
        description: "Cole no seu banco pra pagar.",
      });
    } catch (error) {
      console.error("Error copying payment code:", error);
      toast({
        title: "Não consegui copiar",
        description: "Tente copiar manualmente o código.",
        variant: "destructive",
      });
    }
  };

  // Anexa (ou troca) o boleto/comprovante de uma conta. Sobe pro bucket privado
  // "bill-files" numa pasta com o auth.uid() do usuário (regra do RLS), grava o
  // caminho em planned_bills.file_path e atualiza o estado local.
  const handleUploadBillFile = async (bill: PlannedBill, file: File | null) => {
    if (!user || !file) return;
    setUploadingBillId(bill.id);
    try {
      // Sanitiza o nome: mantém letras/números/ponto/hífen; o resto vira "_"
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const path = `${user.id}/${bill.id}-${Date.now()}-${safeName}`;

      const { error: upErr } = await supabase.storage
        .from("bill-files")
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase
        .from("planned_bills")
        .update({ file_path: path })
        .eq("id", bill.id);
      if (dbErr) throw dbErr;

      setBills((prev) => prev.map((b) => (b.id === bill.id ? { ...b, file_path: path } : b)));
      toast({ title: "Boleto anexado", description: `Arquivo salvo em ${bill.name}.` });
    } catch (error) {
      console.error("Error uploading bill file:", error);
      toast({
        title: "Erro ao anexar boleto",
        description: "Tente novamente mais tarde.",
        variant: "destructive",
      });
    } finally {
      setUploadingBillId(null);
    }
  };

  // Abre/baixa o boleto da conta via URL assinada temporária (válida ~60s).
  const handleViewBillFile = async (bill: PlannedBill) => {
    if (!bill.file_path) return;
    // Abre a aba JÁ no clique (senão o navegador bloqueia o popup depois do await).
    // 28/10: no app da loja não há popup — `window.open("")` virava uma tela branca; lá abre
    // o link no navegador do sistema depois do await.
    const win = ehAppDaLoja() ? null : window.open("", "_blank");
    try {
      const { data, error } = await supabase.storage
        .from("bill-files")
        .createSignedUrl(bill.file_path, 60);
      if (error || !data?.signedUrl) throw error || new Error("Sem URL");
      if (win) {
        win.location.href = data.signedUrl;
      } else if (ehAppDaLoja()) {
        await abrirLinkExterno(data.signedUrl);
      } else {
        // popup bloqueado: clica num link (sem sair do app)
        const a = document.createElement("a");
        a.href = data.signedUrl;
        a.target = "_blank";
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (error) {
      console.error("Error opening bill file:", error);
      if (win) win.close();
      toast({
        title: "Erro ao abrir boleto",
        description: "Não foi possível gerar o link do arquivo.",
        variant: "destructive",
      });
    }
  };

  // Remove o boleto: apaga do Storage e zera file_path (com confirmação).
  const handleRemoveBillFile = async (bill: PlannedBill) => {
    if (!bill.file_path) return;
    if (!confirm(`Remover o boleto anexado de "${bill.name}"?`)) return;
    try {
      const { error: rmErr } = await supabase.storage
        .from("bill-files")
        .remove([bill.file_path]);
      if (rmErr) throw rmErr;

      const { error: dbErr } = await supabase
        .from("planned_bills")
        .update({ file_path: null })
        .eq("id", bill.id);
      if (dbErr) throw dbErr;

      setBills((prev) => prev.map((b) => (b.id === bill.id ? { ...b, file_path: null } : b)));
      toast({ title: "Boleto removido", description: `O arquivo de "${bill.name}" foi excluído.` });
    } catch (error) {
      console.error("Error removing bill file:", error);
      toast({ title: "Erro ao remover boleto", variant: "destructive" });
    }
  };

  const handleAddGoal = () => runOnce(async () => {
    if (!user || !newGoal.name || !newGoal.target_amount) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha o nome e o valor da meta",
        variant: "destructive"
      });
      return;
    }

    try {
      let iconValue = newGoal.icon;
      if (goalImage) {
        const pequena = await reduzirImagem(goalImage, 800);
        const ext = pequena.name.split(".").pop() || "jpg";
        const path = `${user.id}/goals/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("community-media")
          .upload(path, pequena, { upsert: false });
        if (!upErr) {
          iconValue = supabase.storage.from("community-media").getPublicUrl(path).data.publicUrl;
        }
      }

      const { error } = await supabase
        .from("financial_goals")
        .insert({
          user_id: user.id,
          name: newGoal.name,
          target_amount: parseFloat(newGoal.target_amount),
          current_amount: 0,
          deadline: newGoal.deadline || null,
          icon: iconValue,
          status: "active",
          prazo: newGoal.prazo,
        } as any);

      if (error) throw error;

      toast({
        title: "Meta criada!",
        description: `${newGoal.name} adicionada com sucesso`,
      });

      setNewGoal({ name: "", target_amount: "", deadline: "", icon: "🎯", prazo: "medio" });
      setGoalImage(null);
      setGoalImagePreview("");
      setIsAddGoalOpen(false);
      loadFinancialData();
    } catch (error) {
      console.error("Error adding goal:", error);
      toast({
        title: "Erro ao criar meta",
        variant: "destructive"
      });
    }
  });

  // Abrir/salvar edição de meta (sem apagar e recriar).
  const openEditGoal = (goal: Goal) => {
    setEditGoal(goal);
    setEditGoalForm({
      name: goal.name,
      target_amount: String(goal.target_amount),
      prazo: (goal.prazo as "curto" | "medio" | "longo") || "medio",
      deadline: goal.deadline ? goal.deadline.slice(0, 10) : "",
      percentual: goal.percentual_distribuicao ? String(goal.percentual_distribuicao) : "",
    });
  };

  const handleSaveEditGoal = async () => {
    if (!user || !editGoal) return;
    const alvo = parseFloat(editGoalForm.target_amount.replace(",", "."));
    if (!editGoalForm.name.trim() || !alvo || alvo <= 0) {
      toast({ title: "Preencha nome e valor", variant: "destructive" });
      return;
    }
    setSavingEditGoal(true);
    try {
      const { error } = await supabase
        .from("financial_goals")
        .update({
          name: editGoalForm.name.trim(),
          target_amount: alvo,
          prazo: editGoalForm.prazo,
          deadline: editGoalForm.deadline || null,
          percentual_distribuicao: Math.max(0, Math.min(100, parseFloat(editGoalForm.percentual.replace(",", ".")) || 0)),
        } as any)
        .eq("id", editGoal.id);
      if (error) throw error;
      toast({ title: "Meta atualizada", description: editGoalForm.name.trim() });
      setEditGoal(null);
      loadFinancialData();
    } catch (e) {
      toast({ title: "Erro ao salvar", variant: "destructive" });
    } finally {
      setSavingEditGoal(false);
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (!user) return;
    const goal = goals.find(g => g.id === goalId);
    if (!goal) return;
    if (!confirm(`Tem certeza que deseja excluir a meta "${goal.name}"?`)) return;
    try {
      const { error } = await supabase.from("financial_goals").delete().eq("id", goalId);
      if (error) throw error;
      toast({ title: "Meta excluída", description: `A meta "${goal.name}" foi removida com sucesso.` });
      loadFinancialData();
    } catch (error) {
      console.error("Error deleting goal:", error);
      toast({ title: "Erro ao excluir meta", description: "Não foi possível excluir a meta.", variant: "destructive" });
    }
  };

  // Conta os DIAS DE TRABALHO de hoje até o vencimento (inclusive), considerando
  // só os dias da semana em working_days. Sem prazo → fallback grande (30).
  // Sem working_days: usa weekly_work_days pra estimar; senão, dias corridos.
  // "Trabalhou hoje" = registrou venda hoje. Se sim, HOJE conta como dia de trabalho mesmo
  // sendo seu descanso — aí você guarda a parte de hoje e os valores por dia se ajustam sozinhos.
  const trabalhouHoje = (Number(summary.grossToday) || 0) > 0;
  const workingDaysUntil = (dueDateStr: string | null): number => {
    if (!dueDateStr) return 30;

    // Parse ao meio-dia local pra evitar erro de fuso/DST
    const due = new Date(dueDateStr + "T12:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = new Date(due);
    dueDay.setHours(0, 0, 0, 0);

    // Dias corridos de hoje até o vencimento (inclusive)
    const msPerDay = 1000 * 60 * 60 * 24;
    const calendarDays = Math.floor((dueDay.getTime() - today.getTime()) / msPerDay) + 1;

    if (!temEscala) {
      if (weeklyWorkDays > 0) {
        return Math.max(1, Math.ceil(calendarDays * (weeklyWorkDays / 7)));
      }
      return Math.max(1, calendarDays);
    }

    let count = 0;
    const cursor = new Date(today);
    let primeiro = true; // 1ª iteração = hoje
    while (cursor.getTime() <= dueDay.getTime()) {
      // Conta o dia se é dia de trabalho — OU se é HOJE e você trabalhou hoje (mesmo no descanso).
      if (ehDiaTrabalho(cursor) || (primeiro && trabalhouHoje)) count++;
      primeiro = false;
      cursor.setDate(cursor.getDate() + 1);
    }
    return Math.max(1, count);
  };

  // Formata uma Date local como "YYYY-MM-DD" (pra alimentar o workingDaysUntil)
  const toYMD = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // Soma N DIAS DE TRABALHO a uma data (pula os dias de descanso do perfil).
  const somarDiasUteis = (inicio: Date, n: number): Date => {
    const cursor = new Date(inicio);
    cursor.setHours(12, 0, 0, 0);
    if (!temEscala) {
      // Sem escala definida: estima pelos dias por semana (ou dias corridos).
      const fator = weeklyWorkDays > 0 ? 7 / weeklyWorkDays : 1;
      cursor.setDate(cursor.getDate() + Math.ceil(n * fator));
      return cursor;
    }
    let restantes = n;
    let guard = 0;
    while (restantes > 0 && guard < 4000) {
      cursor.setDate(cursor.getDate() + 1);
      if (ehDiaTrabalho(cursor)) restantes--;
      guard++;
    }
    return cursor;
  };

  // Horizonte (em DIAS DE TRABALHO) de cada prazo — vira a data-alvo da meta.
  const horizontePrazo = (p?: string): number => (p === "curto" ? 20 : p === "longo" ? 132 : 66);

  // Data-alvo da meta: a deadline se ela tiver; senão, a data de criação + o horizonte
  // do prazo. É ela que faz o valor por dia ACUMULAR sozinho: se você não guarda hoje,
  // amanhã sobram menos dias pro mesmo "falta" → o valor por dia sobe.
  const fimPrazoMeta = (goal: Goal): string | null => {
    if (goal.deadline) return goal.deadline.slice(0, 10);
    if (!goal.created_at) return null;
    return toYMD(somarDiasUteis(new Date(goal.created_at), horizontePrazo(goal.prazo)));
  };

  // Quanto FALTA e quanto guardar POR DIA DE TRABALHO nessa meta pra bater o prazo.
  // Prazo já vencido (ou sem data) → cobra tudo o quanto antes (1 dia).
  const faltaMeta = (goal: Goal): number =>
    Math.max(0, Number(goal.target_amount) - Number(goal.current_amount));
  const metaRitmoDia = (goal: Goal): number => {
    const falta = faltaMeta(goal);
    if (falta <= 0) return 0;
    const fim = fimPrazoMeta(goal);
    const dias = fim && fim >= getBrazilDate() ? Math.max(1, workingDaysUntil(fim)) : 1;
    return falta / dias;
  };

  // Próximo vencimento "efetivo" da conta: a regra mora em components/financas/proximo-vencimento.ts.
  const nextDueDate = (bill: PlannedBill): Date | null => proximoVencimento(bill);

  // Vencida: COM due_date, ainda não quitada (saved < amount E não paga), e o vencimento
  // já passou. Para RECORRENTE, considera o DIA do vencimento deste mês: se hoje já passou
  // desse dia e o ciclo não foi quitado, está vencida (ex: Mercado dia 10, hoje dia 11).
  const isOverdue = (bill: PlannedBill): boolean => {
    if (!bill.due_date) return false;
    const quitada = bill.paid || Number(bill.saved_amount) >= Number(bill.amount);
    if (quitada) return false;
    if (bill.recurring) {
      // Já paga este ciclo → não está vencida (já está juntando pro próximo mês).
      const cicloAtual = getBrazilDate().slice(0, 7);
      if (bill.paid_cycle === cicloAtual) return false;
      // Vencimento cadastrado ainda no futuro → não venceu (senão um cartão criado hoje
      // com vencimento pro mês que vem já nascia "vencido" só por causa do dia do mês).
      if (bill.due_date > getBrazilDate()) return false;
      const dueDay = Number(bill.due_date.slice(8, 10));
      return new Date().getDate() > dueDay;
    }
    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);
    const due = new Date(bill.due_date + "T12:00:00");
    return due.getTime() < todayMidnight.getTime();
  };

  // Quanto ainda falta guardar pra conta
  const remaining = (bill: PlannedBill): number =>
    Math.max(0, (Number(bill.amount) || 0) - (Number(bill.saved_amount) || 0));

  // Quanto guardar POR DIA DE TRABALHO. Vencida → 0 (já passou o prazo).
  // Senão divide o que falta pelos dias úteis até o próximo vencimento (recorrente rola).
  // Vencida COM plano de quitação (05/10): entra no guardar de hoje dividida até a data do plano.
  const temPlano = (bill: PlannedBill): boolean => Boolean(bill.plano_quitacao_ate) && isOverdue(bill);
  const perDay = (bill: PlannedBill): number => {
    if (temPlano(bill)) return remaining(bill) / Math.max(1, workingDaysUntil(bill.plano_quitacao_ate ?? null));
    if (isOverdue(bill)) return 0;
    const nd = nextDueDate(bill);
    const wd = workingDaysUntil(nd ? toYMD(nd) : null);
    return remaining(bill) / Math.max(1, wd);
  };

  // Snapshot do "a guardar hoje": congela o ALVO no 1º load do dia e carrega o
  // guardado-hoje; reinicia à meia-noite (fuso BR). PRECISA ficar antes do early
  // return abaixo (regras de hooks). Lê o alvo via ref, pois totalGuardarHoje só é
  // calculado mais adiante no render.
  const guardarTargetRef = useRef(0);
  useEffect(() => {
    if (isLoadingData || guardar.carregando) return;
    const hoje = getBrazilDate();
    if (guardar.dia !== hoje) {
      // VIROU O DIA com o app aberto: relê a linha de hoje (que não existe → reinicia).
      void guardar.recarregar();
      return;
    }
    const alvo = guardarTargetRef.current;
    if (guardar.alvo === null) {
      // NOVO DIA (sem linha no banco) → REINICIA limpo: alvo = sugestão de hoje,
      // guardado-hoje = 0. Nada de "saldo adiantado" carregado do dia anterior (isso
      // travava o card em "já guardou tudo"). O que você guardou antes já abateu as
      // contas (bills.saved_amount), então o alvo de hoje já vem menor conforme quita.
      void guardar.setAlvo(alvo);
      return;
    }
    // Mesmo dia: o alvo congela pra não encolher enquanto você guarda. MAS se você
    // ADICIONA uma conta (o alvo ao vivo sobe acima do congelado), atualiza na hora —
    // o congelado só SOBE, nunca desce (descer é o guardar, que já é mostrado à parte).
    const novo = Math.max(guardar.alvo, alvo);
    if (novo - guardar.alvo > 0.005) void guardar.setAlvo(novo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingData, guardar.carregando, guardar.dia, guardar.alvo, ajuste.falta]);

  // COMEMORAÇÃO: quando um objetivo passa a "completed" nesta sessão, mostra o card (1x por objetivo).
  useEffect(() => {
    if (isLoadingData) return;
    const completados = new Set(goals.filter((g) => g.status === "completed").map((g) => g.id));
    if (completadosVistosRef.current === null) {
      completadosVistosRef.current = completados;
      return;
    }
    for (const g of goals) {
      if (g.status !== "completed" || completadosVistosRef.current.has(g.id)) continue;
      let ja = false;
      try { ja = localStorage.getItem(`orbis_obj_comemorado_${g.id}`) === "1"; } catch (e) { avisar.silencioso("finanças: ler comemoração", e); }
      if (!ja) {
        try { localStorage.setItem(`orbis_obj_comemorado_${g.id}`, "1"); } catch (e) { avisar.silencioso("finanças: gravar comemoração", e); }
        setComemorar(g);
        break;
      }
    }
    completadosVistosRef.current = completados;
  }, [goals, isLoadingData]);

  // (o "último guardei" vem do banco via useGuardarDia — o desfazer continua
  // disponível depois de fechar/abrir o app e até em outro aparelho)

  // (o "early return" de auth foi movido pra logo antes do JSX — precisava ficar DEPOIS
  // dos useMemo abaixo pra não quebrar a regra dos hooks)

  // "A guardar hoje" — quanto reservar do líquido de hoje pras metas + contas
  const escaladoHoje = ehDiaTrabalho(new Date());
  // Trabalhou no descanso? Conta como dia de trabalho → guarda a parte de hoje também.
  const todayIsWorkDay = escaladoHoje || trabalhouHoje;
  // Metas ativas que ainda faltam fechar + o ritmo (por dia útil) que cada uma pede.
  const metasAtivasFila = goals.filter((g) => g.status === "active" && faltaMeta(g) > 0.005);
  const metasRitmoTotal = metasAtivasFila.reduce((s, g) => s + metaRitmoDia(g), 0);
  // Parte das METAS no "a guardar hoje":
  //  - modo "sobra" (padrão): R$0 aqui. O "a guardar hoje" é só das CONTAS (a obrigação).
  //    As metas ficam com o que SOBRAR do líquido do dia — mostrado na aba Metas.
  //  - modo "junto": cada meta pede falta ÷ dias úteis restantes do prazo, somado às contas.
  // CAIXINHAS COM % DO LUCRO: cada meta pode ter um % do líquido do dia (a antiga
  // "distribuição automática", agora dentro da própria caixinha). Essas entram no
  // "a guardar hoje" pelo %; as sem % seguem o modo escolhido (sobra × junto).
  const lucroBase = Math.max(0, summary.netToday);
  const pctDe = (g: Goal) => Math.max(0, Math.min(100, Number(g.percentual_distribuicao) || 0));
  const caixinhaShareHoje = (g: Goal) => Math.min((lucroBase * pctDe(g)) / 100, faltaMeta(g));
  const metasComPct = metasAtivasFila.filter((g) => pctDe(g) > 0);
  const metasSemPct = metasAtivasFila.filter((g) => pctDe(g) <= 0);
  const caixinhasShareToday = metasComPct.reduce((s, g) => s + caixinhaShareHoje(g), 0);
  const goalShareToday = caixinhasShareToday + (metasModo === "junto" ? metasSemPct.reduce((s, g) => s + metaRitmoDia(g), 0) : 0);
  // Soma o "por dia" só das contas NÃO pagas e NÃO vencidas (recorrentes entram, pois rolam).
  // Vencida tem perDay = 0, mas filtramos explicitamente pra deixar claro.
  const billsShareToday = todayIsWorkDay
    ? bills.reduce((sum, bill) => {
        const quitada = bill.paid || Number(bill.saved_amount) >= Number(bill.amount);
        if (quitada || (isOverdue(bill) && !temPlano(bill))) return sum;
        return sum + perDay(bill);
      }, 0)
    : 0;
  const totalGuardarHoje = goalShareToday + billsShareToday;

  // SEQUÊNCIA DE DIAS GUARDANDO. Só dias de trabalho contam; descanso não quebra.
  // Hoje entra se já guardou; se ainda não, a sequência é contada até ontem.
  const sequencia = useMemo(() => {
    const ehTrabalho = ehDiaTrabalho;
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hoje = new Date(getBrazilDate() + "T12:00:00");
    const hojeYmd = ymd(hoje);
    const guardouHoje = (diasGuardados[hojeYmd] || 0) > 0;
    // atual: anda pra trás a partir de hoje (ou ontem se hoje ainda não guardou)
    let atual = 0;
    const d = new Date(hoje);
    if (!guardouHoje) d.setDate(d.getDate() - 1);
    for (let i = 0; i < 120; i++) {
      const k = ymd(d);
      if (ehTrabalho(d) || (diasGuardados[k] || 0) > 0) {
        if ((diasGuardados[k] || 0) > 0) atual++;
        else break;
      }
      d.setDate(d.getDate() - 1);
    }
    // recorde: maior sequência nos 90 dias carregados (e o que já ficou salvo no aparelho)
    let recorde = 0;
    let corrida = 0;
    const ini = new Date(hoje);
    ini.setDate(ini.getDate() - 90);
    for (const x = new Date(ini); x.getTime() <= hoje.getTime(); x.setDate(x.getDate() + 1)) {
      const k = ymd(x);
      if (!ehTrabalho(x) && !(diasGuardados[k] || 0)) continue;
      if ((diasGuardados[k] || 0) > 0) { corrida++; recorde = Math.max(recorde, corrida); } else if (k !== hojeYmd) corrida = 0;
    }
    try {
      const salvo = Number(localStorage.getItem(`orbis_fin_recorde_${user?.id}`) || 0);
      recorde = Math.max(recorde, salvo, atual);
      if (user?.id) localStorage.setItem(`orbis_fin_recorde_${user.id}`, String(recorde));
    } catch (e) { avisar.silencioso("finanças: recorde no aparelho", e); }
    // últimos 7 dias de trabalho (inclui hoje por último)
    const ultimos: { k: string; estado: "on" | "miss" | "hoje" }[] = [];
    const y = new Date(hoje);
    while (ultimos.length < 7) {
      const k = ymd(y);
      if (ehTrabalho(y) || (diasGuardados[k] || 0) > 0) {
        const g = (diasGuardados[k] || 0) > 0;
        ultimos.unshift({ k, estado: g ? "on" : k === hojeYmd ? "hoje" : "miss" });
      }
      y.setDate(y.getDate() - 1);
      if (ultimos.length === 0 && hoje.getTime() - y.getTime() > 60 * 86400000) break;
    }
    const jaGuardouAlgumDia = Object.values(diasGuardados).some((v) => v > 0);
    return { atual, recorde, ultimos, guardouHoje, jaGuardouAlgumDia };
  }, [diasGuardados, workingDays, user?.id, folgasMissao]);

  // MÊS BLINDADO: quanto das contas em aberto já está coberto.
  const blindado = useMemo(() => {
    const abertas = bills.filter((b) => !b.paid && (Number(b.amount) || 0) > 0);
    const total = abertas.reduce((s, b) => s + (Number(b.amount) || 0), 0);
    const guardado = abertas.reduce((s, b) => s + Math.min(Number(b.saved_amount) || 0, Number(b.amount) || 0), 0);
    const cobertas = abertas.filter((b) => (Number(b.saved_amount) || 0) >= (Number(b.amount) || 0)).length;
    const pagasCiclo = bills.filter((b) => b.paid || (b.recurring && b.paid_cycle === getBrazilDate().slice(0, 7))).length;
    const pct = total > 0 ? Math.min(100, Math.round((guardado / total) * 100)) : 0;
    return { total, guardado, falta: Math.max(0, total - guardado), cobertas: cobertas + pagasCiclo, contas: abertas.length + pagasCiclo, pct };
  }, [bills]);

  // Alimenta o ref com o alvo do dia. O snapshot é feito por um efeito lá em cima —
  // ANTES do early return — pra respeitar as regras de hooks.
  guardarTargetRef.current = totalGuardarHoje;

  // Grava/atualiza o dia em financas_dias (sequência) — sem travar a tela se falhar.
  const gravarDiaGuardado = (data: string, guardado: number) => {
    if (!user) return;
    setDiasGuardados((m) => ({ ...m, [data]: guardado }));
    (supabase as any)
      .from("financas_dias")
      .upsert({ user_id: user.id, data, guardado: Math.round(guardado * 100) / 100, alvo: Math.round((guardarTargetRef.current || 0) * 100) / 100, updated_at: new Date().toISOString() }, { onConflict: "user_id,data" })
      .then(() => {}, () => {});
  };

  // Soma um depósito ao "guardado hoje" (no banco, por dia no fuso BR). O estado
  // local só muda se gravar; em erro o hook já avisa com toast.
  const registrarGuardadoHoje = async (valor: number): Promise<boolean> => {
    const novo = savedTodayAmount + Math.max(0, valor);
    gravarDiaGuardado(getBrazilDate(), novo);
    return guardar.setGuardado(novo);
  };

  // ALVO do dia (snapshot). O "saldo adiantado" é savedTodayAmount (persiste e é
  // consumido a cada dia que passa, no efeito lá em cima).
  const alvoHoje = targetSnapshot ?? totalGuardarHoje;

  // PROJEÇÃO + crédito da poupança. Cada dia útil tem um alvo (contas amortizadas);
  // o saldo adiantado abate do dia MAIS PRÓXIMO primeiro. O "add-back" devolve o saldo
  // ao cronograma antes de abater concentrado, pra não contar duas vezes (o dinheiro
  // guardado já reduziu as contas). Total ao longo dos dias fica igual; muda só ONDE
  // o alívio aparece → guardar hoje faz o próximo dia cair de verdade, consistente.
  // useMemo: esse loop (dias do mês × contas) rodava em TODO render — inclusive a cada
  // tecla digitada em qualquer modal. Era a maior fonte de lag de digitação da tela.
  const proximosDias = useMemo(() => {
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    // Dias úteis por mês (pra taxa sustentável das contas recorrentes no próximo ciclo).
    const diasUteisPorMes = Math.max(1, Math.round((workingDays && workingDays.length > 0 ? workingDays.length : 6) * 30 / 7));
    // Mostra só de HOJE até o ÚLTIMO DIA do mês atual (não uma lista rolando de 30 dias).
    const ultimoDiaMes = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const diasAteFimMes = Math.max(0, ultimoDiaMes - base.getDate());
    const out: { key: string; label: string; isWork: boolean; isToday: boolean; raw: number; valor: number }[] = [];
    for (let i = 0; i <= diasAteFimMes; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const isToday = i === 0;
      // Hoje conta como trabalho se está na escala OU se você trabalhou hoje (descanso trabalhado).
      const isWork = ehDiaTrabalho(d) || (isToday && trabalhouHoje);
      let raw = 0;
      if (isToday) {
        raw = alvoHoje;
      } else if (isWork) {
        for (const bill of bills) {
          const quitada = bill.paid || Number(bill.saved_amount) >= Number(bill.amount);
          if (quitada) continue;
          if (temPlano(bill)) { if (toYMD(d) <= (bill.plano_quitacao_ate ?? "")) raw += perDay(bill); continue; }
          if (isOverdue(bill)) continue;
          const nd = nextDueDate(bill);
          if (nd && d.getTime() <= nd.getTime()) {
            raw += perDay(bill); // ciclo atual: o que falta ÷ dias úteis até vencer
          } else if (bill.recurring) {
            // Recorrente: passou o vencimento deste mês → rola pro próximo ciclo e mostra
            // a taxa mensal sustentável (valor cheio ÷ dias úteis do mês). Sem dia zerado.
            raw += (Number(bill.amount) || 0) / diasUteisPorMes;
          }
        }
      }
      const label = isToday ? "Hoje" : d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
      out.push({ key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, label, isWork, isToday, raw, valor: 0 });
    }
    // O que você guarda HOJE já abate as contas (bills.saved_amount cai e o perDay dos
    // PRÓXIMOS dias recalcula menor sozinho). Por isso o "guardado hoje" só desconta do
    // PRÓPRIO dia de hoje — descontar também dos dias seguintes seria contar duas vezes
    // (foi esse o bug de "300 antes da meia-noite, 500 depois"). Dias futuros mostram o
    // perDay real do saldo atual das contas.
    for (const x of out) {
      if (!x.isWork) { x.valor = 0; continue; }
      x.valor = x.isToday ? Math.max(0, x.raw - savedTodayAmount) : x.raw;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bills, workingDays, weeklyWorkDays, savedTodayAmount, trabalhouHoje, alvoHoje, folgasMissao]);
  // Hoje e "dia fechado" saem da própria projeção (já com o crédito aplicado).
  const restanteGuardarHoje = proximosDias.find((d) => d.isToday)?.valor ?? Math.max(0, alvoHoje - savedTodayAmount);
  const diaGuardadoFechado = savedToday || (savedTodayAmount > 0 && restanteGuardarHoje <= 0.005);
  const proximoDiaTrabalho = proximosDias.find((d) => !d.isToday && d.isWork);

  // Como a maioria das contas é RECORRENTE (nunca "acaba"), em vez de "livre das contas"
  // mostramos o RITMO SUSTENTÁVEL: quanto guardar por dia útil pra manter tudo em dia.
  // Recorrente = valor cheio ÷ dias úteis do mês; pontual = o que falta ÷ dias até vencer.
  const diasUteisMes = Math.max(1, Math.round((workingDays && workingDays.length > 0 ? workingDays.length : 6) * 30 / 7));
  const ritmoSustentavel = bills
    .filter((b) => !(b.paid || Number(b.saved_amount) >= Number(b.amount)) && (!isOverdue(b) || temPlano(b)))
    .reduce((s, b) => {
      if (temPlano(b)) return s + perDay(b);
      if (b.recurring) return s + (Number(b.amount) || 0) / diasUteisMes;
      const nd = nextDueDate(b);
      return s + (nd ? remaining(b) / Math.max(1, workingDaysUntil(toYMD(nd))) : 0);
    }, 0);

  // Converte N dias ÚTEIS a partir de hoje numa data curta + nome do mês.
  const dataEmDiasUteis = (nDiasUteis: number) => {
    const cur = new Date(); cur.setHours(12, 0, 0, 0);
    let count = 0, guard = 0;
    while (count < nDiasUteis && guard < 4000) {
      cur.setDate(cur.getDate() + 1); guard++;
      if (ehDiaTrabalho(cur)) count++;
    }
    return { data: cur.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), mes: cur.toLocaleDateString("pt-BR", { month: "long" }) };
  };

  // Sobra por dia disponível pras METAS (renda líquida média − o que as contas comem).
  const sobraDiaMetas = Math.max(0, summary.mediaDiariaLiquida - ritmoSustentavel);

  // PLANO das metas: com várias metas dividindo a MESMA sobra, o mais eficiente é fazer
  // UMA DE CADA VEZ, por prioridade (curto → médio → longo; dentro do mesmo, a menor primeiro).
  // Cada meta "começa" quando as anteriores terminam → dá pra recomendar deixar as longas
  // pra um mês mais à frente.
  const planoMetas = useMemo(() => {
    const ordemPrazo: Record<string, number> = { curto: 0, medio: 1, longo: 2 };
    const ativas = goals
      .filter((g) => g.status === "active" && (Number(g.target_amount) - Number(g.current_amount)) > 0.005)
      .map((g) => ({ g, falta: Number(g.target_amount) - Number(g.current_amount) }))
      .sort((a, z) => ((ordemPrazo[a.g.prazo || "medio"] ?? 1) - (ordemPrazo[z.g.prazo || "medio"] ?? 1)) || (a.falta - z.falta));
    const mapa = new Map<string, { ordem: number; total: number; diasInicio: number; diasFim: number | null; dias: number | null }>();
    let acum = 0;
    ativas.forEach((item, i) => {
      const dias = sobraDiaMetas > 0 ? Math.ceil(item.falta / sobraDiaMetas) : null;
      const diasInicio = acum;
      const diasFim = dias !== null ? acum + dias : null;
      mapa.set(item.g.id, { ordem: i + 1, total: ativas.length, diasInicio, diasFim, dias });
      if (dias !== null) acum = diasFim!;
    });
    return mapa;
  }, [goals, sobraDiaMetas]);

  // Metas ORDENADAS na tela pela mesma prioridade do plano (1ª, 2ª, 3ª...). As que já
  // não estão na fila (concluídas / atingidas) vão pro fim.
  const goalsOrdenadas = useMemo(() => [...goals].sort((a, z) => {
    const oa = planoMetas.get(a.id)?.ordem ?? 9999;
    const oz = planoMetas.get(z.id)?.ordem ?? 9999;
    return oa - oz;
  }), [goals, planoMetas]);

  // Totais GUARDADOS — só o que está EM ABERTO, pra bater com o dinheiro que você realmente
  // tem separado. Conta paga sai da conta (o dinheiro já foi usado) → o total cai sozinho.
  // Guardar a mais também entra automático (saved_amount sobe e recalcula aqui).
  const contasGuardado = bills.filter((b) => !b.paid).reduce((s, b) => s + (Number(b.saved_amount) || 0), 0);
  const contasTotal = bills.filter((b) => !b.paid).reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const metasGuardado = goals.filter((g) => g.status === "active").reduce((s, g) => s + (Number(g.current_amount) || 0), 0);
  const metasTotal = goals.filter((g) => g.status === "active").reduce((s, g) => s + (Number(g.target_amount) || 0), 0);

  // Calendário das METAS — CONTAS PRIMEIRO, meta só com a sobra.
  // Pra cada dia útil: sobra = líquido médio do dia − o que precisa guardar de CONTA naquele
  // dia (o mesmo valor do calendário de contas). Só o que sobra vai pra meta. Dia em que a
  // conta come tudo → R$0 pra meta (as metas "começam" quando alivia das contas). A sobra vai
  // acumulando na meta prioritária; quando ela fecha, passa pra próxima. Sem reserva por ora.
  const proximosDiasMetas = useMemo(() => {
    const fila = goalsOrdenadas
      .filter((g) => planoMetas.has(g.id))
      .map((g) => ({ nome: g.name, falta: Math.max(0, Number(g.target_amount) - Number(g.current_amount)) }));
    const ganhoDia = summary.mediaDiariaLiquida;
    let filaIdx = 0;
    let acum = 0;
    return proximosDias.map((dia) => {
      if (!dia.isWork) {
        return { key: dia.key, label: dia.label, isWork: false, isToday: dia.isToday, valor: 0, meta: null as string | null };
      }
      // dia.valor = quanto guardar de CONTA nesse dia (contas primeiro).
      const valor = Math.max(0, ganhoDia - dia.valor);
      const meta = fila[filaIdx]?.nome ?? null;
      if (valor > 0.005 && filaIdx < fila.length) {
        acum += valor;
        while (filaIdx < fila.length && acum >= (fila[filaIdx]?.falta ?? Infinity) - 0.005) {
          acum -= fila[filaIdx]?.falta ?? 0;
          filaIdx++;
        }
      }
      return { key: dia.key, label: dia.label, isWork: true, isToday: dia.isToday, valor, meta };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalsOrdenadas, planoMetas, proximosDias, summary.mediaDiariaLiquida]);
  const temSobraMetas = proximosDiasMetas.some((d) => d.valor > 0.005);
  // Meta que recebe a sobra de hoje (a 1ª da fila de prioridade).
  const metaPrioritaria = goalsOrdenadas.find((g) => planoMetas.get(g.id)?.ordem === 1) ?? null;
  // SOBRA REAL de HOJE pra metas = o líquido de HOJE que ainda sobra depois de reservar a
  // parte das CONTAS de hoje. É o valor concreto que dá pra jogar nas metas agora.
  const sobraMetasHoje = Math.max(0, (Number(summary.netToday) || 0) - restanteGuardarHoje);

  // Faixa de dias úteis "ideal" pra cada prazo (pra avisar quando aperta demais).
  const faixaPrazo = (p?: string) =>
    p === "curto" ? { max: 20, nome: "curto prazo" }
    : p === "longo" ? { max: 100000, nome: "longo prazo" }
    : { max: 66, nome: "médio prazo" }; // médio (default) ~ até 3 meses úteis

  // RECOMENDAÇÃO DE META (cálculo direto). Considera TODAS as metas: com várias, sugere
  // fazer uma de cada vez por prioridade e deixar as longas pra um mês à frente, dizendo
  // quanto guardar por dia. Retorna tom (cor), resumo (linha) e detalhe (abre ao tocar).
  const recomendarMeta = (
    targetAmount: number,
    currentAmount: number,
    prazo?: string | null,
    plano?: { ordem: number; total: number; diasInicio: number; diasFim: number | null; dias: number | null },
  ) => {
    const falta = Math.max(0, (Number(targetAmount) || 0) - (Number(currentAmount) || 0));
    if (falta <= 0) return { tom: "ok" as const, resumo: "Meta atingida! 🎉", detalhe: [] as string[] };

    const ganhoDia = summary.mediaDiariaLiquida;
    if (ganhoDia <= 0) {
      return { tom: "neutro" as const, resumo: "Registre alguns dias de venda que eu calculo o prazo.", detalhe: [] as string[] };
    }
    const fatMes = ganhoDia * diasUteisMes;
    const contasMes = ritmoSustentavel * diasUteisMes;
    const sobraDia = sobraDiaMetas; // renda média − contas (≥ 0)
    const sobraMes = sobraDia * diasUteisMes;
    const base: string[] = [
      `Você fatura, líquido, ~${formatCurrency(fatMes)}/mês (média ~${formatCurrency(ganhoDia)}/dia).`,
      `Suas contas comem ~${formatCurrency(contasMes)}/mês, sobrando ~${formatCurrency(sobraMes)}/mês (~${formatCurrency(sobraDia)}/dia) pra metas.`,
    ];

    if (sobraDia <= 0) {
      return {
        tom: "alerta" as const,
        resumo: "Suas contas consomem quase toda a renda — difícil separar pra essa meta agora.",
        detalhe: [...base, "Pra começar essa meta, aumente o faturamento ou reveja/renegocie contas."],
      };
    }

    // Sozinha (com a sobra cheia) e cenários.
    const soloN = Math.ceil(falta / sobraDia);
    const otimN = Math.ceil(falta / (sobraDia * 1.3));
    const pessN = Math.ceil(falta / (sobraDia * 0.7));

    // Na fila (se houver várias metas), cada uma começa quando as anteriores terminam.
    const multi = !!plano && plano.total > 1;
    const fimN = multi && plano!.diasFim != null ? plano!.diasFim : soloN;
    const inicioN = multi ? plano!.diasInicio : 0;
    const fim = dataEmDiasUteis(fimN);
    const inicio = dataEmDiasUteis(inicioN);

    const fx = faixaPrazo(prazo || undefined);
    const apertou = fimN > fx.max;

    let resumo: string;
    if (multi && plano!.ordem > 1) {
      resumo = `${plano!.ordem}ª de ${plano!.total} metas. Ideal começar ~${inicio.data} e terminar ~${fim.data}.`;
    } else if (apertou) {
      resumo = `Pra ${fx.nome} aperta: leva ~${fimN} dias (${fim.data}).`;
    } else {
      resumo = `Dá pra juntar em ~${fimN} dias (por volta de ${fim.data}).`;
    }

    const detalhe = [
      ...base,
      multi
        ? `Você tem ${plano!.total} metas ativas dividindo essa sobra. Fazendo uma de cada vez (mais rápido), essa é a ${plano!.ordem}ª — comece por volta de ${inicio.mes} (${inicio.data}) e termine ~${fim.data}.`
        : `Guardando ~${formatCurrency(sobraDia)}/dia, junta em ~${soloN} dias.`,
      `Guarde ~${formatCurrency(sobraDia)}/dia quando for a vez dela.`,
      `Cenários (fazendo sozinha): realista ~${soloN} dias · se render mais ~${otimN} · se render menos ~${pessN}.`,
      prazo
        ? (apertou
            ? `Você marcou ${fx.nome}, mas nesse plano fecha em ~${fimN} dias — considere longo prazo ou deixar pra outro mês.`
            : `Você marcou ${fx.nome} — combina com o seu ritmo. 👍`)
        : "Dica: defina curto/médio/longo pra eu avaliar melhor.",
    ];

    return { tom: (apertou ? "alerta" : "ok") as "ok" | "alerta", resumo, detalhe };
  };

  // Ordem de prioridade das contas (1ª, 2ª, 3ª...) — vencidas antes, depois a que vence
  // mais cedo, cartão como desempate. É o mesmo critério que numera os cards e reordena
  // sozinho quando você paga uma conta (a paga sai e a próxima vira a 1ª).
  const contasOrdem = useMemo(() => {
    const ativas = bills
      .filter((b) => !(b.paid || Number(b.saved_amount) >= Number(b.amount)))
      .map((b) => ({
        b,
        over: isOverdue(b),
        dueT: nextDueDate(b)?.getTime() ?? Number.MAX_SAFE_INTEGER,
        cartao: !!(b as { is_credit_card?: boolean }).is_credit_card,
      }))
      .sort((a, z) => (Number(z.over) - Number(a.over)) || (a.dueT - z.dueT) || (Number(z.cartao) - Number(a.cartao)));
    const mapa = new Map<string, { ordem: number; total: number }>();
    ativas.forEach((item, i) => mapa.set(item.b.id, { ordem: i + 1, total: ativas.length }));
    return mapa;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bills]);

  // Contas ORDENADAS na tela pela prioridade acima. As quitadas vão pro fim.
  const billsOrdenadas = useMemo(() => [...bills].sort((a, z) => {
    const oa = contasOrdem.get(a.id)?.ordem ?? 9999;
    const oz = contasOrdem.get(z.id)?.ordem ?? 9999;
    return oa - oz;
  }), [bills, contasOrdem]);

  // "Guardei tudo": guarda a parte de hoje de TODAS as contas e metas de uma vez,
  // e marca "já guardou hoje" (renova amanhã).
  const handleGuardeiTudo = () => runOnce(async (): Promise<boolean> => {
    if (!user || totalGuardarHoje <= 0) return false;
    try {
      let entrouDeVerdade = 0;
      const billDeltas: { id: string; delta: number }[] = [];
      const goalDeltas: { id: string; delta: number; prevStatus: string }[] = [];
      // Calcula tudo primeiro e grava em PARALELO (antes era 1 requisição por conta,
      // em fila — com 10 contas a ação demorava segundos e parecia travada).
      const billWrites: PromiseLike<unknown>[] = [];
      for (const bill of bills) {
        const quitada = bill.paid || Number(bill.saved_amount) >= Number(bill.amount);
        if (quitada || (isOverdue(bill) && !temPlano(bill)) || !todayIsWorkDay) continue;
        const add = perDay(bill);
        if (add > 0) {
          billWrites.push(
            supabase
              .from("planned_bills")
              .update({ saved_amount: somarNaConta(bill, add) })
              .eq("id", bill.id),
          );
          entrouDeVerdade += add;
          billDeltas.push({ id: bill.id, delta: somarNaConta(bill, add) - marcadoNaConta(bill) });
        }
      }
      await Promise.all(billWrites);
      // METAS: só entram no "Guardei tudo" no modo "junto" — aí cada uma recebe o ritmo
      // do dia (falta ÷ dias úteis restantes do prazo), sem passar do que falta.
      // No modo "sobra" as metas NÃO entram aqui: elas ficam com o que sobrar do dia,
      // guardado pelo botão da aba Metas (contas primeiro).
      {
        const goalWrites: PromiseLike<unknown>[] = [];
        for (const goal of metasAtivasFila) {
          const temPct = pctDe(goal) > 0;
          if (!temPct && metasModo !== "junto") continue;
          const share = temPct ? caixinhaShareHoje(goal) : Math.min(metaRitmoDia(goal), faltaMeta(goal));
          if (share > 0.005) {
            const newAmount = Number(goal.current_amount) + share;
            goalWrites.push(
              supabase
                .from("financial_goals")
                .update({ current_amount: somarNaMeta(goal, share), status: newAmount >= Number(goal.target_amount) ? "completed" : "active" })
                .eq("id", goal.id),
            );
            entrouDeVerdade += share;
            goalDeltas.push({ id: goal.id, delta: somarNaMeta(goal, share) - marcadoNaMeta(goal), prevStatus: goal.status });
          }
        }
        await Promise.all(goalWrites);
      }
      // (Rick, 10/09) "Guardou X" é o que REALMENTE entrou nas contas e caixinhas —
      // antes somava o alvo do dia (ex.: R$ 1.280) mesmo quando uma conta vencida
      // ficava de fora e só R$ 380 eram creditados. Se nada entrou, fecha o dia
      // com o alvo (comportamento antigo) pra não travar o botão.
      const savedHojeDelta = entrouDeVerdade > 0.005 ? entrouDeVerdade : (restanteGuardarHoje > 0 ? restanteGuardarHoje : totalGuardarHoje);
      await registrarGuardadoHoje(savedHojeDelta);
      // Marca "já guardou hoje" + persiste o "último guardei" no banco pra o botão de
      // desfazer sobreviver a fechar/abrir o app (e a trocar de aparelho).
      await guardar.marcarSalvo({ billDeltas, goalDeltas, savedHojeDelta });
      await cofre.avisarMarca(entrouDeVerdade);
      toastDesfazer("Valor registrado ✓", `${formatCurrency(savedHojeDelta)} guardado.`, async () => { await handleDesfazerGuardei(); });
      loadFinancialData();
      return true;
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
      return false;
    }
  });

  // DESFAZER o último "Guardei tudo": tira das contas/metas exatamente o que foi somado
  // e reverte o "guardado hoje". Só funciona na mesma sessão (não sobrevive a recarregar).
  const handleDesfazerGuardei = () => runOnce(async () => {
    if (!user) return;
    try {
      // Se ainda tenho os deltas do clique (mesma sessão / mesmo dia), reverto no banco
      // exatamente o que foi somado. Se não tenho (ex.: cliquei antes do app atualizar),
      // só zero o "guardou hoje" local — o valor no banco já é o que a pessoa realmente tem.
      let novoSaved = 0;
      if (ultimoGuardei) {
        const writes: PromiseLike<unknown>[] = [];
        for (const { id, delta } of ultimoGuardei.billDeltas) {
          const bill = contasMarcadas.find((b) => b.id === id);
          if (bill) {
            writes.push(
              supabase
                .from("planned_bills")
                .update({ saved_amount: Math.max(0, Number(bill.saved_amount) - delta) })
                .eq("id", id),
            );
          }
        }
        for (const { id, delta, prevStatus } of ultimoGuardei.goalDeltas) {
          const goal = metasMarcadas.find((g) => g.id === id);
          if (goal) {
            writes.push(
              supabase
                .from("financial_goals")
                .update({ current_amount: Math.max(0, Number(goal.current_amount) - delta), status: prevStatus || "active" })
                .eq("id", id),
            );
          }
        }
        await Promise.all(writes);
        novoSaved = Math.max(0, savedTodayAmount - ultimoGuardei.savedHojeDelta);
        await cofre.avisarMarca(-ultimoGuardei.savedHojeDelta);
      }
      gravarDiaGuardado(getBrazilDate(), novoSaved);
      // Reabre o dia no banco: guardado revertido, "já salvou" e "último guardei" limpos.
      await guardar.desfazerSalvo(novoSaved);
      toast({ title: "Desfeito", description: "O 'guardei tudo' foi revertido." });
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao desfazer", variant: "destructive" });
    }
  });

  // "Guardei outro valor": distribui o valor informado (a mais OU a menos que o
  // sugerido) proporcionalmente entre metas e contas, e diz quanto ainda falta.
  const handleGuardeiValor = () => runOnce(async () => {
    const value = parseFloat(customSaveValue.replace(",", "."));
    if (!user || totalGuardarHoje <= 0 || isNaN(value) || value <= 0) {
      toast({ title: "Valor inválido", description: "Digite um valor maior que zero", variant: "destructive" });
      return;
    }
    const factor = value / totalGuardarHoje; // usado só na parte das metas
    const billPortion = value * (billsShareToday / totalGuardarHoje);
    try {
      // Contas: paga em cascata (vencimento mais próximo primeiro).
      let entrou = (await distribuirGuardado(billPortion)).entrou;
      // Metas: mesma regra do "Guardei tudo" — só no modo "junto", proporcional ao que
      // foi guardado (factor) e sem passar do que falta.
      if (metasModo === "junto") {
        for (const goal of metasAtivasFila) {
          const share = Math.min(metaRitmoDia(goal) * factor, faltaMeta(goal));
          if (share > 0.005) {
            const newAmount = Number(goal.current_amount) + share;
            await supabase
              .from("financial_goals")
              .update({ current_amount: somarNaMeta(goal, share), status: newAmount >= Number(goal.target_amount) ? "completed" : "active" })
              .eq("id", goal.id);
            entrou += share;
          }
        }
      }
      // Soma ao "guardado hoje": o card passa a mostrar o ALVO DO DIA − o que já foi
      // guardado (ex.: 602 − 392 = 210). Não cobra o restante amortizado no mesmo dia;
      // reinicia à meia-noite com o valor recalculado.
      await registrarGuardadoHoje(value);
      await cofre.avisarMarca(entrou);
      setCustomSaveOpen(false);
      setCustomSaveValue("");
      const restanteAgora = Math.max(0, alvoHoje - (savedTodayAmount + value));
      toast({
        title: "✓ Guardado!",
        description: restanteAgora > 0.005
          ? `${formatCurrency(value)} guardado. Falta ${formatCurrency(restanteAgora)} pra hoje.`
          : `${formatCurrency(value)} guardado — dia fechado! Reinicia amanhã.`,
      });
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  });

  // CASCATA: guardar paga o VENCIMENTO MAIS PRÓXIMO primeiro (não divide igual entre
  // todas). Assim os dias mais perto caem mais quando você guarda, de forma consistente
  // (vem do estado real das contas) e financeiramente esperta (quita o que vence antes).
  const distribuirGuardado = async (value: number): Promise<{ tocadas: string[]; entrou: number }> => {
    const tocadas: string[] = [];
    let restante = value;
    // Inclui VENCIDAS e paga elas primeiro: como a vencida tem vencimento no passado, ela
    // já entra no topo do sort por data (menor timestamp). Assim o dinheiro guardado quita
    // primeiro o que está atrasado (ex: o mercado), depois o vencimento mais próximo.
    const ativas = bills
      .filter((b) => !(b.paid || Number(b.saved_amount) >= Number(b.amount)))
      .map((b) => ({ b, over: isOverdue(b), due: nextDueDate(b)?.getTime() ?? Number.MAX_SAFE_INTEGER, falta: remaining(b) }))
      .sort((a, z) => (Number(z.over) - Number(a.over)) || (a.due - z.due));
    for (const item of ativas) {
      if (restante <= 0.005) break;
      const add = Math.min(restante, item.falta);
      if (add > 0) {
        await supabase
          .from("planned_bills")
          .update({ saved_amount: somarNaConta(item.b, add) })
          .eq("id", item.b.id);
        tocadas.push(item.b.id);
        restante -= add;
      }
    }
    return { tocadas, entrou: value - restante };
  };

  // Distribui um valor SÓ nas contas vencidas (mais antiga primeiro), até acabar o valor.
  const distribuirVencidas = async (value: number): Promise<number> => {
    let restante = value;
    const vencidas = overdueBills
      .map((b) => ({ b, falta: remaining(b) }))
      .sort((a, z) => (a.b.due_date || "").localeCompare(z.b.due_date || ""));
    for (const item of vencidas) {
      if (restante <= 0.005) break;
      const add = Math.min(restante, item.falta);
      if (add > 0) {
        await supabase
          .from("planned_bills")
          .update({ saved_amount: somarNaConta(item.b, add) })
          .eq("id", item.b.id);
        restante -= add;
      }
    }
    return value - restante;
  };

  // ===== PLANEJAR (05/10): ações com "Desfazer" =====
  // Foto do antes (contas, metas, guardado de hoje): desfazer = voltar exatamente a ela.
  const fotoAntes = () => ({
    contas: new Map(contasMarcadas.map((b) => [b.id, { saved_amount: Number(b.saved_amount) || 0, paid: b.paid, paid_cycle: b.paid_cycle ?? null, cycles_paid: b.cycles_paid ?? 0 }])),
    metas: new Map(metasMarcadas.map((g) => [g.id, { current_amount: Number(g.current_amount) || 0, status: g.status }])),
    guardadoHoje: savedTodayAmount,
  });
  const voltarFoto = async (foto: ReturnType<typeof fotoAntes>, contaIds: string[], metaIds: string[], hoje: boolean, marca: { valor: number; motivo: "guardou" | "pagou" }) => {
    const writes: PromiseLike<unknown>[] = [];
    for (const id of contaIds) {
      const a = foto.contas.get(id);
      if (a) writes.push(supabase.from("planned_bills").update(a as never).eq("id", id));
    }
    for (const id of metaIds) {
      const a = foto.metas.get(id);
      if (a) writes.push(supabase.from("financial_goals").update(a).eq("id", id));
    }
    await Promise.all(writes);
    if (hoje) {
      gravarDiaGuardado(getBrazilDate(), foto.guardadoHoje);
      await guardar.setGuardado(foto.guardadoHoje);
    }
    await cofre.avisarMarca(-marca.valor, marca.motivo);
    toast({ title: "Desfeito" });
    loadFinancialData();
  };
  const toastDesfazer = (titulo: string, descricao: string | undefined, desfazer: () => Promise<void>) => {
    toast({ title: titulo, description: descricao, action: <ToastAction altText="Desfazer" onClick={() => void desfazer()}>Desfazer</ToastAction> });
  };

  // "Registrar outro valor" (hoje, um dia da lista ou um dia anterior).
  const registrarValor = async (valor: number, dia: DiaAlvo): Promise<boolean> => {
    if (!user || !(valor > 0)) return false;
    const foto = fotoAntes();
    const r = await runOnce(async () => {
      const metasTocadas: string[] = [];
      let paraContas = valor;
      let entrou = 0;
      // hoje, com metas no modo "junto": mesma divisão do "Guardei" (contas × metas)
      if (dia.isToday && totalGuardarHoje > 0 && metasModo === "junto") {
        paraContas = valor * (billsShareToday / totalGuardarHoje);
        const factor = valor / totalGuardarHoje;
        for (const goal of metasAtivasFila) {
          const share = Math.min(metaRitmoDia(goal) * factor, faltaMeta(goal));
          if (share > 0.005) {
            const novo = Number(goal.current_amount) + share;
            await supabase.from("financial_goals")
              .update({ current_amount: somarNaMeta(goal, share), status: novo >= Number(goal.target_amount) ? "completed" : "active" })
              .eq("id", goal.id);
            entrou += share;
            metasTocadas.push(goal.id);
          }
        }
      }
      const nasContas = await distribuirGuardado(paraContas);
      entrou += nasContas.entrou;
      if (dia.isToday) await registrarGuardadoHoje(valor);
      else if (dia.data) gravarDiaGuardado(dia.data, (diasGuardados[dia.data] || 0) + valor);
      await cofre.avisarMarca(entrou);
      return { contasTocadas: nasContas.tocadas, metasTocadas, entrou };
    }).catch(() => null);
    if (!r) { toast({ title: "Erro ao guardar", variant: "destructive" }); return false; }
    const restanteAgora = Math.max(0, alvoHoje - (savedTodayAmount + valor));
    toastDesfazer(
      "Valor registrado ✓",
      dia.isToday
        ? (restanteAgora > 0.005 ? `${formatCurrency(valor)} guardado. Falta ${formatCurrency(restanteAgora)} pra hoje.` : `${formatCurrency(valor)} guardado. Dia fechado.`)
        : `${formatCurrency(valor)} em ${dia.label}.`,
      () => voltarFoto(foto, r.contasTocadas, r.metasTocadas, dia.isToday, { valor: r.entrou, motivo: "guardou" }),
    );
    loadFinancialData();
    return true;
  };

  // "Paguei" na linha da conta / "Marcar como paga" na vencida.
  const marcarPaga = async (id: string): Promise<boolean> => {
    const b = bills.find((x) => x.id === id);
    if (!b) return false;
    const foto = fotoAntes();
    const ok = await runOnce(async () => {
      const cicloAtual = getBrazilDate().slice(0, 7);
      let update: Record<string, unknown>;
      if (b.recurring) {
        if (b.paid_cycle === cicloAtual) return true;
        const novo = (b.cycles_paid || 0) + 1;
        update = b.duration_months != null && novo >= b.duration_months
          ? { paid_cycle: cicloAtual, cycles_paid: novo, paid: true }
          : { paid_cycle: cicloAtual, saved_amount: 0, paid: false, cycles_paid: novo };
      } else {
        update = { paid: true };
      }
      const { error } = await supabase.from("planned_bills").update(update as never).eq("id", id);
      return !error;
    });
    if (!ok) { toast({ title: "Não deu pra marcar como paga", description: "Tenta de novo.", variant: "destructive" }); return false; }
    const usado = Math.min(Number(b.saved_amount) || 0, Number(b.amount) || 0);
    await cofre.avisarMarca(usado, "pagou");
    toastDesfazer("Conta marcada como paga", b.name, () => voltarFoto(foto, [id], [], false, { valor: usado, motivo: "pagou" }));
    window.setTimeout(() => { void loadFinancialData(); }, 900);
    return true;
  };

  // Plano de quitação das vencidas: N dias úteis contando hoje (se hoje é dia de trabalho).
  const fimEmDiasUteis = (n: number): Date => {
    const hoje = new Date();
    hoje.setHours(12, 0, 0, 0);
    if (todayIsWorkDay) return n <= 1 ? hoje : somarDiasUteis(hoje, n - 1);
    return somarDiasUteis(hoje, n);
  };
  const simularPlano = (falta: number, dias: number) => ({
    porDia: falta / Math.max(1, dias),
    quita: fimEmDiasUteis(dias).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
  });
  const usarPlano = async (ids: string[], dias: number): Promise<boolean> => {
    const ate = toYMD(fimEmDiasUteis(dias));
    const { error } = await supabase.from("planned_bills").update({ plano_quitacao_dias: dias, plano_quitacao_ate: ate } as never).in("id", ids);
    if (error) {
      avisar.silencioso("finanças: salvar plano de quitação", error);
      toast({ title: "Não deu pra salvar o plano", description: "Tenta de novo.", variant: "destructive" });
      return false;
    }
    toast({ title: "Plano ativo", description: `Entra no guardar de hoje até ${ate.slice(8, 10)}/${ate.slice(5, 7)}.` });
    loadFinancialData();
    return true;
  };

  // "Guardar pra quitar vencidas": o valor informado vai 100% pras atrasadas.
  const handleGuardarVencidas = async () => {
    const value = parseFloat(vencidasSaveValue.replace(",", "."));
    if (!user || isNaN(value) || value <= 0) {
      toast({ title: "Valor inválido", description: "Digite um valor maior que zero", variant: "destructive" });
      return;
    }
    try {
      await cofre.avisarMarca(await distribuirVencidas(value));
      setVencidasSaveOpen(false);
      setVencidasSaveValue("");
      toast({ title: "✓ Guardado nas vencidas!", description: "O valor foi pra quitar o que está atrasado." });
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  };

  // Registrar "guardei X" no dia selecionado na lista de próximos dias. Paga em cascata
  // (vencimento mais próximo primeiro). Se for hoje, conta no "guardado hoje".
  const handleGuardarNoDia = async () => {
    const value = parseFloat(diaSaveValue.replace(",", "."));
    if (!user || isNaN(value) || value <= 0) {
      toast({ title: "Valor inválido", description: "Digite um valor maior que zero", variant: "destructive" });
      return;
    }
    try {
      await cofre.avisarMarca((await distribuirGuardado(value)).entrou);
      // Só conta no "guardado hoje" se o dia selecionado for HOJE. Dia anterior/outro só
      // abate as contas (senão inflava o buffer de hoje com um lançamento retroativo).
      if (diaSave?.isToday) await registrarGuardadoHoje(value);
      const label = diaSave?.label || "hoje";
      setDiaSave(null);
      setDiaSaveValue("");
      toast({ title: "✓ Guardado!", description: `${formatCurrency(value)} registrado (${label}).` });
      loadFinancialData();
    } catch {
      toast({ title: "Erro ao guardar", variant: "destructive" });
    }
  };

  // Contas vencidas (não recorrentes que passaram do prazo e não estão quitadas)
  const overdueBills = bills.filter((bill) => isOverdue(bill));
  const vencidasTotal = overdueBills.reduce((sum, bill) => sum + remaining(bill), 0);
  // Rótulo/cor do risco de atrasar (Alto = juros/negativação rápido → prioridade).
  const riscoInfo = (r?: string) =>
    r === "alto" ? { label: "Risco alto", cls: "bg-destructive/15 text-destructive border-destructive/40" }
    : r === "baixo" ? { label: "Risco baixo", cls: "bg-muted text-muted-foreground border-border" }
    : { label: "Risco médio", cls: "bg-amber-500/15 text-amber-600 border-amber-500/40" };
  // Vencidas ordenadas por RISCO (alto primeiro), depois pela mais antiga.
  const ordemRisco: Record<string, number> = { alto: 0, medio: 1, baixo: 2 };
  const overdueBillsOrdenadas = [...overdueBills].sort(
    (a, z) => ((ordemRisco[a.risco || "medio"] ?? 1) - (ordemRisco[z.risco || "medio"] ?? 1)) || (a.due_date || "").localeCompare(z.due_date || ""),
  );
  // Contas "apertadas": vencem em poucos dias úteis e ainda falta bastante — são elas que
  // inflam o "a guardar hoje". Listamos pra avisar o porquê do valor alto.
  // Lista ÚNICA de contas urgentes: as que vencem HOJE (pague hoje pra não pegar juros)
  // + as "apertadas" (vencem em poucos dias úteis e ainda falta juntar → inflam o "a guardar").
  // Cada conta entra UMA vez (a que vence hoje não se repete no "apertadas"). Ordena:
  // vence hoje primeiro, depois pelas que vencem mais cedo, depois pela maior falta.
  const contasUrgentes = bills
    .filter((b) => !(b.paid || Number(b.saved_amount) >= Number(b.amount)) && !isOverdue(b))
    .map((b) => {
      const nd = nextDueDate(b);
      const wd = workingDaysUntil(nd ? toYMD(nd) : null);
      const venceHoje = nd != null && toYMD(nd) === getBrazilDate();
      return { b, wd, falta: remaining(b), venceHoje };
    })
    .filter((x) => x.venceHoje || (x.wd <= 2 && x.falta > 20))
    .sort((a, z) => (Number(z.venceHoje) - Number(a.venceHoje)) || (a.wd - z.wd) || (z.falta - a.falta));
  const venceHojeCount = contasUrgentes.filter((x) => x.venceHoje).length;

  // COFRE: the notice. "Before" = the plan with what was missing the last time the person looked.
  const porDiaDe = (lista: PlannedBill[]) => lista.reduce((t, b) => {
    const quitada = b.paid || Number(b.saved_amount) >= Number(b.amount);
    return quitada || (isOverdue(b) && !temPlano(b)) ? t : t + perDay(b);
  }, 0);
  const faltaVista = cofre.cofre?.falta_vista ?? 0;
  const mudouCofre = useMemo(() => {
    if (!cofre.cofre || !cofre.leitura || cofre.leitura.saldo === null) return null;
    const antes = aplicarCofre(contasMarcadas, metasMarcadas, Math.max(0, ajuste.marcado - faltaVista), (b) => proximoVencimento(b)?.getTime() ?? null);
    return { saldoAntes: cofre.cofre.saldo_visto, saldo: cofre.leitura.saldo, falta: ajuste.falta, contas: [antes.nasContas, ajuste.nasContas] as [number, number],
      objetivos: [antes.nosObjetivos, ajuste.nosObjetivos] as [number, number], porDia: [porDiaDe(antes.contas), porDiaDe(ajuste.contas)] as [number, number] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cofre.cofre, cofre.leitura, ajuste, faltaVista]);
  // after "Usei pra pagar uma conta" the notice waits for the lists to come back from the database
  const [avisoEsperando, setAvisoEsperando] = useState<PlannedBill[] | null>(null);
  const avisoCofre = !isLoadingData && !!mudouCofre && !escolherCofre && avisoEsperando !== contasMarcadas
    && !!cofre.cofre && !!cofre.leitura && deveAvisar(cofre.cofre, cofre.leitura, ajuste.falta);
  const lembrarCofre = !isLoadingData && contasMarcadas.length + metasMarcadas.length > 0 && !!cofre.cofre && !!cofre.leitura && deveLembrar(cofre.cofre, cofre.leitura, ajuste.falta);
  useEffect(() => {
    if (lembrarCofre) cofre.ciente.mutate({ falta: ajuste.falta, saldo: cofre.leitura?.saldo ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lembrarCofre, ajuste.falta, cofre.leitura?.saldo]);
  const cabeNoPlano = bills.reduce((t, b) => t + (b.paid ? 0 : remaining(b)), 0) + goals.reduce((t, g) => t + (g.status === "active" ? faltaMeta(g) : 0), 0);
  const faixaCofre = cofre.cofre && cofre.leitura ? (
    <FaixaCofre cofre={cofre.cofre} leitura={cofre.leitura} marcado={ajuste.marcado} nasContas={ajuste.nasContas} nosObjetivos={ajuste.nosObjetivos} cabe={cabeNoPlano}
      desconectado={cofre.desconectado} onAbrir={() => setEscolherCofre(true)} onAutorizar={() => navigate("/verificar")} onGuardarSobra={(v) => void handleGuardarSobraCofre(v)} />
  ) : null;

  // Auth gate (movido pra cá — depois de TODOS os hooks/useMemo, antes do JSX).
  if (loading || !user) {
    return null;
  }

  // Peças que aparecem em mais de uma aba (ou mudam de lugar) — 04/10.
  // PARA RESOLVER (Resumo): vencidas primeiro; sem vencida, o que vence hoje.
  const pendencia = (() => {
    if (overdueBillsOrdenadas.length > 0) {
      const b = overdueBillsOrdenadas[0]!;
      const nd = nextDueDate(b);
      const n = nd ? diasAte(toYMD(nd)) : null;
      return {
        vencidas: true, qtd: overdueBills.length, total: vencidasTotal, bill: b,
        principal: { nome: b.name, valor: remaining(b), texto: n != null && n < 0 ? `venceu há ${-n} ${-n === 1 ? "dia" : "dias"}` : "vencida" },
      };
    }
    const hoje = contasUrgentes.filter((x) => x.venceHoje);
    if (hoje.length > 0) {
      const x = hoje[0]!;
      return {
        vencidas: false, qtd: hoje.length, total: hoje.reduce((t, y) => t + y.falta, 0), bill: x.b,
        principal: { nome: x.b.name, valor: x.falta, texto: "vence hoje" },
      };
    }
    return null;
  })();

  return (
    <div className="space-y-4 md:space-y-6 pb-4 md:pb-8">
      <FirstTimeCard tela="financas" userId={user?.id} />

      {/* Cabeçalho: no Resumo, saudação com nome e foto (04/12); nas outras abas, o título de sempre */}
      {aba === "resumo" ? (
        <div className="mx-auto w-full max-w-[560px]"><TopoResumo nome={contaQ.data?.conta.nickname} foto={avatarThumb(contaQ.data?.conta.avatar_url, 96)}
          direita={!isLoadingData && trabalhouHoje ? (
            <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap" style={{ border: "1px solid rgba(61,214,140,.3)", color: "#3DD68C", background: "#0e0e10" }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: "#3DD68C" }} />
              vendeu hoje
            </span>
          ) : undefined} /></div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: "#1a1305", border: "1px solid #3a2f0c" }}>
              <Wallet className="w-5 h-5" style={{ color: "#F5B800" }} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[22px] font-black text-foreground tracking-tight leading-none">Finanças</h1>
              <p className="text-xs text-muted-foreground mt-1 truncate">
                {(() => { const d = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }); return d.charAt(0).toUpperCase() + d.slice(1); })()}
              </p>
            </div>
          </div>
          {!isLoadingData && trabalhouHoje && (
            <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap" style={{ border: "1px solid rgba(61,214,140,.3)", color: "#3DD68C", background: "#0e0e10" }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: "#3DD68C" }} />
              vendeu hoje
            </span>
          )}
        </div>
      )}


      <AbasNav aba={aba} onAba={irAba} comBanco={comBanco} bancosTravado={essencialTravado} bancosVazio={proSemBanco} />

      {/* 04/10: "pra que serve cada conta" mora no Vender. Aqui só o lembrete, se faltar. */}
      {casa?.precisa_papel && (
        <button type="button" onClick={() => navigate("/verificar")}
          className="w-full rounded-[14px] px-3.5 py-2.5 flex items-center gap-2.5 text-left active:opacity-70"
          style={{ background: "#1a1305", border: "1px solid rgba(245,184,0,.4)" }}>
          <span className="flex-1 min-w-0 text-[12.5px] font-bold" style={{ color: "#e9e4d8" }}>
            Falta dizer quais bancos são de <b style={{ color: "#F5B800" }}>trabalho</b>. Até lá, o Pix deles não conta como venda.
          </span>
          <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "#F5B800" }} />
        </button>
      )}

      {/* RESUMO (redesign 28/11/2026): dinheiro → prioridade → meu negócio → fôlego → fluxo de caixa.
          Mesmos dados e ações de antes; só a ordem e o visual mudaram. */}
      {aba === "resumo" && (
        <div className="mx-auto w-full max-w-[560px] flex flex-col gap-4">
          {/* 04/12 premium: saldo → entradas/saídas de hoje → Mês Blindado → VANT percebeu.
              Below, unchanged: para resolver, meu negócio, resultado de caixa, fôlego, fluxo de caixa. */}
          {comBanco && casa && saldoC && (
            <SaldoHero h={casa} c={saldoC} oculto={ocultarValores} onOcultar={alternarOcultar} onVerBancos={() => irAba("bancos")} />
          )}
          {casa && !comBanco && (
            <ConviteBanco onLigar={() => navigate("/verificar")} texto="Saldo, fôlego e gastos aparecem aqui sozinhos, sem digitar nada." />
          )}
          {!casa && isLoadingData && <EsqueletoResumo rotulo="Saldo disponível" />}

          {comBanco && casa && (
            <MovimentoHojeCard
              carregando={movHojeQ.isLoading}
              erro={movHojeQ.isError}
              entradas={movHojeQ.data?.entradas ?? 0}
              saidas={movHojeQ.data?.saidas ?? 0}
              qtd={movHojeQ.data?.qtd ?? 0}
              oculto={ocultarValores}
              parcial={!!saldoC?.conferido && saldoC.parcial}
            />
          )}

          <MesBlindadoResumo
            mes={mesBlindado(bills)}
            oculto={ocultarValores}
            carregando={guardarCarregando}
            temPlanejamento={bills.length > 0 || goals.length > 0}
            diaFechado={diaGuardadoFechado}
            diaDeTrabalho={todayIsWorkDay}
            restante={restanteGuardarHoje}
            contas={billsShareToday}
            objetivos={goalShareToday}
            guardouHoje={savedTodayAmount}
            sequencia={isLoadingData ? 0 : sequencia.atual}
            pctDoLucro={!diaGuardadoFechado && summary.netToday > 0 && alvoHoje > 0 ? Math.min(999, Math.round((alvoHoje / summary.netToday) * 100)) : null}
            podeDesfazer={!guardarCarregando && Boolean(ultimoGuardei) && !diaGuardadoFechado}
            onGuardei={handleGuardeiTudo}
            onDesfazer={handleDesfazerGuardei}
            onPlanejar={() => irAba("planejar")}
            onProgresso={() => {
              irAba("planejar");
              setTimeout(() => document.getElementById("planejar-contas")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
            }}
          />

          {(() => {
            const a = analiseResumoQ.data;
            if (!a?.tem_dados) return null;
            const refs = Object.fromEntries((a.categorias ?? []).map((c) => [c.categoria, c]));
            const alerta = alertasValidos(a.alertas ?? [], refs)[0];
            if (!alerta) return null;
            const ref = refs[alerta.categoria];
            return <VantPercebeuResumo alerta={alerta} teto={ref?.tem_teto ? ref.normal : undefined} oculto={ocultarValores} onVer={() => irAba("raiox")} />;
          })()}

          {!isLoadingData && pendencia && (
            <ParaResolver
              qtd={pendencia.qtd}
              total={pendencia.total}
              vencidas={pendencia.vencidas}
              principal={pendencia.principal}
              onResolver={() => (pendencia.vencidas ? openDeposit({ kind: "bill", bill: pendencia.bill }, remaining(pendencia.bill)) : setContaSheet(pendencia.bill.id))}
              onVerContas={() => irAba("planejar")}
            />
          )}

          <SecaoResumo titulo="Meu negócio" lado={mesDoResumo()} />
          {coreQ.data ? (
            <>
              <MeuNegocioCore f={coreQ.data} userId={user?.id} hoje={{ vendidoHoje: summary.grossToday, fiadoHoje: summary.debtToday }} />
              <ResultadoCaixa f={coreQ.data} />
            </>
          ) : (
          <MeuNegocio
            carregando={isLoadingData || coreQ.isLoading}
            faturamento={Number(summary.totalProfit) || 0}
            lucro={summary.monthlyNetProfit}
            vendidoHoje={summary.grossToday}
            lucroHoje={summary.netToday}
            mediaDiaria={summary.mediaDiariaLiquida}
            fiadoHoje={summary.debtToday}
          />
          )}

          {comBanco && casa && <FolegoFinanceiro h={casa} parcial={!!saldoC?.conferido && saldoC.parcial} onPlanejar={() => irAba("planejar")} />}
          {comBanco && casa && <FluxoDeCaixa h={casa} mes={mesDoResumo()} onVer={() => irAba("raiox")} />}
        </div>
      )}

      {/* only with a bank: without one the tab exists only for Essencial, as the Pro lock (below) */}
      {aba === "bancos" && !comBanco && proSemBanco && <PrimeiroBanco email={user?.email} />}
      {aba === "bancos" && casa && comBanco && (
        <>
          {/* BANCOS (redesign 28/11/2026): saldo → contas de trabalho → pessoais → conectar → organização → reserva */}
          <BancosAba h={casa} userId={user?.id} email={user?.email} onGerenciar={() => navigate("/verificar")} onMudou={recarregarCasa} />
        </>
      )}

      {/* Diálogo "Guardei em <dia>" — registra o valor guardado no dia selecionado */}
      <Dialog open={diaSave !== null} onOpenChange={(o) => { if (!o) setDiaSave(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Guardei em {diaSave?.label ?? ""}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Quanto você guardou{diaSave?.isToday ? " hoje" : ` em ${diaSave?.label ?? "esse dia"}`}? Vai abater do que falta nas suas contas.
            </p>
            <MoneyInput
              value={parseFloat(diaSaveValue) || 0}
              onChange={(n) => setDiaSaveValue(n ? String(n) : "")}
              autoFocus
              className="text-2xl font-bold h-14"
            />
            <Button
              onClick={handleGuardarNoDia}
              disabled={!diaSaveValue || (parseFloat(diaSaveValue.replace(",", ".")) || 0) <= 0}
              className="w-full h-12 text-base font-bold"
            >
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo "Guardei outro valor" — valor real guardado (a mais/a menos) */}
      <Dialog open={customSaveOpen} onOpenChange={setCustomSaveOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Quanto você guardou hoje?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Falta guardar hoje: <span className="font-bold text-primary">{formatCurrency(restanteGuardarHoje)}</span>.
              Informe o que realmente guardou — pode ser a mais ou a menos.
            </p>
            <MoneyInput
              value={parseFloat(customSaveValue) || 0}
              onChange={(n) => setCustomSaveValue(n ? String(n) : "")}
              autoFocus
              className="text-2xl font-bold h-14"
            />
            {(() => {
              const v = parseFloat(customSaveValue.replace(",", ".")) || 0;
              if (v <= 0) return null;
              const falta = restanteGuardarHoje - v;
              return (
                <p className={`text-sm font-semibold ${falta > 0.005 ? "text-muted-foreground" : "text-success"}`}>
                  {falta > 0.005
                    ? `Vão faltar ${formatCurrency(falta)} pra hoje (aparece no card).`
                    : falta < -0.005
                      ? `Fecha o dia e ainda passa ${formatCurrency(-falta)}. 🎉`
                      : "Fecha o dia certinho. ✓"}
                </p>
              );
            })()}
            <Button
              onClick={handleGuardeiValor}
              disabled={!customSaveValue || (parseFloat(customSaveValue.replace(",", ".")) || 0) <= 0}
              className="w-full h-12 text-base font-bold"
            >
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo "Guardar pra quitar vencidas" — valor vai 100% pras contas atrasadas */}
      <Dialog open={vencidasSaveOpen} onOpenChange={(o) => { if (!o) { setVencidasSaveOpen(false); setVencidasSaveValue(""); } }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Guardar pra quitar vencidas</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Total vencido em aberto: <span className="font-bold text-destructive">{formatCurrency(vencidasTotal)}</span>.
              O valor vai 100% pras contas atrasadas, quitando a mais antiga primeiro.
            </p>
            <MoneyInput
              value={parseFloat(vencidasSaveValue) || 0}
              onChange={(n) => setVencidasSaveValue(n ? String(n) : "")}
              autoFocus
              className="text-2xl font-bold h-14"
            />
            {(() => {
              const v = parseFloat(vencidasSaveValue.replace(",", ".")) || 0;
              if (v <= 0) return null;
              const falta = vencidasTotal - v;
              return (
                <p className={`text-sm font-semibold ${falta > 0.005 ? "text-muted-foreground" : "text-success"}`}>
                  {falta > 0.005
                    ? `Ainda vão faltar ${formatCurrency(falta)} pra quitar tudo que está vencido.`
                    : "Quita todas as contas vencidas. ✓"}
                </p>
              );
            })()}
            <Button
              onClick={handleGuardarVencidas}
              disabled={!vencidasSaveValue || (parseFloat(vencidasSaveValue.replace(",", ".")) || 0) <= 0}
              variant="destructive"
              className="w-full h-12 text-base font-bold"
            >
              Guardar nas vencidas
            </Button>
          </div>
        </DialogContent>
      </Dialog>

        {/* PLANEJAR (05/10): proteção do mês → ação de hoje → urgências → contas → objetivos.
            Resumo no card, detalhe numa folha, ação num botão. */}
        {aba === "planejar" && (isLoadingData && bills.length === 0 && goals.length === 0 ? (
          <div className="flex flex-col gap-4"><Skeleton className="h-56 w-full rounded-[20px]" /><Skeleton className="h-72 w-full rounded-[20px]" /></div>
        ) : (() => {
          const cicloAtual = getBrazilDate().slice(0, 7);
          const abertas = bills.filter((b) => !b.paid);
          const totalContas = abertas.reduce((t, b) => t + (Number(b.amount) || 0), 0);
          const guardadoContas = abertas.reduce((t, b) => t + Math.min(Number(b.saved_amount) || 0, Number(b.amount) || 0), 0);
          const paraVM = (b: PlannedBill): ContaVM => {
            const amount = Number(b.amount) || 0;
            const saved = Number(b.saved_amount) || 0;
            const nd = nextDueDate(b);
            const over = isOverdue(b);
            const plano = temPlano(b) && b.plano_quitacao_ate
              ? { dias: b.plano_quitacao_dias ?? 0, porDia: perDay(b), quita: `${b.plano_quitacao_ate.slice(8, 10)}/${b.plano_quitacao_ate.slice(5, 7)}` }
              : null;
            return {
              id: b.id, nome: b.name, valor: amount, guardado: saved, falta: remaining(b),
              venceEm: nd ? diasAte(toYMD(nd)) : null, vencida: over,
              pagaCiclo: Boolean(b.recurring) && b.paid_cycle === cicloAtual,
              coberta: amount > 0 && saved >= amount,
              risco: (b.risco === "alto" || b.risco === "baixo" ? b.risco : "medio"),
              cartao: Boolean(b.is_credit_card), faturaAberta: Boolean(b.is_credit_card) && amount <= 0,
              porDia: perDay(b), diasUteis: workingDaysUntil(nd ? toYMD(nd) : null), plano,
              pagoBanco: b.pago_pelo_banco && (b.pago_pelo_banco.ciclo === cicloAtual || b.pago_pelo_banco.ciclo === "unico")
                ? { banco: b.pago_pelo_banco.banco ?? null, data: b.pago_pelo_banco.data ?? null } : null,
            };
          };
          const contasVM = billsOrdenadas.filter((b) => !b.paid).map(paraVM);
          const vencidasVM = overdueBillsOrdenadas.map(paraVM);
          const destinos = billsOrdenadas
            .filter((b) => !b.paid && !(b.recurring && b.paid_cycle === cicloAtual))
            .map((b) => {
              const nd = nextDueDate(b);
              const coberta = Number(b.saved_amount) >= Number(b.amount) && Number(b.amount) > 0;
              const dias = temPlano(b) ? workingDaysUntil(b.plano_quitacao_ate ?? null) : workingDaysUntil(nd ? toYMD(nd) : null);
              return { id: b.id, nome: b.name, falta: remaining(b), dias, porDia: perDay(b), coberta };
            })
            .filter((d) => d.porDia > 0 || d.coberta)
            .sort((a, z) => z.porDia - a.porDia);
          const diasVM = proximosDias.map((d) => ({ key: d.key, label: d.label, isToday: d.isToday, isWork: d.isWork, valor: d.valor, feito: d.isToday && diaGuardadoFechado }));
          const diasMes = weeklyWorkDays > 0 ? weeklyWorkDays * 4.3 : 22;
          // UMA meta por dia na aba toda (Mês blindado, cálculo e próximos dias): o que falta ÷ dias de trabalho até o fim do mês
          const diasRestantes = proximosDias.filter((d) => d.isWork).length;
          const metaDia = Math.max(0, totalContas - guardadoContas) / Math.max(1, diasRestantes);
          const objetivosVM: ObjetivoVM[] = goalsOrdenadas
            .filter((g) => g.status !== "concluida")
            .map((g) => {
              const alvo = Number(g.target_amount) || 0;
              const tem = Number(g.current_amount) || 0;
              const ritmo = metaRitmoDia(g);
              const falta = Math.max(0, alvo - tem);
              const meses = ritmo > 0 ? falta / (ritmo * diasMes) : 0;
              const prazoTexto = ritmo <= 0 || falta <= 0 ? null
                : meses <= 2 ? `chega ~${dataEmDiasUteis(Math.ceil(falta / ritmo)).data}`
                : `cerca de ${Math.round(meses)} meses`;
              return {
                id: g.id, nome: g.name, foto: g.icon && /^https?:\/\//.test(g.icon) ? g.icon : null,
                tem, alvo, pct: alvo > 0 ? Math.min(100, (tem / alvo) * 100) : 0, porDia: ritmo, prazoTexto,
                concluido: g.status === "completed" || (alvo > 0 && tem >= alvo),
              };
            });
          const contasAbertasN = bills.filter((b) => !b.paid).length;
          const objetivosAtivosN = goals.filter((g) => g.status !== "completed" && g.status !== "concluida").length;
          const contasNoLimite = essencialTravado && contasAbertasN >= LIMITE_CONTAS_ESSENCIAL;
          const objetivosNoLimite = essencialTravado && objetivosAtivosN >= LIMITE_OBJETIVOS_ESSENCIAL;
          return (
            <div key="planejar" className="flex flex-col gap-4" style={{ animation: "orbisFadeIn 220ms ease-out" }}>
              {/* 06/12 (modelo aprovado pelo Rick): mês → Mês Blindado em arco → prioridade de hoje →
                  vencidas → minhas contas → objetivos → VANT Percebeu. Mesmas ações e números. */}
              <p className="flex items-center justify-center gap-2 text-[14px] font-black" style={{ color: "#F4F1EA" }}>
                <CalendarDays className="w-4 h-4" style={{ color: "#F5B800" }} aria-hidden />
                {(() => { const t = new Date(`${cicloAtual}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); })()}
              </p>
              {essencialTravado && <ContasDoBancoPro onPro={() => navigate("/pro")} />}
              {abertas.length > 0 && (
                <MesBlindadoHero
                  custo={totalContas}
                  protegido={guardadoContas}
                  diasRestantes={diasRestantes}
                  pedirCalculo={pedirCalculo}
                  onVerContas={() => document.getElementById("planejar-contas")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  onAjustar={() => { setAjusteGuardadoValor(Math.round(contasGuardado * 100) / 100); setAjusteGuardadoOpen(true); }}
                />
              )}
              {!isLoadingData && faixaCofre}
              <GuardarHojeCard
                carregando={guardar.carregando || (isLoadingData && bills.length === 0)}
                diaFechado={diaGuardadoFechado}
                guardadoHoje={savedTodayAmount}
                valor={restanteGuardarHoje}
                contas={billsShareToday}
                objetivos={goalShareToday}
                diaDeTrabalho={todayIsWorkDay}
                proximoDia={proximoDiaTrabalho ? { label: proximoDiaTrabalho.label, valor: proximoDiaTrabalho.valor } : null}
                sequencia={sequencia.atual}
                destinos={destinos}
                dias={diasVM}
                metaBase={metaDia}
                vazio={bills.length === 0 && goals.length === 0}
                onGuardei={async () => Boolean(await handleGuardeiTudo())}
                onRegistrar={registrarValor}
                onReabrirDia={() => { void handleDesfazerGuardei(); }}
              />

              <div id="planejar-vencidas" className="scroll-mt-4">
                <VencidasCard contas={vencidasVM} onPlano={usarPlano} onPaga={marcarPaga} simular={simularPlano}
                  foco={focoVencida} onSemFoco={() => setFocoVencida(null)} />
              </div>

              <div id="planejar-contas" className="scroll-mt-4">
                <ContasDoMes
                  contas={contasVM}
                  onAdicionar={() => (contasNoLimite ? navigate("/pro") : setIsAddBillOpen(true))}
                  onAbrir={(id) => setContaSheet(id)}
                  onPaguei={marcarPaga}
                  onResolver={(id) => setFocoVencida(id)}
                  onVerVencidas={() => document.getElementById("planejar-vencidas")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  onReabrir={(id) => { const b = bills.find((x) => x.id === id); if (b) handleToggleBillPaid(b); }}
                />
                {contasNoLimite && <div className="mt-2"><LimitePlano titulo="Adicionar conta" usados={contasAbertasN} limite={LIMITE_CONTAS_ESSENCIAL} onPro={() => navigate("/pro")} /></div>}
              </div>

              {essencialTravado && <MesFechaPro />}

              <div>
                <ObjetivosLista
                  objetivos={objetivosVM}
                  onAbrir={(id) => { setPorta("objetivos"); setMetaAberta(id); window.setTimeout(() => document.getElementById(`meta-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }}
                  onCriar={() => setTipoObjetivoOpen(true)}
                  topo={<DesafioCard />}
                />
                {objetivosNoLimite && <div className="mt-2"><LimitePlano titulo="Criar objetivo" usados={objetivosAtivosN} limite={LIMITE_OBJETIVOS_ESSENCIAL} onPro={() => navigate("/pro")} /></div>}
              </div>


              <VantPercebeuPlanejar texto={leituraPlanejar(contasVM, Math.max(0, totalContas - guardadoContas), metaDia)}
                onVer={() => { window.scrollTo({ top: 0, behavior: "smooth" }); setPedirCalculo((n) => n + 1); }} />
              <NovaContaSheet open={isAddBillOpen} onOpenChange={setIsAddBillOpen} userId={user.id} workingDays={workingDays} onCreated={loadFinancialData} />
            </div>
          );
        })())}

        {/* 3. CAIXINHAS */}
        {aba === "planejar" && porta === "objetivos" && (
        <section className="space-y-3">
            <div className="flex items-center justify-between px-0.5 pt-1">
              <h2 className="text-[15px] font-black text-foreground tracking-tight">Objetivos</h2>
              <button onClick={() => setTipoObjetivoOpen(true)} className="text-xs font-extrabold flex items-center gap-0.5" style={{ color: "#F5B800" }}>
                <Plus className="w-3.5 h-3.5" strokeWidth={3} /> novo
              </button>
          </div>

          {isLoadingData ? (
            <Skeleton className="h-40 w-full" />
          ) : goals.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center text-muted-foreground">
Nenhum objetivo ainda. Crie um (moto, reserva, viagem) e diga que % do lucro do dia vai pra ele.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {goalsOrdenadas.map(goal => {
                const progress = (goal.current_amount / goal.target_amount) * 100;
                const remaining = goal.target_amount - goal.current_amount;
                const plano = planoMetas.get(goal.id);
                const aberta = metaAberta === goal.id;

                return (
                  <Card key={goal.id} id={`meta-${goal.id}`} className="rounded-[18px] border" style={{ background: "#0e0e10", borderColor: goal.status === "completed" ? "rgba(61,214,140,.35)" : "#22201a" }}>
                    <CardContent className="p-3.5">
                      {/* Bloco COMPACTO — toca pra abrir os detalhes */}
                      <button
                        type="button"
                        onClick={() => setMetaAberta(aberta ? null : goal.id)}
                        className="w-full flex items-start gap-3 text-left"
                      >
                        {goal.icon && goal.icon.startsWith("http") ? (
                          <img src={goal.icon} alt="" className="w-10 h-10 rounded-xl object-cover shrink-0" style={{ border: "1px solid #22201a" }} />
                        ) : (
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "#16151a", border: "1px solid #22201a" }}>
                            {goal.status === "completed" ? <Check className="w-5 h-5" strokeWidth={3} style={{ color: "#3DD68C" }} /> : <Target className="w-[18px] h-[18px]" style={{ color: pctDe(goal) > 0 ? "#F5B800" : "#8a8378" }} />}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-[14px] font-extrabold leading-tight truncate">
                              {goal.name}
                              {plano?.ordem === 1 && goal.status === "active" && <span className="ml-1.5 align-middle rounded-full px-1.5 py-0.5 text-[9px] font-black tracking-[.06em]" style={{ background: "#1a1305", border: "1px solid #3a2f0c", color: "#F5B800" }}>1ª DA FILA</span>}
                            </p>
                            <p className="text-[14px] font-black tabular-nums shrink-0" style={{ color: goal.status === "completed" ? "#3DD68C" : undefined }}>
                              {formatCurrency(goal.current_amount)} <span className="text-[11px] font-semibold" style={{ color: "#8a8378" }}>/ {formatCurrency(goal.target_amount)}</span>
                            </p>
                          </div>
                          <div className="h-1.5 rounded-full overflow-hidden mt-2" style={{ background: "#1c1b20" }}>
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, progress)}%`, background: goal.status === "completed" ? "#3DD68C" : pctDe(goal) > 0 ? "linear-gradient(90deg,#F5B800,#FFC63A)" : "#7FD3FF" }} />
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px]">
                            {goal.status === "completed" ? (
                              <span style={{ color: "#3DD68C" }} className="font-bold">conquistado</span>
                            ) : pctDe(goal) > 0 ? (
                              <span className="truncate" style={{ color: "#F5B800" }}>{pctDe(goal)}% do lucro · hoje <b>{formatCurrency(caixinhaShareHoje(goal))}</b></span>
                            ) : (
                              <span className="truncate" style={{ color: "#8a8378" }}>sem % · recebe o que sobrar</span>
                            )}
                            {goal.status !== "completed" && remaining > 0 && (
                              <span className="shrink-0 tabular-nums font-extrabold" style={{ color: "#e9e4d8" }}>faltam {formatCurrency(remaining)}</span>
                            )}
                          </div>
                        </div>
                        <ChevronDown className={`w-4 h-4 shrink-0 mt-1 transition-transform ${aberta ? "rotate-180" : ""}`} style={{ color: "#8a8378" }} />
                      </button>

                      {aberta && (
                        <div className="pt-2 space-y-3">
                        {remaining > 0 && (
                          <p className="text-sm text-muted-foreground">
                            Faltam {formatCurrency(remaining)} para atingir sua meta
                          </p>
                        )}
                        {goal.deadline && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            {/* meio-dia local: sem isso o fuso jogava a data pro dia anterior */}
                            <Calendar className="w-3 h-3" /> Data limite: {new Date(goal.deadline.slice(0, 10) + "T12:00:00").toLocaleDateString('pt-BR')}
                          </p>
                        )}
                        {/* Como essa meta anda — UM bloco claro, sem número global repetido.
                            "contas primeiro": mostra a fila e a sobra de hoje.
                            "junto": mostra o valor por dia pra fechar no prazo. */}
                        {remaining > 0 && goal.status === "active" && (() => {
                          const fim = fimPrazoMeta(goal);
                          const fimBR = fim ? new Date(fim + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : null;
                          const atrasada = Boolean(fim && fim < getBrazilDate());
                          const ehPrioritaria = plano?.ordem === 1;
                          return (
                            <div className="rounded-xl bg-muted/40 border border-border/50 px-3 py-2 text-xs leading-relaxed flex items-start gap-2">
                              <Sparkles className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${atrasada ? "text-warning" : "text-primary"}`} />
                              <span className="text-foreground/90">
                                {metasModo === "junto" ? (
                                  atrasada
                                    ? <>Prazo passou — junte os {formatCurrency(remaining)} que faltam o quanto puder.</>
                                    : <>Guarde <b className="text-primary">{formatCurrency(metaRitmoDia(goal))}</b> por dia de trabalho{fimBR ? <> até {fimBR}</> : null} pra fechar no prazo.</>
                                ) : ehPrioritaria ? (
                                  sobraMetasHoje > 0.005
                                    ? <>É a <b className="text-primary">próxima da fila</b>. Hoje sobra <b className="text-primary">{formatCurrency(sobraMetasHoje)}</b> pra ela, depois das contas.</>
                                    : <>É a <b className="text-primary">próxima da fila</b>. Hoje as contas levaram a renda — ainda R$0 pra ela.</>
                                ) : (
                                  <>{plano?.ordem ?? ""}ª na fila — começa quando as metas acima fecharem{fimBR ? <> (~{fimBR})</> : null}.</>
                                )}
                              </span>
                            </div>
                          );
                        })()}

                      {/* Depósito do dia — abre o diálogo "Guardar hoje" compartilhado */}
                      {goal.status === "active" && (
                        <div className="flex gap-2 pt-2 border-t">
                          <Button
                            onClick={() => openDeposit({ kind: "goal", goal })}
                            className="flex-1"
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Guardar hoje
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => openEditGoal(goal)}
                            className="flex-shrink-0"
                            aria-label="Editar meta"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="icon"
                            onClick={() => handleDeleteGoal(goal.id)}
                            className="flex-shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      )}

                      {goal.status === "completed" && (
                        <div className="bg-success/10 border border-success/20 rounded-lg p-3 flex items-center justify-center gap-2">
                          <Check className="w-4 h-4 text-success" />
                          <p className="text-success font-semibold">Meta concluída</p>
                        </div>
                      )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {!isLoadingData && goals.length > 0 && (
            <button type="button" onClick={() => setObjOpcoes((v) => !v)} className="w-full h-9 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5" style={{ color: "#8a8378", border: "1px dashed #2a2823" }}>
              {objOpcoes ? "esconder opções" : "calendário e regras dos objetivos"} <ChevronDown className={`w-3.5 h-3.5 transition-transform ${objOpcoes ? "rotate-180" : ""}`} />
            </button>
          )}
          {objOpcoes && (
            <>
          {/* Como as metas entram no "a guardar hoje" — contas primeiro × junto */}
          {!isLoadingData && goals.length > 0 && (
            <Card className="bg-card border border-border/60 rounded-2xl">
              <CardContent className="p-4 space-y-2">
                <p className="text-sm font-semibold text-foreground">Quando guardar pras metas?</p>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted">
                  <button
                    type="button"
                    onClick={() => handleSaveMetasModo("sobra")}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${metasModo === "sobra" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
                  >
                    Contas primeiro
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveMetasModo("junto")}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${metasModo === "junto" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
                  >
                    Junto com as contas
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {metasModo === "sobra" ? (
                    <>
                      O <b className="text-foreground">"a guardar hoje"</b> cobra só as contas. A meta fica com o que{" "}
                      <b className="text-foreground">sobrar</b> do dia — dia apertado, R$0 pra meta, sem culpa.
                    </>
                  ) : (
                    <>
                      A meta pede um valor próprio todo dia (
                      <b className="text-primary">{formatCurrency(metasRitmoTotal)}</b>), somado ao das contas no{" "}
                      <b className="text-foreground">"a guardar hoje"</b>. Se você não guardar hoje, amanhã esse valor sobe.
                    </>
                  )}
                </p>
              </CardContent>
            </Card>
          )}

          {/* Calendário das metas — quanto guardar por dia útil, e pra qual meta cada dia vai */}
          {!isLoadingData && goals.length > 0 && planoMetas.size > 0 && (
            <Card className="bg-card border border-border/60 rounded-2xl">
              <CardContent className="p-4">
                <button
                  onClick={() => setShowProjecaoMetas((v) => !v)}
                  className="w-full flex items-center gap-3 text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground">Calendário das metas</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {sobraMetasHoje > 0.005
                        ? <>Hoje, depois das contas, sobra <span className="font-semibold text-primary">{formatCurrency(sobraMetasHoje)}</span> pra meta</>
                        : "Depois de reservar as contas de hoje, ainda não sobra pra meta"}
                    </p>
                  </div>
                  <ChevronDown className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform ${showProjecaoMetas ? "rotate-180" : ""}`} />
                </button>

                {/* Guardar a sobra de hoje nas metas — distribui por prioridade (completa a 1ª,
                    transborda pra próxima). Só no modo "contas primeiro". */}
                {metasModo === "sobra" && sobraMetasHoje > 0.005 && metaPrioritaria && (
                  <>
                    <Button onClick={handleGuardarSobraMetas} className="w-full mt-3">
                      <Plus className="w-4 h-4 mr-2" />
                      Guardar {formatCurrency(sobraMetasHoje)} nas metas
                    </Button>
                    <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                      Começa pela <b className="text-foreground">{metaPrioritaria.name}</b> (falta {formatCurrency(faltaMeta(metaPrioritaria))}); o que passar vai pra próxima da fila.
                    </p>
                  </>
                )}

                {showProjecaoMetas && (
                  <div className="mt-3 pt-3 border-t border-border/50">
                    <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1 overscroll-contain">
                      {proximosDiasMetas.map((d) => {
                        const sobrou = d.isWork && d.valor > 0.005;
                        return (
                          <div
                            key={d.key}
                            className="w-full flex items-center justify-between px-2 py-2 rounded-lg"
                          >
                            <div className="min-w-0">
                              <span className="text-sm capitalize text-foreground">{d.label}</span>
                              {sobrou && d.meta && (
                                <span className="block text-[11px] text-muted-foreground truncate">→ {d.meta}</span>
                              )}
                              {d.isWork && !sobrou && (
                                <span className="block text-[11px] text-muted-foreground truncate">tudo foi pras contas</span>
                              )}
                            </div>
                            {d.isWork ? (
                              <span className={`text-sm font-bold tabular-nums shrink-0 ${sobrou ? "text-primary" : "text-muted-foreground"}`}>{formatCurrency(d.valor)}</span>
                            ) : (
                              <span className="text-xs text-muted-foreground shrink-0">descanso</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-muted-foreground pt-2 leading-relaxed">
                      Contas primeiro: cada dia guarda a conta do dia e só a sobra do líquido vai pra meta prioritária (curto → médio → longo). Dia sem sobra fica em R$0 pra meta.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

            </>
          )}

        </section>
        )}

        {/* Ajustar o total guardado nas contas (abre pelo lápis do card Contas) */}
          {/* Dialog: ajustar o total guardado nas contas pro valor real */}
          <Dialog open={ajusteGuardadoOpen} onOpenChange={setAjusteGuardadoOpen}>
            <DialogContent className="w-[calc(100vw-2rem)] max-w-sm p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
              <DialogHeader>
                <DialogTitle>Ajustar total guardado</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Digite quanto você <b className="text-foreground">realmente</b> tem guardado pras contas agora. Eu divido esse valor entre as contas abertas na mesma proporção — o "guardar por dia" se ajusta sozinho.
                </p>
                <div className="space-y-2">
                  <Label>Total guardado (R$)</Label>
                  <MoneyInput value={ajusteGuardadoValor} onChange={(n) => setAjusteGuardadoValor(n || 0)} placeholder="0,00" />
                  <p className="text-[11px] text-muted-foreground">App mostra hoje: {formatCurrency(contasGuardado)}.</p>
                </div>
                <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
                  <Button variant="outline" onClick={() => setAjusteGuardadoOpen(false)} className="w-full sm:flex-1" disabled={ajusteGuardadoSaving}>
                    Cancelar
                  </Button>
                  <Button onClick={handleAjustarGuardadoContas} className="w-full sm:flex-1" disabled={ajusteGuardadoSaving}>
                    {ajusteGuardadoSaving ? "Salvando..." : "Salvar"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

        {/* 5. DICA DA VANT — IA com os números da pessoa (Rick, 10/09). A dica local
            (sem IA) vira reserva: aparece enquanto a IA pensa e se ela falhar. */}
        {aba === "resumo" && !isLoadingData && (bills.length > 0 || goals.length > 0 || summary.grossToday > 0) && (() => {
          const media = summary.mediaDiariaLiquida;
          let fallback: { titulo: string; texto: string } | null = null;
          if (overdueBills.length > 0) {
            fallback = { titulo: `${formatCurrency(vencidasTotal)} em conta vencida`, texto: `Juros de conta atrasada comem mais que qualquer caixinha rende. Quite ${overdueBillsOrdenadas[0]?.name ?? "a mais antiga"} primeiro.` };
          } else if (ritmoSustentavel > 0 && media > 0 && ritmoSustentavel > media) {
            fallback = { titulo: `Suas contas pedem ${formatCurrency(ritmoSustentavel)}/dia. Você lucra ${formatCurrency(media)}.`, texto: "As contas estão maiores que o lucro médio por dia. Ou o faturamento sobe, ou alguma conta precisa cair — cartão e parcelas costumam ser o primeiro lugar pra olhar." };
          } else if (ritmoSustentavel > 0 && media > 0) {
            fallback = { titulo: `Suas contas levam ${Math.round((ritmoSustentavel / media) * 100)}% do seu lucro médio.`, texto: `Sobram ${formatCurrency(sobraDiaMetas)}/dia depois das contas. Com um % em cada caixinha, esse dinheiro sai sozinho no botão GUARDEI.` };
          } else if (summary.grossToday > 0 && summary.costToday === 0 && summary.expensesToday === 0) {
            fallback = { titulo: "Hoje você vendeu mas não registrou nenhum custo.", texto: "Almoço, passagem, mercadoria — sem isso o lucro lá em cima fica maior do que é de verdade. No DEFCON é o botão Custo." };
          } else if (summary.debtToday > 0) {
            fallback = { titulo: `${formatCurrency(summary.debtToday)} de fiado hoje.`, texto: "Fiado não entra no lucro até cair. Cobre no WhatsApp ainda hoje — a chance de receber cai a cada dia que passa." };
          }
          const cicloAtual = getBrazilDate().slice(0, 7);
          const contexto: DicaContexto = {
            hoje: getBrazilDate(),
            mediaDia: media,
            sobrouMes: summary.monthlyNetProfit,
            vendidoMes: Number(summary.totalProfit) || 0,
            lucroHoje: summary.netToday,
            fiadoHoje: summary.debtToday,
            guardarHoje: totalGuardarHoje,
            guardouHoje: savedTodayAmount,
            sequencia: sequencia.atual,
            vencidasTotal,
            contas: billsOrdenadas.filter((b) => !b.paid).slice(0, 8).map((b) => {
              const nd = nextDueDate(b);
              return {
                nome: b.name,
                valor: Number(b.amount) || 0,
                guardado: Number(b.saved_amount) || 0,
                diasAteVencer: nd ? diasAte(toYMD(nd)) : null,
                porDia: perDay(b),
                vencida: isOverdue(b),
                paga: Boolean(b.recurring) && b.paid_cycle === cicloAtual,
              };
            }),
            caixinhas: goals.filter((g) => g.status === "active").slice(0, 6).map((g) => ({
              nome: g.name,
              alvo: Number(g.target_amount) || 0,
              tem: Number(g.current_amount) || 0,
              porDia: metaRitmoDia(g),
            })),
          };
          return (
            <DicaDoOrbis
              userId={user.id}
              contexto={contexto}
              fallback={fallback}
              pronto={bills.length > 0 || goals.length > 0}
              onConversar={() => navigate("/chat")}
              compacto
            />
          );
        })()}

        {/* Open Finance saiu daqui (Rick, 09/09): conciliação e carteiras vivem na
            tela Vender (/verificar), junto do resto da conexão bancária.
            Finanças é sobre CONTROLAR DESPESA e BATER META — não sobre conferir
            o que caiu. */}

        {aba === "bancos" && !comBanco && essencialTravado && <BancosTravado onPro={() => navigate("/pro")} />}

        {/* ANÁLISE (05/10, redesenho): gastos do mês → Vant percebeu → categorias → revisar → Raio-X → ferramentas */}
        {aba === "raiox" && (
          <RaioXAba userId={user?.id} temBanco={comBanco} onImportar={() => setImportOpen(true)}
            cofre={!cofre.disponivel || isLoadingData ? null : faixaCofre ?? <ConviteCofre discreto={cofre.cofre?.tipo === "nenhum"} onEscolher={() => setEscolherCofre(true)} />} />
        )}
        <ImportPdfDialog open={importOpen} onOpenChange={setImportOpen} userId={user.id} onImported={loadFinancialData} />

      {/* Folha da conta (Paguei) + Nova caixinha — Rick, 10/09 */}
      {(() => {
        const b = contaSheet ? bills.find((x) => x.id === contaSheet) ?? null : null;
        let info: ContaInfo | null = null;
        if (b) {
          const cicloAtual = getBrazilDate().slice(0, 7);
          const amount = Number(b.amount) || 0;
          const saved = Number(b.saved_amount) || 0;
          const pagoCiclo = Boolean(b.recurring) && b.paid_cycle === cicloAtual;
          const nd = nextDueDate(b);
          const n = nd ? diasAte(toYMD(nd)) : null;
          const over = isOverdue(b);
          const dataLabel = nd ? nd.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";
          const venceLabel = over
            ? `venceu há ${Math.abs(n ?? 0)} ${Math.abs(n ?? 0) === 1 ? "dia" : "dias"}`
            : n == null ? "sem vencimento"
            : n === 0 ? `vence hoje · ${dataLabel}`
            : n === 1 ? `vence amanhã · ${dataLabel}`
            : n <= 7 ? `vence em ${n} dias · ${dataLabel}`
            : `vence ${dataLabel}`;
          // Depois de pagar uma recorrente, quanto por dia até o próximo vencimento (30 dias à frente)
          let porDiaDepois = 0;
          if (b.recurring && nd) {
            const prox = new Date(nd); prox.setMonth(prox.getMonth() + 1);
            const dias = workingDaysUntil(toYMD(prox));
            porDiaDepois = dias > 0 ? amount / dias : 0;
          }
          const proximoLabel = b.recurring && nd ? (() => { const p = new Date(nd); if (pagoCiclo) return p.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }); p.setMonth(p.getMonth() + 1); return p.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }); })() : null;
          const codigo = (b.payment_code ?? "").trim();
          info = {
            nome: b.name,
            valor: amount,
            guardado: saved,
            quitada: amount > 0 && saved >= amount,
            paga: b.paid || pagoCiclo,
            recorrente: Boolean(b.recurring),
            cartao: Boolean(b.is_credit_card),
            vencida: over,
            venceLabel,
            proximoLabel,
            porDiaDepois,
            temCodigo: codigo.length > 0,
            codigoResumo: codigo.length > 34 ? `${codigo.slice(0, 34)}…` : codigo,
            temBoleto: Boolean(b.file_path && b.file_path.trim() !== ""),
            enviandoBoleto: uploadingBillId === b.id,
          };
        }
        return (
          <ContaSheet
            open={contaSheet !== null}
            onOpenChange={(o) => { if (!o) setContaSheet(null); }}
            info={info}
            onPagar={() => { if (b) { setContaSheet(null); handleToggleBillPaid(b); } }}
            onDesfazer={() => { if (b) { setContaSheet(null); handleToggleBillPaid(b); } }}
            onCopiarCodigo={() => { if (b) handleCopyPaymentCode(b); }}
            onVerBoleto={() => { if (b) handleViewBillFile(b); }}
            onAnexarBoleto={(f) => { if (b) handleUploadBillFile(b, f); }}
            onRemoverBoleto={() => { if (b) handleRemoveBillFile(b); }}
            onGuardei={() => { if (b) { setContaSheet(null); openDeposit({ kind: "bill", bill: b }); } }}
            onEditar={() => { if (b) { setContaSheet(null); openEditBill(b); } }}
            onExcluir={() => { if (b) { setContaSheet(null); handleDeleteBill(b); } }}
          />
        );
      })()}
      {cofre.disponivel && (
        <EscolherCofreFolha open={escolherCofre} onOpenChange={setEscolherCofre} opcoes={cofre.opcoes} atual={cofre.cofre} marcado={ajuste.marcado} salvando={cofre.escolher.isPending}
          onEscolher={(tipo, conexao) => cofre.escolher.mutate({ tipo, conexao }, {
            onSuccess: () => { setEscolherCofre(false); toast({ title: tipo === "nenhum" ? "Sem cofre" : "Cofre escolhido", description: tipo === "nenhum" ? "Vale o que você marca, como antes." : "A VANT passa a conferir o saldo dessa conta." }); },
            onError: () => toast({ title: "Não deu pra salvar", description: "Tenta de novo.", variant: "destructive" }),
          })} />
      )}
      {mudouCofre && (
        <AvisoCofreFolha open={avisoCofre} titulo={nomeDoCofre(cofre.cofre?.tipo ?? "conta", cofre.cofre?.banco ?? null)} leu={quandoLeu(cofre.cofre?.lido_em ?? null)} m={mudouCofre}
          contas={billsOrdenadas.filter((b) => !b.paid && Number(b.amount) > 0 && !(b.recurring && b.paid_cycle === getBrazilDate().slice(0, 7))).map((b) => ({ id: b.id, nome: b.name, valor: Number(b.amount) }))}
          onEntendi={() => { setAvisoEsperando(contasMarcadas); cofre.ciente.mutate({ falta: ajuste.falta, saldo: mudouCofre.saldo }); }}
          onPaguei={(id) => { setAvisoEsperando(contasMarcadas); void marcarPaga(id).then((ok) => { if (!ok) setAvisoEsperando(null); }); }} />
      )}
      <TipoObjetivoSheet
        open={tipoObjetivoOpen}
        onOpenChange={setTipoObjetivoOpen}
        onLucro={() => setDesafioOpen(true)}
        onJuntar={() => {
          const ativos = goals.filter((g) => g.status !== "completed" && g.status !== "concluida").length;
          if (essencialTravado && ativos >= LIMITE_OBJETIVOS_ESSENCIAL) navigate("/pro");
          else setIsAddGoalOpen(true);
        }}
      />
      <NovoDesafioSheet open={desafioOpen} onOpenChange={setDesafioOpen} />
      <NovaCaixinhaSheet
        open={isAddGoalOpen}
        onOpenChange={setIsAddGoalOpen}
        userId={user.id}
        workingDays={workingDays}
        sobraDia={sobraDiaMetas}
        ritmoOutras={metasAtivasFila.reduce((t, g) => t + metaRitmoDia(g), 0)}
        onCreated={loadFinancialData}
      />

      {comemorar && (
        <ObjetivoConquistado
          nome={comemorar.name}
          valor={Number(comemorar.target_amount) || 0}
          dias={comemorar.created_at ? Math.max(1, Math.round((Date.now() - new Date(comemorar.created_at).getTime()) / 86400000)) : 0}
          onFechar={() => setComemorar(null)}
          onNovo={() => { setComemorar(null); setIsAddGoalOpen(true); }}
        />
      )}

      {/* Editar meta — muda nome, valor e prazo sem precisar apagar e recriar */}
      <Dialog open={editGoal !== null} onOpenChange={(o) => { if (!o) setEditGoal(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Editar meta</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label>Nome</Label>
              <Input
                value={editGoalForm.name}
                onChange={(e) => setEditGoalForm({ ...editGoalForm, name: e.target.value })}
                placeholder="Ex.: Óculos novo"
              />
            </div>
            <div>
              <Label>Valor da meta (R$)</Label>
              <MoneyInput
                value={parseFloat(editGoalForm.target_amount) || 0}
                onChange={(n) => setEditGoalForm({ ...editGoalForm, target_amount: n ? String(n) : "" })}
              />
            </div>
            <div>
              <Label>Prazo</Label>
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                {([["curto", "Curto"], ["medio", "Médio"], ["longo", "Longo"]] as const).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setEditGoalForm({ ...editGoalForm, prazo: val })}
                    className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                      editGoalForm.prazo === val ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            {parseFloat(editGoalForm.target_amount) > 0 && editGoal && (() => {
              const rec = recomendarMeta(parseFloat(editGoalForm.target_amount), editGoal.current_amount, editGoalForm.prazo);
              return (
                <div className={`rounded-xl px-3 py-2.5 border text-xs leading-relaxed ${
                  rec.tom === "ok" ? "bg-success/5 border-success/25 text-foreground/90"
                  : rec.tom === "alerta" ? "bg-destructive/5 border-destructive/35 text-destructive"
                  : "bg-muted/40 border-border/50 text-muted-foreground"
                }`}>
                  {rec.resumo}
                </div>
              );
            })()}
            <div>
              <Label>% do lucro do dia pra esse objetivo</Label>
              <div className="flex items-center gap-2 mt-1.5">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={editGoalForm.percentual}
                  onChange={(e) => setEditGoalForm({ ...editGoalForm, percentual: e.target.value })}
                  placeholder="0"
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">% · hoje seria {formatCurrency((Math.max(0, summary.netToday) * (parseFloat(editGoalForm.percentual) || 0)) / 100)}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">Entra no "Guardar hoje" automaticamente. 0 = só quando sobrar.</p>
            </div>
            <div>
              <Label>Data limite (opcional)</Label>
              <Input
                type="date"
                value={editGoalForm.deadline}
                onChange={(e) => setEditGoalForm({ ...editGoalForm, deadline: e.target.value })}
              />
            </div>
            <Button onClick={handleSaveEditGoal} disabled={savingEditGoal} className="w-full">
              {savingEditGoal ? "Salvando..." : "Salvar alterações"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo de depósito compartilhado: "Guardei" (conta) e "Guardar hoje" (meta) */}
      <Dialog open={depositTarget !== null} onOpenChange={(open) => { if (!open) { setDepositTarget(null); setDepositValue(""); } }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Quanto você guardou?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {depositTarget && (
              <p className="text-sm text-muted-foreground">
                {depositTarget.kind === "bill" ? depositTarget.bill.name : depositTarget.goal.name}
              </p>
            )}
            <div className="space-y-2">
              <Label>Valor (R$)</Label>
              <MoneyInput
                autoFocus
                value={parseFloat(depositValue) || 0}
                onChange={(n) => setDepositValue(n ? String(n) : "")}
                onKeyDown={(e) => { if (e.key === "Enter") handleConfirmDeposit(); }}
                placeholder="0,00"
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => { setDepositTarget(null); setDepositValue(""); }}
                className="w-full sm:flex-1"
              >
                Cancelar
              </Button>
              <Button onClick={handleConfirmDeposit} className="w-full sm:flex-1">
                Confirmar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo de edição de conta: nome, valor e vencimento */}
      <Dialog open={editBill !== null} onOpenChange={(open) => { if (!open) setEditBill(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md p-4 sm:p-6 max-h-[85dvh] overflow-y-auto overscroll-contain">
          <DialogHeader>
            <DialogTitle>Editar conta</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Nome da conta</Label>
              <Input
                value={editBillForm.name}
                onChange={(e) => setEditBillForm({ ...editBillForm, name: e.target.value })}
                placeholder="Ex: Aluguel, Luz, Internet..."
              />
            </div>
            <div className="space-y-2">
              <Label>Valor (R$)</Label>
              <MoneyInput
                value={parseFloat(editBillForm.amount) || 0}
                onChange={(n) => setEditBillForm({ ...editBillForm, amount: n ? String(n) : "" })}
                placeholder="0,00"
              />
              {editBill?.is_credit_card && (parseFloat(editBillForm.amount) || 0) === 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Em R$0 o cartão fica parado (fatura aberta): não pede pra guardar nem vence.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Já guardado (R$)</Label>
              <MoneyInput
                value={parseFloat(editBillForm.savedAmount) || 0}
                onChange={(n) => setEditBillForm({ ...editBillForm, savedAmount: n ? String(n) : "" })}
                placeholder="0,00"
              />
              {(() => {
                const amt = parseFloat(editBillForm.amount) || 0;
                const sav = Math.max(0, Math.min(parseFloat(editBillForm.savedAmount) || 0, amt));
                const falta = Math.max(0, amt - sav);
                const dias = editBill ? Math.max(1, workingDaysUntil(nextDueDate(editBill) ? toYMD(nextDueDate(editBill)!) : null)) : 1;
                return (
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Ajuste aqui o que você realmente tem guardado pra essa conta. Faltam{" "}
                    <span className="font-semibold text-foreground">{formatCurrency(falta)}</span> — dá{" "}
                    <span className="font-semibold text-primary">{formatCurrency(falta / dias)}</span> por dia útil até o vencimento.
                  </p>
                );
              })()}
            </div>
            <div className="space-y-2">
              <Label>Data de vencimento</Label>
              <Input
                type="date"
                value={editBillForm.due_date}
                onChange={(e) => setEditBillForm({ ...editBillForm, due_date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Essa conta se repete?</Label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted">
                {(["fixa", "duracao", "unica"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEditBillForm({ ...editBillForm, tipoTempo: t })}
                    className={`py-2 rounded-lg text-[11px] font-semibold transition-colors ${editBillForm.tipoTempo === t ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
                  >
                    {t === "fixa" ? "Fixa (todo mês)" : t === "duracao" ? "Com duração" : "Única (1 vez)"}
                  </button>
                ))}
              </div>
              {editBillForm.tipoTempo === "duracao" && (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Dura</span>
                  <Input
                    type="number"
                    min="1"
                    value={editBillForm.durationMonths}
                    onChange={(e) => setEditBillForm({ ...editBillForm, durationMonths: e.target.value })}
                    placeholder="12"
                    className="w-20"
                  />
                  <span className="text-sm text-muted-foreground">meses e acaba</span>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                <b className="text-foreground">Única</b> = some depois de pagar (não volta no mês seguinte).
              </p>
            </div>
            <div className="space-y-2">
              <Label>Risco se atrasar</Label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted">
                {(["baixo", "medio", "alto"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setEditBillForm({ ...editBillForm, risco: r })}
                    className={`py-2 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      editBillForm.risco === r
                        ? r === "alto" ? "bg-background shadow-sm text-destructive"
                          : r === "medio" ? "bg-background shadow-sm text-amber-500"
                          : "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    {r === "medio" ? "Médio" : r}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Código pra pagar (boleto ou Pix) — opcional</Label>
              <Textarea
                value={editBillForm.payment_code}
                onChange={(e) => setEditBillForm({ ...editBillForm, payment_code: e.target.value })}
                placeholder="Cole aqui a linha digitável do boleto ou a chave Pix"
                rows={3}
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditBill(null)} className="w-full sm:flex-1">
                Cancelar
              </Button>
              <Button onClick={handleSaveEditBill} className="w-full sm:flex-1">
                Salvar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
