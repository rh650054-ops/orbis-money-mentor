import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency } from "@/shared/lib/utils";
import { vendidoDoDia } from "@/shared/lib/vendido";
import { guardarCacheConta, lerCacheConta, quandoFoiSalvo, semConexao } from "@/shared/lib/cache-conta";
import { getBrazilDate, getBrazilMonthStart, getBrazilDateDaysAgo } from "@/shared/lib/date-utils";
import { useRefetchOnFocus } from "@/shared/hooks/use-refetch-on-focus";
import { ComecoCard, SeuDiaCard } from "@/features/comeco";
import { emSilencio, useVolta, VoltaCard } from "@/features/volta";
import { MissaoDoDia } from "@/components/jornada/MissaoDoDia";
import { EditPlanningModal } from "@/components/EditPlanningModal";
import { NovoDesafioSheet } from "@/features/objetivo-lucro";
import { ConviteCadastro } from "@/features/produtos";
import { travaPro, useAcessoQuery } from "@/shared/api/acesso";
import { emitMissionEvent } from "@/shared/lib/missionEvents";
import { DayStartPopup } from "@/components/DayStartPopup";
import { ClaAvisoHome, ClaLinhaHome, TEM_X1, WeeklyChallengeDashboardCard, isWeeklyTicketPending, WEEKLY_TICKET_DONE_EVENT } from "@/app/so-web";
import { useMonthlyGoalRequired } from "@/hooks/useMonthlyGoalRequired";
// Vant 2.0 (set/2026): blocos do dashboard novo + onboarding
import RankingCard from "@/components/RankingCard";
import { HeaderV9, SemanaRow, HeroCard, Bloco, FinanceiroFlat, PatenteLinha, CompeticaoRow } from "@/components/dashboard/Dashboard";
import PrimeirosPassos from "@/components/onboarding/PrimeirosPassos";
import { useJornada } from "@/components/jornada/useJornada";
import CobrancaDoCorre from "@/components/CobrancaDoCorre";
import FirstTimeCard from "@/components/FirstTimeCard";
import ConfirmarEmailNudge from "@/components/ConfirmarEmailNudge";
import { lembrarMetaDia } from "@/shared/lib/offline-day";
import { avisar } from "@/shared/lib/avisar";
import { useMissaoResumo } from "@/features/objetivo-lucro";
import { financeiroDashboard, useFinanceiroMes } from "@/features/financas-resumo";
import { ChamaTopo, ConstanciaPainel, FimDoDia, fimDoDiaPendente, limparFimDoDia, useCelebrarConstancia, useConstanciaQuery } from "@/features/constancia";
import { garantirPlanoDoDia } from "@/shared/lib/plano-do-dia";
import { usePermissaoPendente } from "@/features/consentimento-ia";

const REWARD_TIERS = [
  { name: "Semente", emoji: "🌱", threshold: 10_000, accent: "140 70% 45%", rarity: "Comum" },
  { name: "Brasa", emoji: "🔥", threshold: 50_000, accent: "25 95% 55%", rarity: "Incomum" },
  { name: "Forja", emoji: "⚒️", threshold: 100_000, accent: "45 95% 55%", rarity: "Raro" },
  { name: "Lenda", emoji: "⭐", threshold: 1_000_000, accent: "200 90% 60%", rarity: "Lendário" },
] as const;

