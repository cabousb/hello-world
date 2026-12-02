// Arena de Estratégias: os 12 "robôs" e os indicadores que eles usam.
// Tudo aqui é função pura (recebe velas, devolve um voto), para dar para testar no Node.
// Vela: { t, open, high, low, close }

// ---------- indicadores ----------
export const sma = (v, n) => v.map((_, i) => (i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n));

export function ema(v, n) {
  const k = 2 / (n + 1);
  const out = [];
  let prev = null;
  v.forEach((x, i) => {
    prev = prev === null ? x : x * k + prev * (1 - k);
    out.push(i < n - 1 ? null : prev);
  });
  return out;
}

export function rsi(v, n = 14) {
  const out = Array(v.length).fill(null);
  let g = 0, l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    const up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; if (i === n) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); continue; }
    g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}

export function atr(c, n = 14) {
  const tr = c.map((x, i) => (i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close))));
  return sma(tr, n);
}

export function stdev(v, n) {
  const m = sma(v, n);
  return v.map((_, i) => (m[i] === null ? null : Math.sqrt(v.slice(i - n + 1, i + 1).reduce((a, x) => a + (x - m[i]) ** 2, 0) / n)));
}

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ultimo = (arr) => arr[arr.length - 1];
const penultimo = (arr) => arr[arr.length - 2];
const SEM_VOTO = (reason) => ({ direction: null, confidence: 0, reason });

