import { formatCurrency } from "@/shared/lib/utils";

interface DefconQuickSaleButtonsProps {
  saleHistory: number[];
  onQuickSale: (amount: number) => void;
  forcedValues?: number[];
  /** quantas unidades aquele valor representa (combo 2 un mostra "2 un" no botão) */
  unidadesDe?: (amount: number) => number;
  /** one row that scrolls sideways (group board on screen); every value stays there */
  umaLinha?: boolean;
}

export function DefconQuickSaleButtons({ saleHistory, onQuickSale, forcedValues, unidadesDe, umaLinha }: DefconQuickSaleButtonsProps) {
  const useForced = !!(forcedValues && forcedValues.length > 0);
  // Aparece já na PRIMEIRA venda do dia (Rick, 05/09) — e fica até o fim do dia.
  if (!useForced && saleHistory.length < 1) return null;

  // Count frequency of each value
  const freq = new Map<number, number>();
  for (const v of saleHistory) {
    freq.set(v, (freq.get(v) || 0) + 1);
  }

  // Get unique values sorted by frequency (most common first), then by recency
  const unique = useForced
    ? forcedValues!
    : Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([val]) => val)
        .slice(0, 6); // max 6 buttons

  if (unique.length === 0) return null;

  return (
    <div className="w-full max-w-md px-1">
      <div className="text-xs font-mono text-muted-foreground/60 text-center mb-1.5 tracking-[0.25em] uppercase">
        Venda rápida
      </div>
      <div className={umaLinha ? "flex gap-2 overflow-x-auto [scrollbar-width:none] [&>:first-child]:ml-auto [&>:last-child]:mr-auto" : "flex flex-wrap justify-center gap-2"}>
        {unique.map((amount) => (
          <button
            key={amount}
            onClick={() => onQuickSale(amount)}
            className="h-11 px-3.5 min-w-[70px] shrink-0 bg-card border border-primary/25 rounded-xl text-foreground font-bold text-sm active:scale-90 active:bg-success active:border-success transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            + {formatCurrency(amount).replace('R$\u00a0', 'R$')}
            {unidadesDe && unidadesDe(amount) > 1 && (
              <span className="ml-1.5 text-[9.5px] font-extrabold tracking-wide text-primary">{unidadesDe(amount)} un</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
