/* /cla/chamar — call sellers by name or send the link. */
import { useDeferredValue, useState } from "react";
import { CalendarCheck, Check, Link2, Plus, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { useClaPainel, useClaSugestoes } from "../api/use-cla";
import { useConvidar } from "../api/use-cla-mutations";
import { Brasao } from "../components/brasao";
import { Carregando, Cartao, Falhou, OK, OURO, SUAVE, Tela } from "../components/pecas";
import { mandarConvite } from "../lib/convite";

export default function ChamarPage() {
  const navigate = useNavigate();
  const painel = useClaPainel(true, undefined, false);
  const [busca, setBusca] = useState("");
  const lista = useClaSugestoes(useDeferredValue(busca.trim()));
  const convidar = useConvidar();
  if (painel.isError) return <Falhou onTentar={() => void painel.refetch()} />;
  if (!painel.data) return <Carregando />;
  const { cla, membros, chamados } = painel.data;
  const vagas = [...membros.map((m) => ({ ...m, dentro: true })), ...chamados.map((c) => ({ ...c, dentro: false, eu: false }))].slice(0, 8);
  const cheio = membros.length >= 8;
  return (
    <Tela titulo="Chamar pro clã" voltar="/cla" rodape={membros.length > 1 ? <button type="button" className="x1-btn ouro" onClick={() => navigate("/cla/pacto")}><CalendarCheck className="w-5 h-5" />COMBINAR OS DIAS</button> : undefined}>
      <div className="flex items-center gap-3">
        <Brasao brasao={cla.brasao} nivel={cla.nivel} tamanho={56} />
        <div><p className="text-[20px] font-black leading-tight">{cla.nome}</p><p className="text-[13px]" style={{ color: SUAVE }}>{membros.length === 1 ? "Só você por enquanto. Com mais 1, já vale." : `${membros.length} de 8 no clã`}</p></div>
      </div>
      <Cartao>
        <ul className="grid grid-cols-4 gap-y-3 gap-x-1.5 text-center text-[12px] font-bold">
          {Array.from({ length: 8 }, (_, i) => vagas[i]).map((v, i) => v ? (
            <li key={v.user_id} className="grid justify-items-center gap-1" style={{ opacity: v.dentro ? 1 : 0.6 }}><X1Avatar url={v.avatar} nome={v.nome} size={52} cor={v.eu ? OURO : v.dentro ? OK : "#8f887c"} /><span className="truncate w-full">{v.eu ? "Você" : v.nome}</span>{!v.dentro && <span className="text-[11px] font-semibold -mt-1" style={{ color: "#8f887c" }}>chamado</span>}</li>
          ) : <li key={i} className="grid justify-items-center gap-1" style={{ color: "#8f887c" }}><span className="w-[52px] h-[52px] rounded-full grid place-items-center" style={{ border: "1.5px dashed #4a463e" }}><Plus className="w-[18px] h-[18px]" /></span>vaga</li>)}
        </ul>
      </Cartao>
      {cheio ? <p className="text-center text-[14px]" style={{ color: SUAVE }}>O clã está completo.</p> : (
        <>
          <button type="button" className="x1-btn ouro" style={{ height: 50, fontSize: 14 }} onClick={() => void mandarConvite(cla.nome, cla.codigo)}><Link2 className="w-5 h-5" />MANDAR O LINK NO WHATSAPP</button>
          <Cartao>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "#8f887c" }} />
              <input aria-label="Buscar vendedor" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar vendedor" className="w-full h-11 pl-10 pr-3 rounded-[13px] text-[16px] text-white outline-none focus:ring-2 focus:ring-[#F5B800]/50" style={{ background: "#16151a", border: "1px solid #2a2823" }} />
            </div>
            <ul className="mt-1.5">
              {lista.data?.map((s) => {
                const ja = chamados.some((c) => c.user_id === s.user_id);
                return (
                  <li key={s.user_id} className="flex items-center gap-2.5 py-2.5 border-t first:border-t-0" style={{ borderColor: "#22201a" }}>
                    <X1Avatar url={s.avatar} nome={s.nome} size={42} cor={ja ? OK : "#8f887c"} />
                    <div className="flex-1 min-w-0"><p className="text-[15px] font-extrabold truncate">{s.nome}</p><p className="text-[12px]" style={{ color: "#8f887c" }}>{s.dias === 0 ? "sem venda nos últimos 30 dias" : `vendeu ${s.dias} ${s.dias === 1 ? "dia" : "dias"} nos últimos 30`}</p></div>
                    <button type="button" disabled={ja || convidar.isPending} onClick={() => convidar.mutate(s.user_id)} aria-label={ja ? `${s.nome} já foi chamado` : `Chamar ${s.nome}`} className="h-10 px-3.5 rounded-full border text-[12px] font-extrabold inline-flex items-center gap-1.5" style={ja ? { color: OK, borderColor: "rgba(61,214,140,.4)", background: "#0d1f16" } : { color: OURO, borderColor: "#3a2f0c", background: "#1a1305" }}>{ja ? <><Check className="w-3.5 h-3.5" strokeWidth={3} />CHAMADO</> : "CHAMAR"}</button>
                  </li>
                );
              })}
            </ul>
            {lista.data?.length === 0 && <p className="text-center text-[13px] py-4" style={{ color: "#8f887c" }}>{busca.trim() ? "Ninguém sem clã com esse nome." : "Ninguém pra sugerir agora. Mande o link."}</p>}
          </Cartao>
        </>
      )}
    </Tela>
  );
}
