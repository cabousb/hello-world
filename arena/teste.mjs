import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TODOS, ROBOS_CLASSICOS, CONSELHO, disputa, liquidar, velasSinteticas, rsi, ema, barrarPorConsenso, pivos } from './js/estrategias.js';

test('em campo: ZONAS, FIBONACCI e ARQUITETO; clássicos guardados com ids únicos', () => {
  assert.deepEqual(TODOS.map((r) => r.name), ['ZONAS', 'FIBONACCI', 'ARQUITETO']);
  const todos = [...TODOS, ...ROBOS_CLASSICOS, CONSELHO];
  assert.equal(new Set(todos.map((r) => r.id)).size, 15);
});

test('todo robô vota sem erro em 200 mercados aleatórios', () => {
  for (let s = 1; s <= 200; s++) {
    const r = disputa(velasSinteticas(120, 100, s), { notaMinima: 0, robos: [...TODOS, ...ROBOS_CLASSICOS, CONSELHO] });
    assert.equal(r.votos.length, 15);
    for (const v of r.votos) {
      assert.ok([null, 'CALL', 'PUT'].includes(v.direction));
      assert.ok(v.confidence >= 0 && v.confidence <= 1, `${v.robo.id}: ${v.confidence}`);
      assert.equal(typeof v.reason, 'string');
    }
  }
});

test('liquidar: ganho, perda e empate', () => {
  const op = { direction: 'CALL', openPrice: 10, amount: 100 };
  assert.deepEqual(liquidar(op, 11, 0.85), { result: 'ganho', profit: 85 });
  assert.deepEqual(liquidar(op, 9, 0.85), { result: 'perda', profit: -100 });
  assert.deepEqual(liquidar({ ...op, direction: 'PUT' }, 9, 0.85), { result: 'ganho', profit: 85 });
  assert.deepEqual(liquidar(op, 10, 0.85), { result: 'empate', profit: 0 });
});

test('indicadores básicos', () => {
  const sobe = Array.from({ length: 30 }, (_, i) => i + 1);
  assert.equal(rsi(sobe).at(-1), 100);
  assert.ok(ema(sobe, 9).at(-1) > ema(sobe, 21).at(-1));
});

import { lerHora, dentroDaJanela, lerNoticias, noticiaAtiva, podeOperar, minutosBrasilia, registrarParaCastigo, castigados } from './js/filtros.js';

test('janela de horário, inclusive virando a meia-noite', () => {
  assert.equal(dentroDaJanela(lerHora('10:00'), lerHora('09:00'), lerHora('12:00')), true);
  assert.equal(dentroDaJanela(lerHora('12:00'), lerHora('09:00'), lerHora('12:00')), false);
  assert.equal(dentroDaJanela(lerHora('23:30'), lerHora('22:00'), lerHora('02:00')), true);
  assert.equal(dentroDaJanela(lerHora('03:00'), lerHora('22:00'), lerHora('02:00')), false);
  assert.equal(lerHora('25:00'), null);
  assert.equal(minutosBrasilia(new Date('2026-12-02T13:05:00Z')), lerHora('10:05'));
});

test('notícias: pausa 15 min antes e 30 depois', () => {
  const n = lerNoticias('10:30 Payroll\n16h00 Fed\nlixo');
  assert.equal(n.length, 2);
  assert.equal(noticiaAtiva(lerHora('10:14'), n), null);
  assert.equal(noticiaAtiva(lerHora('10:15'), n).nome, 'Payroll');
  assert.equal(noticiaAtiva(lerHora('10:59'), n).nome, 'Payroll');
  assert.equal(noticiaAtiva(lerHora('11:00'), n), null);
  assert.ok(noticiaAtiva(lerHora('23:50'), lerNoticias('00:05')));
  const base = { usarJanela: false, usarNoticias: true, noticias: n, antes: 15, depois: 30 };
  assert.deepEqual(podeOperar(lerHora('09:00'), base), { pode: true });
  assert.equal(podeOperar(lerHora('10:40'), base).soSinteticos, true);
  assert.equal(podeOperar(lerHora('08:00'), { ...base, usarJanela: true, inicio: lerHora('09:00'), fim: lerHora('12:00') }).pode, false);
});

