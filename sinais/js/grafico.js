// Desenha o gráfico de velas com as médias, as zonas de confluência e os níveis de Fibonacci.
'use strict';

(function () {
  const CORES = {
    fundo: '#0f172a',
    grade: '#1e293b',
    alta: '#22c55e',
    baixa: '#ef4444',
    m20: '#facc15',
    m100: '#a78bfa',
    fib: '#38bdf8',
    texto: '#94a3b8',
    preco: '#e2e8f0',
  };

  function desenhar(canvas, velas, analise, { quantas = 70, casas = 5 } = {}) {
    const dpr = window.devicePixelRatio || 1;
    const largura = canvas.clientWidth || 320;
    const altura = canvas.clientHeight || 200;
    canvas.width = Math.round(largura * dpr);
    canvas.height = Math.round(altura * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = CORES.fundo;
    ctx.fillRect(0, 0, largura, altura);
    if (!velas || !velas.length || !analise) return;

    const ini = Math.max(0, velas.length - quantas);
    const parte = velas.slice(ini);
    const m20 = analise.series.m20.slice(ini);
    const m100 = analise.series.m100.slice(ini);

    // faixa de preço: velas + zonas mais próximas, para elas aparecerem
    let max = -Infinity;
    let min = Infinity;
    for (const v of parte) {
      max = Math.max(max, v.h);
      min = Math.min(min, v.l);
    }
    for (const z of [analise.suporte, analise.resistencia]) {
      if (z) {
        max = Math.max(max, z.ate);
        min = Math.min(min, z.de);
      }
    }
    const folga = (max - min) * 0.06 || analise.atr;
    max += folga;
    min -= folga;

    const dirEixo = 62; // espaço da escala de preço à direita
    const larguraUtil = largura - dirEixo;
    const passoX = larguraUtil / parte.length;
    const y = (p) => altura - ((p - min) / (max - min)) * altura;
    const x = (i) => i * passoX + passoX / 2;

    // grade e escala
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = CORES.texto;
    ctx.strokeStyle = CORES.grade;
    ctx.lineWidth = 1;
    for (let k = 1; k < 5; k++) {
      const p = min + ((max - min) * k) / 5;
      ctx.beginPath();
      ctx.moveTo(0, y(p));
      ctx.lineTo(larguraUtil, y(p));
      ctx.stroke();
      ctx.fillText(p.toFixed(casas), larguraUtil + 4, y(p) + 3);
    }

    // zonas de confluência (faixas)
    for (const z of analise.zonas) {
      if (z.confluencias < 2) continue;
      const topo = y(z.ate + analise.tolerancia * 0.5);
      const base = y(z.de - analise.tolerancia * 0.5);
      if (base < 0 || topo > altura) continue;
      const alfa = 0.08 + (z.nota / 100) * 0.3;
      ctx.fillStyle = z.lado === 'suporte' ? `rgba(34,197,94,${alfa})` : `rgba(239,68,68,${alfa})`;
      ctx.fillRect(0, topo, larguraUtil, Math.max(2, base - topo));
      ctx.fillStyle = z.lado === 'suporte' ? CORES.alta : CORES.baixa;
      ctx.fillText(`${z.direcao} ${z.nota}`, 4, topo + 10);
    }

    // Fibonacci (tracejado)
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = CORES.fib;
    ctx.globalAlpha = 0.5;
    for (const n of analise.fib.niveis) {
      if (n.preco < min || n.preco > max) continue;
      ctx.beginPath();
      ctx.moveTo(0, y(n.preco));
      ctx.lineTo(larguraUtil, y(n.preco));
      ctx.stroke();
      ctx.fillStyle = CORES.fib;
      ctx.fillText(`${(n.razao * 100).toFixed(1)}%`, larguraUtil - 34, y(n.preco) - 2);
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    // velas
    const corpo = Math.max(1, passoX * 0.6);
    parte.forEach((v, i) => {
      const cor = v.c >= v.o ? CORES.alta : CORES.baixa;
      ctx.strokeStyle = cor;
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.moveTo(x(i), y(v.h));
      ctx.lineTo(x(i), y(v.l));
      ctx.stroke();
      const yo = y(v.o);
      const yc = y(v.c);
      ctx.fillRect(x(i) - corpo / 2, Math.min(yo, yc), corpo, Math.max(1, Math.abs(yc - yo)));
    });

    // médias
    for (const [serie, cor] of [[m20, CORES.m20], [m100, CORES.m100]]) {
      ctx.strokeStyle = cor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let comecou = false;
      serie.forEach((p, i) => {
        if (p == null) return;
        if (!comecou) {
          ctx.moveTo(x(i), y(p));
          comecou = true;
        } else ctx.lineTo(x(i), y(p));
      });
      ctx.stroke();
    }
    ctx.lineWidth = 1;

    // preço atual
    const yp = y(analise.preco);
    ctx.strokeStyle = CORES.preco;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(0, yp);
    ctx.lineTo(larguraUtil, yp);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = CORES.preco;
    ctx.fillRect(larguraUtil, yp - 7, dirEixo, 14);
    ctx.fillStyle = CORES.fundo;
    ctx.fillText(analise.preco.toFixed(casas), larguraUtil + 4, yp + 3);
  }

  globalThis.Grafico = { desenhar };
})();
