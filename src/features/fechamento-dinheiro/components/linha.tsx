import type { ReactNode } from "react";
import { Check, CircleAlert } from "lucide-react";

/** One line of result under the fields of the closing. */
export function Linha({ tom, children }: { tom: "ok" | "alerta"; children: ReactNode }) {
  const Icone = tom === "ok" ? Check : CircleAlert;
  return (
    <p role="status" className={`flex items-start gap-2 text-[13px] leading-snug ${tom === "ok" ? "text-success" : "text-warning"}`}>
      <Icone className="w-4 h-4 mt-px shrink-0" /> <span>{children}</span>
    </p>
  );
}
