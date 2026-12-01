// Tela do Radar de Confluências: busca os dados, roda a análise e mostra as melhores taxas.
'use strict';

(function () {
  const { PARES, buscarForex, buscarBTC, simular } = globalThis.Dados;
  const C = globalThis.Confluencia;
  const $ = (sel) => document.querySelector(sel);

  // ------------------------------------------------------------ configuração

  const PADRAO = { modo: 'real', chave: '', intervalo: 60, nota: 70, som: true, notif: false, pares: PARES.map((p) => p.id) };
  const config = { ...PADRAO, ...lerJSON('radar-config', {}) };

  function lerJSON(chave, padrao) {
    try {
      return JSON.parse(localStorage.getItem(chave)) ?? padrao;
    } catch {
      return padrao;
    }
  }
  function salvarConfig() {
    localStorage.setItem('radar-config', JSON.stringify(config));
  }

  // créditos da Twelve Data gastos hoje (o plano grátis dá 800 por dia)
  function creditos(somar = 0) {
    const hoje = new Date().toISOString().slice(0, 10);
    let c = lerJSON('radar-creditos', { dia: hoje, usados: 0 });
    if (c.dia !== hoje) c = { dia: hoje, usados: 0 };
    c.usados += somar;
    localStorage.setItem('radar-creditos', JSON.stringify(c));
    return c.usados;
  }

  // Limite do plano grátis: 8 créditos por minuto. Cada atualização gasta 1 por par, então
  // só pedimos de novo depois de 61 s da última consulta, mesmo recarregando a página
  // ou clicando em "Atualizar agora". A hora fica salva no navegador.
  const ESPERA_MS = 61000;
  const ultimaConsulta = () => Number(localStorage.getItem('radar-ultima-consulta')) || 0;
  const marcarConsulta = (t = Date.now()) => localStorage.setItem('radar-ultima-consulta', String(t));
  let tRetentar;
  function retentarEm(ms) {
    clearTimeout(tRetentar);
    tRetentar = setTimeout(() => ciclo(), Math.max(1000, ms));
  }

  /** Mostra um aviso no par sem jogar fora as velas que ele já tem. */
  function avisar(par, texto) {
    const e = estado[par.id];
    if (e.m1) e.aviso = texto;
    else e.erro = texto;
  }

  // ------------------------------------------------------------------ estado

  const estado = {}; // por par: { m1, m5, erro, atualizado, M1, M5, hist: {M1, M5}, aba }
  for (const p of PARES) estado[p.id] = { aba: 'M1', hist: {} };
  const alertados = new Set();

  const pares = () => PARES.filter((p) => config.pares.includes(p.id));

  // ------------------------------------------------------------ busca dados

  async function atualizarForex() {
    const lista = pares().filter((p) => p.fonte === 'forex');
    if (!lista.length) return;
    if (config.modo === 'simulado') {
      for (const p of lista) receber(p, simular(p));
      return;
    }
    if (!C.forexAberto()) {
      for (const p of lista) estado[p.id].erro = 'Mercado de forex fechado (abre domingo às 19h de Brasília).';
      return;
    }
    if (!config.chave) {
      for (const p of lista) estado[p.id].erro = 'Cole a chave da Twelve Data em Configurações ou use o modo simulado.';
      return;
    }
    const falta = ultimaConsulta() + ESPERA_MS - Date.now();
    if (falta > 0) {
      // ainda dentro do minuto da última consulta: espera em vez de estourar o limite
      const hora = new Date(Date.now() + falta).toLocaleTimeString('pt-BR');
      for (const p of lista) avisar(p, `Aguardando o limite da Twelve Data liberar (8 consultas por minuto): atualiza às ${hora}.`);
      retentarEm(falta);
      return;
    }
    marcarConsulta();
    try {
      const { velas, erros } = await buscarForex(lista, config.chave);
      creditos(lista.length);
      for (const p of lista) {
        if (velas[p.id]) receber(p, velas[p.id]);
        else tratarErro(p, erros[p.id]);
        // solta a página entre um par e outro: o cálculo do histórico é pesado e, se travar tudo,
        // o navegador demora a gravar a hora da consulta (e um F5 logo depois a perderia)
        await new Promise((r) => setTimeout(r, 0));
      }
    } catch (e) {
      for (const p of lista) tratarErro(p, e.message);
    }
  }

  function tratarErro(par, mensagem = 'sem dados') {
    const limite = /credits|limit/i.test(mensagem);
    if (limite && /day|daily/i.test(mensagem)) {
      avisar(par, 'Acabaram os 800 créditos de hoje da Twelve Data. O forex volta amanhã (o BTC continua).');
    } else if (limite) {
      // estourou o limite por minuto (ex.: outra aba aberta): espera o minuto inteiro e tenta de novo
      marcarConsulta();
      avisar(par, `Limite de 8 consultas por minuto atingido (talvez o radar esteja aberto em outra aba). Tentando de novo às ${new Date(Date.now() + ESPERA_MS).toLocaleTimeString('pt-BR')}.`);
      retentarEm(ESPERA_MS);
    } else {
      avisar(par, `Twelve Data: ${mensagem}`);
    }
  }

  async function atualizarBTC() {
    const p = PARES.find((x) => x.id === 'BTCUSD');
    if (!config.pares.includes(p.id)) return;
    if (config.modo === 'simulado') return receber(p, simular(p));
    try {
      const { m1, m5 } = await buscarBTC();
      receber(p, m1, m5);
    } catch (e) {
      estado[p.id].erro = `Binance: ${e.message}`;
    }
  }

  /** Guarda as velas, refaz a análise e (se fechou vela nova) o teste no histórico. */
  function receber(par, m1, m5 = C.agrupar(m1, 5)) {
    const e = estado[par.id];
    e.erro = null;
    e.aviso = null;
    e.m1 = m1;
    e.m5 = m5;
    e.atualizado = Date.now();
    const op = { passoRedondo: par.passo, pip: par.pip };
    for (const [tf, velas] of [['M1', m1], ['M5', m5]]) {
      e[tf] = C.analisar(velas, op);
      // histórico: só recalcula quando fecha uma vela nova (é a parte mais pesada)
      const ultimaFechada = velas.length > 1 ? velas[velas.length - 2].t : 0;
      if (!e.hist[tf] || e.hist[tf].chave !== ultimaFechada) {
        const fechadas = velas.slice(0, -1);
        e.hist[tf] = { chave: ultimaFechada, ...C.testarHistorico(fechadas, op, { notaMinima: config.nota }) };
      }
    }
  }

  let ocupado = false;
  async function ciclo({ forex = true } = {}) {
    if (ocupado) return;
    ocupado = true;
    try {
      await Promise.all([forex ? atualizarForex() : null, atualizarBTC()]);
    } finally {
      ocupado = false;
    }
    desenharTudo();
    verificarAlertas();
  }

  // ------------------------------------------------------------------- tela

  function fmt(par, preco) {
    return preco == null ? '—' : preco.toFixed(par.casas);
  }
  function esc(t) {
    return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function distancia(par, z) {
    const sinal = z.distancia >= 0 ? '+' : '−';
    if (par.fonte === 'cripto') return `${sinal}US$ ${Math.abs(z.distancia).toFixed(0)}`;
    return `${sinal}${Math.abs(z.distanciaPips).toFixed(1)} pips`;
  }
  const ROTULO_FONTE = { SR: 'S/R', FIB: 'Fibo', RN: 'Cheio', MA20: 'MA20', MA100: 'MA100' };
  const chips = (z) => z.fontes.map((f) => `<span class="chip chip-${f}">${ROTULO_FONTE[f]}</span>`).join('');
  const classeNota = (n) => (n >= 80 ? 'forte' : n >= 60 ? 'media' : 'fraca');

  function oportunidades() {
    const lista = [];
    for (const par of pares()) {
      const e = estado[par.id];
      if (e.erro) continue;
      for (const tf of ['M1', 'M5']) {
        const a = e[tf];
        if (!a) continue;
        for (const z of [a.suporte, a.resistencia]) {
          if (!z || z.nota < 50) continue;
          const naZona = a.sinal && a.sinal.zona === z;
          const longe = Math.abs(z.distancia) / a.atr;
          lista.push({
            par,
            tf,
            z,
            a,
            naZona,
            confirmado: naZona && a.sinal.confirmado,
            hist: e.hist[tf],
            ordem: (naZona ? 1000 : 0) + z.nota - longe * 4,
          });
        }
      }
    }
    return lista.sort((x, y) => y.ordem - x.ordem);
  }

  function desenharRanking() {
    const caixa = $('#ranking');
    const lista = oportunidades().slice(0, 14);
    if (!lista.length) {
      const erros = pares().map((p) => estado[p.id].erro).filter(Boolean);
      caixa.innerHTML = `<p class="vazio">${esc(erros[0] || 'Nenhuma zona com nota 50+ perto do preço agora. Aguarde: o radar atualiza sozinho.')}</p>`;
      return;
    }
    caixa.innerHTML = `
      <table>
        <thead><tr>
          <th>Par</th><th>Exp.</th><th>Direção</th><th>Taxa</th><th>Nota</th><th>Confluências</th>
          <th>Distância</th><th>Situação</th><th>Próxima vela</th>
        </tr></thead>
        <tbody>
        ${lista
          .map(({ par, tf, z, a, naZona, confirmado, hist }) => {
            const situacao = naZona
              ? confirmado
                ? '<span class="tag entrar">ENTRAR ✔ rejeição</span>'
                : '<span class="tag zona">NA ZONA · aguarde rejeição</span>'
              : '<span class="tag espera">aguardando o preço</span>';
            const acerto = hist && hist.total ? ` title="Histórico ${tf}: ${hist.ganhos}/${hist.total}"` : '';
            return `<tr class="${naZona ? 'destaque' : ''}"${acerto}>
              <td><b>${par.nome}</b></td>
              <td>${tf === 'M1' ? '1 min' : '5 min'}</td>
              <td><span class="dir ${z.direcao}">${z.direcao === 'CALL' ? '▲ CALL' : '▼ PUT'}</span>${z.aFavor ? ' <small title="a favor da tendência das médias">↗︎tend.</small>' : ''}</td>
              <td class="mono">${fmt(par, z.preco)}</td>
              <td><span class="nota ${classeNota(z.nota)}">${z.nota}</span></td>
              <td>${chips(z)}</td>
              <td class="mono">${distancia(par, z)}</td>
              <td>${situacao}</td>
              <td class="mono" data-contagem="${tf === 'M1' ? 1 : 5}">--</td>
            </tr>`;
          })
          .join('')}
        </tbody>
      </table>`;
    atualizarContagens();
  }

  function cartaoPar(par) {
    let el = document.getElementById(`par-${par.id}`);
    if (el) return el;
    el = document.createElement('article');
    el.className = 'cartao par';
    el.id = `par-${par.id}`;
    el.innerHTML = `
      <header>
        <h3>${par.nome}</h3>
        <span class="preco mono"></span>
        <div class="abas">
          <button data-aba="M1">M1 · 1 min</button>
          <button data-aba="M5">M5 · 5 min</button>
        </div>
      </header>
      <p class="erro"></p>
      <canvas></canvas>
      <div class="legenda"><span class="l20">MA20</span><span class="l100">MA100</span><span class="lfib">Fibonacci</span><span class="lzona">zonas</span></div>
      <div class="info"></div>`;
    el.querySelectorAll('[data-aba]').forEach((b) =>
      b.addEventListener('click', () => {
        estado[par.id].aba = b.dataset.aba;
        desenharPar(par);
      }),
    );
    $('#pares').appendChild(el);
    return el;
  }

  function desenharPar(par) {
    const el = cartaoPar(par);
    const e = estado[par.id];
    const a = e[e.aba];
    el.querySelectorAll('[data-aba]').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === e.aba));
    el.querySelector('.erro').textContent = e.erro || e.aviso || '';
    el.querySelector('.erro').hidden = !(e.erro || e.aviso);
    el.querySelector('.preco').textContent = a ? fmt(par, a.preco) : '';
    const velas = e.aba === 'M1' ? e.m1 : e.m5;
    Grafico.desenhar(el.querySelector('canvas'), velas, a, { casas: par.casas });

    const info = el.querySelector('.info');
    if (!a) {
      info.innerHTML = '';
      return;
    }
    const tend = { alta: '▲ alta', baixa: '▼ baixa', lateral: '↔ lateral' }[a.tendencia];
    const h = e.hist[e.aba];
    const histTxt =
      h && h.total
        ? `${h.ganhos}/${h.total} = <b>${(h.taxa * 100).toFixed(0)}%</b> de acerto (nota ≥ ${config.nota}, entrada na vela seguinte)`
        : `sem sinais com nota ≥ ${config.nota} nas velas carregadas`;
    const fortes = a.zonas.filter((z) => z.confluencias >= 2);
    const acima = fortes.filter((z) => z.lado === 'resistencia').sort((x, y) => x.preco - y.preco).slice(0, 3);
    const abaixo = fortes.filter((z) => z.lado === 'suporte').sort((x, y) => y.preco - x.preco).slice(0, 3);
    const zonas = [...acima.reverse(), ...abaixo]
      .map(
        (z) => `<li class="${z.lado}">
          <span class="dir ${z.direcao}">${z.direcao}</span>
          <span class="mono">${fmt(par, z.preco)}</span>
          <span class="nota ${classeNota(z.nota)}">${z.nota}</span>
          ${chips(z)}
          <small>${esc(z.motivos.join(' · '))}</small>
        </li>`,
      )
      .join('');
    info.innerHTML = `
      <p>Tendência (MA20 × MA100): <b class="t-${a.tendencia}">${tend}</b> ·
         MA20 <span class="mono">${fmt(par, a.media20)}</span> · MA100 <span class="mono">${fmt(par, a.media100)}</span></p>
      <p>Fibonacci da pernada de ${a.fib.alta ? 'alta' : 'baixa'}: ${fmt(par, a.fib.fundo)} → ${fmt(par, a.fib.topo)}</p>
      <p>Histórico ${e.aba}: ${histTxt}</p>
      <ul class="zonas">${zonas || '<li class="vazio">Nenhuma zona com 2+ confluências perto do preço.</li>'}</ul>`;
  }

  function desenharTudo() {
    desenharRanking();
    for (const p of PARES) {
      const el = document.getElementById(`par-${p.id}`);
      if (config.pares.includes(p.id)) desenharPar(p);
      else if (el) el.remove();
    }
    const usados = creditos();
    $('#cf-creditos').textContent =
      `Créditos da Twelve Data usados hoje (contados neste aparelho): ${usados} de 800. ` +
      `Cada atualização gasta 1 por par de forex; com ${pares().filter((p) => p.fonte === 'forex').length} pares a cada ${config.intervalo}s ` +
      `dá para ~${Math.floor(800 / Math.max(1, pares().filter((p) => p.fonte === 'forex').length) * (config.intervalo / 60) / 60)}h por dia. O BTC vem da Binance e não gasta créditos.`;
    $('#st-modo').textContent = config.modo === 'simulado' ? 'SIMULADO' : 'Dados reais';
    $('#st-modo').className = `pilula ${config.modo === 'simulado' ? 'simulado' : 'aberto'}`;
  }

  // ----------------------------------------------------------------- alertas

  function verificarAlertas() {
    for (const par of pares()) {
      const e = estado[par.id];
      for (const tf of ['M1', 'M5']) {
        const a = e[tf];
        if (!a || !a.sinal || a.sinal.zona.nota < config.nota) continue;
        const chave = `${par.id}-${tf}-${a.sinal.direcao}-${a.ultimaVela.t}`;
        if (alertados.has(chave)) continue;
        alertados.add(chave);
        const texto = `${par.nome} ${tf}: ${a.sinal.direcao} na taxa ${fmt(par, a.sinal.zona.preco)} (nota ${a.sinal.zona.nota}, ${a.sinal.zona.fontes.map((f) => ROTULO_FONTE[f]).join('+')})`;
        if (config.som) bipe(a.sinal.direcao === 'CALL' ? 880 : 440);
        if (config.notif && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(`Sinal ${a.sinal.direcao} · exp. ${tf === 'M1' ? '1' : '5'} min`, { body: texto, tag: chave });
        }
      }
    }
  }

  let audio;
  function bipe(freq) {
    try {
      audio = audio || new AudioContext();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.15, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.4);
    } catch {
      /* navegador sem áudio */
    }
  }

  // ------------------------------------------------------------- relógio

  function atualizarContagens() {
    const agora = Date.now();
    document.querySelectorAll('[data-contagem]').forEach((td) => {
      const ms = Number(td.dataset.contagem) * 60000;
      const falta = Math.ceil((ms - (agora % ms)) / 1000);
      td.textContent = `${String(Math.floor(falta / 60)).padStart(2, '0')}:${String(falta % 60).padStart(2, '0')}`;
      td.classList.toggle('urgente', falta <= 5);
    });
  }

  function relogio() {
    const agora = new Date();
    $('#st-relogio').textContent = agora.toLocaleTimeString('pt-BR');
    const aberto = C.forexAberto(agora);
    $('#st-forex').textContent = aberto ? 'Forex aberto' : 'Forex fechado';
    $('#st-forex').className = `pilula ${aberto ? 'aberto' : 'fechado'}`;
    atualizarContagens();
  }

  // ------------------------------------------------------- configurações

  function montarConfig() {
    $('#cf-modo').value = config.modo;
    $('#cf-chave').value = config.chave;
    $('#cf-intervalo').value = config.intervalo;
    $('#cf-nota').value = config.nota;
    $('#cf-som').checked = config.som;
    $('#cf-notif').checked = config.notif;
    $('#cf-pares').innerHTML = PARES.map(
      (p) => `<label class="check"><input type="checkbox" value="${p.id}" ${config.pares.includes(p.id) ? 'checked' : ''}/> ${p.nome}</label>`,
    ).join('');
    if (config.modo === 'real' && !config.chave) $('#config').open = true;

    const mudou = (reiniciar) => () => {
      config.modo = $('#cf-modo').value;
      config.chave = $('#cf-chave').value.trim();
      config.intervalo = Math.max(60, Number($('#cf-intervalo').value) || 60);
      const notaAntiga = config.nota;
      config.nota = Math.min(100, Math.max(0, Number($('#cf-nota').value) || 0));
      config.som = $('#cf-som').checked;
      config.notif = $('#cf-notif').checked;
      config.pares = [...document.querySelectorAll('#cf-pares input:checked')].map((i) => i.value);
      salvarConfig();
      if (config.nota !== notaAntiga) for (const p of PARES) estado[p.id].hist = {}; // refaz o histórico
      if (reiniciar) iniciarTimers();
      else desenharTudo();
    };
    $('#cf-modo').addEventListener('change', mudou(true));
    $('#cf-chave').addEventListener('change', mudou(true));
    $('#cf-intervalo').addEventListener('change', mudou(true));
    $('#cf-pares').addEventListener('change', mudou(true));
    $('#cf-nota').addEventListener('change', () => {
      mudou(false)();
      ciclo({ forex: false }).then(() => {
        // recalcula o histórico do forex com as velas que já temos, sem gastar créditos
        for (const p of pares()) if (estado[p.id].m1 && p.fonte === 'forex') receber(p, estado[p.id].m1);
        desenharTudo();
      });
    });
    $('#cf-som').addEventListener('change', mudou(false));
    $('#cf-notif').addEventListener('change', async () => {
      if ($('#cf-notif').checked && 'Notification' in window && Notification.permission !== 'granted') {
        const r = await Notification.requestPermission();
        if (r !== 'granted') $('#cf-notif').checked = false;
      }
      mudou(false)();
    });
    $('#bt-atualizar').addEventListener('click', () => ciclo());
  }

  // ----------------------------------------------------------------- timers

  let tForex;
  let tRapido;
  let modoAnterior = null;
  function iniciarTimers() {
    clearInterval(tForex);
    clearInterval(tRapido);
    clearTimeout(tRetentar);
    // trocar entre real e simulado descarta as velas; outras mudanças mantêm (não gastam créditos de novo)
    if (modoAnterior !== config.modo) for (const p of PARES) estado[p.id] = { aba: estado[p.id].aba, hist: {} };
    modoAnterior = config.modo;
    ciclo();
    // forex gasta créditos: respeita o intervalo escolhido
    tForex = setInterval(() => ciclo(), Math.max(config.intervalo * 1000, ESPERA_MS));
    // BTC (Binance) e o modo simulado não gastam nada: atualizam a cada 10 s
    tRapido = setInterval(() => {
      if (config.modo === 'simulado') {
        for (const p of pares()) receber(p, simular(p));
        desenharTudo();
        verificarAlertas();
      } else ciclo({ forex: false });
    }, 10000);
  }

  window.addEventListener('resize', () => desenharTudo());
  montarConfig();
  relogio();
  setInterval(relogio, 1000);
  iniciarTimers();
})();
