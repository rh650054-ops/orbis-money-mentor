export { lerEstadoDoComeco, useComeco, useOndeParou, useResumoDoComeco } from "./api/use-comeco";
export { useGravarCustos, type CustoDigitado } from "./api/use-gravar";
export { ComecoCard } from "./components/comeco-card";
export { ComecoNovo } from "./components/comeco-novo";
export { CustoDoDia } from "./components/custo-do-dia";
export { DepoisDoDia } from "./components/depois-do-dia";
export { DicaPrimeiraVenda } from "./components/dica-primeira-venda";
export { FimDoTreino } from "./components/fim-do-treino";
export { SeuDiaCard } from "./components/seu-dia-card";
export { SobrouHojeNoBolso } from "./components/sobrou-no-bolso";
export { deveVoltarAoComeco, marcarComecoTerminado } from "./lib/retomar";
export { DiaExtra, VendasGuardadas } from "./components/teste-encerrado";
// 01/01/2027 (features/volta): the same stage, pieces and notice of the start
export { Casca, Fantasma, Titulo } from "./components/casca";
export { Horas } from "./components/horas";
export { Caixa, DESLIGADO, LIGADO, Linha, Opcao, Rotulo } from "./components/pecas";
export { temSuporte, type RespostaAviso } from "./lib/aviso";
export { guardarTextos, inscreverNoAviso, type AvisoNaHora } from "./lib/aviso-do-app";
export { diaDeVenda, reais } from "./lib/dias";
