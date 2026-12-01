// Motor de análise do Radar de Confluências.
// Funções puras: recebem velas e devolvem números. Nada aqui busca dados nem
// mexe na tela, por isso dá para testar no Node (ver ../teste.mjs).
//
// Uma vela é { t, o, h, l, c }: t = início da vela em milissegundos (UTC),
// o = abertura, h = máxima, l = mínima, c = fechamento.
'use strict';

(function () {
  // ---------------------------------------------------------------- básicos

  /** Média móvel simples. Devolve um array do mesmo tamanho, com null onde ainda não há dados. */
  function sma(valores, periodo) {
    const saida = new Array(valores.length).fill(null);
    let soma = 0;
    for (let i = 0; i < valores.length; i++) {
      soma += valores[i];
      if (i >= periodo) soma -= valores[i - periodo];
      if (i >= periodo - 1) saida[i] = soma / periodo;
    }
    return saida;
  }

  /** ATR simples (média do true range) das últimas `periodo` velas. Mede o "tamanho normal" de uma vela. */
  function atr(velas, periodo = 14) {
    if (velas.length < 2) return velas.length ? velas[0].h - velas[0].l : 0;
    const inicio = Math.max(1, velas.length - periodo);
    let soma = 0;
    let n = 0;
    for (let i = inicio; i < velas.length; i++) {
      const v = velas[i];
      const fechAnterior = velas[i - 1].c;
      soma += Math.max(v.h - v.l, Math.abs(v.h - fechAnterior), Math.abs(v.l - fechAnterior));
      n++;
    }
    return soma / n;
  }

  /** Junta velas de 1 minuto em velas de `minutos` minutos, alinhadas no relógio (ex.: 10:00, 10:05...). */
  function agrupar(velas, minutos) {
    const ms = minutos * 60000;
    const saida = [];
    let atual = null;
    for (const v of velas) {
      const bloco = Math.floor(v.t / ms) * ms;
      if (!atual || atual.t !== bloco) {
        atual = { t: bloco, o: v.o, h: v.h, l: v.l, c: v.c };
        saida.push(atual);
      } else {
        atual.h = Math.max(atual.h, v.h);
        atual.l = Math.min(atual.l, v.l);
        atual.c = v.c;
      }
    }
    return saida;
  }

  // -------------------------------------------------------------- Fibonacci

  const RAZOES_FIB = [0.236, 0.382, 0.5, 0.618, 0.786];

  /**
   * Retrações de Fibonacci do último movimento (pernada) dentro de `janela` velas.
   * Se o topo veio depois do fundo, a pernada é de alta e as retrações ficam abaixo do topo;
   * se o fundo veio depois, a pernada é de baixa e as retrações ficam acima do fundo.
   */
  function fibonacci(velas, janela = 100) {
    const ini = Math.max(0, velas.length - janela);
    let iTopo = ini;
    let iFundo = ini;
    for (let i = ini; i < velas.length; i++) {
      if (velas[i].h > velas[iTopo].h) iTopo = i;
      if (velas[i].l < velas[iFundo].l) iFundo = i;
    }
    const topo = velas[iTopo].h;
    const fundo = velas[iFundo].l;
    const amplitude = topo - fundo;
    const alta = iTopo > iFundo;
    const niveis = RAZOES_FIB.map((r) => ({
      razao: r,
      preco: alta ? topo - amplitude * r : fundo + amplitude * r,
    }));
    return { topo, fundo, alta, niveis };
  }

  // ------------------------------------------------- suporte e resistência

  /**
   * Suportes e resistências a partir de pivôs (fractais): uma máxima maior que as
   * `lado` velas de cada lado é topo; uma mínima menor que as vizinhas é fundo.
   * Pivôs próximos (dentro de `tolerancia`) viram um só nível, e cada pivô conta como um toque.
   */
  function suportesResistencias(velas, { janela = 150, lado = 3, tolerancia } = {}) {
    const ini = Math.max(lado, velas.length - janela);
    const fim = velas.length - lado; // o pivô precisa de `lado` velas fechadas depois dele
    const pivos = [];
    for (let i = ini; i < fim; i++) {
      let topo = true;
      let fundo = true;
      for (let k = 1; k <= lado; k++) {
        if (velas[i].h <= velas[i - k].h || velas[i].h < velas[i + k].h) topo = false;
        if (velas[i].l >= velas[i - k].l || velas[i].l > velas[i + k].l) fundo = false;
      }
      if (topo) pivos.push({ preco: velas[i].h, i });
      if (fundo) pivos.push({ preco: velas[i].l, i });
    }
    const tol = tolerancia ?? atr(velas) * 0.5;
    pivos.sort((a, b) => a.preco - b.preco);
    const niveis = [];
    for (const p of pivos) {
      const ultimo = niveis[niveis.length - 1];
      if (ultimo && p.preco - ultimo.preco <= tol) {
        ultimo.soma += p.preco;
        ultimo.toques++;
        ultimo.preco = ultimo.soma / ultimo.toques;
        ultimo.ultimoIndice = Math.max(ultimo.ultimoIndice, p.i);
      } else {
        niveis.push({ preco: p.preco, soma: p.preco, toques: 1, ultimoIndice: p.i });
      }
    }
    return niveis.map(({ preco, toques, ultimoIndice }) => ({ preco, toques, ultimoIndice }));
  }

  // ---------------------------------------------------------- preço cheio

  /**
   * Números redondos (preço cheio) perto do preço atual.
   * `passo` é o intervalo do "00" (ex.: 0.00100 no EURUSD = 1.08500, 1.08600...; 0.100 no USDJPY).
   * Também devolve o meio ("50"), que pesa um pouco menos.
   */
  function numerosRedondos(preco, passo, quantos = 3) {
    const meio = passo / 2;
    const base = Math.floor(preco / meio) * meio;
    const saida = [];
    for (let k = -quantos + 1; k <= quantos; k++) {
      const p = arredondar(base + k * meio, passo);
      const cheio = Math.abs(p / passo - Math.round(p / passo)) < 1e-6;
      saida.push({ preco: p, cheio });
    }
    return saida;
  }

  function arredondar(valor, passo) {
    // tira o lixo de ponto flutuante (ex.: 1.0850000000000002)
    const casas = Math.max(0, Math.ceil(-Math.log10(passo)) + 2);
    return Number(valor.toFixed(casas));
  }

  // ----------------------------------------------------------- confluência

  const PESOS = { SR: 25, FIB: 20, RN: 15, MA20: 15, MA100: 15 };
  const NOMES = {
    SR: 'Suporte/Resistência',
    FIB: 'Fibonacci',
    RN: 'Preço cheio',
    MA20: 'Média 20',
    MA100: 'Média 100',
  };

  /**
   * Analisa um conjunto de velas e devolve as zonas de confluência (as "taxas").
   * opcoes.passoRedondo: intervalo do preço cheio do par.
   * opcoes.pip: valor de 1 pip (só para mostrar distâncias).
   */
  function analisar(velas, opcoes) {
    const { passoRedondo, pip = 0.0001 } = opcoes;
    if (!velas || velas.length < 30) return null;

    const fech = velas.map((v) => v.c);
    const m20 = sma(fech, 20);
    const m100 = sma(fech, 100);
    const ultima = velas[velas.length - 1];
    const preco = ultima.c;
    const media20 = m20[m20.length - 1];
    const media100 = m100[m100.length - 1];
    const vol = atr(velas);
    // zona = faixa onde consideramos que dois níveis "batem" no mesmo lugar
    const tol = Math.max(vol * 0.35, pip * 1.5);

    let tendencia = 'lateral';
    if (media20 != null && media100 != null) {
      if (media20 > media100 && preco > media100) tendencia = 'alta';
      else if (media20 < media100 && preco < media100) tendencia = 'baixa';
    }

    // 1) junta todos os níveis candidatos, cada um com a sua origem
    const candidatos = [];
    const sr = suportesResistencias(velas, { tolerancia: tol });
    // um topo/fundo isolado não é suporte/resistência: precisa ter sido testado 2+ vezes
    for (const n of sr.filter((x) => x.toques >= 2)) candidatos.push({ fonte: 'SR', preco: n.preco, info: `${n.toques} toque${n.toques > 1 ? 's' : ''}`, toques: n.toques });
    const fib = fibonacci(velas);
    for (const n of fib.niveis) candidatos.push({ fonte: 'FIB', preco: n.preco, info: `${(n.razao * 100).toFixed(1)}%`, razao: n.razao });
    for (const n of numerosRedondos(preco, passoRedondo)) candidatos.push({ fonte: 'RN', preco: n.preco, info: n.cheio ? 'cheio (00)' : 'meio (50)', cheio: n.cheio });
    if (media20 != null) candidatos.push({ fonte: 'MA20', preco: media20, info: 'SMA 20' });
    if (media100 != null) candidatos.push({ fonte: 'MA100', preco: media100, info: 'SMA 100' });

    // 2) só interessa o que está perto do preço (até ~8 velas normais de distância)
    const alcance = Math.max(vol * 8, tol * 4);
    const perto = candidatos.filter((c) => Math.abs(c.preco - preco) <= alcance).sort((a, b) => a.preco - b.preco);

    // 3) agrupa níveis vizinhos em zonas
    const grupos = [];
    for (const c of perto) {
      const g = grupos[grupos.length - 1];
      if (g && c.preco - g.itens[0].preco <= tol * 2) g.itens.push(c);
      else grupos.push({ itens: [c] });
    }

    // 4) dá nota a cada zona
    const zonas = grupos.map(({ itens }) => {
      const fontes = [...new Set(itens.map((i) => i.fonte))];
      const zonaPreco = itens.reduce((s, i) => s + i.preco, 0) / itens.length;
      let nota = fontes.reduce((s, f) => s + PESOS[f], 0);
      const motivos = itens.map((i) => `${NOMES[i.fonte]} ${i.info}`);

      const srItem = itens.find((i) => i.fonte === 'SR');
      if (srItem && srItem.toques >= 3) nota += 5; // nível testado várias vezes
      if (itens.some((i) => i.fonte === 'FIB' && (i.razao === 0.618 || i.razao === 0.5))) nota += 5; // zona dourada
      if (itens.some((i) => i.fonte === 'RN' && i.cheio)) nota += 5;

      const lado = zonaPreco < preco ? 'suporte' : 'resistencia';
      const direcao = lado === 'suporte' ? 'CALL' : 'PUT';
      const aFavor = (direcao === 'CALL' && tendencia === 'alta') || (direcao === 'PUT' && tendencia === 'baixa');
      const contra = (direcao === 'CALL' && tendencia === 'baixa') || (direcao === 'PUT' && tendencia === 'alta');
      if (aFavor) nota += 10;
      if (contra) nota -= 10;

      return {
        preco: zonaPreco,
        de: itens[0].preco,
        ate: itens[itens.length - 1].preco,
        fontes,
        confluencias: fontes.length,
        nota: Math.max(0, Math.min(100, nota)),
        motivos,
        lado,
        direcao,
        aFavor,
        distancia: zonaPreco - preco,
        distanciaPips: (zonaPreco - preco) / pip,
      };
    });

    // 5) situação do preço em relação à melhor zona de cada lado
    const relevantes = zonas.filter((z) => z.confluencias >= 2);
    // melhor taxa de cada lado: nota alta e perto do preço (cada ATR de distância tira 4 pontos)
    const valor = (z) => z.nota - (Math.abs(z.distancia) / vol) * 4;
    const melhor = (lado) => relevantes.filter((z) => z.lado === lado).sort((a, b) => valor(b) - valor(a))[0] || null;
    const suporte = melhor('suporte');
    const resistencia = melhor('resistencia');

    // "na zona" = o preço está dentro da faixa da zona (com meia tolerância de folga)
    const naZona = (z) => z && preco >= z.de - tol * 0.5 && preco <= z.ate + tol * 0.5;
    let sinal = null;
    for (const z of [suporte, resistencia]) {
      if (!naZona(z)) continue;
      if (!sinal || z.nota > sinal.zona.nota) sinal = { direcao: z.direcao, zona: z, confirmado: rejeicao(velas, z.direcao) };
    }

    return {
      preco,
      ultimaVela: ultima,
      media20,
      media100,
      atr: vol,
      tolerancia: tol,
      tendencia,
      fib,
      zonas,
      suporte,
      resistencia,
      sinal,
      series: { m20, m100 },
    };
  }

  /**
   * A última vela mostra rejeição na direção do sinal?
   * CALL: pavio de baixo grande (compradores defenderam). PUT: pavio de cima grande.
   */
  function rejeicao(velas, direcao) {
    const v = velas[velas.length - 1];
    const corpo = Math.abs(v.c - v.o);
    const total = v.h - v.l || 1e-12;
    const pavioBaixo = Math.min(v.o, v.c) - v.l;
    const pavioCima = v.h - Math.max(v.o, v.c);
    if (direcao === 'CALL') return pavioBaixo >= corpo && pavioBaixo / total >= 0.4;
    return pavioCima >= corpo && pavioCima / total >= 0.4;
  }

  // ---------------------------------------------------- teste no histórico

  /**
   * Refaz a estratégia vela a vela no histórico carregado, sem olhar o futuro:
   * na vela i usa só as velas 0..i. Se o preço tocou uma zona com nota >= notaMinima,
   * entra na abertura da vela i+1 e confere o fechamento dela (expiração de 1 vela:
   * 1 minuto no M1, 5 minutos no M5).
   */
  function testarHistorico(velas, opcoes, { notaMinima = 60, inicio = 120 } = {}) {
    let ganhos = 0;
    let perdas = 0;
    let empates = 0;
    const ops = [];
    for (let i = Math.max(inicio, 30); i < velas.length - 1; i++) {
      const parte = velas.slice(Math.max(0, i - 250), i + 1);
      const a = analisar(parte, opcoes);
      if (!a || !a.sinal || a.sinal.zona.nota < notaMinima) continue;
      const prox = velas[i + 1];
      const dir = a.sinal.direcao;
      let resultado;
      if (prox.c === prox.o) resultado = 'empate';
      else if ((dir === 'CALL') === prox.c > prox.o) resultado = 'ganho';
      else resultado = 'perda';
      if (resultado === 'ganho') ganhos++;
      else if (resultado === 'perda') perdas++;
      else empates++;
      ops.push({ t: prox.t, direcao: dir, nota: a.sinal.zona.nota, resultado });
      i++; // não abre outra operação na vela que já está em andamento
    }
    const total = ganhos + perdas;
    return { ganhos, perdas, empates, total, taxa: total ? ganhos / total : null, ops };
  }

  // ------------------------------------------------------- horário do mercado

  /** Forex abre domingo ~22h UTC e fecha sexta ~22h UTC. Cripto não fecha. */
  function forexAberto(data = new Date()) {
    const dia = data.getUTCDay(); // 0 = domingo
    const hora = data.getUTCHours() + data.getUTCMinutes() / 60;
    if (dia === 6) return false;
    if (dia === 5 && hora >= 22) return false;
    if (dia === 0 && hora < 22) return false;
    return true;
  }

  globalThis.Confluencia = {
    sma,
    atr,
    agrupar,
    fibonacci,
    suportesResistencias,
    numerosRedondos,
    analisar,
    rejeicao,
    testarHistorico,
    forexAberto,
    PESOS,
    NOMES,
  };
})();
