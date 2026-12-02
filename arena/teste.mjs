import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TODOS, disputa, liquidar, velasSinteticas, rsi, ema } from './js/estrategias.js';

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

import { zonaDoMinuto, proximaZona, lerHora, dentroDaJanela, lerNoticias, noticiaAtiva, podeOperar, minutosBrasilia } from './js/filtros.js';

test('zonas por hora (horário de Brasília)', () => {
  assert.equal(zonaDoMinuto(lerHora('05:54')), 'D');
  assert.equal(zonaDoMinuto(lerHora('03:59')), 'L');
  assert.equal(zonaDoMinuto(lerHora('07:00')), 'B');
  assert.equal(zonaDoMinuto(lerHora('18:30')), 'O');
  assert.equal(zonaDoMinuto(lerHora('23:59')), 'D');
  assert.deepEqual(proximaZona(lerHora('05:54')), { zona: 'B', minuto: 420 });
});

test('janela de horário, inclusive virando a meia-noite', () => {
  assert.equal(dentroDaJanela(lerHora('10:00'), lerHora('09:00'), lerHora('12:00')), true);
  assert.equal(dentroDaJanela(lerHora('12:00'), lerHora('09:00'), lerHora('12:00')), false);
  assert.equal(dentroDaJanela(lerHora('23:30'), lerHora('22:00'), lerHora('02:00')), true);
  assert.equal(dentroDaJanela(lerHora('03:00'), lerHora('22:00'), lerHora('02:00')), false);
  assert.equal(lerHora('25:00'), null);
});

test('notícias: pausa 15 min antes e 30 depois', () => {
  const n = lerNoticias('10:30 Payroll\n16h00 Fed\nlixo');
  assert.equal(n.length, 2);
  assert.equal(noticiaAtiva(lerHora('10:14'), n), null);
  assert.equal(noticiaAtiva(lerHora('10:15'), n).nome, 'Payroll');
  assert.equal(noticiaAtiva(lerHora('10:59'), n).nome, 'Payroll');
  assert.equal(noticiaAtiva(lerHora('11:00'), n), null);
  // notícia logo depois da meia-noite bloqueia o fim do dia anterior
  assert.ok(noticiaAtiva(lerHora('23:50'), lerNoticias('00:05')));
});

test('podeOperar combina os filtros', () => {
  const base = { usarJanela: false, usarZonas: true, zonas: ['B', 'D', 'L'], usarNoticias: true, noticias: lerNoticias('10:30'), antes: 15, depois: 30 };
  assert.equal(podeOperar(lerHora('18:00'), base).pode, false);
  assert.match(podeOperar(lerHora('18:00'), base).motivo, /Verde claro às 20:00/);
  const r = podeOperar(lerHora('10:40'), base);
  assert.equal(r.pode, true); assert.equal(r.soSinteticos, true);
  assert.deepEqual(podeOperar(lerHora('09:00'), base), { pode: true, zona: 'B' });
  assert.equal(podeOperar(lerHora('08:00'), { ...base, usarJanela: true, inicio: lerHora('09:00'), fim: lerHora('12:00') }).pode, false);
  assert.equal(minutosBrasilia(new Date('2026-12-02T13:05:00Z')), lerHora('10:05'));
});
