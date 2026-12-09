import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/shared/ui/dialog";
import { EscolhaTipoMeta } from "@/components/metas/EscolhaTipoMeta";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { MoneyInput } from "@/shared/ui/money-input";
import { emitMissionEvent } from "@/shared/lib/missionEvents";
import { Label } from "@/shared/ui/label";
import { Target, Clock, Calendar, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { useToast } from "@/shared/hooks/use-toast";
import { formatCurrency } from "@/shared/lib/utils";
import { getBrazilDate } from "@/shared/lib/date-utils";
import CampoHoraVenda from "@/components/CampoHoraVenda";
import { NoDefconVale } from "@/components/metas/no-defcon-vale";

interface EditPlanningModalProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  /** chamado só quando o planejamento foi SALVO (antes do onClose) */
  onSalvo?: () => void;
  /** 29/10 (Rick): com isto, o modal pergunta antes "qual é a sua meta?" — lucro no bolso
      (fecha e abre a missão) ou faturamento (o formulário de sempre). Nunca no 1º acesso. */
  onLucro?: () => void;
  proTravado?: boolean;
  onPro?: () => void;
  isRequired?: boolean;
  requiredReason?: "first_time" | "new_month" | null;
}

export function EditPlanningModal({ userId, isOpen, onClose, onSalvo, isRequired = false, requiredReason = null, onLucro, proTravado = false, onPro }: EditPlanningModalProps) {
  const [escolhendo, setEscolhendo] = useState(false);
  const { toast } = useToast();
  const qc = useQueryClient();
  const [monthlyGoal, setMonthlyGoal] = useState(4200);
  const [workHours, setWorkHours] = useState(8);
  // Dias da semana que ele TRABALHA (folga = fora da lista). Alimenta profiles.working_days,
  // que o streak/constância já lê: folga marcada não quebra a sequência.
  const DIAS = [
    { k: "monday", l: "S" }, { k: "tuesday", l: "T" }, { k: "wednesday", l: "Q" }, { k: "thursday", l: "Q" },
    { k: "friday", l: "S" }, { k: "saturday", l: "S" }, { k: "sunday", l: "D" },
  ] as const;
  const [workingDays, setWorkingDays] = useState<string[]>(["monday", "tuesday", "wednesday", "thursday", "friday"]);
  // 03/12 (Rick): ONE source of truth — the marked days ARE the days per week. Before, "Dias/semana"
  // was typed apart and could contradict the chips (7 typed, 6 marked → daily goal R$357 instead of
  // R$416). Now the number is derived and can't disagree.
  const workDaysPerWeek = workingDays.length;
  // what the profile said before opening, when it disagrees with its own marked days (old accounts)
  const [diasAntigos, setDiasAntigos] = useState<number | null>(null);
  const toggleDia = (k: string) => {
    setWorkingDays((prev) => {
      const next = prev.includes(k) ? prev.filter((d) => d !== k) : [...prev, k];
      if (next.length === 0) return prev; // pelo menos 1 dia de trabalho
      return DIAS.map((d) => d.k).filter((d) => next.includes(d));
    });
  };
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setEscolhendo(!!onLucro && !isRequired);
      loadCurrentData();
    }
  }, [isOpen, userId]);

  const loadCurrentData = async () => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("monthly_goal, goal_hours, weekly_work_days, working_days")
      .eq("user_id", userId)
      .maybeSingle();

    if (profile) {
      setMonthlyGoal(profile.monthly_goal || 4200);
      setWorkHours(profile.goal_hours || 8);
      const semana = Number(profile.weekly_work_days) || 5;
      const wd = (profile as { working_days?: string[] | null }).working_days;
      const validos = Array.isArray(wd) ? DIAS.map((d) => d.k).filter((d) => wd.includes(d)) : [];
      if (validos.length > 0) {
        setWorkingDays(validos);
        setDiasAntigos(semana !== validos.length ? semana : null);
      } else {
        // account without marked days: mark the first N days from Monday, keeping its count
        setWorkingDays(DIAS.slice(0, Math.min(7, Math.max(1, semana))).map((d) => d.k));
        setDiasAntigos(null);
      }
    }
  };

  const calculateDailyGoal = () => {
    const workDaysInMonth = workDaysPerWeek * 4;
    return monthlyGoal / workDaysInMonth;
  };

  const calculateWeeklyGoal = () => {
    return calculateDailyGoal() * workDaysPerWeek;
  };

  const handleSave = async () => {
    if (workDaysPerWeek <= 0 || workHours <= 0 || monthlyGoal <= 0) {
      toast({
        title: "Erro",
        description: "Preencha todos os campos corretamente.",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    const dailyGoal = calculateDailyGoal();
    const weeklyGoal = calculateWeeklyGoal();
    const hourlyGoal = dailyGoal / workHours;

    // Update profile
    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        monthly_goal: monthlyGoal,
        goal_hours: workHours,
        weekly_work_days: workDaysPerWeek,
        working_days: workingDays,
        base_daily_goal: dailyGoal,
        weekly_goal: weeklyGoal,
        week_start_date: getBrazilDate(),
      })
      .eq("user_id", userId);

    if (profileError) {
      toast({
        title: "Erro ao salvar",
        description: profileError.message,
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    // 09/12 (P0 metas): before the DEFCON starts, today's plan follows the day's goal on the server
    // (custom goal → chosen mission → this planning), so the DEFCON, Dashboard, Quick and widgets show
    // the same number. With the DEFCON already started, the behaviour of 18/10 stays: completed blocks
    // and blocks with sales are never touched; only the open hours follow the new planning.
    const { data: alinhado, error: alinharErr } = await (supabase as unknown as { rpc: (f: string) => Promise<{ data: unknown; error: unknown }> }).rpc("meta_alinhar_hoje");
    const jaComecou = (alinhado as { defcon_iniciado?: boolean } | null)?.defcon_iniciado === true;
    let planErr: unknown = alinharErr;
    if (jaComecou) {
      // Update today's plan if exists
      const today = getBrazilDate();
      const { data: todayPlan } = await supabase
        .from("daily_goal_plans")
        .select("id")
        .eq("user_id", userId)
        .eq("date", today)
        .maybeSingle();

      if (todayPlan) {
        ({ error: planErr } = await supabase
          .from("daily_goal_plans")
          .update({
            daily_goal: dailyGoal,
            work_hours: workHours,
            hourly_goal: hourlyGoal,
          })
          .eq("id", todayPlan.id));

        // Update hourly blocks
        const { data: blocks } = await supabase
          .from("hourly_goal_blocks")
          .select("*")
          .eq("plan_id", todayPlan.id);

        if (blocks) {
          // 18/10/2026 (Jonathan, R$ 1.440 → R$ 208): mudar as horas no meio do dia APAGAVA
          // todos os blocos e recriava zerados — as vendas do dia sumiam do total e do
          // ranking. Agora nunca apaga bloco com venda: só cria as horas que faltam e
          // remove as horas vazias do fim.
          if (blocks.length !== workHours) {
            const temValor = (b: Record<string, unknown>) =>
              ["achieved_amount", "valor_dinheiro", "valor_pix", "valor_cartao", "valor_calote", "valor_gorjeta"]
                .some((k) => (Number(b[k]) || 0) > 0);
            const existentes = new Set(blocks.map((b) => Number(b.hour_index)));
            const sobrando = blocks.filter((b) => Number(b.hour_index) >= workHours && !temValor(b as Record<string, unknown>));
            if (sobrando.length > 0) {
              const { error: delErr } = await supabase
                .from("hourly_goal_blocks")
                .delete()
                .in("id", sobrando.map((b) => b.id));
              planErr ??= delErr;
            }
            const novos = Array.from({ length: workHours }, (_, i) => i)
              .filter((i) => !existentes.has(i))
              .map((i) => ({ plan_id: todayPlan.id, user_id: userId, hour_index: i, hour_label: `H${i + 1}`, target_amount: hourlyGoal }));
            if (novos.length > 0) {
              const { error: insErr } = await supabase.from("hourly_goal_blocks").insert(novos);
              planErr ??= insErr;
            }
            for (const block of blocks) {
              if (!block.is_completed && Number(block.hour_index) < workHours) {
                const { error: updErr } = await supabase.from("hourly_goal_blocks").update({ target_amount: hourlyGoal }).eq("id", block.id);
                planErr ??= updErr;
              }
            }
          } else {
            // Just update target amounts
            for (const block of blocks) {
              if (!block.is_completed) {
                const { error: updErr } = await supabase
                  .from("hourly_goal_blocks")
                  .update({ target_amount: hourlyGoal })
                  .eq("id", block.id);
                planErr ??= updErr;
              }
            }
          }
        }
      }
    }

    setLoading(false);
    if (planErr) {
      avisar.usuario("Salvei as metas, mas não consegui atualizar o plano de hoje. Tenta de novo.", planErr, "EditPlanningModal: atualizar plano de hoje");
      return;
    }
    // a meta do Foco (meta_do_dia) recalcula com o planejamento novo (Rick, 13/10)
    void qc.invalidateQueries({ queryKey: ["meta-do-dia"] });
    toast({
      title: "✅ Planejamento atualizado!",
      description: "Suas metas foram atualizadas com sucesso.",
    });
    emitMissionEvent("goal-set");
    onSalvo?.();
    onClose();
  };

  const dailyGoal = calculateDailyGoal();
  const weeklyGoal = calculateWeeklyGoal();
  const hourlyGoal = workHours > 0 ? dailyGoal / workHours : 0;

  // Get title and description based on required reason
  const getTitle = () => {
    if (requiredReason === "first_time") {
      return "🎯 Configure seu Planejamento";
    }
    if (requiredReason === "new_month") {
      return "📅 Novo Mês - Atualize suas Metas";
    }
    return escolhendo ? "🎯 Qual é a sua meta?" : "✏️ Editar Planejamento";
  };

  const getDescription = () => {
    if (requiredReason === "first_time") {
      return "Defina sua meta deste mês, suas horas de trabalho por dia e quantos dias irá trabalhar.";
    }
    if (requiredReason === "new_month") {
      return "É dia 1! Configure suas metas para este novo mês.";
    }
    return escolhendo ? "Lucro no bolso ou faturamento do mês" : "Ajuste sua meta mensal, horas e dias de trabalho";
  };

  // Handle close - only allow if not required
  const handleOpenChange = (open: boolean) => {
    if (!open && isRequired) {
      toast({
        title: "⚠️ Configuração obrigatória",
        description: "Você precisa configurar seu planejamento para continuar usando o app.",
        variant: "destructive",
      });
      return;
    }
    if (!open) {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="w-[calc(100vw-1.5rem)] max-w-[420px] sm:max-w-[440px] p-0 gap-0 bg-card border border-border rounded-2xl overflow-y-auto overscroll-contain"
      >
        <DialogHeader className="px-5 pt-5 pb-3">
          <DialogTitle className="text-lg font-bold text-primary leading-tight">
            {getTitle()}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground mt-1">
            {getDescription()}
          </DialogDescription>
        </DialogHeader>

        {escolhendo && onLucro ? (
          <div className="px-5 pb-5">
            <EscolhaTipoMeta onFaturamento={() => setEscolhendo(false)} onLucro={() => { onClose(); onLucro(); }} proTravado={proTravado} onPro={onPro ? () => { onClose(); onPro(); } : undefined} />
          </div>
        ) : (
        <div className="px-5 pb-5 space-y-3">
          {isRequired && (
            <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/30 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <p className="text-xs text-primary/90">
                {requiredReason === "first_time"
                  ? "Configure seu planejamento para começar."
                  : "Defina suas metas para este novo mês."}
              </p>
            </div>
          )}

          {/* Inputs em grid compacto */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="monthlyGoal" className="flex items-center gap-1.5 text-xs">
                <Target className="w-3.5 h-3.5 text-primary" />
                Meta Mensal (R$)
              </Label>
              <MoneyInput
                id="monthlyGoal"
                value={monthlyGoal}
                onChange={setMonthlyGoal}
                decimals={0}
                placeholder="Ex: 4.200"
                className="h-10 rounded-lg border-border bg-input focus-visible:border-primary focus-visible:ring-primary/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="workDays" className="flex items-center gap-1.5 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-primary" />
                  Dias/semana
                </Label>
                <Input
                  id="workDays"
                  type="number"
                  value={workDaysPerWeek}
                  readOnly
                  tabIndex={-1}
                  aria-describedby="workDaysOrigem"
                  className="h-10 rounded-lg border-border bg-input focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="workHours" className="flex items-center gap-1.5 text-xs">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  Horas/dia
                </Label>
                <Input
                  id="workHours"
                  type="number"
                  inputMode="numeric"
                  value={workHours || ''}
                  onChange={(e) => setWorkHours(e.target.value === '' ? 0 : Number(e.target.value))}
                  onFocus={(e) => { if (e.target.value === '0') e.target.value = ''; }}
                  min={1}
                  max={24}
                  placeholder="8"
                  className="h-10 rounded-lg border-border bg-input focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>
            </div>
          </div>

          {/* Quais dias ele trabalha — folga marcada NÃO quebra a constância */}
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              Quais dias você trabalha? <span className="text-muted-foreground">(o resto é folga)</span>
            </p>
            <div className="flex gap-1.5">
              {DIAS.map((d) => {
                const on = workingDays.includes(d.k);
                return (
                  <button
                    key={d.k}
                    type="button"
                    onClick={() => toggleDia(d.k)}
                    aria-pressed={on}
                    className="orbis-press flex-1 h-10 rounded-xl text-[13px] font-bold"
                    style={on
                      ? { background: "linear-gradient(180deg,#FFC63A,#F5B800)", color: "#1A1200", boxShadow: "0 3px 0 #B88700" }
                      : { background: "#1E1E1E", border: "1px solid rgba(255,255,255,.10)", color: "#7E7869" }}
                  >
                    {d.l}
                  </button>
                );
              })}
            </div>
            <p id="workDaysOrigem" className="text-[11px] text-muted-foreground">
              {7 - workingDays.length === 0 ? "Sem folga marcada — cuidado com o fôlego 😅" : `${7 - workingDays.length} ${7 - workingDays.length === 1 ? "dia" : "dias"} de folga por semana. Folga não quebra sua sequência.`}
            </p>
            {diasAntigos !== null && (
              <p className="text-[11px] text-primary">
                Seu planejamento estava com {diasAntigos} {diasAntigos === 1 ? "dia" : "dias"}/semana, mas {workDaysPerWeek} {workDaysPerWeek === 1 ? "dia marcado" : "dias marcados"}. Agora vale o que está marcado — confira a meta e salve.
              </p>
            )}
          </div>

          {/* Resumo compacto */}
          <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Semanal</p>
                <p className="text-xs font-bold text-foreground truncate">{formatCurrency(weeklyGoal)}</p>
              </div>
              <div className="min-w-0 border-x border-border">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Diária</p>
                <p className="text-xs font-bold text-primary truncate">{formatCurrency(dailyGoal)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Por Hora</p>
                <p className="text-xs font-bold text-foreground truncate">{formatCurrency(hourlyGoal)}</p>
              </div>
            </div>
          </div>

          {/* 09/12: which goal the DEFCON will use */}
          <NoDefconVale userId={userId} />

          {/* NOVO: que horas começa a vender amanhã? — grava sozinho; a cobrança lê daqui.
              (Modal fica como era — decisão do Rick, 31/08.) */}
          <CampoHoraVenda userId={userId} />

          {/* Botões */}
          <div className="flex gap-2 pt-1">
            {!isRequired && (
              <Button
                onClick={onClose}
                variant="outline"
                className="flex-1 h-10 rounded-lg border-border"
                disabled={loading}
              >
                Cancelar
              </Button>
            )}
            <Button
              onClick={handleSave}
              className="flex-1 h-10 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
              disabled={loading}
            >
              {loading ? "Salvando..." : isRequired ? "Começar" : "Salvar"}
            </Button>
          </div>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
