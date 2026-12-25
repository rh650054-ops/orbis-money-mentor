/* The balloon at the top of the clan page, with how many messages are new. */
import { MessageCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useClaNovas } from "../api/use-cla-chat";
import { OURO } from "./pecas";

export const contaNovas = (n: number) => (n > 99 ? "99+" : String(n));
export function Novas({ n }: { n: number }) {
  return <span aria-hidden className="min-w-[18px] h-[18px] px-1 rounded-full grid place-items-center text-[11px] font-black tabular-nums" style={{ background: "#D92C43", color: "#fff" }}>{contaNovas(n)}</span>;
}

export function BotaoChat() {
  const navigate = useNavigate();
  const novas = useClaNovas(true).data;
  if (novas === null || novas === undefined || novas < 0) return null;
  return (
    <button type="button" onClick={() => navigate("/cla/chat")} aria-label={novas ? `Chat do clã, ${novas} ${novas === 1 ? "mensagem nova" : "mensagens novas"}` : "Chat do clã"} className="relative w-11 h-11 grid place-items-center" style={{ color: OURO }}>
      <MessageCircle className="w-[23px] h-[23px]" />{novas > 0 && <span className="absolute top-1 right-0"><Novas n={novas} /></span>}
    </button>
  );
}
