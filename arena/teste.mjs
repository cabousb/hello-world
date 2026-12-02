import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TODOS, disputa, liquidar, velasSinteticas, rsi, ema, barrarPorConsenso } from './js/estrategias.js';

test('são 12 robôs com ids únicos', () => {
  assert.equal(TODOS.length, 12);
  assert.equal(new Set(TODOS.map((r) => r.id)).size, 12);
});

test('todo robô vota sem erro em 200 mercados aleatórios', () => {
  for (let s = 1; s <= 200; s++) {
    const r = disputa(velasSinteticas(120, 100, s), { notaMinima: 0 });
    assert.equal(r.votos.length, 12);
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
    const r = disputa(velas, { notaMinima: 0, concordancia: 3, veto: 3 });
    if (r.vencedor) {
      const base = r.votos.filter((x) => x.robo.id !== 'conselho');
      assert.ok(base.filter((x) => x.direction === r.vencedor.direction).length >= 3);
      assert.ok(base.filter((x) => x.direction && x.direction !== r.vencedor.direction).length < 3);
    }
    const nunca = disputa(velas, { notaMinima: 0, concordancia: 12 });
    assert.equal(nunca.vencedor, null);
    if (disputa(velas, { notaMinima: 0 }).vencedor) assert.ok(nunca.barrado?.motivo);
  }
});
