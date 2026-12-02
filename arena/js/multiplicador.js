// Multiplicadores da Deriv: contas puras (testadas em teste.mjs).
// No multiplicador não há vencimento: a operação fecha no stop loss, no take profit,
// no "stop out" (perdeu o valor todo) ou quando a Arena vende depois de X velas.

// Alavancagens que o ativo aceita no multiplicador (ex.: [100, 200, 300, 500, 800]), em ordem. [] = não tem.
export function regrasMult(available = []) {
  const m = available.find((x) => x.contract_category === 'multiplier' && x.contract_type === 'MULTUP');
  return m ? [...(m.multiplier_range || [])].map(Number).sort((a, b) => a - b) : [];
}

const dentro = (x, min, max) => Math.min(max, Math.max(min, x));
const centavos = (x) => Math.round(x * 100) / 100;

// Stop loss e take profit em dinheiro, a partir da distância no gráfico.
// Lucro/perda do multiplicador ≈ valor × alavancagem × (variação do preço ÷ preço).
// `limites` vem do validation_params da Deriv: { stop_loss: {min,max}, take_profit: {min,max} }.
export function limitesMult({ valor, multiplicador, distancia, preco, alvo = 2, limites = {} }) {
  const slMin = +(limites.stop_loss?.min ?? 0.1), slMax = Math.min(valor, +(limites.stop_loss?.max ?? valor));
  const tpMin = +(limites.take_profit?.min ?? 0.1), tpMax = +(limites.take_profit?.max ?? Infinity);
  const bruto = (valor * multiplicador * distancia) / preco;
  const stop = centavos(dentro(bruto, slMin, slMax));
  const take = centavos(dentro(stop * alvo, tpMin, tpMax));
  return { stop, take, ajustado: Math.abs(stop - bruto) > 0.01 };
}

// Taxa de acerto que empata, com base no ganho e na perda médios de verdade.
// Nas opções a perda é o valor todo, então dá 1 ÷ (1 + retorno). No multiplicador depende do stop e do alvo.
export function empateReal(operacoes, retornoPadrao = 0.85) {
  const ganhos = operacoes.filter((o) => o.profit > 0), perdas = operacoes.filter((o) => o.profit < 0);
  if (!ganhos.length || !perdas.length) return 1 / (1 + retornoPadrao);
  const g = ganhos.reduce((a, o) => a + o.profit, 0) / ganhos.length;
  const p = -perdas.reduce((a, o) => a + o.profit, 0) / perdas.length;
  return p / (g + p);
}
