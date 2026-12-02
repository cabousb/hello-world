# Deriv: API nova (developers.deriv.com), o que já sabemos

## Conexão (feito em `arena/js/deriv.js`)
- REST: `https://api.derivws.com/trading/v1/options`, com os cabeçalhos `Authorization: Bearer <PAT>` e `Deriv-App-ID: <App ID>`. O App ID da API nova é alfanumérico.
- `GET /accounts` devolve `data[]` com `account_id`, `balance`, `currency`, `account_type` (`demo` ou `real`) e `status`.
- `POST /accounts` com `{currency:'USD', group:'row', account_type:'demo'}` cria uma conta demo se não existir (precisa do escopo `account_manage`).
- `POST /accounts/{id}/otp` devolve `data.url` = `wss://api.derivws.com/trading/v1/options/ws/demo?otp=...`. Vale por 120 s e só uma vez.
- WebSocket público, sem login: `wss://api.derivws.com/trading/v1/options/ws/public`. Atende `active_symbols`, `contracts_for`, `ticks_history` e até `proposal`.
- Token PAT: criado no painel da Deriv com os escopos `trade` + `account_manage`. A data de validade usa formato americano, com no máximo 90 dias. Só funcionou com um nome simples, sem espaço (ex.: "Arena1").

## Pedidos usados (todos os schemas têm `additionalProperties: false`: campo a mais = pedido recusado)
| Pedido | Campos |
|---|---|
| `balance` | `balance:1, subscribe:1` |
| `ticks_history` | `ticks_history, style:'candles', granularity (60…3600), count, end:'latest', adjust_start_time:1` |
| `active_symbols` | `active_symbols:'brief', contract_type:['CALL','PUT']` → `underlying_symbol`, `underlying_symbol_name`, `market` (forex / synthetic_index / basket_index…), `exchange_is_open`, `is_trading_suspended`, `pip_size` |
| `contracts_for` | **só** `contracts_for: '<símbolo>'`. Mandar `currency` fazia a Deriv recusar e a tabela ficava toda ✗ |
| `proposal` | `proposal:1, amount, basis:'stake', contract_type:'CALL'/'PUT', currency, duration, duration_unit, underlying_symbol` (não é `symbol`) |
| `proposal` (multiplicador) | `proposal:1, amount, basis:'stake', contract_type:'MULTUP'/'MULTDOWN', currency, multiplier, underlying_symbol, limit_order:{stop_loss, take_profit}` (sem duração). A resposta traz `validation_params.stop_loss/take_profit {min,max}` e `limit_order.*.value` (preço do stop/alvo). Conferido na Deriv pública em 02/12/2026 |
| `sell` | `sell: contract_id, price: 0` (a mercado). Não deu para conferir na pública (pede login antes de validar) |
| `buy` | `buy: proposal.id, price` |
| `proposal_open_contract` | `contract_id, subscribe:1` → `is_sold`, `status` (won/lost), `profit`, `entry_spot`, `exit_spot` |
| `forget`, `ping` | sem segredo |

Os limites de pedidos são por minuto: 80 para proposal, poc, buy e sell somados; 220 para o resto, incluindo `contracts_for`. Por isso a Arena consulta as regras ativo por ativo, com 300 ms entre um e outro.

## Armadilha principal: como reconhecer o "sobe ou desce"
Na API nova, o `contracts_for` manda o sobe/desce com `contract_category: 'callput'` **e** uma barreira de exemplo (`barriers: 1`, `barrier: '+0.00037'`). O "maior/menor que" vem separado, como `higherlower`. Por isso `regrasSobeDesce` filtra por `contract_category === 'callput'` e não por "não ter barreira". Sem a categoria (formato antigo), vale a regra antiga.

## Regras reais conferidas em 02/12/2026
| Ativo | Sobe/desce intraday | Observação |
|---|---|---|
| Forex (EUR/USD, USD/JPY, AUD/CAD, USD/MXN…) | 15m a 1d | Cotação de 5m: "Trading is not offered for this duration." Nenhum contrato com vencimento abaixo de 15m no forex |
| R_100, 1HZ100V (Volatility) | 15s a 1d | Todos os tempos da Arena valem |

Categorias que existem no EUR/USD: `callput`, `callputequal` (15m), `higherlower`, `touchnotouch`, `endsinout` e `staysinout` (todas a partir de 1d) e `multiplier` (sem vencimento): `multiplier_range` [100, 200, 300, 500, 800] no EUR/USD e [40, 100, 200, 300, 400] no R_100. Stop loss mínimo ~US$ 0,30 (EUR/USD ×100) e máximo = valor apostado; comissão ~US$ 0,29 por US$ 10. Multiplicador existe em 14 pares de forex, sintéticos, commodities e cripto.

## Outros cuidados
- A WebSocket autenticada não passa pelo proxy deste sandbox. A pública passa, se aberta pelo Chromium do Playwright (`scripts/deriv-publica.cjs`).
- Se a Deriv recusar uma ordem "por duração", a Arena marca `ativo:tempo` como recusado na sessão e não insiste.
- A Arena guarda no `localStorage`: `arena.deriv.appId`, o token (só com "Lembrar"), `arena.tempoForex`, `arena.tempoSint`, `arena.filtros`, `arena.ativos.<modo>` e `arena` (saldo de treino, diário e placar).
