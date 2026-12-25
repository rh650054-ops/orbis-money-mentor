/* /cla/chat — the conversation of my clan, with the game notices in the middle of it. */
import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { useClaEstado } from "../api/use-cla";
import { useBloquear, useClaChat, useEnviarMensagem, useVerChat } from "../api/use-cla-chat";
import { Brasao } from "../components/brasao";
import { ChatLista } from "../components/chat-lista";
import { MenuMensagem } from "../components/menu-mensagem";
import { APAGADO, Carregando, Falhou, OURO, Tela } from "../components/pecas";
import { montarChat } from "../lib/chat";
import { useTeclado } from "../lib/teclado";
import type { Mensagem } from "../types";

const fim = () => requestAnimationFrame(() => window.scrollTo(0, document.documentElement.scrollHeight));
const pertoDoFim = () => window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 260;

export default function ChatPage() {
  const { user } = useAuth();
  const cla = useClaEstado(user?.id).data?.cla;
  const chat = useClaChat();
  const enviar = useEnviarMensagem(), bloquear = useBloquear(), { mutate: ver } = useVerChat();
  const teclado = useTeclado();
  const [texto, setTexto] = useState(""), [alvo, setAlvo] = useState<Mensagem | null>(null);
  const itens = chat.data ? montarChat(chat.data, getBrazilDate()) : [];
  const total = itens.length, ultima = Math.max(0, ...(chat.data?.mensagens ?? []).filter((m) => !m.eu).map((m) => m.id));
  const abriu = useRef(false);

  useEffect(() => { if (ultima) ver(ultima); }, [ultima, ver]);
  // opens at the last message; then only follows the conversation for who is already at the end of it
  useEffect(() => { if (total && (!abriu.current || pertoDoFim())) { fim(); abriu.current = true; } }, [total]);
  useEffect(() => { if (teclado) fim(); }, [teclado]);

  if (chat.isLoading) return <Carregando />;
  if (!chat.data) return <Falhou onTentar={() => void chat.refetch()} />;
  const mandar = () => {
    const t = texto.trim();
    if (!t || enviar.isPending) return;
    setTexto(""); fim();
    enviar.mutate(t, { onError: () => setTexto((novo) => novo || t), onSuccess: () => { fim(); } });
  };
  return (
    <Tela titulo="Chat do clã" voltar="/cla" teclado={teclado} direita={cla && <Brasao brasao={cla.brasao} nivel={cla.nivel} tamanho={34} nome={cla.nome} />}
      rodape={
        <form onSubmit={(e) => { e.preventDefault(); mandar(); }} className="flex items-center gap-2 pb-1">
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} enterKeyHint="send" autoComplete="off" placeholder="Mensagem pro clã" aria-label="Mensagem pro clã" className="flex-1 min-w-0 h-12 rounded-[16px] border px-4 text-[16px] text-white outline-none focus:border-[#F5B800]" style={{ background: "#16151a", borderColor: "#2a2823" }} />
          <button type="submit" aria-label="Enviar" disabled={!texto.trim() || enviar.isPending} onPointerDown={(e) => e.preventDefault()} className="w-12 h-12 shrink-0 rounded-[16px] grid place-items-center active:scale-95 transition-transform disabled:opacity-40" style={{ background: "linear-gradient(180deg,#ffc63a,#f5b800)", color: "#1a1200" }}><ArrowUp className="w-5 h-5" strokeWidth={3} /></button>
        </form>}>
      <p className="text-center text-[12.5px] px-4" style={{ color: APAGADO }}>Só quem é do clã lê, e tudo some em 30 dias. Toque numa mensagem pra denunciar ou bloquear.</p>
      {chat.data.bloqueados.map((b) => (
        <p key={b.user_id} className="text-center text-[12.5px]" style={{ color: APAGADO }}>Você bloqueou {b.nome}<button type="button" disabled={bloquear.isPending} onClick={() => bloquear.mutate({ user: b.user_id, bloquear: false })} className="h-11 px-2 font-extrabold" style={{ color: OURO }}>Desbloquear</button></p>
      ))}
      <ChatLista itens={itens} enviando={enviar.isPending ? enviar.variables : undefined} onTocar={setAlvo} />
      <MenuMensagem alvo={alvo} onFechar={() => setAlvo(null)} />
    </Tela>
  );
}
