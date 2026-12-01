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
