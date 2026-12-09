import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ScrollText } from "lucide-react";
import { ALVO_IOS } from "@/shared/lib/alvo";

// Termos de Uso — URL fixa: /termos

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-base font-bold text-foreground">{t}</h2>
    <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
  </section>
);

export default function Termos() {
  const navigate = useNavigate();
  // Volta pra tela de onde ele veio. Antes era fixo em /auth, o que jogava
  // quem ja' estava logado direto na tela de login.
  const voltar = () => (window.history.length > 1 ? navigate(-1) : navigate("/"));
  return (
    <div className="min-h-dvh bg-background">
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <button type="button" onClick={voltar} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </button>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <ScrollText className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Termos de Uso</h1>
            <p className="text-xs text-muted-foreground">Última atualização: 27 de novembro de 2026</p>
          </div>
        </div>

        <S t="1. Aceite">
          <p>
            Ao criar uma conta ou usar a <strong>Vant</strong> (vantapp.com.br), você concorda com
            estes Termos de Uso e com a nossa{" "}
            <Link to="/privacidade" className="text-primary underline">Política de Privacidade</Link>.
            Se não concordar, não use o serviço.
          </p>
        </S>

        <S t="2. O que é a Vant">
          <p>
            Uma ferramenta de gestão para vendedores autônomos: metas diárias, registro de vendas e
            custos, estoque, finanças, rankings, competições e um assistente de IA. A Vant é uma
            ferramenta de organização — <strong>não é consultoria financeira, contábil ou jurídica</strong>,
            e as sugestões do assistente de IA não substituem um profissional habilitado.
          </p>
        </S>

        <S t="3. Sua conta">
          <p>
            O cadastro exige CPF válido e dados verdadeiros. A conta é pessoal e intransferível; você
            é responsável por manter a senha em sigilo e por tudo que acontecer na sua conta. A Vant
            é destinada a maiores de 18 anos.
          </p>
        </S>

        <S t="4. Assinatura e pagamento">
          <p>
            O acesso completo depende de assinatura paga. Os planos são Essencial (mensal), Pro
            (mensal ou anual) e, como adicional, Banco adicional (mensal). Quem assina pelo site paga
            pela <strong>Hotmart</strong>; quem assina dentro do app no iPhone paga pela{" "}
            <strong>Apple</strong>, na conta Apple ID usada na compra.
          </p>
          <p>
            <strong>Assinatura pelo iPhone (App Store):</strong> o preço e o período aparecem na tela
            de planos e na confirmação da Apple antes da compra. O valor é cobrado na sua conta Apple
            ID ao confirmar a compra. A assinatura <strong>renova automaticamente</strong> pelo mesmo
            período e preço, e a cobrança da renovação acontece nas 24 horas antes do fim do período,
            a menos que a renovação automática seja desligada pelo menos 24 horas antes do fim. Você
            gerencia e cancela a assinatura nos Ajustes do iPhone → seu nome → Assinaturas (ou em
            "Gerenciar assinatura" no app). O cancelamento vale a partir do fim do período já pago.
            Pedidos de reembolso de compras pela App Store são feitos à Apple
            (reportaproblem.apple.com), conforme as regras dela.
          </p>
          <p>
            <strong>Assinatura pelo site (Hotmart):</strong> renovação, cancelamento e reembolso seguem
            as regras e prazos da Hotmart e do plano contratado. O não pagamento na renovação suspende
            o acesso após o período de carência. O cancelamento pode ser feito pela própria Hotmart a
            qualquer momento.
          </p>
          <p>
            Excluir a conta da Vant não cancela a assinatura sozinho: cancele também na Apple ou na
            Hotmart, conforme onde você assinou. Os preços podem mudar; uma mudança de preço de
            assinatura pela App Store segue as regras de aviso e consentimento da Apple.
          </p>
        </S>

        <S t="5. Regras de uso">
          <p>É proibido: fraudar rankings, competições ou extratos; usar a conta de terceiros; enviar conteúdo ilegal ou ofensivo na comunidade; tentar burlar a segurança do sistema; usar o serviço para atividades ilícitas. Violações podem levar à suspensão ou encerramento da conta, sem prejuízo das medidas legais.</p>
        </S>

        {/* The iPhone app has no X1 or X1 wallet (App Store 2.5.19, 09/12/2026): its terms don't mention them. */}
        <S t={ALVO_IOS ? "6. Funções financeiras" : "6. Carteira X1 e funções financeiras"}>
          <p>
            {!ALVO_IOS && <>Depósitos e saques da carteira X1 (somente na versão web) são processados pelo <strong>Mercado Pago</strong> e
            seguem as regras exibidas no app. </>}A conexão bancária (via Pluggy/Open Finance) e o envio
            de extratos são opcionais e só ocorrem com a sua autorização. Os valores, metas e
            relatórios exibidos dependem dos dados que você registra — confira sempre suas
            informações.
          </p>
        </S>

        <S t="7. Propriedade intelectual">
          <p>
            A Vant, sua marca, layout e código pertencem aos seus titulares. Seus dados são seus:
            você pode exportá-los (ex.: CSV) e excluí-los quando quiser.
          </p>
        </S>

        <S t="8. Limitação de responsabilidade">
          <p>
            Trabalhamos para manter o serviço disponível e correto, mas ele é fornecido "como está".
            Na extensão permitida pela lei, não respondemos por lucros cessantes, decisões tomadas
            com base nos relatórios ou indisponibilidades causadas por terceiros (hospedagem,
            pagamento, conexão bancária). Nada nestes termos exclui direitos do consumidor previstos
            em lei.
          </p>
        </S>

        <S t="9. Encerramento">
          <p>
            Você pode excluir sua conta a qualquer momento em Minha Conta → Excluir minha conta — a
            exclusão é definitiva e apaga seus dados conforme a Política de Privacidade. Podemos
            encerrar contas que violem estes termos.
          </p>
        </S>

        <S t="10. Alterações e contato">
          <p>
            Podemos atualizar estes termos, indicando a data no topo e avisando mudanças relevantes
            no app. Lei aplicável: brasileira; foro do seu domicílio, quando você for consumidor.
            Dúvidas: <strong>suporte@vantapp.com.br</strong>.
          </p>
        </S>

        <p className="text-xs text-muted-foreground pt-2 border-t border-border">
          Veja também a <Link to="/privacidade" className="text-primary underline">Política de Privacidade</Link>.
        </p>
      </div>
    </div>
  );
}