export default function Index() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const permissaoPendente = usePermissaoPendente(user?.id); // Terms / AI permission first: no other window on top of them
  const core = useFinanceiroMes(user?.id);
  // 01/01/2027: said "dei uma parada" or marked a day ahead = nothing here asks for a sale until then
  const quieto = emSilencio(useVolta(user?.id).data);
  const jornada = useJornada();
  const { toast } = useToast();

  // Avisa o splash de abertura que a tela inicial já montou, pra ele sair só
  // quando o app estiver pronto (evita a barra de baixo "piscar" antes).
  useEffect(() => {
    const id = requestAnimationFrame(() => window.dispatchEvent(new Event("orbis:ready")));
    return () => cancelAnimationFrame(id);
  }, []);
  const [todaySales, setTodaySales] = useState<any>(null);
  const [weeklyData, setWeeklyData] = useState<any[]>([]);
  const [monthlyStats, setMonthlyStats] = useState({
    totalIncome: 0,
    totalExpenses: 0,
    totalCost: 0,
    totalTransport: 0,
    totalFood: 0,
    balance: 0,
    variation: 0
  });
  const [monthlyGoal, setMonthlyGoal] = useState(4200);
  const [dailyGoalPlan, setDailyGoalPlan] = useState(0); // meta do dia definida pelo usuário (mesma do DEFCON / daily_goal_plans)
  const [nickname, setNickname] = useState<string>("");
  const [foto, setFoto] = useState<string | null | undefined>(undefined);
  // 05/12 (build 46): null = live data; "HH:MM" = offline, showing the account's data of that time; "indisponivel" = offline, nothing kept
  const [dadosDe, setDadosDe] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isFiltering, setIsFiltering] = useState(false);
  const [filterType, setFilterType] = useState<"day" | "week" | "month" | "all" | "custom">("month");
  const [salesCountToday, setSalesCountToday] = useState(0);
  const [monthExpensesTotal, setMonthExpensesTotal] = useState(0);
  // 05/12 (build 46): each day's sold and cost, so a day sold without cost is never a 100% margin
  const [diasMes, setDiasMes] = useState<{ vendido: number; custo: number }[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  // Tem cache do dashboard? Sem cache (1º acesso), mostrar a tela real durante o load
  // fazia os números PULAREM de R$0 pro valor real (layout shift feio). Com cache, a
  // tela abre direto com os últimos valores conhecidos.
  const [hasDashCache] = useState(() => {
    try { return Boolean(localStorage.getItem("orbis_dashboard_cache")); } catch { return false; }
  });
  const [dailyAverage, setDailyAverage] = useState(0);
  const [activeDaysCount, setActiveDaysCount] = useState(0);
  // Gerenciador de custos aberto pelo card "Custos". Sem ele, um custo lançado
  // (ex.: CMV vindo do DEFCON) ficava INAPAGÁVEL fora do DEFCON: o vendedor
  // apagava as vendas, o custo sobrava na linha do dia e o lucro ficava errado
  // pra sempre — caso real do Emerson em 13/08/2026 (R$ 2.225 fantasmas).
  const [showEditPlanning, setShowEditPlanning] = useState(false);
  // 29/10 (Rick): "Editar planejamento" pergunta lucro × faturamento; lucro abre a missão
  const [desafioOpen, setDesafioOpen] = useState(false);
  const acesso = useAcessoQuery(user?.id);
  // 05/11: the flame at the top is the streak (server rule); the end-of-day screen reads the DEFCON's mark once
  const constancia = useConstanciaQuery(user?.id, getBrazilDate().slice(0, 7) + "-01");
  const [fimDoDia, setFimDoDia] = useState(false);
  const [painelChama, setPainelChama] = useState(false);
  const celebrar = useCelebrarConstancia();
  const celebrarAgora = celebrar.mutate;
  useEffect(() => {
    if (!user?.id || !constancia.data || permissaoPendente) return; // waits for the permission: marked as seen only when it really opens
    // 05/12 (constância v2): the server says when a day was conquered and its animation did not play on
    // any device; marked on the server the moment it opens (no replay on reopen, reconnect or another phone)
    if (constancia.data.versao === 2) {
      if (constancia.data.celebrar && !fimDoDia) { celebrarAgora(); setFimDoDia(true); }
      return;
    }
    // 06/11: cleared as soon as it opens — closing the app mid-animation must not replay it on every open
    if (fimDoDiaPendente(user.id)) { limparFimDoDia(user.id); setFimDoDia(true); }
  }, [user?.id, constancia.data, celebrarAgora, fimDoDia, permissaoPendente]);
  const [isRestDay, setIsRestDay] = useState(false);
  // 01/11 (Rick): com missão de lucro ativa, a meta do mês é o faturamento do plano dela e a
  // folga é a do plano (o perfil volta a valer quando a missão acabar)
  const missao = useMissaoResumo();
  const planoHoje = missao?.folgas.get(getBrazilDate());
  const descansoHoje = planoHoje !== undefined ? !planoHoje : isRestDay;
  // Segura o modal de "meta do mês" enquanto o bilhete do dia 1 não terminou.
  const [ticketPending, setTicketPending] = useState(() => isWeeklyTicketPending());
  // Conta NOVA (passou pelo onboarding 2.0 → tem linha em onboarding_planos):
  // vê o checklist "Seus primeiros passos". Contas antigas nunca veem.
  const [contaNova, setContaNova] = useState(false);
  // v9: faixa da semana (constância) — dias que ele trabalha + dias com venda
  const [workingDays, setWorkingDays] = useState<string[] | null>(null);
  // Dias TRABALHADOS = teve venda no DEFCON (não vale lançamento manual nem Pix
  // atrasado). É a fonte da constância — regra do Rick (01/09).
  const [diasTrabalhados, setDiasTrabalhados] = useState<string[]>([]);
  useEffect(() => {
    if (!user) return;
    let cancel = false;
    (async () => {
      const { data: plano } = await supabase.from("onboarding_planos").select("user_id").eq("user_id", user.id).maybeSingle();
      if (cancel) return;
      setContaNova(Boolean(plano));
    })();
    return () => { cancel = true; };
  }, [user]);

  // Fim do bilhete → libera e abre a tela de meta do mês (o "final do bilhete leva à meta").
  useEffect(() => {
    const onTicketDone = () => {
      // Libera o modal de meta (se ainda for necessário). Se o usuário JÁ configurou
      // a meta uma vez, nada abre — a meta é só uma vez.
      setTicketPending(false);
    };
    window.addEventListener(WEEKLY_TICKET_DONE_EVENT, onTicketDone);
    return () => window.removeEventListener(WEEKLY_TICKET_DONE_EVENT, onTicketDone);
  }, []);
  
  // Hook for required monthly goal check
  const { isRequired: isMonthlyGoalRequired, reason: monthlyGoalReason, onCompleted: onMonthlyGoalCompleted, isLoading: isCheckingGoal } = useMonthlyGoalRequired(user?.id);
  
  // Check if today is a rest day
  useEffect(() => {
    if (!user) return;
    
    const checkRestDay = async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("working_days")
        .eq("user_id", user.id)
        .maybeSingle();

      if (profile?.working_days) {
        setWorkingDays(profile.working_days as string[]);
        const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()]!;
        const isRest = !profile.working_days.includes(dayOfWeek);
        setIsRestDay(isRest);
      }
    };

    checkRestDay();
  }, [user]);
  
  // Load cached data on mount
  useEffect(() => {
    const cachedData = localStorage.getItem("orbis_dashboard_cache");
    if (cachedData) {
      try {
        const parsed = JSON.parse(cachedData);
        setMonthlyStats(parsed.monthlyStats || monthlyStats);
        setDailyAverage(parsed.dailyAverage || 0);
        setActiveDaysCount(parsed.activeDaysCount || 0);
      } catch (e) {
        console.error("Error parsing cache:", e);
      }
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
      return;
    }
    
    if (user) {
      loadDashboardData();
    }
  }, [user, loading, navigate]);

  // Recarrega ao voltar o foco (ex.: retorno do DEFCON 4) para nunca mostrar dado antigo
  useRefetchOnFocus(() => {
    if (user) loadDashboardData();
  });

  const loadDashboardData = async (customStartDate?: string, customEndDate?: string) => {
    if (!user) return;

    setIsLoadingData(true);

    const today = getBrazilDate();
    const sevenDaysAgo = getBrazilDateDaysAgo(7);
    const sessentaDiasAtras = getBrazilDateDaysAgo(60); // constância: precisa olhar pra trás do mês

    let dateStart: string;
    let dateEnd: string;
    if (customStartDate && customEndDate) {
      dateStart = customStartDate;
      dateEnd = customEndDate;
    } else {
      dateStart = getBrazilMonthStart();
      dateEnd = today;
    }

    // Fan-out: profile + today + week + month in parallel (was 4 serial awaits).
    const respostas = await Promise.all([
      supabase.from("profiles").select("monthly_goal, nickname, avatar_url").eq("user_id", user.id).maybeSingle(),
      supabase.from("daily_sales").select("*").eq("user_id", user.id).eq("date", today),
      supabase.from("daily_sales").select("*").eq("user_id", user.id).gte("date", sessentaDiasAtras).order("date", { ascending: true }),
      supabase.from("daily_sales").select("*").eq("user_id", user.id).gte("date", dateStart).lte("date", dateEnd).order("date", { ascending: false }).limit(30),
      supabase.from("challenge_blocks").select("sales_count,created_at").eq("user_id", user.id).gte("created_at", today),
      supabase.from("personal_expenses").select("amount,date").eq("user_id", user.id).gte("date", dateStart).lte("date", dateEnd),
      // 09/12 (P0 metas): the same plan the DEFCON, Quick and widgets use — created/aligned from the
      // day's goal (metas_dia) when it is missing, so the Dashboard never falls back to month ÷ 26
      garantirPlanoDoDia(user.id, today).then((p) => ({ data: p ? { daily_goal: p.daily_goal } : null })).catch(() => ({ data: null })),
      // Dias trabalhados: CONTADOS NO BANCO (1 linha por dia).
      // Antes isso baixava todas as vendas do DEFCON de 60 dias e contava no celular —
      // e a API corta em 1.000 linhas, então quem MAIS vende perdia os dias mais recentes
      // e via a semana toda com "×" (caso do Oempresariodofarol, 12/09/2026).
      (supabase.rpc as any)("orbis_dias_trabalhados", { p_desde: sessentaDiasAtras }),
    ]);
    // 05/12 (build 46): without internet, the account's last valid data (never "Vendedor" / an empty plan);
    // only the default month view is cached, and only after a successful load
    const padrao = !customStartDate && !customEndDate;
    const semRede = respostas.some((r) => semConexao((r as { error?: { message?: string } | null }).error));
    let dados = respostas.map((r) => (r as { data: unknown }).data);
    if (semRede && padrao) {
      const c = lerCacheConta<unknown[]>(user.id, "dashboard");
      if (c) { dados = c.dados; setDadosDe(quandoFoiSalvo(c.salvoEm)); }
      else setDadosDe("indisponivel");
    } else if (padrao && !respostas.some((r) => (r as { error?: unknown }).error)) {
      guardarCacheConta(user.id, "dashboard", dados);
      setDadosDe(null);
    }
    const [profile, todayData, weekData, monthData, todayChallenge, monthExpenses, todayGoalPlan, diasTrabalhadosRpc] = dados as [
      { monthly_goal: number | null; nickname: string | null; avatar_url?: string | null } | null, any[] | null, any[] | null, any[] | null,
      any[] | null, any[] | null, { daily_goal: number } | null, unknown,
    ];

    /* ---- DIA TRABALHADO (constância) ----
       A regra mora na RPC orbis_dias_trabalhados: precisa das DUAS coisas no
       mesmo dia — (1) ele ABRIU o DEFCON ou registrou venda no DEFCON (não vale
       lançamento manual nem Pix atrasado) e (2) o dinheiro do dia ficou de pé no
       fechamento (daily_sales > 0). Um dia conta UMA vez, tendo 1 ou 40 vendas. */
    const diasDefcon = ((diasTrabalhadosRpc as unknown as (string | { dia?: string })[]) || [])
      .map((d) => (typeof d === "string" ? d : String(d?.dia ?? "")))
      .filter(Boolean)
      .map((d) => d.slice(0, 10));
    setDiasTrabalhados(Array.from(new Set(diasDefcon)));

    if (profile?.monthly_goal) {
      setMonthlyGoal(profile.monthly_goal);
    }
    if (profile?.nickname) {
      setNickname(profile.nickname);
    }
    setFoto(profile?.avatar_url ?? null);

    const aggregatedToday = todayData && todayData.length > 0 ? {
      total_profit: todayData.reduce((sum, entry) => sum + (entry.total_profit || 0), 0),
      total_debt: todayData.reduce((sum, entry) => sum + (entry.total_debt || 0), 0),
      cash_sales: todayData.reduce((sum, entry) => sum + (entry.cash_sales || 0), 0),
      pix_sales: todayData.reduce((sum, entry) => sum + (entry.pix_sales || 0), 0),
      card_sales: todayData.reduce((sum, entry) => sum + (entry.card_sales || 0), 0),
      entry_count: todayData.length
    } : null;
    setTodaySales(aggregatedToday);
    setSalesCountToday(((todayChallenge as any[]) || []).reduce((s, b) => s + (b.sales_count || 0), 0));
    setMonthExpensesTotal(((monthExpenses as any[]) || []).reduce((s, e) => s + Number(e.amount || 0), 0));
    setDailyGoalPlan(Number((todayGoalPlan as any)?.daily_goal) || 0);

    if (weekData) {
      const formattedWeekData = weekData.filter((d) => String(d.date) >= sevenDaysAgo).map(day => ({
        name: new Date(day.date).toLocaleDateString("pt-BR", {
          weekday: "short"
        }),
        value: vendidoDoDia(day) // vendido, não só o que caiu (18/10)
      }));
      setWeeklyData(formattedWeekData);
    }

    if (monthData) {
      // 18/10 (Rick): "vendido" é o que caiu + o que faltou cair (total_profit + total_debt).
      // Desde que o banco confere o dia, total_profit é só o que o banco viu.
      const totalIncome = monthData.reduce((sum, day) => sum + vendidoDoDia(day), 0);
      const totalExpenses = monthData.reduce((sum, day) => sum + (day.total_debt || 0), 0); // o que faltou cair: mostrado à parte
      const totalCost = monthData.reduce((sum, day) => sum + (day.cost || 0), 0);
      setDiasMes(monthData.map((day) => ({ vendido: vendidoDoDia(day), custo: day.cost || 0 })));
      const totalTransport = monthData.reduce((sum, day) => sum + (Number((day as any).transport_cost) || 0), 0);
      const totalFood = monthData.reduce((sum, day) => sum + (Number((day as any).food_cost) || 0), 0);
      // Custos lançados no botão "Custos do dia" (personal_expenses) também abatem do líquido.
      const custosLancados = ((monthExpenses as any[]) || []).reduce((s, e) => s + Number(e.amount || 0), 0);
      // Líquido = vendido − mercadoria − transporte − alimentação − custos lançados (fiado NÃO entra)
      const balance = totalIncome - totalCost - totalTransport - totalFood - custosLancados;
      
      // Calculate real daily average from NET PROFIT (lucro líquido)
      const activeDays = monthData.filter(day => vendidoDoDia(day) > 0).length;
      const netProfitPerDay = activeDays > 0 ? balance / activeDays : 0;
      
      setActiveDaysCount(activeDays);
      setDailyAverage(netProfitPerDay);
      
      const stats = {
        totalIncome,
        totalExpenses,
        totalCost,
        totalTransport,
        totalFood,
        balance,
        variation: totalIncome > 0 ? balance / totalIncome * 100 : 0
      };
      
      setMonthlyStats(stats);
      
      // Cache data
      localStorage.setItem("orbis_dashboard_cache", JSON.stringify({
        monthlyStats: stats,
        dailyAverage: netProfitPerDay,
        activeDaysCount: activeDays,
        lastUpdate: new Date().toISOString()
      }));
    }
    
    setIsLoadingData(false);
  };

  const handleApplyFilter = () => {
    if (!startDate || !endDate) {
      toast({
        title: "Erro",
        description: "Selecione as datas de início e fim.",
        variant: "destructive"
      });
      return;
    }

    if (new Date(startDate) > new Date(endDate)) {
      toast({
        title: "Erro",
        description: "A data de início deve ser anterior à data de fim.",
        variant: "destructive"
      });
      return;
    }

    setIsFiltering(true);
    loadDashboardData(startDate, endDate);
    toast({
      title: "Filtro aplicado",
      description: `Mostrando dados de ${new Date(startDate).toLocaleDateString('pt-BR')} até ${new Date(endDate).toLocaleDateString('pt-BR')}`
    });
  };

  const handleQuickFilter = (type: "day" | "week" | "month" | "all") => {
    const end: string = getBrazilDate();
    let start: string;

    switch (type) {
      case "day":
        start = end;
        break;
      case "week": {
        start = getBrazilDateDaysAgo(7);
        break;
      }
      case "month": {
        start = getBrazilMonthStart();
        break;
      }
      case "all":
        start = "2020-01-01";
        break;
    }

    setFilterType(type);
    setStartDate(start);
    setEndDate(end);
    setIsFiltering(type !== "month");
    loadDashboardData(start, end);

    const labels = {
      day: "Hoje",
      week: "Últimos 7 dias",
      month: "Mês atual",
      all: "Todo período"
    };

    toast({
      title: "Filtro aplicado",
      description: labels[type]
    });
  };

  const handleClearFilter = () => {
    setStartDate("");
    setEndDate("");
    setIsFiltering(false);
    setFilterType("month");
    loadDashboardData();
    toast({
      title: "Filtro removido",
      description: "Mostrando dados do mês atual"
    });
  };
  const calculateGoalProgress = () => {
    const progress = monthlyStats.balance / monthlyGoal * 100;
    return Math.min(progress, 100);
  };

  // Placar offline: guarda a meta do dia no celular enquanto há sinal.
  // (Hook ANTES de qualquer return — regra dos hooks.)
  useEffect(() => {
    if (!user?.id) return;
    const meta = dailyGoalPlan > 0 ? dailyGoalPlan : (monthlyGoal > 0 ? Math.round(monthlyGoal / 26) : 0);
    if (meta > 0) lembrarMetaDia(user.id, meta);
  }, [user?.id, dailyGoalPlan, monthlyGoal]);

  // Dia 1 (01/09): depois do card de novidades, abre o planejamento pra ele
  // revisar metas e marcar os dias de folga. A flag é setada pelo NovidadesOrbis2.
  useEffect(() => {
    if (!user?.id) return;
    const k = `orbis_abrir_planejamento_${user.id}`;
    const tick = () => {
      try {
        if (localStorage.getItem(k) === "1") { localStorage.removeItem(k); setShowEditPlanning(true); }
      } catch (e) { avisar.silencioso("início: abrir planejamento", e); }
    };
    tick();
    const id = window.setInterval(tick, 800); // o card fecha sem re-render do Index — sonda leve
    return () => window.clearInterval(id);
  }, [user?.id]);

  if (loading || !user || (isLoadingData && !hasDashCache)) {
    // Esqueleto com o formato do dashboard — evita a tela "pular" do vazio pro design
    return (
      <div className="space-y-4 pb-8 animate-pulse">
        <div className="flex items-center gap-3 pt-2">
          <div className="w-10 h-10 rounded-full bg-muted" />
          <div className="space-y-2">
            <div className="h-4 w-40 rounded bg-muted" />
            <div className="h-3 w-28 rounded bg-muted" />
          </div>
        </div>
        <div className="h-56 rounded-2xl bg-muted" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-2xl bg-muted" />
          <div className="h-24 rounded-2xl bg-muted" />
        </div>
        <div className="h-20 rounded-2xl bg-muted" />
        <div className="h-20 rounded-2xl bg-muted" />
      </div>
    );
  }
  // 10/10 (Rick): "Hoje" e "Faturamento" mostram o que ele VENDEU. Durante o dia
  // vale o lançado; à meia-noite, quem tem banco passa a valer o que caiu.
  const recebidoHoje = todaySales?.total_profit || 0;
  const naoCaiuHoje = todaySales?.total_debt || 0;
  const dailyProfit = recebidoHoje + naoCaiuHoje;
  const recebidoMes = Math.max(0, monthlyStats.totalIncome - (monthlyStats.totalExpenses || 0));
  // 05/12 (build 46): one rule with Finanças/Relatório. Released accounts read the Financial Core;
  // the others keep the daily numbers. A cost that is unknown is never zero: no profit figure then.
  const financeiro = financeiroDashboard(core.data, {
    faturamento: monthlyStats.totalIncome, custoMercadoria: monthlyStats.totalCost, transporte: monthlyStats.totalTransport,
    alimentacao: monthlyStats.totalFood, outros: monthExpensesTotal, dias: diasMes,
  });
  const progressoMeta = calculateGoalProgress();

  // Daily goal calc
  // Meta do dia = a MESMA que o usuário define no DEFCON (daily_goal_plans). Só
  // cai pra meta mensal ÷ 26 quando ainda não há meta do dia definida.
  const dailyGoal = dailyGoalPlan > 0 ? dailyGoalPlan : (monthlyGoal > 0 ? Math.round(monthlyGoal / 26) : 200);
  const totalSalesToday = salesCountToday;
  // O que aparece ao lado da meta do mês é a DIÁRIA DO PLANO dele (a mesma do
  // "Editar Planejamento": meta ÷ 4 ÷ dias por semana). Antes era "o que falta ÷
  // dias restantes" — no dia 31 isso dava "R$ 20.348/dia", número que não ajuda.
  const ritmoDia = dailyGoal;

  const nextIdx = REWARD_TIERS.findIndex((t) => recebidoMes < t.threshold);
  const nextTier = (nextIdx === -1 ? REWARD_TIERS[REWARD_TIERS.length - 1] : REWARD_TIERS[nextIdx])!;
  const prevThreshold = nextIdx <= 0 ? 0 : REWARD_TIERS[nextIdx - 1]!.threshold;
  const tierProgress = nextIdx === -1
    ? 100
    : Math.min(((recebidoMes - prevThreshold) / (nextTier.threshold - prevThreshold)) * 100, 100);
  const tierRestante = Math.max(nextTier.threshold - recebidoMes, 0);

  // Saudação dinâmica baseada no fuso horário (Brasília UTC-3)
  const getGreeting = () => {
    const hourBrasilia = Number(
      new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false })
    );
    if (hourBrasilia >= 5 && hourBrasilia < 12) return "Bom dia";
    if (hourBrasilia >= 12 && hourBrasilia < 18) return "Boa tarde";
    return "Boa noite";
  };
  const greeting = getGreeting();

  /* Respiro (pedido do Rick, 01/09 — "tá tudo muito junto"):
     o ritmo vertical da Home agora tem UMA régua só — 28px entre blocos
     (space-y-7). Saudação e constância viram um bloco só, com 14px entre
     elas, porque são a mesma ideia ("quem é você / como está sua semana");
     assim o olho lê 5 blocos separados em vez de 8 linhas grudadas. */

  /* v9.1 "padrão Opal" (Rick, 01/09):
     - topo enxuto (data 10px, saudação 15px) com a CHAMA e o avatar à direita;
     - a semana colada no card da meta, POR FORA dele;
     - todo assunto num Bloco com a mesma borda — é a borda que dá contexto;
     - régua: 28px entre blocos (space-y-7). */
  return <div className="orbis-stagger bg-background px-1 pt-3 pb-10 space-y-7 overflow-x-hidden max-w-2xl mx-auto">
      {dadosDe && (
        <p className="text-[12px] font-semibold text-center rounded-full px-3 py-1.5 mx-auto" role="status"
          style={{ color: "var(--orbis-fg-3)", background: "rgba(255,255,255,.05)", border: "1px solid var(--orbis-line)" }}>
          {dadosDe === "indisponivel" ? "Sem internet · seus dados aparecem quando a conexão voltar" : `Sem internet · mostrando seus dados de ${dadosDe}`}
        </p>
      )}
      <HeaderV9 nome={nickname || "vendedor"} foto={foto} onFoto={() => navigate("/profile")} chama={<ChamaTopo userId={user.id} onAbrir={() => setPainelChama(true)} />} />
      <ConstanciaPainel userId={user.id} open={painelChama} onOpenChange={setPainelChama} />
      {/* 05/11 (Rick): the DEFCON 4 closed → "Aperte pra acender o fogo" → the +1 plays once → "Combinado!" opens the calendar panel */}
      {fimDoDia && constancia.data && <FimDoDia c={constancia.data} hoje={getBrazilDate()} onFechar={() => { setFimDoDia(false); setPainelChama(true); }} />}

      {/* DASHBOARD ENXUTO (Lote 7, 03/10): UM aviso por vez acima da meta.
          Fila por prioridade; cada aviso continua decidindo sozinho se aparece,
          e o CSS (.orbis-um-aviso) mostra só o primeiro que tiver conteúdo. */}
      <div className="orbis-um-aviso">
        {/* 25/12: the marked first day (empty for whoever did not mark one) */}
        <div><ComecoCard userId={user.id} diaria={dailyGoal} vendidoHoje={dailyProfit} /></div>
        {/* 27/12: the day of a new account: what to do and what to try (empty for the others) */}
        <div><SeuDiaCard userId={user.id} diaria={dailyGoal} /></div>
        {/* 01/01/2027: a subscriber 3+ working days without a sale (empty for the others) */}
        <div><VoltaCard userId={user.id} diaria={dailyGoal} vendidoHoje={dailyProfit} /></div>
        {/* Teste (dia 0 + 3 dias): a missão do dia vem antes de tudo e some fora do teste */}
        <div><MissaoDoDia /></div>
        <div>
          {/* Conta nova: trilha dos primeiros passos (some quando completa) */}
          {contaNova && (
            <PrimeirosPassos
              userId={user.id}
              passos={[
                { id: "conta", titulo: "Criar sua conta", feito: true },
                { id: "metas", titulo: "Definir sua meta mensal e diária",
                  dica: "Confere os valores do seu planejamento",
                  feito: monthlyGoal > 0 && dailyGoal > 0, onIr: () => setShowEditPlanning(true) },
                // 06/10: o onboarding já faz o treino do DEFCON e mostra o ranking;
                // aqui entram os passos de verdade do primeiro dia.
                { id: "produto", titulo: "Cadastrar seu produto no estoque",
                  dica: "Ele aparece na mercadoria de hoje do Foco",
                  feito: jornada.feitos.has("produto"), onIr: () => navigate("/products") },
                { id: "dia", titulo: "Começar seu primeiro dia de trabalho",
                  dica: "Inicie o Foco na hora de vender — esse conta no ranking",
                  feito: jornada.feitos.has("foco"), onIr: () => navigate("/daily-goals") },
              ]}
              onDispensar={() => setContaNova(false)}
            />
          )}
        </div>
        <div><ClaAvisoHome userId={user.id} /></div>
        <div><ConfirmarEmailNudge userId={user.id} /></div>
        <div>{!quieto && <CobrancaDoCorre userId={user.id} vendidoHoje={dailyProfit} onComecar={() => navigate("/daily-goals")} />}</div>
        <div><WeeklyChallengeDashboardCard /></div>
        {/* 22/11 (Etapa 2): last in the queue on purpose — the product invite never jumps ahead */}
        <div><ConviteCadastro userId={user.id} /></div>
      </div>

      {/* A semana encosta no card da meta, por fora dele (pedido do Rick) —
          por isso os dois moram no MESMO filho do stagger, sem o gap de 28px. */}
      <div>
      <SemanaRow workingDays={workingDays} diasTrabalhados={diasTrabalhados} folgaMissao={missao?.folgas ?? null} />
      <HeroCard
        faturamento={financeiro.faturamento}
        meta={missao ? missao.faturamento : monthlyGoal}
        diaria={ritmoDia}
        vendidoHoje={dailyProfit}
        metaHoje={dailyGoal}
        descanso={descansoHoje}
        onEditMeta={() => setShowEditPlanning(true)}
        onFoco={() => navigate("/daily-goals")}
      />
      </div>


      {/* X1 saiu do Dashboard (Rick, 09/09): a Home responde "como estou hoje",
          e convite de duelo vive na tela de Competições. */}

      {/* Financeiro: "Ver detalhes" abre a tela de Finanças (05/12, Rick). O gerenciador de custos
          continua no DEFCON, onde os custos do dia são lançados. */}
      <Bloco titulo="Financeiro" acao="Ver detalhes" onAcao={() => navigate("/finances")}>
        <FinanceiroFlat lucro={financeiro.lucro} custos={financeiro.custos} falta={financeiro.falta} tipo={financeiro.tipo} />
      </Bloco>


      {/* Seu jogo: lista neutra (patente, ranking, competições) — a identidade forte
          fica dentro de cada tela, a Home só aponta */}
      <Bloco titulo="Seu jogo">
        <PatenteLinha nome={nextTier.name} pct={tierProgress} faltam={tierRestante} onClick={() => navigate('/rewards')} />
      </Bloco>

      {/* Ranking + Competição: formato ATUAL (decisão do Rick 01/09) — card com a
          imagem da liga + pulso ao subir, e o quadrado dourado das espadas.
          O RankingCard já desenha o próprio título "Ranking" — não pode ter outro
          por fora (aparecia duas vezes). */}
      <RankingCard userId={user.id} onClick={() => navigate('/ranking')} />
      {/* Competições: web/Android only (not part of the iPhone app, app/so-web). 25/12: with a clan, the row
          shows its crest and opens it; the Arena X1 and Competições stay one tap away, inside /cla. */}
      {TEM_X1 && <ClaLinhaHome userId={user.id} padrao={<CompeticaoRow onClick={() => navigate('/competitions')} />} />}




      {user && (() => {
        // O modal abre SEMPRE que o usuário pede (showEditPlanning) — inclusive no
        // passo de metas do onboarding. O "obrigatório" (forçado, sem fechar) só
        // vale DEPOIS que a missão terminou; durante o onboarding ele nunca força,
        // senão o usuário não consegue definir a meta e fica preso (tinha que pular).
        const missionDone = localStorage.getItem(`orbis_mission_completed_${user.id}`) === 'true';
        // Não força a meta enquanto o bilhete do dia 1 ainda não terminou (evita 2 telas juntas).
        const forced = isMonthlyGoalRequired && missionDone && !ticketPending && !permissaoPendente;
        const open = showEditPlanning || forced;
        if (!open) return null;
        return (
          <EditPlanningModal
            userId={user.id}
            isOpen={open}
            onClose={() => {
              if (forced) onMonthlyGoalCompleted();
              setShowEditPlanning(false);
              loadDashboardData();
              // Fluxo do desafio: depois de definir a meta de julho, vai pro DEFCON 4.
              if (sessionStorage.getItem("orbis_desafio_passo") === "meta") {
                sessionStorage.removeItem("orbis_desafio_passo");
                navigate("/defcon");
              }
            }}
            isRequired={forced}
            requiredReason={monthlyGoalReason}
            onLucro={() => setDesafioOpen(true)} proTravado={travaPro(acesso)} onPro={() => navigate("/pro")}
          />
        );
      })()}
      {user && <NovoDesafioSheet open={desafioOpen} onOpenChange={(o) => { setDesafioOpen(o); if (!o) loadDashboardData(); }} />}

      {user && !permissaoPendente && !quieto && !descansoHoje && !isMonthlyGoalRequired && localStorage.getItem(`orbis_mission_completed_${user.id}`) === 'true' && (
        <DayStartPopup
          userId={user.id}
          onStart={() => navigate('/daily-goals')}
          onEditPlanning={() => setShowEditPlanning(true)}
        />
      )}

      {/* Direcionamento inicial: card de 1ª vez no dashboard (uma vez por usuário) */}
      <FirstTimeCard tela="dashboard" userId={user.id} />
    </div>;
}