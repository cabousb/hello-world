// Arena de Estratégias: tela, motor e dados de mercado.
// Modos: Treino (dados aleatórios), Mercado real (Binance, simulado aqui)
// e Deriv demo (operações de verdade na conta DEMO da Deriv, dinheiro virtual).
import { TODOS, disputa, liquidar, velasSinteticas, proximaVela } from './estrategias.js';
import { Deriv } from './deriv.js';
import { minutosBrasilia, lerHora, formatarHora, lerNoticias, podeOperar, registrarParaCastigo, castigados } from './filtros.js';

// ---------- dados de mercado ----------
// Binance: cotações públicas, sem chave, liberadas para o navegador (CORS).
const BINANCE = 'https://data-api.binance.vision/api/v3';
const ATIVOS = [
  { symbol: 'BTCUSDT', nome: 'Bitcoin', dec: 2 },
  { symbol: 'ETHUSDT', nome: 'Ethereum', dec: 2 },
  { symbol: 'SOLUSDT', nome: 'Solana', dec: 3 },
  { symbol: 'BNBUSDT', nome: 'BNB', dec: 2 },
  { symbol: 'XRPUSDT', nome: 'XRP', dec: 4 },
  { symbol: 'EURUSDT', nome: 'Euro / Dólar', dec: 5 },
];
// Deriv: forex é o mercado de verdade (fecha no fim de semana); os índices
// "Volatility" são sintéticos, gerados pela própria Deriv e abertos 24 h.
const ATIVOS_DERIV = [
  { symbol: 'frxEURUSD', nome: 'Euro / Dólar', dec: 5 },
  { symbol: 'frxGBPUSD', nome: 'Libra / Dólar', dec: 5 },
  { symbol: 'frxUSDJPY', nome: 'Dólar / Iene', dec: 3 },
  { symbol: 'frxAUDUSD', nome: 'Dólar Austr. / Dólar', dec: 5 },
  { symbol: 'frxEURJPY', nome: 'Euro / Iene', dec: 3 },
  { symbol: 'R_100', nome: 'Volatility 100 (sintético)', dec: 2 },
  { symbol: 'R_75', nome: 'Volatility 75 (sintético)', dec: 4 },
  { symbol: '1HZ100V', nome: 'Volatility 100 1s (sintético)', dec: 2 },
];
const ativosDoModo = (m = st.modo) => (m === 'deriv' ? ATIVOS_DERIV : ATIVOS);

async function velasReais(symbol) {
  const r = await fetch(`${BINANCE}/klines?symbol=${symbol}&interval=1m&limit=120`);
  if (!r.ok) throw new Error(`Binance respondeu ${r.status}`);
  const k = await r.json();
  return k.map((x) => ({ t: x[0], open: +x[1], high: +x[2], low: +x[3], close: +x[4] }));
}
async function precoReal(symbol) {
  const r = await fetch(`${BINANCE}/ticker/price?symbol=${symbol}`);
  if (!r.ok) throw new Error(`Binance respondeu ${r.status}`);
  return +(await r.json()).price;
}

// Mercado de treino: velas aleatórias que andam sozinhas a cada 3 s.
const treino = {};
function mercadoTreino(symbol) {
  if (!treino[symbol]) treino[symbol] = velasSinteticas(120, 100 + Math.random() * 50, Math.floor(Math.random() * 1e9));
  return treino[symbol];
}
setInterval(() => {
  for (const s of Object.keys(treino)) {
    const v = treino[s];
    v.push(proximaVela(v[v.length - 1].close, Date.now()));
    if (v.length > 150) v.shift();
  }
}, 3000);

const fonte = {
  real: { velas: velasReais, preco: precoReal, expira: 60_000, espera: 10_000, pausa: 5 * 60_000 },
  treino: {
    velas: async (s) => [...mercadoTreino(s)],
    preco: async (s) => { const v = mercadoTreino(s); return v[v.length - 1].close; },
    expira: 6_000, espera: 3_000, pausa: 15_000,
  },
  deriv: {
    velas: (s) => st.deriv.velas(s),
    espera: 10_000, pausa: 5 * 60_000,
  },
};

