# Como testar a Arena antes de abrir PR

1. **Testes unitários:** `node --test arena/teste.mjs`. Todos precisam passar; eram 15 em 02/12/2026. Para lógica nova (regras, filtros, durações), escreva o teste em `arena/teste.mjs`.

2. **Servidor local:** `cd arena && python3 -m http.server 8765` (em segundo plano). Pare depois com `pkill -f "http.server 8765"`.

3. **Deriv simulada:** `node .claude/skills/arena-deriv/scripts/e2e-deriv-simulada.cjs`
   - O script intercepta o REST com `page.route` e o WebSocket com `page.routeWebSocket`. Nenhum pedido sai para a Deriv.
   - O `contracts_for` responde com as regras reais (`regras-reais.json`) e recusa campos extras, como a Deriv de verdade.
   - Precisa mostrar `ticks_history frx… g=900` + `proposal frx… 15m` e `ticks_history R_100 g=300` + `proposal R_100 … 5m`. Com uma notícia no horário atual, só o R_100 opera. O resultado tem que terminar com `erros []`.
   - No fim roda o **multiplicador** com Forex em 5m: precisa mostrar `proposal frx… MULTUP x100` seguido de `… SL x TP y` (a 1ª cotação sem stop traz os limites).
   - Adapte o script (seletores e passos) quando a tela mudar.

4. **Deriv real, só leitura:** `node .claude/skills/arena-deriv/scripts/deriv-publica.cjs '[{"contracts_for":"frxEURUSD"}]'`. Use sempre que mudar algum pedido ou a leitura de alguma resposta: a Deriv simulada aceita coisas que a real recusa. Foi assim que achamos os dois bugs da tabela.

5. **Modo Treino no navegador:** abra `http://localhost:8765/`, ligue os robôs e confira a tela e o console. Tire print dos cartões ou do painel e mande para ele com `SendUserFile` quando ajudar.

6. **Depois do merge:** confira se o deploy foi para o ar.
   - `gh api "repos/cabousb/hello-world/actions/runs?per_page=2" --jq '.workflow_runs[]|{status,conclusion,head_sha:.head_sha[0:7]}'`
   - `curl -s https://cabousb.github.io/hello-world/arena/ | grep -o 'app.js?v=[a-z0-9]*'` (a versão muda a cada deploy).

## Problemas já vistos e a causa
| Sintoma que ele relatou | Causa |
|---|---|
| Abria o app Giro em vez da Arena | O service worker do Giro capturava `/arena/` (corrigido no `navigateFallbackDenylist` do `vite.config.ts`) |
| "Cannot read properties of null (reading 'value')" ao conectar | Página nova com `app.js` velho do cache. Corrigido com o `?v=<commit>` no deploy |
| Tabela toda ✗ (1º caso) | `currency` a mais no `contracts_for` |
| Tabela toda ✗ (2º caso) | Sobe/desce vem com barreira de exemplo; reconhecer por `callput` |
| "Trading is not offered for this duration" | Forex abaixo de 15m |
