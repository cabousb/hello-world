// Consulta o WebSocket PÚBLICO da Deriv (sem login) pelo Chromium do Playwright: funciona neste sandbox.
// Uso: node deriv-publica.cjs '[{"contracts_for":"frxEURUSD"},{"proposal":1,"amount":10,"basis":"stake","contract_type":"CALL","currency":"USD","duration":15,"duration_unit":"m","underlying_symbol":"frxEURUSD"}]'
// Use para conferir o formato REAL das respostas antes de mexer no código (o mock aceita qualquer coisa; a Deriv não).
const { chromium } = require('playwright');
const pedidos = JSON.parse(process.argv[2]);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const r = await p.evaluate((pedidos) => new Promise((ok) => {
    const ws = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public'); const out = [];
    setTimeout(() => ok(out), 15000);
    ws.onopen = () => pedidos.forEach((m, i) => ws.send(JSON.stringify({ ...m, req_id: i + 1 })));
    ws.onmessage = (e) => { out.push(JSON.parse(e.data)); if (out.length === pedidos.length) ok(out); };
  }), pedidos);
  console.log(JSON.stringify(r)); await b.close();
})();