test('castigo: 2 perdas seguidas do mesmo robô na mesma direção', () => {
  const e = {}, t = 1_000_000, cfg = { perdas: 2, minutos: 15 };
  assert.equal(registrarParaCastigo(e, { robo: 'jabuti', direction: 'PUT', result: 'perda' }, t, cfg), null);
  // perda em outra direção ou de outro robô não soma
  registrarParaCastigo(e, { robo: 'jabuti', direction: 'CALL', result: 'perda' }, t, cfg);
  registrarParaCastigo(e, { robo: 'onca', direction: 'PUT', result: 'perda' }, t, cfg);
  const c = registrarParaCastigo(e, { robo: 'jabuti', direction: 'PUT', result: 'perda' }, t, cfg);
  assert.deepEqual(c, { chave: 'jabuti:PUT', ate: t + 15 * 60_000 });
  assert.deepEqual(castigados(e, t + 60_000), ['jabuti:PUT']);
  assert.deepEqual(castigados(e, t + 16 * 60_000), []);
  // ganho zera a sequência
  registrarParaCastigo(e, { robo: 'onca', direction: 'PUT', result: 'ganho' }, t, cfg);
  assert.equal(registrarParaCastigo(e, { robo: 'onca', direction: 'PUT', result: 'perda' }, t, cfg), null);
});

test('disputa ignora o robô de castigo naquela direção', () => {
  for (let s = 1; s <= 300; s++) {
    const velas = velasSinteticas(120, 100, s);
    const livre = disputa(velas, { notaMinima: 0 });
    if (!livre.vencedor) continue;
    const k = `${livre.vencedor.robo.id}:${livre.vencedor.direction}`;
    const preso = disputa(velas, { notaMinima: 0, bloqueados: [k] });
    assert.ok(!preso.vencedor || `${preso.vencedor.robo.id}:${preso.vencedor.direction}` !== k);
  }
});

import { segundos, regrasSobeDesce, liberado, menorLiberado, duracaoContrato } from './js/duracoes.js';

test('durações da Deriv por tempo gráfico', () => {
  assert.equal(segundos('15m'), 900); assert.equal(segundos('1d'), 86400); assert.equal(segundos('5t'), null);
  const forex = regrasSobeDesce([
    { contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: '15m', max_contract_duration: '1d' },
    { contract_type: 'CALL', expiry_type: 'daily', min_contract_duration: '1d', max_contract_duration: '365d' },
    { contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: '1m', max_contract_duration: '1d', barrier: '+0.001' }, // Higher/Lower: ignora
    { contract_type: 'PUT', expiry_type: 'intraday', min_contract_duration: '1m', max_contract_duration: '1d' },
    { contract_type: 'CALL', expiry_type: 'intraday', start_type: 'forward', min_contract_duration: '2m', max_contract_duration: '1d' }, // início futuro: ignora
  ]);
  assert.equal(liberado(forex, 1), false);
  assert.equal(liberado(forex, 15), true);
  assert.equal(menorLiberado(forex), 15);
  const sint = regrasSobeDesce([
    { contract_type: 'CALL', expiry_type: 'tick', min_contract_duration: '1t', max_contract_duration: '10t' },
    { contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: '1m', max_contract_duration: '1d' },
  ]);
  assert.equal(menorLiberado(sint), 1);
  assert.equal(menorLiberado(regrasSobeDesce([{ contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: '1m' }])), 1);
  assert.equal(menorLiberado([]), null);
  // formato real da API nova (resposta da Deriv para frxEURUSD e R_100 em 02/12/2026)
  const real = (min, cat = 'callput') => ({ barrier: '+0.00037', barriers: 1, contract_category: cat, contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: min, max_contract_duration: '1d' });
  const eurusd = regrasSobeDesce([
    { barrier: '1.08880', barriers: 1, contract_category: 'callput', contract_type: 'CALL', expiry_type: 'daily', min_contract_duration: '1d', max_contract_duration: '365d' },
    real('15m'), real('1m', 'higherlower'), real('1m', 'callputequal'),
  ]);
  assert.equal(liberado(eurusd, 5), false);
  assert.equal(menorLiberado(eurusd), 15);
  assert.equal(menorLiberado(regrasSobeDesce([real('15s')])), 1);
  assert.deepEqual(duracaoContrato(15), { duracao: 15, unidade: 'm' });
  assert.deepEqual(duracaoContrato(60), { duracao: 1, unidade: 'h' });
});

