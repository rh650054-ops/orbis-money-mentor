/* ============================================================
   ABRIR SALA (/x1/sala/nova) — Sala de Competição, X1 em grupo.
   Nome · quantos lutadores (2–8) · chamar vendedores (grade, busca) · ABRIR SALA.
   Sempre na honra: vale XP. ?alvo=uid pré-seleciona um convidado.
   Mesma tela em modo CHAMAR MAIS (/x1/sala/:id/chamar): só a grade de
   vendedores (quem já tá na sala some) + link da sala → x1_sala_convidar.
   A + B unificadas em 02/10/2026 (lib única: x1-sala-lib.ts).
   Sem API externa. Todo hook acima do primeiro return.
   ============================================================ */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Users, Search, Loader2, Link2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/shared/hooks/use-toast";
import "@/components/x1/x1.css";
import { useTravaBanco } from "@/components/x1/x1-trava-lib";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { primeiroNome } from "@/components/x1/x1-lib";
import { SALA_VAGAS, SALA_HORA_ENTRADA, aindaEntra, criarSala, criarSalaTimes, ocupacaoTimes, TIMES_CFG_INICIAL, nomeDoTime, type TimesCfg, carregarSala, convidarSala, linkSala, type Sala } from "@/components/x1/x1-sala-lib";
import { SalaTimesConfig } from "@/components/x1/SalaTimesConfig";

const GOLD = "#F5B800";
const RED = "#F2465A";
const OK = "#3DD68C";

interface Candidato { user_id: string; nome: string; avatar_url: string | null; patente: string; posicao: number | null; na_arena: boolean; revanche: boolean; vitorias: number; derrotas: number }

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div className="rounded-[20px] border p-3.5" style={{ background: "#0e0e10", borderColor: "#22201a", ...style }}>{children}</div>;
}
function Chip({ on, cor = "ouro", disabled, onClick, children }: { on: boolean; cor?: "ouro" | "vermelho"; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  const c = cor === "ouro" ? GOLD : RED;
  const txt = cor === "ouro" ? GOLD : "#ff7d8c";
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-8 px-3 rounded-full text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
      style={on ? { background: cor === "ouro" ? "#1a1305" : "#2a0c11", border: `1px solid ${c}`, color: txt } : { background: "#16151a", border: "1px solid #2a2823", color: "#e9e4d8" }}>
      {children}
    </button>
  );
}

