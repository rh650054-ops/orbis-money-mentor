/* What goes to the AI and to whom (26/11/2026, App Store 5.1.1(i) / 5.1.2(i)): one row per
   feature, naming the companies that receive it. 2026-11-28: two providers only (Anthropic and
   OpenAI); Google (Gemini) and Cerebras left every row; "Importar histórico" added. The same text in the Terms screen ("O que é
   enviado e pra quem"), the AI sheet and Minha Conta, so the vendor always reads the same promise.
   2027-01-01: rows completed after reading what each function really sends. Keep in sync with the edge functions gated by _shared/consentimento-ia.ts and with Privacidade. */
import { Link } from "react-router-dom";

const LINHAS: { funcao: string; dados: string; quem: string }[] = [
  { funcao: "Mentor (chat e voz)", dados: "o que você escreve ou fala, seu apelido, o que você vende e, junto de cada pergunta, suas vendas, metas, calotes, estoque, finanças, contas a vencer (nome e valor) e ranking", quem: "Anthropic (texto) e OpenAI (ouvir e falar)" },
  { funcao: "Dicas e relatórios do dia", dados: "vendas, meta, horários, produtos, abordagens, calotes, custos, gastos e contas a vencer (nome e valor)", quem: "Anthropic; OpenAI de reserva" },
  { funcao: "Mensagem do DEFCON", dados: "números da sua meta, das vendas e das abordagens", quem: "Anthropic; OpenAI de reserva" },
  { funcao: "Dica do clima", dados: "cidade, meta, vendas do dia, melhores horários e contas a vencer (nome e valor)", quem: "Anthropic; OpenAI de reserva" },
  { funcao: "Objetivo de lucro", dados: "seu apelido, vendas, calotes, produtos, estoque, custos, gastos e o movimento do banco (entradas no total e saídas por categoria, se o banco estiver conectado) dos últimos 60 dias", quem: "Anthropic; OpenAI de reserva" },
  { funcao: "Ler nota fiscal", dados: "a foto da nota que você escolhe", quem: "Anthropic" },
  { funcao: "Raio-X e conferência de extrato", dados: "o extrato que você envia (pode ter seu nome, banco e transações) e seu apelido", quem: "Anthropic; OpenAI de reserva" },
  { funcao: "Importar histórico", dados: "o PDF, a foto ou as anotações de vendas e gastos que você envia (com o que estiver escrito neles)", quem: "Anthropic; OpenAI de reserva" },
  { funcao: "Estúdio de Marca", dados: "o que você pede na arte (estilo, produto, cores, frase), o nome da banca, o contato que você puser, a arte anterior e a foto de referência, se você enviar", quem: "OpenAI" },
];

export function TextoIa() {
  return (
    <div className="flex flex-col gap-3 text-[13px] leading-snug text-left" style={{ color: "#B9B3A6" }}>
      <p>
        A VANT usa a IA de duas empresas dos EUA, <b style={{ color: "#F4F1EA" }}>Anthropic (Claude)</b> e{" "}
        <b style={{ color: "#F4F1EA" }}>OpenAI (ChatGPT)</b>, e manda só o necessário pra cada função.
        "De reserva" quer dizer: só quando a primeira falha.
      </p>
      <ul className="rounded-[20px] divide-y divide-white/[.07]" style={{ background: "linear-gradient(170deg,#191919,#0C0C0C)", border: "1px solid rgba(255,255,255,.10)" }}>
        {LINHAS.map((l) => (
          <li key={l.funcao} className="px-3.5 py-3">
            <b className="block text-[14px] font-extrabold" style={{ color: "#F4F1EA" }}>{l.funcao}</b>
            <span className="block mt-0.5">{l.dados.charAt(0).toUpperCase() + l.dados.slice(1)}.</span>
            <span className="block mt-1 text-[12px] font-bold" style={{ color: "#F5B800" }}>Vai pra {l.quem}</span>
          </li>
        ))}
      </ul>
      <p>
        A VANT não manda seu CPF nem sua senha. Se o CPF estiver escrito num extrato, numa nota ou num arquivo que você enviar, ele vai junto.
        As empresas recebem os dados só pra gerar a resposta.
      </p>
      <p>
        Sem autorização, nada disso é enviado e o resto da VANT continua funcionando. Você muda quando quiser em{" "}
        <b style={{ color: "#F4F1EA" }}>Minha Conta › Inteligência artificial</b>. Como cada empresa trata e guarda os dados está na{" "}
        <Link to="/privacidade" className="underline underline-offset-2" style={{ color: "#F5B800" }}>Política de Privacidade</Link>.
      </p>
    </div>
  );
}