test('concordância mínima e veto', () => {
  const v = (d) => ({ direction: d });
  // 7 compra, 2 venda, 2 sem voto
  const votos = [...Array(7).fill(v('CALL')), v('PUT'), v('PUT'), v(null), v(null)];
  assert.equal(barrarPorConsenso(votos, 'CALL'), null); // desligado
  assert.equal(barrarPorConsenso(votos, 'CALL', { concordancia: 4 }), null);
  assert.match(barrarPorConsenso(votos, 'PUT', { concordancia: 4 }), /só 2 robô/);
  assert.equal(barrarPorConsenso(votos, 'CALL', { veto: 3 }), null);
  assert.match(barrarPorConsenso(votos, 'CALL', { veto: 2 }), /2 robô\(s\) votaram contra/);
  assert.match(barrarPorConsenso(votos, 'PUT', { veto: 3 }), /7 robô/);
  // na disputa, todo vencedor respeita as regras; com regras impossíveis ninguém entra e o barrado é explicado
  for (let s = 1; s <= 20; s++) {
    const velas = velasSinteticas(120, 100, s);
    const robos = [...ROBOS_CLASSICOS, CONSELHO];
    const r = disputa(velas, { notaMinima: 0, robos, concordancia: 3, veto: 3 });
    if (r.vencedor) {
      const base = r.votos.filter((x) => x.robo.id !== 'conselho');
      assert.ok(base.filter((x) => x.direction === r.vencedor.direction).length >= 3);
      assert.ok(base.filter((x) => x.direction && x.direction !== r.vencedor.direction).length < 3);
    }
    const nunca = disputa(velas, { notaMinima: 0, robos, concordancia: 12 });
    assert.equal(nunca.vencedor, null);
    if (disputa(velas, { notaMinima: 0, robos }).vencedor) assert.ok(nunca.barrado?.motivo);
  }
});

// ---------- os 3 robôs novos, em gráficos montados à mão ----------
// Caminho por pontos: [preço alvo, nº de velas até ele]; cada vela vai do fechamento anterior ao próximo.
function caminho(inicio, trechos) {
  const fech = [inicio];
  for (const [alvo, passos] of trechos) { const de = fech.at(-1); for (let k = 1; k <= passos; k++) fech.push(de + ((alvo - de) * k) / passos); }
  return fech.slice(1).map((close, i) => { const open = fech[i]; return { t: i, open, close, high: Math.max(open, close) + 0.1, low: Math.min(open, close) - 0.1 }; });
}
const robo = (id) => TODOS.find((r) => r.id === id);

test('pivos: acha os topos e fundos de um zigue-zague', () => {
  const c = caminho(100, [[110, 10], [100, 10], [110, 10], [100, 10]]);
  const p = pivos(c);
  assert.deepEqual(p.map((x) => x.tipo), ['topo', 'fundo', 'topo']);
  assert.deepEqual(p.map((x) => x.i), [9, 19, 29]);
});

test('FIBONACCI: compra no recuo de ~50% da alta, vende no repique da baixa, cala se passou de 78,6%', () => {
  const fibo = robo('fibo');
  const alta = fibo.votar(caminho(100, [[100.5, 20], [100, 20], [120, 20], [109, 10], [109.5, 1]]));
  assert.equal(alta.direction, 'CALL'); assert.match(alta.reason, /recuou 52%/);
  assert.equal(fibo.votar(caminho(120, [[119.5, 20], [120, 20], [100, 20], [111, 10], [110.5, 1]])).direction, 'PUT');
  const quebrou = fibo.votar(caminho(100, [[100.5, 20], [100, 20], [120, 20], [103, 15], [103.5, 1]]));
  assert.equal(quebrou.direction, null); assert.match(quebrou.reason, /78,6%/);
  // na zona, mas a vela ainda não virou: espera
  assert.equal(fibo.votar(caminho(100, [[100.5, 20], [100, 20], [120, 20], [109, 11]])).direction, null);
});