// ---------- os 12 robôs ----------
export const ROBOS = [
  {
    id: 'carcara', name: 'SURFISTA', role: 'Segue a tendência', cor: '#4a9eff',
    votar(c) {
      const cl = c.map((x) => x.close);
      const r = ultimo(ema(cl, 9)), l = ultimo(ema(cl, 21));
      const a = ultimo(atr(c));
      if (!r || !l || !a) return SEM_VOTO('Poucas velas.');
      const dist = (r - l) / a;
      if (Math.abs(dist) < 0.15) return SEM_VOTO('Médias coladas: sem tendência clara.');
      return { direction: dist > 0 ? 'CALL' : 'PUT', confidence: clamp(Math.abs(dist) / 2), reason: `Média de 9 ${dist > 0 ? 'acima' : 'abaixo'} da de 21: eu vou junto com a tendência.` };
    },
  },
  {
    id: 'garca', name: 'SNIPER', role: 'Espera o recuo', cor: '#22d3ee',
    votar(c) {
      const cl = c.map((x) => x.close);
      const e13 = ultimo(ema(cl, 13)), e34 = ultimo(ema(cl, 34)), a = ultimo(atr(c));
      if (!e13 || !e34 || !a) return SEM_VOTO('Poucas velas.');
      const preco = ultimo(cl);
      const perto = Math.abs(preco - e13) / a;
      if (perto > 0.6) return SEM_VOTO('Preço longe da média de 13: espero o recuo.');
      const dir = e13 > e34 ? 'CALL' : 'PUT';
      return { direction: dir, confidence: clamp(1 - perto / 0.6) * 0.8, reason: `Recuou até a média de 13 numa tendência de ${dir === 'CALL' ? 'alta' : 'baixa'}: entro a favor.` };
    },
  },
  {
    id: 'jabuti', name: 'MURALHA', role: 'Suporte e resistência', cor: '#a6e22e',
    votar(c) {
      const ult = c.slice(-31, -1);
      if (ult.length < 30) return SEM_VOTO('Poucas velas.');
      const sup = Math.min(...ult.map((x) => x.low)), res = Math.max(...ult.map((x) => x.high));
      const a = ultimo(atr(c)), p = ultimo(c).close;
      const dS = (p - sup) / a, dR = (res - p) / a;
      if (dS < 1.2) return { direction: 'CALL', confidence: clamp(1 - dS / 1.6), reason: `Preço a ${Math.max(0, dS).toFixed(1)}× o ATR do suporte das últimas 30 velas: no suporte eu compro.` };
      if (dR < 1.2) return { direction: 'PUT', confidence: clamp(1 - dR / 1.6), reason: `Preço a ${Math.max(0, dR).toFixed(1)}× o ATR da resistência: na resistência eu vendo.` };
      return SEM_VOTO('Preço no meio do canal: nada a fazer.');
    },
  },
  {
    id: 'onca', name: 'ROMPEDOR', role: 'Caça rompimentos', cor: '#ffb02e',
    votar(c) {
      const ant = c.slice(-21, -1);
      if (ant.length < 20) return SEM_VOTO('Poucas velas.');
      const hi = Math.max(...ant.map((x) => x.high)), lo = Math.min(...ant.map((x) => x.low));
      const p = ultimo(c).close, a = ultimo(atr(c));
      if (p > hi) return { direction: 'CALL', confidence: clamp(0.5 + (p - hi) / a / 2), reason: 'Fechou acima da máxima das últimas 20 velas: rompimento de alta.' };
      if (p < lo) return { direction: 'PUT', confidence: clamp(0.5 + (lo - p) / a / 2), reason: 'Fechou abaixo da mínima das últimas 20 velas: rompimento de baixa.' };
      return SEM_VOTO('Nenhum rompimento.');
    },
  },
  {
    id: 'tucano', name: 'MAESTRO', role: 'Cruzamento do MACD', cor: '#b57bff',
    votar(c) {
      const cl = c.map((x) => x.close);
      const e12 = ema(cl, 12), e26 = ema(cl, 26);
      const macd = cl.map((_, i) => (e26[i] === null ? null : e12[i] - e26[i]));
      const validos = macd.filter((x) => x !== null);
      if (validos.length < 12) return SEM_VOTO('Poucas velas.');
      const sinal = ema(validos, 9);
      const h1 = ultimo(validos) - ultimo(sinal), h0 = penultimo(validos) - penultimo(sinal);
      const a = ultimo(atr(c));
      if (h0 <= 0 && h1 > 0) return { direction: 'CALL', confidence: clamp(0.55 + Math.abs(h1) / a), reason: 'A linha do MACD cruzou a do sinal para cima: eu entro junto.' };
      if (h0 >= 0 && h1 < 0) return { direction: 'PUT', confidence: clamp(0.55 + Math.abs(h1) / a), reason: 'A linha do MACD cruzou a do sinal para baixo: eu entro junto.' };
      return SEM_VOTO('Sem cruzamento do MACD nesta vela.');
    },
  },
  {
    id: 'coruja', name: 'TERMÔMETRO', role: 'Lê o RSI', cor: '#ff6bd6',
    votar(c) {
      const r = ultimo(rsi(c.map((x) => x.close)));
      if (r === null) return SEM_VOTO('Poucas velas.');
      if (r < 30) return { direction: 'CALL', confidence: clamp((30 - r) / 20 + 0.4), reason: `RSI em ${r.toFixed(0)}: sobrevendido, espero repique.` };
      if (r > 70) return { direction: 'PUT', confidence: clamp((r - 70) / 20 + 0.4), reason: `RSI em ${r.toFixed(0)}: sobrecomprado, espero correção.` };
      return SEM_VOTO(`RSI em ${r.toFixed(0)}: zona neutra.`);
    },
  },
  {
    id: 'arara', name: 'PÊNDULO', role: 'Estocástico', cor: '#ff6a3d',
    votar(c) {
      if (c.length < 17) return SEM_VOTO('Poucas velas.');
      const k = (i) => {
        const j = c.slice(i - 13, i + 1);
        const hi = Math.max(...j.map((x) => x.high)), lo = Math.min(...j.map((x) => x.low));
        return hi === lo ? 50 : ((c[i].close - lo) / (hi - lo)) * 100;
      };
      const n = c.length - 1;
      const K = k(n), D = (k(n) + k(n - 1) + k(n - 2)) / 3;
      if (K < 20 && K > D) return { direction: 'CALL', confidence: clamp(0.4 + (20 - K) / 30), reason: `Estocástico em ${K.toFixed(0)} virando para cima no fundo.` };
      if (K > 80 && K < D) return { direction: 'PUT', confidence: clamp(0.4 + (K - 80) / 30), reason: `Estocástico em ${K.toFixed(0)} virando para baixo no topo.` };
      return SEM_VOTO(`Estocástico em ${K.toFixed(0)}: sem virada.`);
    },
  },
  {
    id: 'lobo', name: 'ELÁSTICO', role: 'Bandas de Bollinger', cor: '#ffcc33',
    votar(c) {
      const cl = c.map((x) => x.close);
      const m = ultimo(sma(cl, 20)), s = ultimo(stdev(cl, 20));
      if (!m || !s) return SEM_VOTO('Poucas velas.');
      const z = (ultimo(cl) - m) / s;
      if (z < -2) return { direction: 'CALL', confidence: clamp((-z - 2) + 0.5), reason: 'Fechou fora da banda de baixo: aposto na volta para dentro.' };
      if (z > 2) return { direction: 'PUT', confidence: clamp((z - 2) + 0.5), reason: 'Fechou fora da banda de cima: aposto na volta para dentro.' };
      return SEM_VOTO('Preço dentro das bandas.');
    },
  },
  {
    id: 'boto', name: 'ÍMÃ', role: 'Volta à média', cor: '#2ecc71',
    votar(c) {
      const cl = c.map((x) => x.close);
      const m = ultimo(sma(cl, 20)), a = ultimo(atr(c));
      if (!m || !a) return SEM_VOTO('Poucas velas.');
      const d = (ultimo(cl) - m) / a;
      if (Math.abs(d) < 1.5) return SEM_VOTO('Preço perto da média: nada esticado.');
      return { direction: d > 0 ? 'PUT' : 'CALL', confidence: clamp((Math.abs(d) - 1.5) / 2 + 0.4), reason: `Preço a ${Math.abs(d).toFixed(1)} ATR da média de 20: esticado demais, aposto no retorno.` };
    },
  },
  {
    id: 'sagui', name: 'FOGUETE', role: 'Pega o impulso', cor: '#6c7bff',
    votar(c) {
      if (c.length < 20) return SEM_VOTO('Poucas velas.');
      const ult = c.slice(-5);
      const mov = ultimo(c).close - c[c.length - 6].close;
      const a = ultimo(atr(c));
      const mesmaCor = ult.filter((x) => (x.close >= x.open) === mov > 0).length;
      if (mesmaCor < 4 || Math.abs(mov) < a) return SEM_VOTO('Sem impulso forte nas últimas 5 velas.');
      return { direction: mov > 0 ? 'CALL' : 'PUT', confidence: clamp(Math.abs(mov) / a / 4 + 0.3), reason: `${mesmaCor} de 5 velas na mesma direção: pego carona no impulso.` };
    },
  },
  {
    id: 'camaleao', name: 'DETETIVE', role: 'Padrões de vela', cor: '#ff5a5f',
    votar(c) {
      if (c.length < 3) return SEM_VOTO('Poucas velas.');
      const a = penultimo(c), b = ultimo(c);
      const corpoA = Math.abs(a.close - a.open), corpoB = Math.abs(b.close - b.open);
      const altaB = b.close > b.open, altaA = a.close > a.open;
      if (!altaA && altaB && b.close >= a.open && b.open <= a.close && corpoB > corpoA) return { direction: 'CALL', confidence: 0.65, reason: 'Engolfo de alta: a vela verde engoliu a vermelha.' };
      if (altaA && !altaB && b.close <= a.open && b.open >= a.close && corpoB > corpoA) return { direction: 'PUT', confidence: 0.65, reason: 'Engolfo de baixa: a vela vermelha engoliu a verde.' };
      const range = b.high - b.low || 1e-9;
      const pavioBaixo = Math.min(b.open, b.close) - b.low, pavioAlto = b.high - Math.max(b.open, b.close);
      if (pavioBaixo / range > 0.6) return { direction: 'CALL', confidence: 0.5, reason: 'Martelo: pavio longo embaixo, os compradores defenderam.' };
      if (pavioAlto / range > 0.6) return { direction: 'PUT', confidence: 0.5, reason: 'Estrela cadente: pavio longo em cima, os vendedores defenderam.' };
      return SEM_VOTO('Nenhum padrão de vela conhecido.');
    },
  },
];

