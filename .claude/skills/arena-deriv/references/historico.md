# Histórico da Arena (conversa de origem, 01–02/12/2026)

Passo a passo do que foi feito, em ordem, com o motivo de cada decisão.

## 1. Pedido inicial e o que foi recusado
- Ele pediu um clone "igualzinho" do oracleskill.com (12 "IAs" que disputam operações). **Não copiei** a marca nem a integração com as corretoras afiliadas. Fiz uma Arena própria em `arena/`, com 12 robôs de análise técnica, um site estático no GitHub Pages e um aviso de que é ferramenta de estudo.
- Ele pediu para conectar nas corretoras do ORACLE (ethenax, iagontrade, oxption, zunobroker) em demo. Analisei os sites: **os preços eram inventados** e o acesso dependia da sessão do ORACLE, então recusei. Ele aceitou usar a **Deriv**, que tem API pública e conta demo.

## 2. Modos da Arena
1. **Treino:** velas aleatórias, operação de 6 s, saldo virtual de R$ 10.000.
2. **Mercado real simulado:** velas reais da Binance (data-api.binance.vision), operação de 1 min só simulada.
3. **Deriv · conta demo:** contratos de verdade na conta demo, com o resultado calculado pela própria Deriv.

## 3. Configuração da Deriv (o que ele fez, com prints)
1. Entrou em developers.deriv.com e registrou um app do tipo **PAT**, o que gerou um App ID alfanumérico.
2. Criou o token nas configurações da conta: escopos `trade` + `account_manage`, validade de até 90 dias (no formato de data americano). O nome só funcionou simples: "Arena1".
3. Na Arena: modo Deriv, colou o App ID e o token (no navegador, nunca no chat) e clicou em Conectar. Apareceu o saldo da demo.
4. Primeiro contrato aberto com sucesso. Ele já tinha conta Deriv antiga, e a demo do sistema novo foi encontrada.

## 4. Correções de publicação
- O service worker do Giro abria o Giro no lugar da Arena. Coloquei `arena/` no `navigateFallbackDenylist`. Enquanto isso, ele usou aba anônima.
- O cache misturava a página nova com o JS velho, o que dava o erro "reading 'value'". O deploy passou a versionar os arquivos (`?v=<commit>`).

## 5. Filtros (pedidos dele)
- **Horário:** a Arena opera só dentro de uma janela, no horário de Brasília.
- **Notícias:** ele digita "10:30 Payroll", uma por linha. O forex para X min antes e volta Y min depois (15/30). **Os Sintéticos seguem operando.**
- Ele perguntou sobre usar as zonas do tradertimerzone.com. Implementei e depois **ele pediu para tirar**: ficamos só com as notícias. (O Cloudflare bloqueou o site na segunda visita; não acesse mais.)
- **Robô teimoso:** se o mesmo robô perde N vezes seguidas na mesma direção (padrão 2), fica de castigo nessa direção por M minutos (padrão 15). Ele ainda pode operar na direção contrária.

## 6. Tempos gráficos e ativos
- Ele viu que a Deriv bloqueia forex em 1 minuto. Fiz o seletor de tempo gráfico, a lista completa de ativos vinda da Deriv e a tabela "Tempos liberados".
- A tabela veio toda ✗ duas vezes:
  1. Por causa do campo `currency` a mais no pedido.
  2. Porque o sobe/desce vem com barreira de exemplo; agora é reconhecido por `callput`.

  Na segunda vez consultei a Deriv pública e confirmei: **forex a partir de 15m**, Volatility a partir de 15s.
- Se a Deriv recusar por duração, a Arena marca o ativo como "recusado" e não insiste.
- A pedido dele, a lista ficou separada em **Forex · mercado real** e **Sintéticos**, mostrando só o que pode entrar. Os bloqueados ficam escondidos com o motivo, e a tabela completa ficou recolhida.
- A pedido dele, cada grupo ganhou seu tempo: **Forex 15m, Sintéticos 5m**.

## 7. Robôs
- Os nomes de bichos foram trocados por nomes que dizem a estratégia (os ids internos não mudaram, então o placar foi mantido):

  | Antes | Agora |
  |---|---|
  | carcara | SURFISTA |
  | garca | SNIPER |
  | jabuti | MURALHA |
  | onca | ROMPEDOR |
  | tucano | MAESTRO |
  | coruja | TERMÔMETRO |
  | arara | PÊNDULO |
  | lobo | ELÁSTICO |
  | boto | ÍMÃ |
  | sagui | FOGUETE |
  | camaleao | DETETIVE |
  | conselho | CONSELHO |

- Ele perguntou se entrava por maioria. Expliquei que não: entra o robô de maior nota. A pedido dele, fiz as opções **Concordância mínima** e **Veto** (PR #23).

## 8. Perguntas que ele fez e as respostas dadas
- **Acompanhar pelo celular o que roda no PC?** Hoje não: tudo roda no navegador do PC. Para isso precisa de backend.
- **Backend na nuvem, com banco de dados, junto do servidor de MU na VPS em Docker?** Dá. Ficou só planejado, esperando ele mandar o `free -h` da VPS.
- **Por que não tem forex em 5m?** É regra da Deriv: nenhum contrato com vencimento abaixo de 15m no forex. O motivo provável é risco de preço e latência.
- **A API opera forex real?** Não: é só de opções. Os multiplicadores são o mais próximo disso. Forex real fica no MT5, Deriv X ou cTrader.
- **Resultado ruim na demo:** a análise técnica simples não tem vantagem garantida. É preciso medir centenas de operações e comparar com o "precisa para empatar".

## 9. PRs desta fase (todos para `master`; ele faz o merge na interface)
| PR | Assunto |
|---|---|
| #15 | Service worker do Giro / cartões dos robôs |
| #16 | Filtros de horário, notícias, robô teimoso, tempo gráfico |
| #17 | Cache: versionamento no deploy |
| #18 | `contracts_for` sem `currency` |
| #19 | Reconhecer `callput` |
| #20 | Lista Forex x Sintéticos, com os bloqueados escondidos |
| #21 | Tempo separado: Forex 15m, Sintéticos 5m |
| #22 | Nomes novos dos robôs |
| #23 | Concordância mínima e veto |

## 10. Teste com 3 estratégias novas
Ele perguntou se dava para ter suporte e resistência, Fibonacci e padrões gráficos e pediu: "tira todos os robôs e coloca esses três". Fiz ZONAS, FIBONACCI e ARQUITETO sobre um detector de topos e fundos (`pivos`). Os clássicos ficaram guardados em `ROBOS_CLASSICOS` para voltarem fácil (PR #25).

## 11. Multiplicadores
Ele disse que opções (sobe/desce) não são o caminho. Sugeri backtest + multiplicadores; ele escolheu os multiplicadores. Fiz o tipo de contrato no modo Deriv, com stop por ATR, alvo × stop e venda depois de N velas (PR #26).