// ---------- estado ----------
const SALDO_INICIAL = 10_000;
const guardado = JSON.parse(localStorage.getItem('arena') || '{}');
const st = {
  saldo: guardado.saldo ?? SALDO_INICIAL,
  diario: guardado.diario ?? [],
  placar: guardado.placar ?? {},
  ligado: false,
  modo: 'treino',
  lucroSessao: 0,
  perdasSeguidas: 0,
  votos: [],
  aberta: null,
  velas: [],
  ativoAtual: ATIVOS[0],
  run: 0,
  castigo: {}, // "robô:direção" → { perdas, ate }
  deriv: null, // conexão com a Deriv
  saldoDeriv: null, // { balance, currency }
};
const salvar = () => localStorage.setItem('arena', JSON.stringify({ saldo: st.saldo, diario: st.diario.slice(0, 200), placar: st.placar }));

// ---------- utilidades ----------
const $ = (s) => document.querySelector(s);
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: st.modo === 'deriv' && st.saldoDeriv ? st.saldoDeriv.currency : 'BRL' });
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const lado = (d) => (d === 'CALL' ? 'COMPRA ▲' : 'VENDA ▼');
const cfg = () => ({
  valor: Math.max(1, +$('#valor').value || 10),
  stopWin: +$('#stopWin').value || 0,
  stopLoss: +$('#stopLoss').value || 0,
  notaMinima: (+$('#nota').value || 55) / 100,
  maxPerdas: +$('#maxPerdas').value || 3,
  payout: (+$('#payout').value || 85) / 100,
  ativos: [...document.querySelectorAll('.ativo input:checked')].map((i) => ativosDoModo().find((a) => a.symbol === i.value)).filter(Boolean),
  duracao: Math.max(1, +$('#duracao').value || 1),
  unidade: $('#unidade').value,
});

// Filtros de horário (lidos da tela a cada turno, salvos no navegador)
const IDS_FILTRO = ['usarJanela', 'inicio', 'fim', 'usarNoticias', 'noticias', 'antes', 'depois', 'usarCastigo', 'castigoPerdas', 'castigoMin'];
function lerFiltros() {
  return {
    usarJanela: $('#usarJanela').checked, inicio: lerHora($('#inicio').value), fim: lerHora($('#fim').value),
    usarNoticias: $('#usarNoticias').checked, noticias: lerNoticias($('#noticias').value),
    antes: Math.max(0, +$('#antes').value || 0), depois: Math.max(0, +$('#depois').value || 0),
    usarCastigo: $('#usarCastigo').checked,
    castigoPerdas: Math.max(1, +$('#castigoPerdas').value || 2), castigoMin: Math.max(1, +$('#castigoMin').value || 15),
  };
}
function salvarFiltros() {
  const o = Object.fromEntries(IDS_FILTRO.map((id) => [id, $('#' + id).type === 'checkbox' ? $('#' + id).checked : $('#' + id).value]));
  localStorage.setItem('arena.filtros', JSON.stringify(o));
}
function carregarFiltros() {
  const o = JSON.parse(localStorage.getItem('arena.filtros') || 'null');
  if (!o) return;
  for (const id of IDS_FILTRO) if (id in o) $('#' + id)[$('#' + id).type === 'checkbox' ? 'checked' : 'value'] = o[id];
}
// Índices sintéticos da Deriv não têm notícia econômica.
const eSintetico = (a) => /^(R_|1HZ)/.test(a.symbol);

function fala(agente, texto, titulo) {
  const r = TODOS.find((x) => x.id === agente);
  $('#fala').innerHTML = `<span class="tag" style="--c:${r?.cor ?? '#d9dbe8'}">${r?.name ?? 'ARENA'}</span> ${texto}`;
  if (titulo) $('#titulo').textContent = titulo;
}

