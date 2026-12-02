// Arena de Estratégias: os robôs e os indicadores que eles usam.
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

// ---------- os 11 robôs clássicos (fora da disputa por enquanto; para voltar, ver ATIVOS no fim) ----------
export const ROBOS_CLASSICOS = [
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

// Vota em consenso dos outros robôs.
export const CONSELHO = {
  id: 'conselho', name: 'CONSELHO', role: 'Vota em consenso', cor: '#d9dbe8',
  votar(c, votos) {
    const v = votos ?? ROBOS_CLASSICOS.map((r) => r.votar(c));
    const call = v.filter((x) => x.direction === 'CALL').length, put = v.filter((x) => x.direction === 'PUT').length;
    const total = call + put;
    if (total < 3 || call === put) return SEM_VOTO(`Placar ${call} × ${put}: sem maioria.`);
    const dir = call > put ? 'CALL' : 'PUT';
    const fatia = Math.max(call, put) / total;
    return { direction: dir, confidence: clamp((fatia - 0.5) * 2 * 0.9), reason: `${Math.max(call, put)} de ${total} robôs dizem ${dir === 'CALL' ? 'COMPRA' : 'VENDA'}.` };
  },
};

// ---------- topos e fundos (base dos 3 robôs novos) ----------
// Topo: máxima acima das k velas da esquerda e não superada pelas k da direita. Fundo: o mesmo com a mínima.
// As últimas k velas ainda não confirmam topo nem fundo.
export function pivos(c, k = 3) {
  const out = [];
  for (let i = k; i < c.length - k; i++) {
    const esq = c.slice(i - k, i), dir = c.slice(i + 1, i + k + 1);
    if (esq.every((x) => x.high < c[i].high) && dir.every((x) => x.high <= c[i].high)) out.push({ i, tipo: 'topo', preco: c[i].high });
    if (esq.every((x) => x.low > c[i].low) && dir.every((x) => x.low >= c[i].low)) out.push({ i, tipo: 'fundo', preco: c[i].low });
  }
  return out;
}

// Junta preços próximos (até `tol`) numa zona; `toques` = quantos topos/fundos caíram nela.
export function zonas(precos, tol) {
  const zs = [];
  for (const p of [...precos].sort((x, y) => x - y)) {
    const z = ultimo(zs);
    if (z && p - z.nivel <= tol) { z.soma += p; z.toques++; z.nivel = z.soma / z.toques; }
    else zs.push({ nivel: p, soma: p, toques: 1 });
  }
  return zs.map(({ nivel, toques }) => ({ nivel, toques }));
}

const fmt = (x) => String(+x.toPrecision(6));
const pct = (x) => `${Math.round(x * 100)}%`;

// Fechou além da linha agora, e em pelo menos uma das 3 velas anteriores ainda não tinha passado (rompimento fresco).
// `linha(i)` dá o nível da linha na vela i (reta ou inclinada).
function rompeuAgora(c, linha, dir, a) {
  const n = c.length - 1;
  const passou = (i) => (dir === 'CALL' ? c[i].close > linha(i) : c[i].close < linha(i));
  const longe = Math.abs(c[n].close - linha(n)) > 1.5 * a; // já correu demais: perdeu a entrada
  return passou(n) && !longe && [n - 1, n - 2, n - 3].some((i) => i >= 0 && !passou(i));
}

// ---------- os 3 robôs em campo ----------
export const ROBOS = [
  {
    id: 'zonas', name: 'ZONAS', role: 'Suporte e resistência por toques', cor: '#a6e22e',
    votar(c) {
      if (c.length < 40) return SEM_VOTO('Poucas velas.');
      const a = ultimo(atr(c)), b = ultimo(c), ant = penultimo(c), tol = a * 0.5;
      const piv = pivos(c).filter((x) => x.i >= c.length - 100);
      const fortes = zonas(piv.map((x) => x.preco), tol).filter((z) => z.toques >= 3);
      if (!fortes.length) return SEM_VOTO('Nenhuma zona com 3 ou mais toques nas últimas 100 velas.');
      const range = b.high - b.low || 1e-9;
      const achados = [];
      for (const z of fortes) {
        const nota = clamp(0.35 + 0.1 * Math.min(z.toques, 5)); // 3 toques = 65, 4 = 75, 5 ou mais = 85
        // suporte: veio de cima, encostou na zona e fechou acima dela, com rejeição (vela verde ou pavio longo embaixo)
        const rejeitouBaixo = b.close > b.open || (Math.min(b.open, b.close) - b.low) / range > 0.4;
        if (ant.close > z.nivel && b.low <= z.nivel + tol && b.close > z.nivel && rejeitouBaixo)
          achados.push({ direction: 'CALL', confidence: nota, reason: `Suporte em ${fmt(z.nivel)} já segurou o preço ${z.toques} vezes; a vela encostou e fechou acima: compro.` });
        // resistência: veio de baixo, encostou e fechou abaixo, com rejeição
        const rejeitouCima = b.close < b.open || (b.high - Math.max(b.open, b.close)) / range > 0.4;
        if (ant.close < z.nivel && b.high >= z.nivel - tol && b.close < z.nivel && rejeitouCima)
          achados.push({ direction: 'PUT', confidence: nota, reason: `Resistência em ${fmt(z.nivel)} já segurou o preço ${z.toques} vezes; a vela encostou e fechou abaixo: vendo.` });
      }
      achados.sort((x, y) => y.confidence - x.confidence);
      if (!achados.length) return SEM_VOTO(`${fortes.length} zona(s) mapeada(s), mas o preço não está testando nenhuma agora.`);
      if (achados.length > 1 && achados[1].direction !== achados[0].direction && achados[1].confidence === achados[0].confidence)
        return SEM_VOTO('Preço espremido entre um suporte e uma resistência de mesma força: fico de fora.');
      return achados[0];
    },
  },
  {
    id: 'fibo', name: 'FIBONACCI', role: 'Recuo de 38,2% a 61,8%', cor: '#ffcc33',
    votar(c) {
      const jan = c.slice(-60);
      if (jan.length < 60) return SEM_VOTO('Poucas velas.');
      const a = ultimo(atr(c)), b = ultimo(c), n = jan.length - 1;
      let iH = 0, iL = 0;
      jan.forEach((x, i) => { if (x.high > jan[iH].high) iH = i; if (x.low < jan[iL].low) iL = i; });
      const H = jan[iH].high, L = jan[iL].low, faixa = H - L;
      if (faixa < 4 * a) return SEM_VOTO('Sem um movimento forte para medir: topo e fundo muito perto.');
      const alta = iL < iH, iFim = alta ? iH : iL;
      const palavra = alta ? 'alta' : 'baixa';
      if (n - iFim < 3) return SEM_VOTO(`O ${alta ? 'topo' : 'fundo'} é muito recente: ainda não houve recuo para medir.`);
      const depois = jan.slice(iFim + 1);
      const r = alta ? (H - b.close) / faixa : (b.close - L) / faixa;
      const pior = alta ? (H - Math.min(...depois.map((x) => x.low))) / faixa : (Math.max(...depois.map((x) => x.high)) - L) / faixa;
      if (pior > 0.786) return SEM_VOTO(`O recuo chegou a ${pct(pior)} da ${palavra}, passou dos 78,6%: a tendência perdeu força.`);
      if (r < 0.382 || r > 0.7) return SEM_VOTO(`Recuo de ${pct(r)} da ${palavra}: fora da zona de 38,2% a 61,8%.`);
      const virou = alta ? b.close > b.open : b.close < b.open;
      if (!virou) return SEM_VOTO(`Recuo de ${pct(r)} da ${palavra}, dentro da zona, mas a vela ainda não virou.`);
      // nota maior perto da "zona de ouro" (50% a 61,8%)
      const nota = clamp(0.55 + 0.3 * clamp(1 - Math.abs(r - 0.56) / 0.2));
      return alta
        ? { direction: 'CALL', confidence: nota, reason: `Alta de ${fmt(L)} até ${fmt(H)}; o preço recuou ${pct(r)} (zona do Fibonacci) e a vela fechou verde: compro a volta da alta.` }
        : { direction: 'PUT', confidence: nota, reason: `Baixa de ${fmt(H)} até ${fmt(L)}; o preço repicou ${pct(r)} (zona do Fibonacci) e a vela fechou vermelha: vendo a volta da baixa.` };
    },
  },
  {
    id: 'figuras', name: 'ARQUITETO', role: 'Padrões gráficos', cor: '#b57bff',
    votar(c) {
      if (c.length < 40) return SEM_VOTO('Poucas velas.');
      const a = ultimo(atr(c)), n = c.length - 1;
      const piv = pivos(c).filter((x) => x.i >= n - 60);
      const topos = piv.filter((x) => x.tipo === 'topo'), fundos = piv.filter((x) => x.tipo === 'fundo');
      const minEntre = (i, j) => Math.min(...c.slice(i + 1, j).map((x) => x.low));
      const maxEntre = (i, j) => Math.max(...c.slice(i + 1, j).map((x) => x.high));
      const reta = (p1, p2) => (i) => p1.preco + ((p2.preco - p1.preco) * (i - p1.i)) / (p2.i - p1.i);
      const achados = [];

      // Ombro-cabeça-ombro (e o invertido): cabeça acima dos dois ombros, ombros parecidos, rompe a linha do pescoço.
      if (topos.length >= 3) {
        const [o1, cab, o2] = topos.slice(-3);
        const pescoco = (minEntre(o1.i, cab.i) + minEntre(cab.i, o2.i)) / 2;
        if (cab.preco > Math.max(o1.preco, o2.preco) + 0.5 * a && Math.abs(o1.preco - o2.preco) <= a && rompeuAgora(c, () => pescoco, 'PUT', a))
          achados.push({ direction: 'PUT', confidence: 0.78, reason: `Ombro-cabeça-ombro: cabeça em ${fmt(cab.preco)}, ombros em ${fmt(o1.preco)} e ${fmt(o2.preco)}; rompeu o pescoço em ${fmt(pescoco)}: vendo.` });
      }
      if (fundos.length >= 3) {
        const [o1, cab, o2] = fundos.slice(-3);
        const pescoco = (maxEntre(o1.i, cab.i) + maxEntre(cab.i, o2.i)) / 2;
        if (cab.preco < Math.min(o1.preco, o2.preco) - 0.5 * a && Math.abs(o1.preco - o2.preco) <= a && rompeuAgora(c, () => pescoco, 'CALL', a))
          achados.push({ direction: 'CALL', confidence: 0.78, reason: `Ombro-cabeça-ombro invertido: cabeça em ${fmt(cab.preco)}; rompeu o pescoço em ${fmt(pescoco)} para cima: compro.` });
      }

      // Topo duplo e fundo duplo: dois topos (ou fundos) quase iguais e o preço rompe o vale (ou pico) entre eles.
      if (topos.length >= 2) {
        const [t1, t2] = topos.slice(-2);
        const vale = minEntre(t1.i, t2.i);
        if (t2.i - t1.i > 3 && Math.abs(t1.preco - t2.preco) <= 0.5 * a && Math.max(t1.preco, t2.preco) - vale >= 1.5 * a && rompeuAgora(c, () => vale, 'PUT', a))
          achados.push({ direction: 'PUT', confidence: 0.72, reason: `Topo duplo em ${fmt(t1.preco)} e ${fmt(t2.preco)}; rompeu o vale em ${fmt(vale)}: vendo.` });
      }
      if (fundos.length >= 2) {
        const [f1, f2] = fundos.slice(-2);
        const pico = maxEntre(f1.i, f2.i);
        if (f2.i - f1.i > 3 && Math.abs(f1.preco - f2.preco) <= 0.5 * a && pico - Math.min(f1.preco, f2.preco) >= 1.5 * a && rompeuAgora(c, () => pico, 'CALL', a))
          achados.push({ direction: 'CALL', confidence: 0.72, reason: `Fundo duplo em ${fmt(f1.preco)} e ${fmt(f2.preco)}; rompeu o pico em ${fmt(pico)}: compro.` });
      }

      // Triângulo: topos descendo e fundos subindo (o preço se espreme); entra no lado em que romper.
      if (topos.length >= 2 && fundos.length >= 2) {
        const [t1, t2] = topos.slice(-2), [f1, f2] = fundos.slice(-2);
        if (t2.preco < t1.preco - 0.2 * a && f2.preco > f1.preco + 0.2 * a) {
          if (rompeuAgora(c, reta(t1, t2), 'CALL', a)) achados.push({ direction: 'CALL', confidence: 0.65, reason: 'Triângulo (topos descendo e fundos subindo) rompido para cima: compro.' });
          if (rompeuAgora(c, reta(f1, f2), 'PUT', a)) achados.push({ direction: 'PUT', confidence: 0.65, reason: 'Triângulo (topos descendo e fundos subindo) rompido para baixo: vendo.' });
        }
      }

      achados.sort((x, y) => y.confidence - x.confidence);
      return achados[0] ?? SEM_VOTO('Nenhuma figura rompendo agora (ombro-cabeça-ombro, topo/fundo duplo, triângulo).');
    },
  },
];

// Quem está em campo. Para trazer os clássicos de volta: [...ROBOS_CLASSICOS, CONSELHO] (ou somar aos novos).
export const TODOS = [...ROBOS];

// Regras de consenso (opcionais): conta os votos dos robôs em campo (o Conselho, se estiver, não conta: ele só resume os outros).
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
export function disputa(velas, { notaMinima = 0.55, robos = TODOS, bloqueados = [], concordancia = 0, veto = 0 } = {}) {
  const votosBase = robos.filter((r) => r !== CONSELHO).map((r) => ({ robo: r, ...safe(() => r.votar(velas)) }));
  const votos = robos.includes(CONSELHO) ? [...votosBase, { robo: CONSELHO, ...safe(() => CONSELHO.votar(velas, votosBase)) }] : votosBase;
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
