# Arena de Estratégias

Simulador de estudo no estilo "12 robôs disputam cada operação".
Dinheiro de mentira, nenhuma corretora conectada.

- `js/estrategias.js`: os 12 robôs. Cada um é uma regra de análise técnica: médias, MACD, RSI,
  estocástico, Bollinger, suporte/resistência, rompimento, padrões de vela e um voto de consenso.
- `js/app.js`: a tela e o motor. Ele escolhe o robô de maior nota, abre a operação, espera o vencimento e liquida.
  Também cuida da meta, do limite de perda, da pausa após perdas seguidas e do diário salvo no navegador.
- Dados: modo **Treino** (velas aleatórias, 6 s por operação) ou **Mercado real**
  (cotações públicas da Binance, sem chave, 1 min por operação).

Rodar localmente: `cd arena && python3 -m http.server 8000` e abrir http://localhost:8000.
Testes: `node --test arena/teste.mjs`.

O painel mostra a taxa de acerto real ao lado da taxa necessária para empatar.
Com retorno de 85%, é preciso acertar 54,1%. Em dados aleatórios, nenhuma regra passa disso a longo prazo.