// ---------- motor ----------
async function motor(run) {
  const vivo = () => st.ligado && st.run === run;
  fala('conselho', `Convocando os ${TODOS.length} robôs para o turno.`, 'Os robôs entram em campo.');
  while (vivo()) {
    const c = cfg(), f = fonte[st.modo];
    if (c.stopWin && st.lucroSessao >= c.stopWin) { fala('conselho', `Meta de ${brl(c.stopWin)} batida. Desliguei os robôs.`, 'Meta atingida.'); return desligar(); }
    if (c.stopLoss && -st.lucroSessao >= c.stopLoss) { fala('conselho', `Limite de perda de ${brl(c.stopLoss)} atingido. Desliguei para proteger o saldo.`, 'Limite de perda.'); return desligar(); }
    if (st.modo === 'deriv' && !st.deriv?.ws) { fala('conselho', 'Conecte a sua conta demo da Deriv primeiro.', 'Sem conexão.'); return desligar(); }
    const saldo = st.modo === 'deriv' ? st.saldoDeriv?.balance ?? 0 : st.saldo;
    if (saldo < c.valor) { fala('conselho', 'Saldo insuficiente na conta.', 'Sem saldo.'); return desligar(); }
    if (!c.ativos.length) { fala('conselho', 'Marque pelo menos um ativo.', 'Nenhum ativo.'); return desligar(); }

    if (st.perdasSeguidas >= c.maxPerdas) {
      const volta = new Date(Date.now() + f.pausa).toLocaleTimeString('pt-BR');
      fala('conselho', `${st.perdasSeguidas} perdas seguidas. Em vez de insistir, faço uma pausa. Volto às ${volta}.`, 'Pausa de segurança.');
      await dorme(f.pausa);
      st.perdasSeguidas = 0;
      continue;
    }

    // 0. filtros de horário (não valem no modo Treino, que usa dados aleatórios)
    let ativos = c.ativos;
    if (st.modo !== 'treino') {
      const filtro = podeOperar(minutosBrasilia(), lerFiltros());
      if (!filtro.pode) { fala('conselho', `${filtro.motivo} Os robôs esperam.`, 'Fora do horário liberado.'); await dorme(30_000); continue; }
      if (filtro.soSinteticos) {
        ativos = ativos.filter(eSintetico);
        if (!ativos.length) { fala('conselho', `${filtro.motivo} Os robôs esperam.`, 'Pausa de notícia.'); await dorme(30_000); continue; }
      }
    }

    // 1. varre os ativos e faz todos votarem em cada um
    fala('conselho', `Varrendo ${ativos.length} ativo(s)…`, 'Os robôs estão analisando.');
    let melhor = null;
    const falhas = [];
    for (const a of ativos) {
      let velas;
      try { velas = await f.velas(a.symbol); } catch (e) { falhas.push(`${a.nome}: ${e.message.replace(/\.$/, "")}`); continue; }
      if (velas.length < 40) { falhas.push(`${a.nome}: só ${velas.length} velas recebidas (mercado fechado?)`); continue; }
      const fechadas = st.modo === 'treino' ? velas : velas.slice(0, -1); // na Binance e na Deriv a última vela ainda está aberta
      const bloqueados = lerFiltros().usarCastigo ? castigados(st.castigo, Date.now()) : [];
      const r = disputa(fechadas, { notaMinima: c.notaMinima, bloqueados });
      if (a === ativos[0] || (r.vencedor && (!melhor || r.vencedor.confidence > melhor.vencedor.confidence))) {
        st.votos = r.votos; st.velas = velas; st.ativoAtual = a;
      }
      if (r.vencedor && (!melhor || r.vencedor.confidence > melhor.vencedor.confidence)) melhor = { ...r, ativo: a, velas };
      if (!vivo()) return;
    }
    if (melhor) { st.votos = melhor.votos; st.velas = melhor.velas; st.ativoAtual = melhor.ativo; }
    render(); // atualiza os cartões dos robôs a cada turno, não só quando uma operação fecha
    if (falhas.length && !melhor) {
      fala('conselho', `Não consegui analisar: ${falhas.join(' · ')}. Tento de novo em ${f.espera / 1000}s.`, 'Problema ao buscar o gráfico.');
      await dorme(f.espera);
      continue;
    }
    if (!melhor) {
      fala('conselho', `Nenhum robô passou da nota mínima de ${Math.round(c.notaMinima * 100)}. Reavalio no próximo turno.`, 'Sem entrada.');
      await dorme(f.espera);
      continue;
    }

    // 2. abre a operação com o robô de maior nota
    const v = melhor.vencedor;
    fala(v.robo.id, `${v.reason} Nota ${Math.round(v.confidence * 100)}.`, `${v.robo.name} venceu a disputa.`);
    await dorme(1200);
    if (!vivo()) return;
    if (st.modo === 'deriv') { await operarDeriv(v, melhor.ativo, c); continue; }
    let openPrice;
    try { openPrice = await f.preco(melhor.ativo.symbol); } catch (e) { fala('conselho', `Falha ao pegar o preço: ${e.message}`); await dorme(f.espera); continue; }
    const op = { id: Date.now(), robo: v.robo.id, symbol: melhor.ativo.symbol, nome: melhor.ativo.nome, dec: melhor.ativo.dec, direction: v.direction, amount: c.valor, openPrice, abertaEm: Date.now(), expiraEm: Date.now() + f.expira, nota: v.confidence };
    st.aberta = op;
    fala(v.robo.id, `Operação aberta: ${op.nome} ${lado(op.direction)} · ${brl(op.amount)} · ${op.openPrice.toFixed(op.dec)}.`, `Aguardando o fechamento (${f.expira / 1000}s).`);
    desenhar();

    // 3. espera o vencimento e liquida
    while (Date.now() < op.expiraEm) { await dorme(500); contador(); }
    let fim;
    try { fim = await f.preco(op.symbol); } catch { await dorme(3000); try { fim = await f.preco(op.symbol); } catch { fim = op.openPrice; } }
    registrar({ ...op, closePrice: fim, ...liquidar(op, fim, c.payout), modo: st.modo });
    await dorme(1500);
  }
}

