// Fontes de dados do Radar de Confluências.
// - Forex: Twelve Data (precisa de chave grátis: https://twelvedata.com)
// - BTC/USD: Binance (BTCUSDT, público, sem chave)
// - Modo simulado: velas inventadas, só para estudar a tela sem gastar créditos.
'use strict';

(function () {
  // passo = intervalo do "preço cheio" (00); pip = 1 pip do par
  const PARES = [
    { id: 'USDJPY', nome: 'USD/JPY', td: 'USD/JPY', pip: 0.01, passo: 0.1, casas: 3, fonte: 'forex', base: 150.2 },
    { id: 'EURUSD', nome: 'EUR/USD', td: 'EUR/USD', pip: 0.0001, passo: 0.001, casas: 5, fonte: 'forex', base: 1.085 },
    { id: 'GBPUSD', nome: 'GBP/USD', td: 'GBP/USD', pip: 0.0001, passo: 0.001, casas: 5, fonte: 'forex', base: 1.27 },
    { id: 'AUDUSD', nome: 'AUD/USD', td: 'AUD/USD', pip: 0.0001, passo: 0.001, casas: 5, fonte: 'forex', base: 0.66 },
    { id: 'EURJPY', nome: 'EUR/JPY', td: 'EUR/JPY', pip: 0.01, passo: 0.1, casas: 3, fonte: 'forex', base: 162.9 },
    { id: 'AUDCAD', nome: 'AUD/CAD', td: 'AUD/CAD', pip: 0.0001, passo: 0.001, casas: 5, fonte: 'forex', base: 0.905 },
    { id: 'AUDCHF', nome: 'AUD/CHF', td: 'AUD/CHF', pip: 0.0001, passo: 0.001, casas: 5, fonte: 'forex', base: 0.585 },
    { id: 'CADJPY', nome: 'CAD/JPY', td: 'CAD/JPY', pip: 0.01, passo: 0.1, casas: 3, fonte: 'forex', base: 110.4 },
    { id: 'BTCUSD', nome: 'BTC/USD', td: null, pip: 1, passo: 500, casas: 2, fonte: 'cripto', base: 95000 },
  ];

  async function pegarJSON(url) {
    const r = await fetch(url, { cache: 'no-store' });
    const corpo = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = corpo && (corpo.message || corpo.msg);
      throw new Error(msg || `HTTP ${r.status}`);
    }
    return corpo;
  }

  // ------------------------------------------------------------- Twelve Data

  /**
   * Busca velas de 1 minuto de vários pares numa chamada só.
   * Cada par gasta 1 crédito (plano grátis: 8 por minuto e 800 por dia).
   * Devolve { EURUSD: [velas...], ... } e { EURUSD: 'erro', ... }.
   */
  async function buscarForex(pares, chave, quantidade = 1000) {
    const simbolos = pares.map((p) => p.td).join(',');
    const url =
      'https://api.twelvedata.com/time_series?interval=1min&timezone=UTC&order=asc' +
      `&outputsize=${quantidade}&symbol=${encodeURIComponent(simbolos)}&apikey=${encodeURIComponent(chave)}`;
    const corpo = await pegarJSON(url);
    if (corpo && corpo.status === 'error') throw new Error(corpo.message || 'erro da Twelve Data');

    const velas = {};
    const erros = {};
    for (const par of pares) {
      // com 1 símbolo a resposta vem direto; com vários, vem separada por símbolo
      const item = pares.length === 1 ? corpo : corpo[par.td];
      if (!item || item.status === 'error' || !Array.isArray(item.values)) {
        erros[par.id] = (item && item.message) || 'sem dados';
        continue;
      }
      velas[par.id] = item.values
        .map((v) => ({
          t: Date.parse(v.datetime.replace(' ', 'T') + 'Z'),
          o: +v.open,
          h: +v.high,
          l: +v.low,
          c: +v.close,
        }))
        .sort((a, b) => a.t - b.t);
    }
    return { velas, erros };
  }

  // ----------------------------------------------------------------- Binance

  const HOSTS_BINANCE = ['https://data-api.binance.vision', 'https://api.binance.com'];

  async function buscarBinance(intervalo, limite) {
    let ultimoErro;
    for (const host of HOSTS_BINANCE) {
      try {
        const dados = await pegarJSON(`${host}/api/v3/klines?symbol=BTCUSDT&interval=${intervalo}&limit=${limite}`);
        return dados.map((k) => ({ t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4] }));
      } catch (e) {
        ultimoErro = e;
      }
    }
    throw ultimoErro;
  }

  /** BTC: pega M1 e M5 direto da Binance (não gasta créditos da Twelve Data). */
  async function buscarBTC() {
    const [m1, m5] = await Promise.all([buscarBinance('1m', 500), buscarBinance('5m', 400)]);
    return { m1, m5 };
  }

  // --------------------------------------------------------- modo simulado

  const simulados = new Map();

  function aleatorio(semente) {
    let s = semente >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function proximaVela(par, t, anterior, rnd) {
    const vol = par.pip * (par.fonte === 'cripto' ? 25 : 1.2);
    const o = anterior;
    // passeio aleatório com uma leve "memória" para formar tendências e voltas
    const passos = 6;
    let c = o;
    let h = o;
    let l = o;
    for (let k = 0; k < passos; k++) {
      c += (rnd() - 0.5) * vol * 1.6;
      h = Math.max(h, c);
      l = Math.min(l, c);
    }
    h += rnd() * vol * 0.6;
    l -= rnd() * vol * 0.6;
    return { t, o, h, l, c };
  }

  /** Velas de 1 minuto inventadas, que avançam com o relógio de verdade. */
  function simular(par, quantidade = 1000) {
    const agora = Math.floor(Date.now() / 60000) * 60000;
    let est = simulados.get(par.id);
    if (!est) {
      const rnd = aleatorio(par.id.split('').reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
      const velas = [];
      let preco = par.base;
      for (let i = quantidade - 1; i >= 0; i--) {
        const v = proximaVela(par, agora - i * 60000, preco, rnd);
        velas.push(v);
        preco = v.c;
      }
      est = { velas, rnd };
      simulados.set(par.id, est);
    }
    const { velas, rnd } = est;
    while (velas[velas.length - 1].t < agora) {
      velas.push(proximaVela(par, velas[velas.length - 1].t + 60000, velas[velas.length - 1].c, rnd));
      if (velas.length > quantidade) velas.shift();
    }
    // mexe um pouco na vela atual a cada atualização, como um tick
    const atual = velas[velas.length - 1];
    atual.c += (rnd() - 0.5) * par.pip * (par.fonte === 'cripto' ? 20 : 1);
    atual.h = Math.max(atual.h, atual.c);
    atual.l = Math.min(atual.l, atual.c);
    return velas.map((v) => ({ ...v }));
  }

  globalThis.Dados = { PARES, buscarForex, buscarBTC, simular };
})();
