// Teste de ponta a ponta da Arena com uma Deriv FALSA (nada sai para a internet).
// Uso: (cd arena && python3 -m http.server 8765 &) ; node .claude/skills/arena-deriv/scripts/e2e-deriv-simulada.cjs
// Simula REST (contas, OTP) e o WebSocket; regras de contratos vêm de regras-reais.json (copiadas da Deriv em 02/12/2026).
// Confere: Forex 15m (g=900), Sintéticos 5m (g=300) e pausa de notícia só no forex. Deve terminar com 'erros []'.
const REAL = Object.fromEntries(JSON.parse(require('fs').readFileSync(__dirname + '/regras-reais.json')).filter(x => x.contracts_for).map(x => [x.echo_req.contracts_for, x.contracts_for]));
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 1500 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const vistos = [];
  await p.route('https://api.derivws.com/**', async (r) => {
    const req = r.request(), h = req.headers();
    vistos.push(`${req.method()} ${new URL(req.url()).pathname} app=${h['deriv-app-id']} auth=${h['authorization']?.slice(0,12)}`);
    if (req.url().endsWith('/accounts')) return r.fulfill({ json: { data: [
      { account_id: 'CR123', balance: 50, currency: 'USD', group: 'x', status: 'active', account_type: 'real' },
      { account_id: 'DOT900', balance: 10000, currency: 'USD', group: 'x', status: 'active', account_type: 'demo' } ] } });
    if (req.url().includes('/otp')) return r.fulfill({ json: { data: { url: 'wss://api.derivws.com/trading/v1/options/ws/demo?otp=abc' } } });
  });
  let saldo = 10000, cid = 1000;
  await p.routeWebSocket(/derivws/, (ws) => {
    ws.onMessage((raw) => {
      const m = JSON.parse(raw), r = (o) => ws.send(JSON.stringify({ ...o, req_id: m.req_id, echo_req: m }));
      vistos.push('WS ' + Object.keys(m).filter(k => k !== 'req_id')[0] + (m.underlying_symbol ? ' ' + m.underlying_symbol + ' ' + m.contract_type + (m.multiplier ? ' x' + m.multiplier + (m.limit_order ? ' SL ' + m.limit_order.stop_loss + ' TP ' + m.limit_order.take_profit : '') : ' ' + m.duration + m.duration_unit) : '') + (m.granularity ? ' ' + m.ticks_history + ' g=' + m.granularity : ''));
      if (m.balance) return r({ msg_type: 'balance', balance: { balance: saldo, currency: 'USD', id: 'b1' }, subscription: { id: 'b1' } });
      if (m.ticks_history) { let x = 1.09; const now = Math.floor(Date.now()/60000)*60; const c = [];
        for (let i = 119; i >= 0; i--) { const o = x; x += (Math.random()-.5)*0.0008; c.push({ epoch: now - i*60, open: o, high: Math.max(o,x)+0.0002, low: Math.min(o,x)-0.0002, close: x }); }
        return r({ msg_type: 'candles', candles: c, pip_size: 5 }); }
      if (m.active_symbols) return r({ msg_type: 'active_symbols', active_symbols: [
        { underlying_symbol: 'frxEURUSD', underlying_symbol_name: 'EUR/USD', market: 'forex', submarket: 'major_pairs', exchange_is_open: 1, is_trading_suspended: 0, pip_size: 0.00001 },
        { underlying_symbol: 'frxGBPUSD', underlying_symbol_name: 'GBP/USD', market: 'forex', submarket: 'major_pairs', exchange_is_open: 1, is_trading_suspended: 0, pip_size: 0.00001 },
        { underlying_symbol: 'frxUSDNOK', underlying_symbol_name: 'USD/NOK', market: 'forex', submarket: 'minor_pairs', exchange_is_open: 0, is_trading_suspended: 0, pip_size: 0.0001 },
        { underlying_symbol: 'R_100', underlying_symbol_name: 'Volatility 100 Index', market: 'synthetic_index', submarket: 'random_index', exchange_is_open: 1, is_trading_suspended: 0, pip_size: 0.01 },
        { underlying_symbol: 'WLDAUD', underlying_symbol_name: 'AUD Basket', market: 'basket_index', exchange_is_open: 1, pip_size: 0.001 } ] });
      if (m.contracts_for && Object.keys(m).some(k => !['contracts_for','req_id','passthrough'].includes(k))) return r({ msg_type: 'contracts_for', error: { code: 'InputValidationFailed', message: 'Input validation failed: Properties not allowed: currency.' } });
      if (m.contracts_for) { const real = REAL[m.contracts_for.startsWith('frx') ? 'frxEURUSD' : 'R_100']; return r({ msg_type: 'contracts_for', contracts_for: real }); }
      if (m.contracts_for && m.contracts_for.startsWith('frx')) return r({ msg_type: 'contracts_for', contracts_for: { available: [
        { contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: '15m', max_contract_duration: '1d' },
        { contract_type: 'CALL', expiry_type: 'daily', min_contract_duration: '1d', max_contract_duration: '365d' } ] } });
      if (m.contracts_for) return r({ msg_type: 'contracts_for', contracts_for: { available: [{ contract_type: 'CALL', expiry_type: 'intraday', min_contract_duration: '1m' }, { contract_type: 'CALL', expiry_type: 'tick', min_contract_duration: '5t' }] } });
      if (m.proposal && /^MULT/.test(m.contract_type)) {
        const extra = Object.keys(m).filter(k => !['proposal','amount','basis','contract_type','currency','multiplier','underlying_symbol','limit_order','req_id'].includes(k));
        if (extra.length || m.duration) return r({ msg_type: 'proposal', error: { code: 'InputValidationFailed', message: 'Properties not allowed: ' + extra.join(',') } });
        const vp = { stake: { min: '1.00', max: '2000.00' }, stop_loss: { min: '0.30', max: String(m.amount) }, take_profit: { min: '0.10', max: '500.00' } };
        const lo = m.limit_order ? { stop_loss: { order_amount: -m.limit_order.stop_loss, value: '1.08900' }, take_profit: { order_amount: m.limit_order.take_profit, value: '1.09500' } } : {};
        return r({ msg_type: 'proposal', proposal: { id: 'prop' + (++cid), ask_price: m.amount, payout: 0, spot: 1.09123, spot_time: 1, date_start: 1, longcode: 'x', multiplier: m.multiplier, validation_params: vp, limit_order: lo } });
      }
      if (m.sell) return r({ msg_type: 'sell', sell: { contract_id: m.sell, sold_for: 9.5 } });
      if (m.proposal) return r({ msg_type: 'proposal', proposal: { id: 'prop' + (++cid), ask_price: m.amount, payout: +(m.amount*1.87).toFixed(2), spot: 1.09123, spot_time: 1, date_start: 1, longcode: 'x' } });
      if (m.buy) { saldo -= m.price; ws.send(JSON.stringify({ msg_type: 'balance', balance: { balance: saldo, currency: 'USD', id: 'b1' }, subscription: { id: 'b1' } }));
        return r({ msg_type: 'buy', buy: { contract_id: cid, buy_price: m.price, payout: +(m.price*1.87).toFixed(2), balance_after: saldo, longcode: 'x', purchase_time: 1, shortcode: 'x', start_time: 1, transaction_id: 1 } }); }
      if (m.proposal_open_contract) {
        r({ msg_type: 'proposal_open_contract', proposal_open_contract: { contract_id: m.contract_id, is_sold: 0, status: 'open', profit: '0', current_spot: '1.09123' }, subscription: { id: 'poc' + m.contract_id } });
        setTimeout(() => { const won = Math.random() < .5; const profit = won ? 8.7 : -10; // no multiplicador o app usa o sinal do lucro if (won) saldo += 18.7;
          ws.send(JSON.stringify({ msg_type: 'proposal_open_contract', req_id: m.req_id, proposal_open_contract: { contract_id: m.contract_id, is_sold: 1, status: won ? 'won':'lost', profit: String(profit), entry_spot: '1.09123', exit_spot: won ? '1.09150' : '1.09100' }, subscription: { id: 'poc' + m.contract_id } }));
          ws.send(JSON.stringify({ msg_type: 'balance', balance: { balance: saldo, currency: 'USD', id: 'b1' }, subscription: { id: 'b1' } })); }, 2500);
        return; }
      if (m.forget || m.ping) return r({ msg_type: m.ping ? 'ping' : 'forget', [m.ping?'ping':'forget']: m.ping ? 'pong' : 1 });
    });
  });
  await p.goto('http://localhost:8765/');
  await p.selectOption('#modo', 'deriv');
  await p.fill('#appId', '12345'); await p.fill('#token', 'pat_teste_123');
  await p.click('#conectar'); await p.waitForTimeout(1500);
  console.log('status:', await p.textContent('#statusDeriv'), '| saldo:', await p.textContent('#saldo'), '|', await p.textContent('#rotuloSaldo'));
  await p.waitForTimeout(3000);
  console.log('tabela:\n' + (await p.locator('#tabelaTempos tr').allTextContents()).join('\n'));
  await p.selectOption('#tempoForex', '15'); await p.selectOption('#tempoSint', '5'); await p.waitForTimeout(300);
  console.log('lista:', (await p.locator('.ativo').allTextContents()).join(' | '));
  await p.check('.ativo input[value="R_100"]'); await p.fill('#nota', '10'); vistos.length = 0;
  await p.click('#botao'); await p.waitForTimeout(9000); await p.click('#botao'); await p.waitForTimeout(3000);
  console.log('SEM NOTICIA:\n' + [...new Set(vistos.filter(v => /proposal |ticks_history/.test(v)))].join('\n'));
  console.log('grafico:', await p.textContent('#ativoNome'));
  const agora = await p.evaluate(() => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date()));
  if (!(await p.isChecked('#usarNoticias'))) await p.check('#usarNoticias');
  await p.fill('#noticias', agora + ' Payroll'); vistos.length = 0;
  await p.click('#botao'); await p.waitForTimeout(9000);
  console.log('COM NOTICIA ' + agora + ':\n' + [...new Set(vistos.filter(v => /proposal |ticks_history/.test(v)))].join('\n'));
  console.log('fala:', await p.textContent('#fala'));
  // MULTIPLICADOR: Forex em 5m (sem a trava de 15m), stop e alvo em dinheiro
  await p.fill('#noticias', ''); await p.click('#botao'); await p.waitForTimeout(2500);
  await p.selectOption('#contrato', 'mult'); await p.selectOption('#tempoForex', '5'); await p.waitForTimeout(300);
  console.log('lista mult:', (await p.locator('.ativo').allTextContents()).join(' | '));
  vistos.length = 0; await p.click('#botao'); await p.waitForTimeout(9000); await p.click('#botao'); await p.waitForTimeout(3000);
  console.log('MULT:\n' + [...new Set(vistos.filter(v => /proposal |ticks_history|sell/.test(v)))].join('\n'));
  console.log('diario:', (await p.locator('#diario tr').allTextContents()).slice(0, 3).join(' | '));
  await p.locator('.controles').screenshot({ path: require('path').join(require('os').tmpdir(), 'grupos.png') });
  console.log('erros', errs); await b.close();
})();