// Operação de verdade na conta DEMO da Deriv: a própria Deriv calcula o resultado.
async function operarDeriv(v, ativo, c) {
  const ms = { t: 2000, s: 1000, m: 60_000 }[c.unidade] * c.duracao;
  const op = { id: Date.now(), robo: v.robo.id, symbol: ativo.symbol, nome: ativo.nome, dec: ativo.dec, direction: v.direction, amount: c.valor, abertaEm: Date.now(), nota: v.confidence, modo: 'deriv' };
  fala(v.robo.id, `Enviando a ordem para a Deriv: ${op.nome} ${lado(op.direction)} · ${brl(op.amount)}…`, 'Abrindo na conta demo.');
  let res;
  try {
    res = await st.deriv.operar({ simbolo: ativo.symbol, direcao: v.direction, valor: c.valor, duracao: c.duracao, unidade: c.unidade }, (info) => {
      Object.assign(op, { openPrice: +info.preco, expiraEm: Date.now() + ms, contractId: info.contractId });
      st.aberta = op;
      fala(v.robo.id, `Contrato ${info.contractId} aberto na Deriv: ${op.nome} ${lado(op.direction)} · ${brl(op.amount)} · paga ${brl(+info.payout)} se acertar.`, `Aguardando a Deriv fechar (${c.duracao}${c.unidade}).`);
      desenhar();
    });
  } catch (e) {
    st.aberta = null;
    fala('conselho', `A Deriv recusou a operação: ${e.message}`, 'Ordem recusada.');
    await dorme(fonte.deriv.espera);
    return;
  }
  registrar({ ...op, ...res });
}

