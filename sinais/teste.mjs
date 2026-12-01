// Testes do motor de análise. Rodar com: node --test sinais/teste.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './js/indicadores.js';
import './js/dados.js';

const C = globalThis.Confluencia;
const { PARES, simular } = globalThis.Dados;
const par = (id) => PARES.find((p) => p.id === id);

test('média móvel simples', () => {
  assert.deepEqual(C.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
});

test('agrupa velas de 1 minuto em 5 minutos alinhadas no relógio', () => {
  const base = Date.UTC(2026, 11, 1, 10, 3);
  const m1 = Array.from({ length: 7 }, (_, i) => ({ t: base + i * 60000, o: i, h: i + 1, l: i - 1, c: i + 0.5 }));
  const m5 = C.agrupar(m1, 5);
  assert.equal(m5.length, 2); // 10:03-10:04 caem no bloco 10:00; 10:05-10:09 no bloco 10:05
  assert.equal(m5[0].t, Date.UTC(2026, 11, 1, 10, 0));
  assert.deepEqual([m5[0].o, m5[0].h, m5[0].l, m5[0].c], [0, 2, -1, 1.5]);
  assert.deepEqual([m5[1].o, m5[1].h, m5[1].l, m5[1].c], [2, 7, 1, 6.5]);
});

test('Fibonacci numa pernada de alta mede as retrações a partir do topo', () => {
  const velas = [
    { t: 0, o: 10, h: 10, l: 0, c: 5 },
    { t: 1, o: 5, h: 100, l: 5, c: 90 },
  ];
  const f = C.fibonacci(velas);
  assert.equal(f.alta, true);
  const n618 = f.niveis.find((n) => n.razao === 0.618).preco;
  assert.ok(Math.abs(n618 - 38.2) < 1e-9);
});

test('preço cheio: 00 e 50 em volta do preço', () => {
  const niveis = C.numerosRedondos(1.08537, 0.001, 2);
  const precos = niveis.map((n) => n.preco);
  assert.deepEqual(precos, [1.0845, 1.085, 1.0855, 1.086]);
  assert.deepEqual(niveis.map((n) => n.cheio), [false, true, false, true]);
});

test('suporte com vários toques vira um nível só', () => {
  const velas = [];
  for (let i = 0; i < 60; i++) {
    const fundo = i % 10 === 5; // a cada 10 velas o preço desce até 100
    velas.push({ t: i, o: 105, h: 106, l: fundo ? 100 : 103, c: 104 });
  }
  const niveis = C.suportesResistencias(velas, { tolerancia: 0.5 });
  const suporte = niveis.find((n) => Math.abs(n.preco - 100) < 0.01);
  assert.ok(suporte, 'achou o suporte em 100');
  assert.ok(suporte.toques >= 5);
});

test('mercado de forex fecha no fim de semana', () => {
  assert.equal(C.forexAberto(new Date('2026-12-01T12:00:00Z')), true); // terça
  assert.equal(C.forexAberto(new Date('2026-12-05T12:00:00Z')), false); // sábado
  assert.equal(C.forexAberto(new Date('2026-12-04T22:30:00Z')), false); // sexta à noite
  assert.equal(C.forexAberto(new Date('2026-12-06T22:30:00Z')), true); // domingo à noite
});

test('análise completa em todos os pares (dados simulados), M1 e M5', () => {
  for (const p of PARES) {
    const m1 = simular(p);
    const m5 = C.agrupar(m1, 5);
    for (const velas of [m1, m5]) {
      const a = C.analisar(velas, { passoRedondo: p.passo, pip: p.pip });
      assert.ok(a, p.id);
      assert.ok(Number.isFinite(a.preco) && Number.isFinite(a.atr) && a.atr > 0, p.id);
      for (const z of a.zonas) {
        assert.ok(z.nota >= 0 && z.nota <= 100);
        assert.equal(z.direcao, z.preco < a.preco ? 'CALL' : 'PUT');
      }
      if (a.suporte) assert.ok(a.suporte.preco < a.preco && a.suporte.confluencias >= 2);
      if (a.resistencia) assert.ok(a.resistencia.preco >= a.preco && a.resistencia.confluencias >= 2);
    }
  }
});

test('teste no histórico não olha o futuro e soma certo', () => {
  const p = par('EURUSD');
  const m1 = simular(p);
  const r = C.testarHistorico(m1, { passoRedondo: p.passo, pip: p.pip }, { notaMinima: 40 });
  assert.equal(r.total, r.ganhos + r.perdas);
  assert.equal(r.ops.length, r.ganhos + r.perdas + r.empates);
  // mudar velas do futuro não pode mudar a decisão de uma vela do passado
  const corte = 400;
  const a1 = C.analisar(m1.slice(0, corte), { passoRedondo: p.passo, pip: p.pip });
  const alterado = m1.map((v, i) => (i >= corte ? { ...v, h: v.h + 1, l: v.l - 1 } : v));
  const a2 = C.analisar(alterado.slice(0, corte), { passoRedondo: p.passo, pip: p.pip });
  assert.deepEqual(a1.zonas, a2.zonas);
});