// O 12º robô vota em consenso dos outros 11.
export const CONSELHO = {
  id: 'conselho', name: 'CONSELHO', role: 'Vota em consenso', cor: '#d9dbe8',
  votar(c, votos) {
    const v = votos ?? ROBOS.map((r) => r.votar(c));
    const call = v.filter((x) => x.direction === 'CALL').length, put = v.filter((x) => x.direction === 'PUT').length;
    const total = call + put;
    if (total < 3 || call === put) return SEM_VOTO(`Placar ${call} × ${put}: sem maioria.`);
    const dir = call > put ? 'CALL' : 'PUT';
    const fatia = Math.max(call, put) / total;
    return { direction: dir, confidence: clamp((fatia - 0.5) * 2 * 0.9), reason: `${Math.max(call, put)} de ${total} robôs dizem ${dir === 'CALL' ? 'COMPRA' : 'VENDA'}.` };
  },
};

export const TODOS = [...ROBOS, CONSELHO];

// Regras de consenso (opcionais): conta os votos dos 11 robôs (o Conselho não conta, ele só resume os outros).
// concordancia: mínimo de robôs na direção da entrada, contando o vencedor (0 = desligado).
// veto: com essa quantidade ou mais na direção contrária, não entra (0 = desligado).
// Devolve null se a entrada passa, ou o motivo do bloqueio.
export function barrarPorConsenso(votosBase, direcao, { concordancia = 0, veto = 0 } = {}) {
  const aFavor = votosBase.filter((v) => v.direction === direcao).length;
  const contra = votosBase.filter((v) => v.direction && v.direction !== direcao).length;
  if (concordancia > 0 && aFavor < concordancia) return `só ${aFavor} robô(s) concordam (mínimo ${concordancia})`;
  if (veto > 0 && contra >= veto) return `${contra} robô(s) votaram contra (veto a partir de ${veto})`;
  return null;
}

