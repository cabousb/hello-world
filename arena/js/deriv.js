import { regrasSobeDesce } from './duracoes.js?v=26076b14';

// Conexão com a Deriv (API nova, developers.deriv.com), SÓ na conta demo.
// Fluxo: token pessoal (PAT) + App ID → lista as contas (REST) → pega a conta demo
// → pede uma senha de uso único (OTP) → abre o WebSocket da conta demo.
const REST = 'https://api.derivws.com/trading/v1/options';

export class Deriv {
  constructor({ token, appId, aoSaldo = () => {}, aoStatus = () => {} }) {
    this.token = token.trim();
    this.appId = String(appId).trim();
    this.aoSaldo = aoSaldo;
    this.aoStatus = aoStatus;
    this.ws = null;
    this.n = 0;
    this.pendentes = new Map(); // req_id → { ok, erro }
    this.ouvintes = new Map(); // id da assinatura → função
    this.conta = null;
    this.fechadoDePropósito = false;
  }

  async rest(metodo, caminho, corpoJson) {
    const r = await fetch(REST + caminho, {
      method: metodo,
      headers: { Authorization: `Bearer ${this.token}`, 'Deriv-App-ID': this.appId, 'Content-Type': 'application/json' },
      body: corpoJson ? JSON.stringify(corpoJson) : undefined,
    });
    const corpo = await r.text();
    let json = {};
    try { json = JSON.parse(corpo); } catch { /* a API às vezes responde texto puro */ }
    if (!r.ok) throw new Error(json.errors?.[0]?.message || corpo || `Deriv respondeu ${r.status}`);
    return json;
  }

  async conectar() {
    this.fechadoDePropósito = false;
    this.aoStatus('Buscando as suas contas na Deriv…');
    const { data: contas = [] } = await this.rest('GET', '/accounts');
    let demo = contas.find((c) => c.account_type === 'demo' && c.status === 'active') || contas.find((c) => c.account_type === 'demo');
    if (!demo) {
      // Contas antigas da Deriv podem ainda não ter a conta demo no sistema novo: cria uma.
      this.aoStatus('Sua conta ainda não tem conta demo no sistema novo. Criando uma…');
      try {
        const { data } = await this.rest('POST', '/accounts', { currency: 'USD', group: 'row', account_type: 'demo' });
        demo = Array.isArray(data) ? data[0] : data;
      } catch (e) {
        throw new Error(`Sua conta Deriv ainda não tem conta demo no sistema novo e não consegui criar uma (${e.message}). Crie um token com os escopos "trade" e "account_manage" e tente de novo.`);
      }
      if (demo?.account_type !== 'demo') throw new Error('A Deriv não devolveu uma conta demo. Parei por segurança.');
    }
    this.conta = demo;
    await this.abrirSocket();
    return demo;
  }

  async abrirSocket() {
    this.aoStatus('Pedindo a senha de uso único (OTP)…');
    const { data } = await this.rest('POST', `/accounts/${encodeURIComponent(this.conta.account_id)}/otp`);
    // trava de segurança: este app só opera em conta demo
    if (!/\/ws\/demo\?/.test(data.url)) throw new Error('A Deriv devolveu um endereço que não é de conta demo. Parei por segurança.');
    await new Promise((ok, erro) => {
      const ws = new WebSocket(data.url);
      ws.onopen = () => { this.ws = ws; ok(); };
      ws.onerror = () => erro(new Error('Não consegui abrir o WebSocket da Deriv.'));
      ws.onmessage = (e) => this.receber(JSON.parse(e.data));
      ws.onclose = () => {
        this.ws = null;
        clearInterval(this.pinger);
        for (const p of this.pendentes.values()) p.erro(new Error('A conexão com a Deriv caiu.'));
        this.pendentes.clear();
        if (!this.fechadoDePropósito) this.reconectar();
      };
    });
    this.pinger = setInterval(() => this.ws?.send(JSON.stringify({ ping: 1 })), 30_000);
    this.aoStatus('Conectado à conta demo.');
    // saldo ao vivo
    const b = await this.pedir({ balance: 1, subscribe: 1 }, (m) => m.balance && this.aoSaldo(m.balance));
    this.aoSaldo(b.balance);
  }

  async reconectar(tentativa = 0) {
    const espera = Math.min(30_000, 1000 * 2 ** tentativa) + Math.random() * 500;
    this.aoStatus(`Conexão caiu. Reconectando em ${Math.round(espera / 1000)}s…`);
    await new Promise((r) => setTimeout(r, espera));
    if (this.fechadoDePropósito) return;
    try { await this.abrirSocket(); } catch { this.reconectar(tentativa + 1); }
  }

