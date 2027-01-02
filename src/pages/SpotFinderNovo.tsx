import { useMarcarPasso } from "@/components/jornada/useJornada";
import { useEffect, useMemo, useRef, useState } from "react";
import { Radar, Trophy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { travaPro, useAcessoQuery } from "@/shared/api/acesso";
import { TelaSoPro } from "@/shared/components/pro/tela-so-pro";
import { PreviaSinais } from "@/shared/components/pro/previas";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { useToast } from "@/shared/hooks/use-toast";
import { formatCurrency } from "@/shared/lib/utils";
import { getUltimaPosicao, setUltimaPosicao } from "@/shared/lib/gps-last";
import SpotMap from "@/components/spotfinder/SpotMap";
import { nomeDoSinal } from "@/components/defcon/DefconSinalSheet";
import { BarraLugar, FormBusca, Raios } from "@/components/spotfinder/BuscaSinal";
import { Buscando, Falhou, Vazio } from "@/components/spotfinder/EstadosBusca";
import { LinhaSinal } from "@/components/spotfinder/LinhaSinal";
import { SinalDeAgora } from "@/components/spotfinder/SinalDeAgora";
import { CARTAO, DIAS_SEM, GOLD, HOT, OK, RAIOS, TXT2, type Cidade, type Duracao, type Meu, type Sinal } from "@/components/spotfinder/caca-lib";

function SpotFinderTela() {
  // jornada do teste: abrir esta tela cumpre o passo "sinal" do dia
  useMarcarPasso("sinal");
  const { user } = useAuth();
  const { toast } = useToast();

  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const [lugar, setLugar] = useState("");
  const [raio, setRaio] = useState(2);
  const [raioVisto, setRaioVisto] = useState(2); // radius of the answer on the screen (the city search uses 5 or more)
  const [vazio, setVazio] = useState(false);
  const [trocando, setTrocando] = useState(true); // form open; closes when a search starts
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [origem, setOrigem] = useState<"gps" | "cidade" | "lugar" | null>(null);
  const [origemLabel, setOrigemLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [sinais, setSinais] = useState<Sinal[]>([]);
  const [meus, setMeus] = useState<Meu[]>([]);
  const [naRua, setNaRua] = useState(0);
  const [nota, setNota] = useState<string | null>(null);
  // 02/01/2027: a search that FAILED is not "no traffic lights here". Keeps what to run again.
  const [falhou, setFalhou] = useState<{ deNovo: () => void } | null>(null);
  const pedido = useRef(0); // only the latest search may write on the screen
  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [escolhendoCidade, setEscolhendoCidade] = useState(false);

  const carregarMeus = () =>
    (supabase as any).rpc("caca_sinal_meus").then(({ data }: any) => setMeus(((data as Meu[]) || []).map((m) => ({ ...m, rs_hora: m.rs_hora != null ? Number(m.rs_hora) : null, total: Number(m.total) }))));

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("city, state").eq("user_id", user.id).maybeSingle().then(({ data }: any) => {
      if (data?.city) setCity(data.city);
      if (data?.state) setUf(data.state);
    });
    (supabase as any).rpc("caca_cidades").then(({ data }: any) => setCidades((data as Cidade[]) || []));
    carregarMeus();
    supabase.from("user_presence").select("user_id", { count: "exact", head: true }).gte("last_active_at", new Date(Date.now() - 15 * 60000).toISOString())
      .then(({ count }: any) => setNaRua(count || 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const carregar = async (c: { lat: number; lng: number }, r: number) => {
    const meu = ++pedido.current;
    setRaioVisto(r);
    setTrocando(false);
    setVazio(false);
    setLoading(true);
    setNota(null);
    setFalhou(null);
    try {
      // rpc() does not throw when the server refuses or takes too long: the failure comes in "error"
      const { data, error } = await (supabase as any).rpc("caca_sinais_quentes", { p_lat: c.lat, p_lng: c.lng, p_raio_km: r });
      if (meu !== pedido.current) return;
      if (error) throw error;
      const lista = (((data as any[]) || []) as Sinal[]).map((s) => ({
        ...s, distancia_km: Number(s.distancia_km), score: Number(s.score),
        rs_hora: s.rs_hora != null ? Number(s.rs_hora) : null, total: s.total != null ? Number(s.total) : null,
      }));
      setSinais(lista);
      if (lista.length === 0) setVazio(true);
    } catch (e) {
      if (meu !== pedido.current) return;
      avisar.erro("SpotFinder: buscar sinais", e);
      setSinais([]);
      setFalhou({ deNovo: () => { void carregar(c, r); } });
    } finally {
      if (meu === pedido.current) setLoading(false);
    }
  };

  const pertoDeMim = () => {
    if (!("geolocation" in navigator)) { buscar(); return; }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const c = { lat: p.coords.latitude, lng: p.coords.longitude };
        setUltimaPosicao(c.lat, c.lng);
        setCenter(c); setOrigem("gps"); setOrigemLabel("Perto de você");
        carregar(c, raio);
      },
      () => {
        const ult = getUltimaPosicao(24 * 3600 * 1000);
        if (ult) { const c = { lat: ult.lat, lng: ult.lng }; setCenter(c); setOrigem("gps"); setOrigemLabel("Perto da sua última posição"); carregar(c, raio); return; }
        setLoading(false);
        toast({ title: "Sem GPS agora", description: "Buscando pela sua cidade." });
        buscar(city, uf, lugar, true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  // BUSCAR: cidade + lugar (rua/avenida) → centro vem do próprio banco.
  const buscar = async (c0 = city, u0 = uf, termo = lugar, semGps = false) => {
    if (!c0) { setEscolhendoCidade(true); toast({ title: "Escolhe a cidade primeiro" }); return; }
    setLoading(true);
    setNota(null);
    setFalhou(null);
    setVazio(false);
    try {
      const t = termo.trim();
      if (t.length >= 3) {
        const { data, error } = await (supabase as any).rpc("caca_buscar_lugar", { p_city: c0, p_uf: u0, p_termo: t });
        if (error) throw error;
        const row = (data as any[])?.[0];
        if (!row) {
          setLoading(false);
          setNota(`Não achei "${t}" em ${c0}. Tenta o nome da avenida ou rua principal do bairro.`);
          return;
        }
        const c = { lat: Number(row.lat), lng: Number(row.lng) };
        setCenter(c); setOrigem("lugar"); setOrigemLabel(`${t}, ${c0} · ${row.total} sina${row.total === 1 ? "l" : "is"}`);
        await carregar(c, raio);
        return;
      }
      const { data, error } = await (supabase as any).rpc("caca_cidade_centro", { p_city: c0, p_uf: u0 });
      if (error) throw error;
      const row = (data as any[])?.[0];
      if (!row) { setLoading(false); setNota(`${c0} ainda não está mapeada. Use o GPS ou escolha outra cidade.`); setEscolhendoCidade(true); return; }
      const c = { lat: Number(row.lat), lng: Number(row.lng) };
      setCenter(c); setOrigem("cidade"); setOrigemLabel(semGps ? `Sem GPS: centro de ${c0}` : `Centro de ${c0}`);
      await carregar(c, Math.max(raio, 5));
    } catch (e) {
      setLoading(false);
      avisar.erro("SpotFinder: achar o lugar", e);
      setFalhou({ deNovo: () => { void buscar(c0, u0, termo, semGps); } });
    }
  };

  const mudarRaio = (r: number) => { setRaio(r); if (center) carregar(center, r); };

  const informarDuracao = async (osm: number, d: Duracao) => {
    if (!user) return;
    const { error } = await (supabase as any).from("caca_sinal_duracoes").upsert({ user_id: user.id, osm_id: osm, duracao: d }, { onConflict: "user_id,osm_id" });
    if (error) {
      avisar.usuario("Não consegui registrar o tempo do sinal. Tenta de novo.", error, "SpotFinder: informar duração");
      return;
    }
    setSinais((prev) => prev.map((s) => (s.osm_id === osm ? { ...s, duracao: s.duracao ?? d, duracao_votos: s.duracao_votos + 1 } : s)));
    toast({ title: "Valeu! Tempo do sinal registrado." });
  };

  const jaVendi = async (s: Sinal) => {
    if (!user) return;
    const desde = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
    const { data: sess } = await supabase.from("challenge_sessions").select("id, date, total_sold")
      .eq("user_id", user.id).in("status", ["completed", "abandoned"]).is("sinal_osm_id", null).gte("date", desde)
      .order("date", { ascending: false }).limit(1);
    const ultima = (sess as any[])?.[0];
    if (!ultima) { toast({ title: "Marque no fim do DEFCON", description: "Quando você encerrar o dia ali, a Vant pergunta o ponto e guarda seu histórico." }); return; }
    const { data: prof } = await supabase.from("profiles").select("compartilha_pontos").eq("user_id", user.id).maybeSingle();
    const comp = (prof as any)?.compartilha_pontos !== false;
    const { error } = await supabase.from("challenge_sessions").update({ sinal_osm_id: s.osm_id, sinal_compartilha: comp } as never).eq("id", ultima.id);
    if (error) {
      avisar.usuario("Não consegui ligar o sinal ao seu DEFCON. Tenta de novo.", error, "SpotFinder: já vendi aqui");
      return;
    }
    toast({ title: `${nomeDoSinal(s)} ligado ao seu DEFCON de ${String(ultima.date).slice(8, 10)}/${String(ultima.date).slice(5, 7)}`, description: "Entrou no seu histórico." });
    carregarMeus();
  };

  // ===== inteligência =====
  const agora = new Date();
  const h = agora.getHours();
  const melhorAgora = useMemo(() => {
    const cand = sinais.filter((s) => s.horas && s.vendedores >= 3);
    if (!cand.length) return null;
    const val = (s: Sinal) => (s.horas![h] || 0) + (s.horas![(h + 1) % 24] || 0);
    const best = [...cand].sort((a, b) => val(b) - val(a))[0];
    return best && val(best) > 0 ? best : null;
  }, [sinais, h]);
  const melhorMeu = meus[0] ?? null;
  const meuHoje = useMemo(() => meus.find((m) => m.melhor_dia_semana === agora.getDay()) ?? null, [meus]); // eslint-disable-line react-hooks/exhaustive-deps
  const hot = sinais.filter((s) => s.rs_hora != null).length;
  const semVenda = sinais.some((s) => s.vendedores === 0);
  const proximoRaio = RAIOS.find((r) => r > raioVisto) ?? null;

  return (
    <div className="space-y-3 pb-8 max-w-2xl mx-auto">
      {/* ===== TOP: title and search. After a search the form becomes one line ===== */}
      <div className="relative -mx-4 px-4 pt-1 pb-1">
        {!center && (
          <span className="absolute inset-x-0 -top-[52px] bottom-0 overflow-hidden pointer-events-none" style={{ background: "radial-gradient(70% 56% at 88% 14%,rgba(245,184,0,.19),transparent 72%)" }}>
            {[110, 180, 250].map((d, i) => <span key={d} className="absolute rounded-full" style={{ right: 52 - d / 2, top: 66 - d / 2, width: d, height: d, border: `1px solid rgba(245,184,0,${[0.38, 0.22, 0.13][i]})` }} />)}
          </span>
        )}
        <div className="relative flex items-center justify-between gap-3">
          <h1 className="text-[26px] font-extrabold tracking-tight leading-none text-foreground">Caça-Sinal</h1>
          {naRua > 0 && <span className="inline-flex items-center gap-1.5 text-[13px] font-bold" style={{ color: TXT2 }}><span className="w-2 h-2 rounded-full" style={{ background: OK }} /> {naRua} na rua agora</span>}
        </div>
        {!center && <p className="relative text-[15px] leading-snug mt-3 max-w-[285px]" style={{ color: TXT2 }}>Os semáforos onde os vendedores da Vant mais vendem, com tempo do sinal e melhores horas.</p>}
        <div className="relative mt-4">
          {trocando || !center
            ? <FormBusca city={city} uf={uf} lugar={lugar} setLugar={setLugar} cidades={cidades} escolhendo={escolhendoCidade} setEscolhendo={setEscolhendoCidade}
                onCidade={(c) => { setCity(c.cidade); setUf(c.uf); setEscolhendoCidade(false); buscar(c.cidade, c.uf, lugar); }}
                onPerto={pertoDeMim} onBuscar={() => buscar()} loading={loading} />
            : <BarraLugar texto={origemLabel} gps={origem === "gps"} onTrocar={() => setTrocando(true)} />}
        </div>
        <div className="mt-2.5"><Raios raio={center ? raioVisto : raio} onMudar={mudarRaio} /></div>
      </div>

      {nota && !loading && <p role="status" className="rounded-[18px] px-4 py-3.5 text-[14px] leading-relaxed" style={{ ...CARTAO, color: "#f4f1ea" }}>{nota}</p>}
      {falhou && !loading && <Falhou deNovo={falhou.deNovo} />}
      {vazio && !loading && <Vazio maior={proximoRaio} onMaior={mudarRaio} />}
      {loading && <Buscando />}

      {!loading && melhorAgora && <SinalDeAgora s={melhorAgora} dia={agora.getDay()} h={h} />}

      {!loading && melhorMeu && melhorMeu.rs_hora != null && (
        <div className="rounded-[22px] p-4" style={{ background: "linear-gradient(165deg,#1a1305,#111111 60%)", border: `1px solid ${GOLD}44` }}>
          <p className="text-[12px] font-black tracking-[.08em]" style={{ color: GOLD }}>SEU MELHOR PONTO · DO SEU DEFCON</p>
          <div className="flex items-start justify-between gap-4 mt-1.5">
            <p className="text-[17px] font-extrabold leading-snug text-foreground">{nomeDoSinal({ vias: melhorMeu.vias, osm_id: melhorMeu.osm_id })}</p>
            <p className="orbis-num text-[20px] font-black leading-snug shrink-0" style={{ color: OK }}>{formatCurrency(melhorMeu.rs_hora).replace(/,00$/, "")}<span className="text-[13px] font-bold">/h</span></p>
          </div>
          <p className="text-[13px] leading-relaxed mt-1" style={{ color: TXT2 }}>
            {melhorMeu.dias} dia{melhorMeu.dias === 1 ? "" : "s"} lá.
            {melhorMeu.melhor_dia_semana != null && melhorMeu.melhor_hora != null && <> Seu melhor horário é {DIAS_SEM[melhorMeu.melhor_dia_semana]} às {melhorMeu.melhor_hora}h.</>}
            {meuHoje && meuHoje.osm_id !== melhorMeu.osm_id && <> Hoje ({DIAS_SEM[agora.getDay()]}) seu melhor histórico é em <b className="text-foreground">{nomeDoSinal({ vias: meuHoje.vias, osm_id: meuHoje.osm_id })}</b>.</>}
          </p>
        </div>
      )}

      {!loading && center && sinais.length > 0 && (
        <div className="isolate" /* the map library uses z-index up to 1000: without this it draws over the bottom bar */>
          <SpotMap
            center={center}
            spots={[
              ...(origem === "gps" ? [{ id: "eu", name: "Você", lat: center.lat, lng: center.lng, me: true }] : []),
              ...sinais.map((s, i) => ({
                id: String(s.osm_id), name: nomeDoSinal(s), lat: s.lat, lng: s.lng, pos: i + 1,
                tom: (s.rs_hora != null && s.vendedores >= 3 ? "quente" : s.vendedores > 0 ? "testado" : "frio") as "quente" | "testado" | "frio",
              })),
            ]}
            signals={[]}
            onSelect={(id) => document.getElementById(`sinal-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 px-1">
            {[[HOT, `quente, vendas reais (${hot})`], [GOLD, "top 3"], ["#6b6555", "só semáforo"]].map(([cor, l]) => (
              <span key={l} className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: TXT2 }}><span className="w-2 h-2 rounded-full" style={{ background: cor }} /> {l}</span>
            ))}
          </div>
        </div>
      )}

      {!loading && user && sinais.length > 0 && (
        <section>
          <div className="flex items-baseline justify-between px-1 pt-2 pb-2.5">
            <h2 className="text-[18px] font-extrabold text-foreground">Do melhor pro mais fraco</h2>
            <span className="text-[13px] font-semibold" style={{ color: TXT2 }}>{sinais.length} sina{sinais.length === 1 ? "l" : "is"}</span>
          </div>
          <div className="rounded-[22px] overflow-hidden" style={CARTAO}>
            {sinais.map((s, i) => <LinhaSinal key={s.osm_id} s={s} pos={i + 1} aberta={i === 0 && !melhorAgora} onDuracao={informarDuracao} onJaVendi={jaVendi} />)}
          </div>
          {semVenda && (
            <p className="flex gap-2.5 px-1 pt-3 text-[13px] leading-relaxed" style={{ color: TXT2 }}>
              <Trophy className="w-4 h-4 shrink-0 mt-0.5" style={{ color: GOLD }} />
              <span>Nos "sem venda", ninguém da Vant vendeu ainda. <b style={{ color: GOLD }}>Seja o primeiro</b>: marca o ponto no fim do DEFCON.</span>
            </p>
          )}
        </section>
      )}

      {!loading && sinais.length === 0 && !center && !nota && !falhou && (
        <p className="text-[13px] leading-relaxed px-1 pt-1" style={{ color: TXT2 }}>
          Toque em <b style={{ color: GOLD }}>Perto de mim</b> ou busque uma rua. São 18 mil semáforos em 63 cidades, com o nome do cruzamento. Quanto mais gente marca o ponto no fim do DEFCON, mais esperto fica.
        </p>
      )}
    </div>
  );
}

/* Caça-Sinal é do VANT Pro (Rick, 25/10/2026). Essencial vê a tela do Pro com a prévia fosca. */
export default function SpotFinder() {
  const { user } = useAuth();
  const acesso = useAcessoQuery(user?.id);
  if (travaPro(acesso)) {
    return (
      <TelaSoPro icone={<Radar className="w-5 h-5" strokeWidth={2.4} />} titulo="O Caça-Sinal é do VANT Pro"
        texto="Os semáforos que mais vendem perto de você, quanto dá por hora e o melhor horário de cada um. Sobe pro Pro e chega antes dos outros."
        previa={<PreviaSinais />} comEssencial={acesso.data?.plano === "sem_plano"} />
    );
  }
  return <SpotFinderTela />;
}
