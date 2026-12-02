# Arena de Estratégias

Simulador de estudo em que robôs de análise técnica disputam cada operação.
Dinheiro virtual: simulado aqui ou na conta demo da Deriv. Nenhuma conta real é usada.

- `js/estrategias.js`: os robôs. Em campo agora: ZONAS, FIBONACCI e ARQUITETO (teste com 3 estratégias).
  Os 11 clássicos e o CONSELHO continuam no arquivo (`ROBOS_CLASSICOS`) e voltam mudando a linha `TODOS`.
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
6. Escolha o **tipo de contrato**:
   - **Sobe ou desce**: vencimento fixo. O Forex só aceita a partir de 15m.
   - **Multiplicador**: sem vencimento. A operação fecha no stop loss, no take profit ou depois de X velas. Aceita qualquer tempo gráfico, inclusive Forex em 5m.
7. Escolha o tempo gráfico do Forex e o dos Sintéticos, marque os ativos e ligue os robôs.

## Multiplicador (stop e alvo)

- **Stop (× ATR)**: o stop fica a essa distância do preço de entrada, medida no tamanho médio das velas (ATR). Padrão 1,5.
- **Alvo (× o stop)**: o take profit é esse múltiplo do stop. Com 2, ganha o dobro do que arrisca.
- **Fechar sozinho depois de (velas)**: se nem o stop nem o alvo forem atingidos, a Arena vende a mercado. Padrão 8.
- A Arena usa a **menor alavancagem** do ativo (ex.: ×100 no EUR/USD, ×40 no Volatility 100) e converte a distância em dinheiro: valor × alavancagem × (distância ÷ preço). Se ficar fora dos limites da Deriv, o stop é ajustado (no máximo, o valor apostado).
- O "Precisa para empatar" passa a usar o ganho e a perda médios de verdade. Com alvo 2, fica perto de 34% (mais a comissão).

## Os robôs em campo

Os três usam um detector de topos e fundos: uma vela é topo quando a máxima dela passa as 3 velas de cada lado (fundo, o mesmo com a mínima).

| Robô | O que faz |
|---|---|
| ZONAS | Junta topos e fundos parecidos em zonas. Com 3 ou mais toques, compra quando o preço encosta no suporte e fecha acima com rejeição; vende na resistência. Nota 65 (3 toques), 75 (4), 85 (5 ou mais) |
| FIBONACCI | Mede o maior movimento das últimas 60 velas. Se o preço recuou entre 38,2% e 70% (sem passar de 78,6%) e a vela virou a favor, entra a favor da tendência. Nota maior perto de 50–61,8% |
| ARQUITETO | Padrões gráficos: ombro-cabeça-ombro (nota 78), topo/fundo duplo (72) e triângulo (65). Só entra no rompimento fresco (até 3 velas) e se o preço não correu mais de 1,5 ATR |

## Os robôs clássicos (fora de campo)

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

- **Concordância mínima**: só entra se pelo menos X dos robôs em campo votarem na mesma direção (contando o que entra).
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