// Guarda o resultado no diário, no placar do robô e na sessão.
function registrar(fechada) {
  st.aberta = null;
  if (fechada.modo !== 'deriv') st.saldo = +(st.saldo + fechada.profit).toFixed(2);
  st.lucroSessao = +(st.lucroSessao + fechada.profit).toFixed(2);
  st.perdasSeguidas = fechada.result === 'perda' ? st.perdasSeguidas + 1 : fechada.result === 'ganho' ? 0 : st.perdasSeguidas;
  const p = (st.placar[fechada.robo] ??= { g: 0, p: 0, e: 0 });
  p[fechada.result === 'ganho' ? 'g' : fechada.result === 'perda' ? 'p' : 'e']++;
  st.diario.unshift(fechada);
  salvar();
  const fc = lerFiltros();
  const castigo = fc.usarCastigo ? registrarParaCastigo(st.castigo, fechada, Date.now(), { perdas: fc.castigoPerdas, minutos: fc.castigoMin }) : null;
  const fim = fechada.closePrice.toFixed(fechada.dec);
  const msg = fechada.result === 'ganho' ? `Fechou ${fim}: ganho de ${brl(fechada.profit)}.` : fechada.result === 'perda' ? `Fechou ${fim}: perda de ${brl(-fechada.profit)}.` : 'Preço igual ao da entrada: empate, valor devolvido.';
  fala(fechada.robo, msg, fechada.result === 'ganho' ? 'A operação fechou com ganho.' : fechada.result === 'perda' ? 'A operação fechou com perda.' : 'Empate.');
  if (castigo) {
    const nome = TODOS.find((r) => r.id === fechada.robo)?.name ?? fechada.robo;
    fala('conselho', `${msg} ${nome} perdeu ${fc.castigoPerdas} seguidas em ${lado(fechada.direction)}: está de castigo nessa direção até ${new Date(castigo.ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`, 'Robô de castigo.');
  }
  render();
}

function ligar() {
  st.ligado = true; st.run++; st.lucroSessao = 0; st.perdasSeguidas = 0;
  st.modo = $('#modo').value;
  render();
  motor(st.run).catch((e) => { fala('conselho', `Erro: ${e.message}`); desligar(); });
}
function desligar() {
  st.ligado = false;
  if (st.aberta?.modo === 'deriv') fala('conselho', 'Desligado. A operação já aberta na Deriv vai até o fim e aparece no diário.', 'Robôs desligados.');
  else { if (st.aberta) fala('conselho', 'Desligado. A operação aberta não será contada.', 'Robôs desligados.'); st.aberta = null; }
  render();
}

// ---------- tela ----------
function contador() {
  const el = $('#contador');
  if (!st.aberta) { el.textContent = ''; return; }
  el.textContent = `${Math.max(0, Math.ceil((st.aberta.expiraEm - Date.now()) / 1000))}s`;
}

// Texto de castigo no cartão do robô, ex.: "castigo em VENDA ▼ até 10:45".
function castigoDe(id) {
  const agora = Date.now();
  return ['CALL', 'PUT'].map((d) => st.castigo[`${id}:${d}`]).map((s, i) => (s && s.ate > agora
    ? `<div class="castigo">castigo em ${lado(i ? 'PUT' : 'CALL')} até ${new Date(s.ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>` : '')).join('');
}

