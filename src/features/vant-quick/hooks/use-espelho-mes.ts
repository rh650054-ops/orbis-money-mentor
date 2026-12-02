import { useEffect } from "react";
import { useDadosMes } from "../api/mes";
import { quick, temQuick } from "../api/ponte";
import { mesDoWidget } from "../lib/regras";

/** Keeps the "Meta do mês" widget fed (iPhone): month goal, sold this month and working days
    (with an active profit mission: the mission's revenue and work days, like the month card).
    Works with or without a DEFCON; today's live figure is added by the widget itself. */
export function useEspelhoMes(conta: string | null) {
  const { data } = useDadosMes(temQuick() ? conta : null);
  useEffect(() => {
    if (!temQuick() || !conta || !data) return;
    void quick.salvarMes(mesDoWidget({ conta, ...data, agora: Date.now() }));
  }, [conta, data]);
}