export default function X1SalaNova() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { id: salaId } = useParams<{ id?: string }>();   // presente só em /x1/sala/:id/chamar
  const uid = user?.id;
  // TRAVA (03/10): sem banco ligado não entra aqui; volta pra Arena, que explica.
  const { semBanco } = useTravaBanco(uid);
  useEffect(() => { if (semBanco) navigate("/x1", { replace: true }); }, [semBanco, navigate]);

  const [nome, setNome] = useState("");
  const [vagas, setVagas] = useState(4);
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState<Candidato[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [escolhidos, setEscolhidos] = useState<Candidato[]>([]);
  const [abrindo, setAbrindo] = useState(false);
  const [sala, setSala] = useState<Sala | null>(null);
  // X1 de times (19/12): "cada um por si" (padrão, igual antes) ou "por times"
  const [modo, setModo] = useState<"solo" | "times">("solo");
  const [cfg, setCfg] = useState<TimesCfg>(TIMES_CFG_INICIAL);
  const [timeDe, setTimeDe] = useState<Record<string, number>>({});
  const [eu, setEu] = useState<{ nome: string; avatar: string | null }>({ nome: "Você", avatar: null });

  useEffect(() => {
    if (!uid) return;
    let vivo = true;
    supabase.from("profiles").select("nickname, avatar_url").eq("user_id", uid).maybeSingle().then(({ data }) => {
      if (vivo) setEu({ nome: data?.nickname || "Você", avatar: data?.avatar_url || null });
    });
    return () => { vivo = false; };
  }, [uid]);

  // modo CHAMAR MAIS: carrega a sala pra saber vagas, quem já tá dentro e o nome
  useEffect(() => {
    if (!uid || !salaId) return;
    let vivo = true;
    carregarSala(salaId).then((s) => {
      if (!vivo) return;
      if (!s) { toast({ title: "Essa sala não existe mais", variant: "destructive" }); navigate("/x1", { replace: true }); return; }
      setSala(s); setNome(s.nome); setVagas(s.vagas);
    }).catch((e) => { if (vivo) { toast({ title: "Não rolou", description: (e as Error).message, variant: "destructive" }); navigate(`/x1/sala/${salaId}`, { replace: true }); } });
    return () => { vivo = false; };
  }, [uid, salaId, navigate]);

  const carregarLista = useCallback(async (b: string) => {
    setCarregando(true);
    const { data } = await (supabase as any).rpc("x1_oponentes", { p_filtro: "todos", p_busca: b || null });
    setLista(((data as any[]) || []).map((o) => ({ ...o, vitorias: Number(o.vitorias) || 0, derrotas: Number(o.derrotas) || 0 })) as Candidato[]);
    setCarregando(false);
  }, []);
  useEffect(() => { const t = setTimeout(() => { void carregarLista(busca.trim()); }, busca ? 300 : 0); return () => clearTimeout(t); }, [busca, carregarLista]);

  // ?alvo=uid (vem do ranking / relatório) já entra como escolhido
  useEffect(() => {
    const alvo = params.get("alvo");
    if (!alvo || alvo === uid || escolhidos.some((c) => c.user_id === alvo)) return;
    const c = lista.find((o) => o.user_id === alvo);
    if (c) setEscolhidos((prev) => (prev.some((x) => x.user_id === alvo) ? prev : [...prev, c]));
  }, [params, uid, lista, escolhidos]);

  const chamando = !!salaId;
  // quem já tá dentro ou já foi chamado não aparece na grade do modo CHAMAR MAIS
  const jaNaSala = useMemo(() => new Set((sala?.lutadores ?? []).filter((m) => m.status === "dentro" || m.status === "convidado").map((m) => m.user_id)), [sala]);
  const dentro = useMemo(() => (sala?.lutadores ?? []).filter((m) => m.status === "dentro").length, [sala]);
  const porTimes = !chamando && modo === "times";
  const maxConvites = chamando ? Math.max(0, vagas - dentro) : porTimes ? cfg.n * cfg.porTime - 1 : vagas - 1;
  const ocupacao = useMemo(() => ocupacaoTimes(cfg.n, cfg.meu, timeDe), [cfg.n, cfg.meu, timeDe]);
  const limparChamados = () => { setEscolhidos([]); setTimeDe({}); };
  const tirarChamado = (userId: string) => { setEscolhidos((p) => p.filter((x) => x.user_id !== userId)); setTimeDe((m) => { const n = { ...m }; delete n[userId]; return n; }); };
  // tirar um time: quem foi chamado pra ele sai, e os times de baixo sobem uma posição
  const removerTime = (i: number) => {
    const fora = Object.entries(timeDe).filter(([, t]) => t === i).map(([u]) => u);
    setEscolhidos((p) => p.filter((x) => !fora.includes(x.user_id)));
    setTimeDe((m) => Object.fromEntries(Object.entries(m).filter(([, t]) => t !== i).map(([u, t]) => [u, t > i ? t - 1 : t])));
    const nomes = cfg.nomes.filter((_, j) => j !== i).concat("");
    const ajusta = (x: number) => (x === i ? 0 : x > i ? x - 1 : x);
    setCfg({ ...cfg, n: cfg.n - 1, nomes, meu: ajusta(cfg.meu), ativo: ajusta(cfg.ativo) });
  };
  // menos gente por time: quem não cabe mais sai da lista de chamados
  const mudarPorTime = (porTime: number) => {
    const cabe = Array.from({ length: cfg.n }, (_, t) => porTime - (t === cfg.meu ? 1 : 0));
    const fica = new Set<string>();
    for (const c of escolhidos) { const t = timeDe[c.user_id] ?? 0; if ((cabe[t] ?? 0) > 0) { fica.add(c.user_id); cabe[t] = (cabe[t] ?? 0) - 1; } }
    setEscolhidos((p) => p.filter((x) => fica.has(x.user_id)));
    setTimeDe((m) => Object.fromEntries(Object.entries(m).filter(([u]) => fica.has(u))));
    setCfg({ ...cfg, porTime });
  };
  const candidatos = useMemo(() => (chamando ? lista.filter((c) => !jaNaSala.has(c.user_id)) : lista), [chamando, lista, jaNaSala]);
  const abertoAgora = aindaEntra();

  const alternar = (c: Candidato) => {
    if (porTimes) {
      const ja = escolhidos.some((x) => x.user_id === c.user_id);
      if (ja) { tirarChamado(c.user_id); return; }
      if ((ocupacao[cfg.ativo] ?? 0) >= cfg.porTime) { toast({ title: `${nomeDoTime(cfg, cfg.ativo)} já tá completo`, description: "Toque no + de outro time pra chamar mais gente." }); return; }
      setEscolhidos((p) => [...p, c]); setTimeDe((m) => ({ ...m, [c.user_id]: cfg.ativo }));
      return;
    }
    setEscolhidos((prev) => {
      if (prev.some((x) => x.user_id === c.user_id)) return prev.filter((x) => x.user_id !== c.user_id);
      if (prev.length >= maxConvites) { toast({ title: chamando ? (maxConvites === 0 ? "Sala cheia" : `Só ${maxConvites === 1 ? "sobra 1 vaga" : `sobram ${maxConvites} vagas`} na sala`) : `Sala de ${vagas}: dá pra chamar ${maxConvites}`, description: chamando ? "Quem entrar primeiro fica com a vaga." : "Aumenta o tamanho da sala pra chamar mais gente." }); return prev; }
      return [...prev, c];
    });
  };

  const copiarLink = async () => {
    if (!salaId) return;
    const texto = `Entra na sala "${nome}" na Vant — quem vende mais hoje leva. ${linkSala(salaId)}`;
    try { if (navigator.share) await navigator.share({ text: texto }); else { await navigator.clipboard.writeText(texto); toast({ title: "Link copiado!" }); } } catch (e) { avisar.silencioso("X1SalaNova: compartilhar (cancelado)", e); }
  };

  const abrir = async () => {
    if (abrindo) return;
    setAbrindo(true);
    try {
      if (chamando && salaId) {
        const n = await convidarSala(salaId, escolhidos.map((c) => c.user_id));
        toast({ title: n > 0 ? `${n} ${n === 1 ? "pessoa chamada" : "pessoas chamadas"} 👊` : "Ninguém novo chamado", description: "Quem não entrar pelo chamado ainda entra pelo link, até lotar." });
        navigate(`/x1/sala/${salaId}`, { replace: true });
      } else {
        const id = porTimes
          ? await criarSalaTimes({ nome: nome.trim() || "X1 de times", times: Array.from({ length: cfg.n }, (_, i) => nomeDoTime(cfg, i)), porTime: cfg.porTime, meuTime: cfg.meu,
              convites: escolhidos.map((c) => ({ user_id: c.user_id, time: timeDe[c.user_id] ?? cfg.ativo })) })
          : await criarSala({ nome: nome.trim() || "Sala de competição", vagas, convidados: escolhidos.map((c) => c.user_id) });
        try { navigator.vibrate?.([60, 40, 90]); } catch { /* sem vibração */ }
        toast({ title: "Sala aberta 👊", description: escolhidos.length > 0 ? `${escolhidos.length} ${escolhidos.length === 1 ? "pessoa recebeu" : "pessoas receberam"} o chamado. Manda o link pra quem faltou.` : "Manda o link pra galera entrar." });
        navigate(`/x1/sala/${id}`, { replace: true });
      }
    } catch (e) {
      toast({ title: "Não rolou", description: (e as Error).message, variant: "destructive" });
    }
    setAbrindo(false);
  };

  if (!uid) return null;
  if (chamando && !sala) return <div className="min-h-screen flex items-center justify-center" style={{ background: "#000" }}><Loader2 className="w-6 h-6 animate-spin" style={{ color: "#8a8378" }} /></div>;

  return (
    <div className="min-h-screen pb-36 px-4 pt-3 max-w-2xl mx-auto space-y-3" style={{ background: "#000" }}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => navigate(chamando ? `/x1/sala/${salaId}` : "/x1")} aria-label="Voltar" className="w-9 h-9 rounded-full flex items-center justify-center" style={{ color: "#b3ab9c" }}><ArrowLeft className="w-5 h-5" /></button>
        <p className="flex-1 text-[11px] font-black tracking-[.2em]" style={{ color: "#8a8378" }}>{chamando ? "CHAMAR MAIS · HOJE" : "NOVA SALA · HOJE"}</p>
      </div>

      {!abertoAgora && (
        <Card style={{ borderColor: `${RED}66`, background: "linear-gradient(160deg,#2a0c11,#0e0e10)" }}>
          <p className="text-[13px] font-black" style={{ color: "#ff7d8c" }}>{chamando ? `Entrada na sala fechou às ${SALA_HORA_ENTRADA}h` : `Sala só abre até ${SALA_HORA_ENTRADA}h`}</p>
          <p className="text-[11.5px] mt-0.5" style={{ color: "#b3ab9c" }}>{chamando ? "Quem for chamado agora não consegue mais entrar hoje." : "Depois disso o dia já tá na metade e não dá pra todo mundo brigar igual. Amanhã cedo você abre outra."}</p>
        </Card>
      )}

      {chamando && sala ? (
        <Card style={{ borderColor: `${GOLD}73`, background: "linear-gradient(160deg,#1a1305,#0e0e10)" }}>
          <p className="text-[10px] font-black tracking-[.16em]" style={{ color: GOLD }}>SALA · {sala.nome.toUpperCase()}</p>
          <p className="text-[15px] font-black mt-0.5">{dentro} dentro · {Math.max(0, sala.vagas - dentro)} {sala.vagas - dentro === 1 ? "vaga" : "vagas"} · na honra</p>
          <p className="text-[11px] mt-1" style={{ color: "#b3ab9c" }}>Quem você chamar recebe o aviso na Arena. Quem não for chamado entra pelo link até lotar.</p>
        </Card>
      ) : (
      <Card>
        <label htmlFor="sala-nome" className="text-[10px] font-black tracking-[.16em]" style={{ color: "#8a8378" }}>NOME DA SALA</label>
        <input id="sala-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder="Ex: Sexta do caos" className="w-full h-11 mt-1.5 px-3 rounded-[13px] text-[14px] text-white outline-none" style={{ background: "#16151a", border: "1px solid #2a2823" }} />
      </Card>
      )}

      {!chamando && (
      <Card>
        <p className="text-[10px] font-black tracking-[.16em]" style={{ color: "#8a8378" }}>COMO VAI SER</p>
        <div className="grid grid-cols-2 gap-1.5 mt-2">
          {([["solo", "Cada um por si", "todos contra todos"], ["times", "Por times", "o time soma as vendas"]] as const).map(([m, titulo, sub]) => (
            <button key={m} type="button" onClick={() => { setModo(m); limparChamados(); }} className="rounded-[12px] px-2.5 py-2 text-left"
              style={modo === m ? { background: "#1a1305", border: `1.5px solid ${GOLD}` } : { background: "#16151a", border: "1px solid #2a2823" }}>
              <b className="block text-[12.5px]" style={{ color: modo === m ? GOLD : "#e9e4d8" }}>{titulo}</b>
              <small className="block text-[10.5px]" style={{ color: "#8a8378" }}>{sub}</small>
            </button>
          ))}
        </div>
      </Card>
      )}

      {porTimes && <SalaTimesConfig cfg={cfg} onChange={setCfg} eu={eu} chamados={escolhidos} timeDe={timeDe} onRemover={tirarChamado}
        onAdicionarTime={() => setCfg({ ...cfg, n: cfg.n + 1 })} onRemoverTime={removerTime} onPorTime={mudarPorTime} />}

      {!chamando && !porTimes && (
      <Card>
        <p className="text-[10px] font-black tracking-[.16em]" style={{ color: "#8a8378" }}>QUANTOS LUTADORES</p>
        <div className="flex gap-1.5 flex-wrap mt-2">
          {SALA_VAGAS.map((v) => <Chip key={v} on={vagas === v} onClick={() => { setVagas(v); setEscolhidos((p) => p.slice(0, v - 1)); }}>{v}</Chip>)}
        </div>
        <p className="text-[10.5px] mt-3 leading-snug" style={{ color: "#8a8378" }}>Na honra: quem vende mais até 23:59 vence e ganha XP.</p>
      </Card>
      )}

      <Card>
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-black tracking-[.16em]" style={{ color: porTimes ? GOLD : "#8a8378" }}>{porTimes ? `CHAMANDO PRO ${nomeDoTime(cfg, cfg.ativo).toUpperCase()}` : "CHAMAR PRA SALA"}</p>
          <span className="text-[10px] font-black tracking-[.14em]" style={{ color: GOLD }}>{escolhidos.length} DE {maxConvites}</span>
        </div>
        <div className="relative mt-2">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "#8a8378" }} />
          <input id="sala-busca" aria-label="Buscar vendedor" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar vendedor…" className="w-full h-11 pl-10 pr-3 rounded-[13px] text-[13.5px] text-white outline-none" style={{ background: "#16151a", border: "1px solid #2a2823" }} />
        </div>
        {escolhidos.length > 0 && !porTimes && (
          <div className="flex gap-1.5 flex-wrap mt-2.5">
            {escolhidos.map((c) => (
              <button key={c.user_id} type="button" onClick={() => alternar(c)} className="h-8 pl-1 pr-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-black" style={{ background: "#1a1305", border: `1px solid ${GOLD}`, color: GOLD }}>
                <X1Avatar url={c.avatar_url} nome={c.nome} size={24} cor={GOLD} /> {primeiroNome(c.nome)} ×
              </button>
            ))}
          </div>
        )}
        {carregando ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin" style={{ color: "#8a8378" }} /></div>
        ) : candidatos.length === 0 && !chamando ? (
          <p className="text-[12px] py-4 text-center" style={{ color: "#8a8378" }}>{busca ? "Nenhum vendedor com esse nome." : "Ninguém pra chamar ainda."}</p>
        ) : (
          <div className="grid grid-cols-4 gap-2 mt-3">
            {candidatos.slice(0, 16).map((c) => {
              const on = escolhidos.some((x) => x.user_id === c.user_id);
              const selo = c.na_arena ? "● NA ARENA" : c.revanche ? "REVANCHE" : c.posicao ? `#${c.posicao}` : c.patente;
              const seloCor = c.na_arena ? OK : c.revanche ? GOLD : "#8a8378";
              return (
                <button key={c.user_id} type="button" onClick={() => alternar(c)} className="flex flex-col items-center gap-1 text-center active:scale-95 transition-transform">
                  <X1Avatar url={c.avatar_url} nome={c.nome} size={44} cor={on ? GOLD : "#3a3833"} style={on ? { boxShadow: `0 0 0 3px ${GOLD}44` } : undefined} />
                  <b className="block text-[11px] text-white max-w-[72px] truncate">{primeiroNome(c.nome)}</b>
                  <small className="block text-[8.5px] font-extrabold tracking-[.08em] truncate max-w-[72px]" style={{ color: seloCor }}>{selo}</small>
                </button>
              );
            })}
            {chamando && (
              <button type="button" onClick={copiarLink} className="flex flex-col items-center gap-1 text-center active:scale-95 transition-transform">
                <span className="w-11 h-11 rounded-full flex items-center justify-center" style={{ border: "2px dashed #3a3833", color: "#8a8378" }}><Link2 className="w-5 h-5" strokeWidth={2.4} /></span>
                <b className="block text-[11px] text-white">link</b>
                <small className="block text-[8.5px] font-extrabold tracking-[.08em]" style={{ color: "#8a8378" }}>COPIAR</small>
              </button>
            )}
          </div>
        )}
        <p className="text-[10.5px] mt-3 leading-snug" style={{ color: "#8a8378" }}>
          {chamando ? `Quem não for chamado também entra pelo link até lotar. Entrada até ${SALA_HORA_ENTRADA}h, saída até 12h.` : `Quem não for chamado também entra pelo link até lotar (o link aparece depois que a sala abre). Entrada até ${SALA_HORA_ENTRADA}h, saída até 12h. Sala com menos de 2 à meia-noite é cancelada.`}
        </p>
      </Card>

      <div className="fixed left-0 right-0 z-[40] px-4" style={{ bottom: "calc(env(safe-area-inset-bottom) + 74px)" }}>
        <div className="max-w-2xl mx-auto">
          {chamando ? (
            <button type="button" onClick={abrir} disabled={abrindo || !abertoAgora || escolhidos.length === 0} className="x1-btn ouro">
              {abrindo ? <Loader2 className="w-5 h-5 animate-spin" /> : <UserPlus className="w-5 h-5" strokeWidth={2.6} />}
              {escolhidos.length === 0 ? "ESCOLHE QUEM CHAMAR" : `CHAMAR ${escolhidos.length} PRA SALA`}
            </button>
          ) : (
            <button type="button" onClick={abrir} disabled={abrindo || !abertoAgora} className="x1-btn ouro">
              {abrindo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Users className="w-5 h-5" strokeWidth={2.6} />}
              {porTimes ? `ABRIR DESAFIO · ${cfg.n} TIMES` : "ABRIR SALA · NA HONRA"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
