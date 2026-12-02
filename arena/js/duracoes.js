// Tempos gráficos da Arena e as regras de duração da Deriv ("sobe ou desce").
// Funções puras, testadas em teste.mjs.

// Tempos gráficos oferecidos (minutos). Todos existem como vela na Deriv (granularity).
export const TEMPOS = [1, 2, 3, 5, 10, 15, 30, 60];
export const nomeTempo = (min) => (min >= 60 ? `${min / 60}h` : `${min}m`);

// "15m" → 900, "1d" → 86400, "15s" → 15, "1h" → 3600. Ticks ("5t") não viram segundos: devolve null.
export function segundos(txt) {
  const m = /^(\d+)\s*([smhdt])$/.exec(String(txt || '').trim());
  if (!m) return null;
  const mult = { s: 1, m: 60, h: 3600, d: 86400 }[m[2]];
  return mult ? +m[1] * mult : null;
}

// Converte as entradas de `contracts_for` do "sobe ou desce" em regras { tipo, min, max } em segundos.
// Na API nova o "sobe ou desce" vem com contract_category "callput" e uma barreira de exemplo (barriers: 1);
// "maior/menor que" vem separado, como "higherlower". Sem categoria (API antiga), vale a regra antiga: sem barreira.
export function regrasSobeDesce(available = []) {
  return available
    .filter((x) => x.contract_type === 'CALL' && (x.contract_category ? x.contract_category === 'callput' : !x.barrier && !(x.barriers > 0)))
    // contratos com início futuro ("forward") têm outras regras: só vale o início imediato
    .filter((x) => !x.start_type || x.start_type === 'spot')
    // sem duração máxima informada, considera sem limite
    .map((x) => ({ tipo: x.expiry_type, min: segundos(x.min_contract_duration), max: segundos(x.max_contract_duration) ?? Infinity, minTxt: x.min_contract_duration }))
    .filter((r) => r.tipo !== 'tick' && r.min !== null);
}

// O tempo gráfico (em minutos) é aceito pela Deriv nesse ativo?
export const liberado = (regras, minutos) => (regras || []).some((r) => r.min <= minutos * 60 && minutos * 60 <= r.max);

// Menor tempo gráfico da lista que o ativo aceita, ou null.
export const menorLiberado = (regras) => TEMPOS.find((t) => liberado(regras, t)) ?? null;

// Duração do contrato para o tempo gráfico: até 59 min em minutos, depois em horas.
export const duracaoContrato = (min) => (min >= 60 && min % 60 === 0 ? { duracao: min / 60, unidade: 'h' } : { duracao: min, unidade: 'm' });