function render() {
  const naDeriv = st.modo === 'deriv';
  $('#rotuloSaldo').textContent = naDeriv ? `Conta demo Deriv${st.deriv?.conta ? ` · ${st.deriv.conta.account_id}` : ''}` : 'Conta de treino';
  $('#saldo').textContent = naDeriv ? (st.saldoDeriv ? brl(+st.saldoDeriv.balance) : 'desconectado') : brl(st.saldo);
  document.body.classList.toggle('modo-deriv', naDeriv);
  $('#sessao').textContent = brl(st.lucroSessao);
  $('#sessao').className = st.lucroSessao >= 0 ? 'pos' : 'neg';
  $('#botao').textContent = st.ligado ? 'DESLIGAR' : 'LIGAR OS ROBÔS';
  $('#botao').classList.toggle('on', st.ligado);
  $('#modo').disabled = st.ligado;

  // estatística honesta: taxa de acerto real x a que seria preciso para empatar
  // (só as operações do modo escolhido)
  const doModo = st.diario.filter((x) => (x.modo ?? 'treino') === st.modo);
  const d = doModo.filter((x) => x.result !== 'empate');
  const ganhos = d.filter((x) => x.result === 'ganho');
  const g = ganhos.length;
  // na Deriv o retorno vem de cada contrato; nos outros modos, do campo "Retorno"
  const payout = naDeriv && g ? ganhos.reduce((a, x) => a + x.profit / x.amount, 0) / g : cfg().payout;
  const empate = 1 / (1 + payout);
  $('#taxa').textContent = d.length ? `${((g / d.length) * 100).toFixed(1)}%` : '—';
  $('#ops').textContent = doModo.length;
  $('#empate').textContent = `${(empate * 100).toFixed(1)}%`;
  $('#lucroTotal').textContent = brl(doModo.reduce((a, x) => a + x.profit, 0));
  $('#robos').innerHTML = TODOS.map((r) => {
    const v = st.votos.find((x) => x.robo.id === r.id);
    const p = st.placar[r.id] ?? { g: 0, p: 0, e: 0 };
    const tot = p.g + p.p;
    return `<div class="robo ${v?.direction ? 'votou' : ''}" style="--c:${r.cor}">
      <div class="nome">${r.name}<small>${r.role}</small></div>
      <div class="voto">${v?.direction ? `<b class="${v.direction}">${lado(v.direction)}</b> nota ${Math.round(v.confidence * 100)}` : '<span>—</span>'}</div>
      <div class="motivo">${v?.reason ?? 'Aguardando você ligar os robôs.'}</div>
      ${castigoDe(r.id)}
      <div class="placar">${p.g}G · ${p.p}P ${tot ? `· ${Math.round((p.g / tot) * 100)}%` : ''}</div>
    </div>`;
  }).join('');

  $('#diario').innerHTML = st.diario.slice(0, 50).map((o) => `<tr class="${o.result}">
      <td>${new Date(o.abertaEm).toLocaleTimeString('pt-BR')}</td>
      <td>${TODOS.find((r) => r.id === o.robo)?.name ?? o.robo}</td>
      <td>${o.nome} <i>${o.modo === 'deriv' ? 'Deriv demo' : o.modo === 'real' ? 'simulado' : 'treino'}</i></td>
      <td class="${o.direction}">${lado(o.direction)}</td>
      <td>${o.openPrice.toFixed(o.dec)} → ${o.closePrice.toFixed(o.dec)}</td>
      <td>${brl(o.profit)}</td></tr>`).join('') || '<tr><td colspan="6" class="vazio">Nenhuma operação ainda.</td></tr>';
  desenhar();
}

function desenhar() {
  const cv = $('#grafico'), ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  $('#ativoNome').textContent = `${st.ativoAtual.nome} · 1 min${st.modo === 'treino' ? ' · dados de treino' : ''}`;
  const v = st.velas.slice(-60);
  if (!v.length) { ctx.fillStyle = '#5b5e6e'; ctx.font = '13px Geist, sans-serif'; ctx.fillText('O gráfico aparece quando os robôs começarem a analisar.', 16, H / 2); return; }
  const hi = Math.max(...v.map((x) => x.high)), lo = Math.min(...v.map((x) => x.low));
  const y = (p) => 10 + ((hi - p) / (hi - lo || 1)) * (H - 20);
  const w = (W - 60) / v.length;
  ctx.strokeStyle = '#1b1c22'; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) { const yy = 10 + (i * (H - 20)) / 4; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
  v.forEach((c, i) => {
    const x = i * w + w / 2, sobe = c.close >= c.open;
    ctx.strokeStyle = ctx.fillStyle = sobe ? '#2ecc71' : '#ff5a5f';
    ctx.beginPath(); ctx.moveTo(x, y(c.high)); ctx.lineTo(x, y(c.low)); ctx.stroke();
    ctx.fillRect(x - w * 0.35, Math.min(y(c.open), y(c.close)), w * 0.7, Math.max(1, Math.abs(y(c.open) - y(c.close))));
  });
  ctx.fillStyle = '#9a9cab'; ctx.font = '11px "Geist Mono", monospace';
  ctx.fillText(hi.toFixed(st.ativoAtual.dec), W - 56, 14); ctx.fillText(lo.toFixed(st.ativoAtual.dec), W - 56, H - 4);
  if (st.aberta && st.aberta.symbol === st.ativoAtual.symbol) {
    const yy = y(st.aberta.openPrice);
    ctx.strokeStyle = st.aberta.direction === 'CALL' ? '#2ecc71' : '#ff5a5f';
    ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle; ctx.fillText(`entrada ${lado(st.aberta.direction)}`, 6, yy - 4);
  }
}