  desconectar() {
    this.fechadoDePropósito = true;
    clearInterval(this.pinger);
    this.ws?.close();
  }

  receber(m) {
    const id = m.subscription?.id;
    if (id && this.ouvintes.has(id)) this.ouvintes.get(id)(m);
    const p = this.pendentes.get(m.req_id);
    if (!p) return;
    this.pendentes.delete(m.req_id);
    if (m.error) p.erro(new Error(m.error.message || m.error.code));
    else {
      if (id && p.ouvinte) this.ouvintes.set(id, p.ouvinte);
      p.ok(m);
    }
  }

  // Envia um pedido e espera a primeira resposta. Se for assinatura, `ouvinte` recebe as próximas.
  pedir(msg, ouvinte) {
    if (!this.ws) return Promise.reject(new Error('Sem conexão com a Deriv.'));
    const req_id = ++this.n;
    return new Promise((ok, erro) => {
      this.pendentes.set(req_id, { ok, erro, ouvinte });
      this.ws.send(JSON.stringify({ ...msg, req_id }));
      setTimeout(() => {
        if (this.pendentes.has(req_id)) { this.pendentes.delete(req_id); erro(new Error('A Deriv não respondeu a tempo.')); }
      }, 20_000);
    });
  }

  esquecer(id) {
    this.ouvintes.delete(id);
    this.ws?.send(JSON.stringify({ forget: id }));
  }

  // `minutos`: tempo gráfico da vela (1, 2, 3, 5, 10, 15, 30 ou 60).
  async velas(simbolo, quantas = 120, minutos = 1) {
    const r = await this.pedir({ ticks_history: simbolo, style: 'candles', granularity: minutos * 60, count: quantas, end: 'latest', adjust_start_time: 1 });
    return (r.candles || []).map((c) => ({ t: c.epoch * 1000, open: +c.open, high: +c.high, low: +c.low, close: +c.close }));
  }

  // Ativos que oferecem "sobe ou desce", com mercado aberto ou fechado.
  async ativos() {
    const r = await this.pedir({ active_symbols: 'brief', contract_type: ['CALL', 'PUT'] });
    return (r.active_symbols || []).map((a) => ({
      symbol: a.underlying_symbol,
      nome: a.underlying_symbol_name || a.underlying_symbol,
      mercado: a.market,
      sub: a.submarket,
      aberto: a.exchange_is_open === 1 && !a.is_trading_suspended,
      dec: Math.max(0, Math.round(-Math.log10(a.pip_size || 0.01))),
    }));
  }

  // Regras de duração de "sobe ou desce" do ativo: [{ tipo, min, max }] em segundos.
  async regras(simbolo) {
    const r = await this.pedir({ contracts_for: simbolo }); // a API nova só aceita o símbolo aqui
    return regrasSobeDesce(r.contracts_for?.available);
  }

  // Abre uma operação "sobe (CALL) ou desce (PUT)" e espera o resultado.
  async operar({ simbolo, direcao, valor, duracao, unidade }, aoAbrir = () => {}) {
    const moeda = this.conta.currency;
    const { proposal } = await this.pedir({
      proposal: 1, amount: valor, basis: 'stake', contract_type: direcao, currency: moeda,
      duration: duracao, duration_unit: unidade, underlying_symbol: simbolo,
    });
    const { buy } = await this.pedir({ buy: proposal.id, price: valor });
    aoAbrir({ contractId: buy.contract_id, preco: proposal.spot, payout: buy.payout, custo: buy.buy_price });

    return new Promise((ok, erro) => {
      let subId = null;
      const ver = (m) => {
        const c = m.proposal_open_contract;
        if (!c || !c.is_sold) return;
        if (subId) this.esquecer(subId);
        ok({
          result: c.status === 'won' ? 'ganho' : c.status === 'lost' ? 'perda' : 'empate',
          profit: +c.profit,
          openPrice: +(c.entry_spot ?? proposal.spot),
          closePrice: +(c.exit_spot ?? c.current_spot ?? proposal.spot),
          payout: +buy.payout,
          contractId: buy.contract_id,
        });
      };
      this.pedir({ proposal_open_contract: 1, contract_id: buy.contract_id, subscribe: 1 }, ver)
        .then((m) => { subId = m.subscription?.id; ver(m); })
        .catch(erro);
    });
  }
}
