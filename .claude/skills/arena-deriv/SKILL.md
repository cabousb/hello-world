---
name: arena-deriv
description: "Use quando o Alessandro falar da Arena de Estratégias, dos robôs de trading (SURFISTA, SNIPER, MURALHA… CONSELHO), da Deriv (conta demo, token PAT, App ID, sobe ou desce, multiplicadores), de tempos gráficos, Forex x Sintéticos/Volatility, filtro de notícias, robô teimoso/castigo, concordância mínima e veto, taxa de acerto, ou da pasta arena/ do repositório cabousb/hello-world."
---

# Arena de Estratégias + Deriv demo (Alessandro)

Responda sempre em **português do Brasil**, curto e sem jargão. Se a resposta sair em inglês, ele pede "traduz". Ele é estudante de programação, lê pelo celular e manda prints. Prefere que **eu faça** a parte técnica: código, testes, commit, push e PR. Quando ele precisar agir (merge, Deriv, navegador), dê passos numerados dizendo onde clicar.

## Links
- Arena no ar: https://cabousb.github.io/hello-world/arena/ (GitHub Pages, deploy automático ao mergear em `master`)
- Código: pasta `arena/` do repositório cabousb/hello-world (o mesmo repo tem o app Giro e o `sinais/`)
- Documentação da Deriv (API nova): https://developers.deriv.com

## Mapa da skill
| Arquivo | Quando ler |
|---|---|
| `references/historico.md` | Para entender o que já foi feito, a ordem e o motivo de cada decisão (passo a passo da conversa de origem) |
| `references/deriv-api.md` | Antes de mexer em `arena/js/deriv.js` ou em regras de contrato: formato real da API nova, armadilhas já encontradas |
| `references/verificacao.md` | Antes de abrir PR: como testar (unitário, Deriv simulada, Deriv pública) |
| `scripts/e2e-deriv-simulada.cjs` | Teste de ponta a ponta com Deriv falsa + regras reais (`regras-reais.json`) |
| `scripts/deriv-publica.cjs` | Consulta o WebSocket público da Deriv daqui do sandbox, para ver respostas reais |

## Arquivos da Arena
| Arquivo | O que tem |
|---|---|
| `arena/js/estrategias.js` | Indicadores; `pivos` (topos e fundos) e `zonas`; em campo `TODOS` = `ROBOS` (ZONAS, FIBONACCI, ARQUITETO); guardados `ROBOS_CLASSICOS` (11) + `CONSELHO`; `disputa(velas, { robos })` (maior nota acima da mínima, com castigo, concordância e veto); `barrarPorConsenso`; `liquidar`; velas de treino |
| `arena/js/deriv.js` | Classe `Deriv`: REST (contas, OTP) + WebSocket; `velas`, `ativos`, `regras`, `operar`. **Trava: só conta demo** |
| `arena/js/multiplicador.js` | `regrasMult` (alavancagens do `contracts_for`), `limitesMult` (stop/alvo em dinheiro a partir da distância em ATR, dentro do `validation_params`), `empateReal` |
| `arena/js/duracoes.js` | `TEMPOS`, `regrasSobeDesce` (reconhece `contract_category: 'callput'`), `liberado`, `menorLiberado`, `duracaoContrato` |
| `arena/js/filtros.js` | Horário de Brasília, janela de operação, notícias (pausam só o forex), castigo do robô teimoso |
| `arena/js/app.js` | Tela e motor: modos Treino / Mercado real simulado (Binance) / Deriv demo; tempo do Forex e dos Sintéticos; lista de ativos agrupada com bloqueados escondidos; tabela de tempos; diário |
| `arena/index.html`, `arena/style.css` | Painel (tema escuro) |
| `arena/teste.mjs` | Testes (`node --test arena/teste.mjs`, 14 passando; os robôs novos são testados em gráficos montados à mão com `caminho()`) |
| `arena/README.md` | Modos, passo a passo da Deriv, tabela dos robôs, regra de entrada |
| `.github/workflows/deploy.yml` | Roda os testes, copia `arena/` para o site e versiona os arquivos (`?v=<commit>`) contra cache velho |

