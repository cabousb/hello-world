# 📡 Radar de Confluências (M1 e M5)

App de navegador que monitora o mercado aberto e mostra as **melhores taxas** (preços de entrada) para
expiração de **1 minuto** (velas M1) e **5 minutos** (velas M5), quando várias confluências batem no mesmo preço:

| Confluência | Como é calculada | Peso |
|---|---|---|
| **Suporte/Resistência** | topos e fundos (fractais de 3 velas) nas últimas 150 velas; só conta se o nível foi tocado **2 ou mais vezes** | 25 (+5 se 3+ toques) |
| **Fibonacci** | retrações 23,6 / 38,2 / 50 / 61,8 / 78,6% da última pernada (100 velas) | 20 (+5 em 50% e 61,8%) |
| **Preço cheio** | "00" e "50": EUR/USD 1.08500, 1.08550…; JPY 150.100, 150.150…; BTC a cada US$ 500 | 15 (+5 no "00") |
| **Média 20** | SMA 20 dos fechamentos | 15 |
| **Média 100** | SMA 100 dos fechamentos | 15 |
| **Tendência** | MA20 acima da MA100 = alta, abaixo = baixa | +10 a favor / −10 contra |

Níveis que ficam a menos de ~0,35 ATR um do outro viram uma **zona**. A nota vai de 0 a 100.
Zona **abaixo** do preço = suporte → **CALL**. Zona **acima** = resistência → **PUT**.

**Situação** no ranking:
- *aguardando o preço*: a zona está perto, mas o preço ainda não chegou;
- *NA ZONA · aguarde rejeição*: o preço está dentro da zona;
- *ENTRAR ✔ rejeição*: está na zona **e** a vela mostra pavio de rejeição na direção do sinal.

A coluna *Próxima vela* é a contagem para a abertura da próxima vela, que é o momento de entrar.

## Pares

USD/JPY, EUR/USD, GBP/USD, AUD/USD, EUR/JPY, AUD/CAD, AUD/CHF, CAD/JPY (forex) e BTC/USD.
Só mercado aberto: o forex fica parado do fim da tarde de sexta (22h UTC) até domingo às 22h UTC (19h de Brasília). Não há pares OTC.

## Como usar

1. Abra **https://cabousb.github.io/hello-world/sinais/** (depois que esta branch entrar na `master`)
   ou dê dois cliques em `sinais/index.html` no computador.
2. Crie uma conta grátis em **twelvedata.com**, copie a *API key* e cole em **⚙️ Configurações**.
   - O plano grátis dá **8 créditos por minuto** e **800 por dia**. Cada atualização gasta 1 crédito por par de forex.
     Com os 8 pares a cada 60 s, dá umas 1h40 por dia. Para render mais, monitore menos pares ou aumente o intervalo.
   - O **BTC/USD** vem da Binance (BTCUSDT) e não precisa de chave.
   - O radar nunca consulta a Twelve Data duas vezes no mesmo minuto, nem se você recarregar a página ou clicar em
     *Atualizar agora*: ele mantém as últimas velas e mostra a hora em que vai atualizar. Se o limite estourar mesmo
     assim (por exemplo, com o radar aberto em duas abas), ele espera 1 minuto e tenta de novo sozinho.
3. Sem chave, escolha **Simulado** para estudar a tela com velas inventadas.
4. Ligue som e/ou notificação para ser avisado quando o preço entrar numa zona com a nota mínima escolhida.

A chave fica salva só no seu navegador (localStorage) e só é enviada para a Twelve Data.

## Histórico (leia antes de operar)

Cada cartão mostra **"Histórico M1/M5"**: a mesma estratégia refeita vela a vela nas velas carregadas, sem olhar o futuro
(na vela *i* usa só as velas até *i*; entra na abertura da vela seguinte e confere o fechamento dela).

Para empatar com um payout de 85% você precisa acertar mais de **54%** (1 ÷ 1,85). Se o histórico não passa disso
com folga e com muitas operações, a estratégia **perde dinheiro**. No modo simulado (preço aleatório) o acerto fica
perto de 50%, como deveria: é um bom lembrete de que confluência sozinha não garante nada.

> Ferramenta de estudo, não é recomendação de investimento. Opções binárias não são autorizadas pela CVM no Brasil.

## Código

| Arquivo | O que faz |
|---|---|
| `js/indicadores.js` | motor: SMA, ATR, Fibonacci, suportes/resistências, preço cheio, zonas, nota, teste no histórico |
| `js/dados.js` | pares, Twelve Data, Binance e modo simulado |
| `js/grafico.js` | gráfico de velas no `<canvas>` |
| `js/app.js` | tela, ranking, alertas e configurações |
| `teste.mjs` | testes: `node --test sinais/teste.mjs` |

Sem dependências nem build: HTML, CSS e JavaScript puros.