test('ARQUITETO: topo duplo, ombro-cabeça-ombro e fundo duplo no rompimento', () => {
  const arq = robo('figuras');
  const td = arq.votar(caminho(100, [[101, 20], [100, 10], [110, 10], [104, 8], [110, 8], [103.5, 9]]));
  assert.equal(td.direction, 'PUT'); assert.match(td.reason, /Topo duplo/);
  const oco = arq.votar(caminho(100, [[101, 20], [100, 10], [108, 8], [104, 6], [112, 8], [104, 8], [108, 6], [103.6, 6]]));
  assert.equal(oco.direction, 'PUT'); assert.match(oco.reason, /Ombro-cabeça-ombro/);
  const fd = arq.votar(caminho(110, [[109, 20], [110, 10], [100, 10], [106, 8], [100, 8], [106.5, 9]]));
  assert.equal(fd.direction, 'CALL'); assert.match(fd.reason, /Fundo duplo/);
  // antes de romper o vale, nada
  assert.equal(arq.votar(caminho(100, [[101, 20], [100, 10], [110, 10], [104, 8], [110, 8], [105, 7]])).direction, null);
});

test('ZONAS: compra no suporte com 3 toques e vende na resistência', () => {
  const z = robo('zonas');
  const sup = z.votar(caminho(105, [[100, 10], [106, 10], [100, 10], [106, 10], [100, 10], [106, 10], [100.2, 9], [100.6, 1]]));
  assert.equal(sup.direction, 'CALL'); assert.match(sup.reason, /Suporte .* 3 vezes/);
  const res = z.votar(caminho(101, [[106, 10], [100, 10], [106, 10], [100, 10], [106, 10], [100, 10], [105.8, 9], [105.4, 1]]));
  assert.equal(res.direction, 'PUT'); assert.match(res.reason, /Resistência/);
  // só 2 toques: ainda não é zona forte
  assert.equal(z.votar(caminho(105, [[100, 10], [106, 10], [100, 10], [106, 10], [100.2, 9], [100.6, 1]])).direction, null);
});

// ---------- multiplicadores ----------
import { regrasMult, limitesMult, empateReal } from './js/multiplicador.js';

test('multiplicador: alavancagens, stop/alvo em dinheiro e taxa de empate', () => {
  // formato real do contracts_for (EUR/USD, 02/12/2026)
  const av = [
    { contract_category: 'callput', contract_type: 'CALL', barriers: 1 },
    { contract_category: 'multiplier', contract_type: 'MULTUP', multiplier_range: [300, 100, 800, 200, 500] },
    { contract_category: 'multiplier', contract_type: 'MULTDOWN', multiplier_range: [100, 200, 300, 500, 800] },
  ];
  assert.deepEqual(regrasMult(av), [100, 200, 300, 500, 800]);
  assert.deepEqual(regrasMult([{ contract_category: 'callput', contract_type: 'CALL' }]), []);
  const lim = { stop_loss: { min: '0.30', max: '10.00' }, take_profit: { min: '0.10', max: '500.00' } };
  // US$ 10 × 100 × (0,0015 ÷ 1,08) = US$ 1,39 de stop; alvo 2 × = 2,78
  assert.deepEqual(limitesMult({ valor: 10, multiplicador: 100, distancia: 0.0015, preco: 1.08, alvo: 2, limites: lim }), { stop: 1.39, take: 2.78, ajustado: false });
  // stop pequeno demais sobe até o mínimo da Deriv; grande demais fica no valor apostado
  assert.equal(limitesMult({ valor: 10, multiplicador: 100, distancia: 0.0001, preco: 1.08, limites: lim }).stop, 0.3);
  const grande = limitesMult({ valor: 10, multiplicador: 100, distancia: 0.05, preco: 1.08, limites: lim });
  assert.equal(grande.stop, 10); assert.equal(grande.ajustado, true);
  // empate: ganha 2, perde 1 → 33,3%; opções com retorno 85% → 54,1%
  assert.equal(empateReal([{ profit: 2 }, { profit: -1 }]).toFixed(3), '0.333');
  assert.equal(empateReal([], 0.85).toFixed(3), '0.541');
});