## Como a Arena decide (explicar assim para ele)
1. Cada robô vota COMPRA ▲ / VENDA ▼ com nota 0–100, ou "—".
2. (Só quando os clássicos estão em campo) o CONSELHO vota com a maioria dos 11; a nota dele cresce com a unanimidade ("—" não conta).
3. Entra o robô de **maior nota** acima da nota mínima. Sem consenso ligado, um robô muito confiante pode passar por cima da maioria.
4. Opções: **Concordância mínima** (X robôs na mesma direção, contando o vencedor) e **Veto** (Y ou mais contra). Se o primeiro é barrado, tenta o próximo; se ninguém passa, a Arena explica quem queria entrar e por quê.
5. Com vários ativos, entra só o melhor voto entre todos. Uma operação por vez. Robô de castigo não vence naquela direção.

## Estado atual (02/12/2026)
- Deriv: Forex em **15m** (mínimo da Deriv para sobe/desce em forex; 5m é recusado), Sintéticos em **5m** (aceitam a partir de 15s). Cada grupo tem seu seletor.
- Notícias pausam só o Forex; os Sintéticos seguem.
- **Multiplicador (PR #26):** no modo Deriv há "Tipo de contrato": Sobe ou desce ou Multiplicador. O multiplicador usa a menor alavancagem do ativo, stop = X × ATR (padrão 1,5), alvo = Y × stop (padrão 2) e vende a mercado depois de N velas (padrão 8). Sem trava de duração: Forex em 5m funciona. Ele achou que opções binárias "não são o caminho" e escolheu este.
- **Teste com 3 robôs (pedido dele):** em campo só ZONAS (suporte/resistência com 3+ toques), FIBONACCI (recuo de 38,2–70% sem passar de 78,6%, vela virada) e ARQUITETO (OCO 78, topo/fundo duplo 72, triângulo 65, só no rompimento fresco). Os 11 clássicos e o CONSELHO saíram da disputa, mas o código ficou: para voltar, mude `TODOS` em `estrategias.js`. Consenso agora vai de 1 a 3 (padrão 2). Placar antigo fica guardado no navegador pelos ids antigos.
- Tudo até o PR **#23** (concordância e veto) já foi mergeado. Esta skill veio no PR seguinte. Para ver PRs abertos: `gh api "repos/cabousb/hello-world/pulls?state=open" --jq '.[]|{number,title}'`.
- Resultados na demo foram ruins: os robôs são regras simples de análise técnica, sem garantia. Precisam acertar mais que o "Precisa para empatar" (~52–54% com payout de 87–92%). Nos Sintéticos o preço é aleatório por construção. Recomende sempre medir na demo antes de qualquer conclusão e nunca prometer lucro.

## Ideias que ele pode pedir depois
- Backtest (rodar os robôs em meses de velas antigas) para saber se alguma estratégia tem chance antes da demo. Forex real mesmo é no MT5/Deriv X/cTrader, fora desta API (ele tem o robô Fimathe no MT5).
- Relatório de acerto por robô, ativo e horário.
- Backend próprio (Docker na VPS onde ele roda o servidor de MU) para rodar 24 h e acompanhar pelo celular: só planejado, nada feito.

## Regras que valem sempre
- **Só conta demo.** A Arena recusa conta real (`/ws/demo?` na URL do OTP). Não remova essa trava.
- **Nunca** peça para ele colar token, senha ou PAT no chat. O token fica só no navegador dele. App ID em print não tem problema.
- Não integre corretoras que inventam preço (os sites ligados ao oracleskill.com usavam preço falso) nem copie marca de terceiros.
- Git: trabalhe na branch que a sessão indicar, abra PR para `master` via `gh api repos/cabousb/hello-world/pulls` e **ele faz o merge** na interface do GitHub (merge pela API foi negado). Depois do merge, o deploy leva ~2 min.
- Antes de abrir PR: `node --test arena/teste.mjs` e o teste da Deriv simulada (ver `references/verificacao.md`). Para qualquer mudança no formato de pedido ou resposta da Deriv, confira primeiro com `scripts/deriv-publica.cjs`.
