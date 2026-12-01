/** VANT Indica terms. Version must match parc_config.indica_termos_versao (the server refuses others).
 *  DRAFT for Rick's review (30/11/2026): the final text is his. */
export const TERMOS_VERSAO = "2026-12-01";

export const TERMOS: { t: string; p: string[] }[] = [
  { t: "1. O que é", p: [
    "O VANT Indica é o programa de indicação da VANT. Quem participa recebe um código e um link próprios e ganha uma comissão quando uma pessoa indicada faz o primeiro pagamento de uma assinatura da VANT.",
    "Participar é gratuito e voluntário. Não cria vínculo de emprego, sociedade ou representação comercial com a VANT.",
  ] },
  { t: "2. Quem pode participar", p: [
    "Assinantes ativos da VANT, maiores de 18 anos, com uma única conta. Parceiros que já têm contrato próprio com a VANT (influenciadores e afiliados) continuam no contrato deles.",
    "Se a sua assinatura for cancelada, você continua com as comissões já conquistadas e pode sacá-las, mas novas indicações não geram comissão enquanto a assinatura estiver inativa.",
  ] },
  { t: "3. Quando a indicação vale", p: [
    "A indicação vale quando a pessoa cria a conta pelo seu link e faz o primeiro pagamento em até 90 dias depois do cadastro. Reativar a sua assinatura não reinicia esse prazo.",
    "A conta do indicado decide quem indicou. Uma mesma assinatura nunca gera comissão para duas pessoas. Se a conta já tiver sido indicada por outro parceiro, a comissão é dele.",
    "Não há comissão por cadastro, teste grátis, instalação do app, avaliação nas lojas nem pelas renovações.",
  ] },
  { t: "4. Valor da comissão", p: [
    "30% do primeiro pagamento efetivamente feito pelo cliente, antes das taxas da plataforma de pagamento e sem os juros de parcelamento. Descontos e cupons reduzem a comissão na mesma proporção.",
    "No plano anual, a comissão é calculada sobre o valor efetivamente pago e confirmado. Valores parcelados que ainda não foram recebidos pela VANT não são antecipados.",
    "Compras feitas pelo iPhone (App Store) ficam em análise e não têm valor de comissão até a VANT publicar a regra específica para elas.",
    "Os valores do simulador são estimativas pelos preços atuais e não são promessa de ganho.",
  ] },
  { t: "5. Liberação, reembolsos e estornos", p: [
    "A comissão fica pendente até o fim do prazo de reembolso da compra e é liberada no dia seguinte, se não houver reembolso.",
    "Reembolso, chargeback ou cancelamento da compra cancelam a comissão. Se ela já tiver sido sacada, o valor é descontado das próximas comissões e o saldo pode ficar negativo até ser compensado.",
  ] },
  { t: "6. Saques", p: [
    "O saque é feito por Pix, para uma chave no seu nome, a partir de R$ 50,00 de saldo disponível, e sempre pelo saldo disponível inteiro. Só pode haver um saque em andamento por vez.",
    "Os saques são pagos uma vez por mês, no dia 10, por Pix. Se o dia 10 não for dia útil, o pagamento é feito no próximo dia útil.",
    "Pedidos feitos até o dia 5 entram no pagamento do dia 10 do mesmo mês. Pedidos feitos depois do dia 5 entram no pagamento do mês seguinte.",
    "Saldos abaixo de R$ 50,00 continuam acumulados para o próximo saque. Só comissões já liberadas podem ser sacadas. O comprovante fica disponível no painel.",
  ] },
  { t: "7. Condutas proibidas", p: [
    "Indicar a si mesmo ou contas suas, criar contas falsas, oferecer dinheiro ou vantagens por cadastro, usar anúncios com a marca VANT sem autorização, prometer ganhos ou resultados, enviar spam e divulgar informações falsas sobre a VANT.",
    "Em caso de suspeita de fraude, a VANT pode reter comissões para análise, cancelar as comissões irregulares e suspender a participação.",
  ] },
  { t: "8. Dados pessoais", p: [
    "Para pagar, a VANT guarda a sua chave Pix e o histórico de comissões e saques. A chave aparece mascarada no app e é apagada quando você exclui a sua conta. O indicado aparece para você só pelo primeiro nome e pela inicial do sobrenome.",
    "Mais detalhes na Política de Privacidade da VANT.",
  ] },
  { t: "9. Impostos e mudanças", p: [
    "As comissões são rendimentos de quem as recebe. Cada participante é responsável pelas próprias obrigações fiscais.",
    "A VANT pode mudar estes termos avisando no app. As comissões já conquistadas seguem a regra do dia em que foram geradas.",
  ] },
];
