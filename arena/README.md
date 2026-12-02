# Arena de Estratégias

Simulador de estudo no estilo "12 robôs disputam cada operação".
Dinheiro virtual: simulado aqui ou na conta demo da Deriv. Nenhuma conta real é usada.

- `js/estrategias.js`: os 12 robôs. Cada um é uma regra de análise técnica: médias, MACD, RSI,
  estocástico, Bollinger, suporte/resistência, rompimento, padrões de vela e um voto de consenso.
- `js/app.js`: a tela e o motor. Ele escolhe o robô de maior nota, abre a operação, espera o vencimento e liquida.
  Também cuida da meta, do limite de perda, da pausa após perdas seguidas e do diário salvo no navegador.
- `js/deriv.js`: conexão com a **conta demo da Deriv** (API nova de developers.deriv.com).
- Modos:
  - **Treino**: velas aleatórias, 6 s por operação, tudo simulado aqui.
  - **Mercado real simulado**: cotações públicas da Binance, 1 min, resultado calculado aqui.
  - **Deriv · conta demo**: os robôs abrem contratos de verdade na conta demo da Deriv
    (dinheiro virtual). A Deriv calcula o resultado e o saldo. O app recusa qualquer conta que não seja demo.

## Como conectar a conta demo da Deriv

1. Crie uma conta em deriv.com. Toda conta já vem com uma conta demo de US$ 10.000 virtuais.
2. Entre em https://developers.deriv.com com a mesma conta e abra o **Dashboard**.
3. Registre um aplicativo do tipo **PAT**. Ele gera um **App ID** (os App IDs antigos não servem na API nova).
4. No Dashboard, em **API tokens**, crie um token pessoal (PAT) com os escopos **trade** e **account_manage**. Copie na hora: ele não aparece de novo.
   (O account_manage serve para contas antigas: se a sua ainda não tiver conta demo no sistema novo, o app cria uma.)
5. Na Arena, escolha o modo **Deriv · conta demo**, cole o App ID e o token e clique em **Conectar conta demo**.
6. Escolha o tempo gráfico do Forex (a Deriv só aceita a partir de 15m) e o dos Sintéticos (ex.: 5m), marque os ativos e ligue os robôs.

## Os robôs

| Robô | O que faz |
|---|---|
| SURFISTA | Segue a tendência (médias de 9 e 21) |
| SNIPER | Espera o recuo dentro da tendência |
| MURALHA | Suporte e resistência |
| ROMPEDOR | Caça rompimentos |
| MAESTRO | Cruzamento do MACD |
| TERMÔMETRO | Lê o RSI (sobrecompra e sobrevenda) |
| PÊNDULO | Estocástico |
| ELÁSTICO | Bandas de Bollinger |
| ÍMÃ | Volta à média |
| FOGUETE | Pega o impulso |
| DETETIVE | Padrões de vela |
| CONSELHO | Vota em consenso |

## Como sai a entrada

Cada robô vota COMPRA, VENDA (com nota de 0 a 100) ou "—". Entra o robô de maior nota que passar da nota mínima.
Duas opções em "Consenso dos robôs" deixam isso mais conservador:

- **Concordância mínima**: só entra se pelo menos X dos 11 robôs votarem na mesma direção (contando o que entra).
- **Veto**: não entra se Y ou mais robôs votarem na direção contrária.

Quando uma regra barra a entrada, a Arena diz qual robô queria entrar e por quê.

O token fica só no seu navegador (na aba, ou no aparelho se marcar "Lembrar"). Ele dá acesso de
operação à sua conta Deriv inteira, então não compartilhe e apague o token no Dashboard quando não usar mais.

Forex (frxEURUSD etc.) é o mercado real e fecha no fim de semana. Os índices "Volatility" são
sintéticos: a própria Deriv gera os preços, abertos 24 h.

Rodar localmente: `cd arena && python3 -m http.server 8000` e abrir http://localhost:8000.
Testes: `node --test arena/teste.mjs`.

O painel mostra a taxa de acerto real ao lado da taxa necessária para empatar.
Com retorno de 85%, é preciso acertar 54,1%. Em dados aleatórios, nenhuma regra passa disso a longo prazo.