// Todos votam; ganha quem tiver a maior nota acima da mínima e passar nas regras de consenso.
// `bloqueados`: chaves "robô:direção" de castigo; esses votos não podem vencer.
// `barrado`: o candidato de maior nota que as regras de consenso impediram (para explicar na tela).
export function disputa(velas, { notaMinima = 0.55, equipe = TODOS.map((r) => r.id), bloqueados = [], concordancia = 0, veto = 0 } = {}) {
  const votosBase = ROBOS.map((r) => ({ robo: r, ...safe(() => r.votar(velas)) }));
  const consenso = { robo: CONSELHO, ...safe(() => CONSELHO.votar(velas, votosBase)) };
  const votos = [...votosBase, consenso].filter((v) => equipe.includes(v.robo.id));
  const candidatos = votos
    .filter((v) => v.direction && v.confidence >= notaMinima && !bloqueados.includes(`${v.robo.id}:${v.direction}`))
    .sort((a, b) => b.confidence - a.confidence);
  let barrado = null;
  for (const v of candidatos) {
    const motivo = barrarPorConsenso(votosBase, v.direction, { concordancia, veto });
    if (!motivo) return { votos, vencedor: v, barrado };
    barrado ??= { ...v, motivo };
  }
  return { votos, vencedor: null, barrado };
}

function safe(fn) {
  try { return fn(); } catch { return SEM_VOTO('Erro ao calcular.'); }
}

// Resultado de uma operação de "sobe ou desce" no fechamento.
export function liquidar(op, precoFinal, payout = 0.85) {
  const subiu = precoFinal > op.openPrice, desceu = precoFinal < op.openPrice;
  if (!subiu && !desceu) return { result: 'empate', profit: 0 };
  const acertou = (op.direction === 'CALL' && subiu) || (op.direction === 'PUT' && desceu);
  return acertou ? { result: 'ganho', profit: +(op.amount * payout).toFixed(2) } : { result: 'perda', profit: -op.amount };
}

// Velas de treino: passeio aleatório (sem nenhuma tendência escondida).
export function velasSinteticas(n = 120, inicio = 100, seed = Date.now()) {
  let s = seed % 2147483647 || 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  let p = inicio, t = Date.now() - n * 60000;
  for (let i = 0; i < n; i++) out.push(proximaVela(p, t += 60000, rnd)), (p = ultimo(out).close);
  return out;
}

export function proximaVela(abertura, t, rnd = Math.random) {
  const vol = abertura * 0.0015;
  const close = abertura + (rnd() - 0.5) * 2 * vol;
  const high = Math.max(abertura, close) + rnd() * vol * 0.6;
  const low = Math.min(abertura, close) - rnd() * vol * 0.6;
  return { t, open: abertura, high, low, close };
}