// ---------- montagem ----------
function listarAtivos() {
  $('#listaAtivos').innerHTML = ativosDoModo($('#modo').value).map((a, i) => `<label class="ativo"><input type="checkbox" value="${a.symbol}" ${i < 3 ? 'checked' : ''}/> ${a.nome}</label>`).join('');
}
listarAtivos();
$('#modo').onchange = () => {
  st.modo = $('#modo').value;
  st.ativoAtual = ativosDoModo()[0]; st.velas = []; st.votos = [];
  listarAtivos(); render();
};

// ---------- conexão com a Deriv ----------
// O token fica só neste navegador. "Lembrar" guarda no aparelho; sem isso, some ao fechar a aba.
const lembrado = localStorage.getItem('arena.deriv.token');
$('#appId').value = localStorage.getItem('arena.deriv.appId') || '';
$('#token').value = lembrado || sessionStorage.getItem('arena.deriv.token') || '';
$('#lembrar').checked = !!lembrado;
const statusDeriv = (t, erro) => { $('#statusDeriv').textContent = t; $('#statusDeriv').classList.toggle('neg', !!erro); };
$('#conectar').onclick = async () => {
  if (st.deriv?.ws) { st.deriv.desconectar(); st.deriv = null; st.saldoDeriv = null; statusDeriv('Desconectado.'); $('#conectar').textContent = 'Conectar conta demo'; render(); return; }
  const appId = $('#appId').value.trim(), token = $('#token').value.trim();
  if (!appId || !token) return statusDeriv('Preencha o App ID e o token.', true);
  localStorage.setItem('arena.deriv.appId', appId);
  if ($('#lembrar').checked) localStorage.setItem('arena.deriv.token', token);
  else { localStorage.removeItem('arena.deriv.token'); sessionStorage.setItem('arena.deriv.token', token); }
  $('#conectar').disabled = true;
  try {
    st.deriv = new Deriv({ token, appId, aoStatus: (t) => statusDeriv(t), aoSaldo: (b) => { st.saldoDeriv = b; render(); } });
    const conta = await st.deriv.conectar();
    statusDeriv(`Conectado à conta demo ${conta.account_id} (${conta.currency}).`);
    $('#conectar').textContent = 'Desconectar';
    // avisa a duração mínima do primeiro ativo marcado
    const primeiro = cfg().ativos[0];
    if (primeiro) st.deriv.duracaoMinima(primeiro.symbol).then((d) => d.length && statusDeriv(`Conectado à conta demo ${conta.account_id}. Duração mínima em ${primeiro.nome}: ${[...new Set(d)].join(', ')}.`)).catch(() => {});
  } catch (e) {
    st.deriv = null;
    statusDeriv(e.message, true);
  }
  $('#conectar').disabled = false;
  render();
};
carregarFiltros();
document.querySelectorAll('.filtros').forEach((el) => { el.addEventListener('change', salvarFiltros); el.addEventListener('input', salvarFiltros); });
$('#botao').onclick = () => (st.ligado ? desligar() : ligar());
$('#zerar').onclick = () => {
  if (st.ligado || !confirm('Zerar a conta de treino? O saldo volta a R$ 10.000 e o diário é apagado.')) return;
  st.saldo = SALDO_INICIAL; st.diario = []; st.placar = {}; salvar(); render();
};
// atualiza o gráfico no modo treino mesmo entre os turnos
setInterval(() => { if (st.modo === 'treino' && st.ligado) { st.velas = mercadoTreino(st.ativoAtual.symbol); desenhar(); } contador(); }, 1000);
window.addEventListener('resize', desenhar);
render();
