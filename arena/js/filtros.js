// Filtros de horário da Arena: janela de horário, zonas de liquidez e pausa em notícias.
// Tudo no horário de Brasília. Funções puras, testadas em teste.mjs.

// Zonas por hora (horário de Brasília), iguais à tabela padrão do Trader Timer Zone.
// D = verde escuro, L = verde claro, B = azul, O = laranja.
const ZONA_POR_HORA = ['D', 'D', 'L', 'L', 'D', 'D', 'D', 'B', 'B', 'B', 'B', 'B', 'B', 'B', 'B', 'D', 'D', 'O', 'O', 'O', 'L', 'L', 'D', 'D'];

export const ZONAS = {
  B: { nome: 'Azul', cor: '#00b0f0', dica: 'fluxo forte, bom para rompimento e continuação' },
  D: { nome: 'Verde escuro', cor: '#00b050', dica: 'liquidez equilibrada, leitura técnica mais limpa' },
  L: { nome: 'Verde claro', cor: '#92d050', dica: 'mercado mais calmo, alvos curtos e rejeições' },
  O: { nome: 'Laranja', cor: '#ffc000', dica: 'liquidez irregular, risco de falso rompimento' },
};

// Minutos desde a meia-noite no horário de Brasília.
export function minutosBrasilia(data = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(data);
  const h = +p.find((x) => x.type === 'hour').value, m = +p.find((x) => x.type === 'minute').value;
  return h * 60 + m;
}

export const zonaDoMinuto = (min) => ZONA_POR_HORA[Math.floor((((min % 1440) + 1440) % 1440) / 60)];

// Próxima mudança de zona a partir de `min`: { zona, minuto }.
export function proximaZona(min) {
  const atual = zonaDoMinuto(min);
  for (let i = 1; i <= 1440; i++) if (zonaDoMinuto(min + i) !== atual) return { zona: zonaDoMinuto(min + i), minuto: (min + i) % 1440 };
  return { zona: atual, minuto: min };
}

// "09:30" → 570. Devolve null se o texto não for um horário válido.
export function lerHora(t) {
  const m = /^\s*(\d{1,2})[:h](\d{2})\s*$/.exec(t || '');
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}
export const formatarHora = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Janela de horário; aceita virar a meia-noite (ex.: 22:00 às 02:00).
export function dentroDaJanela(min, inicio, fim) {
  if (inicio === null || fim === null || inicio === fim) return true;
  return inicio < fim ? min >= inicio && min < fim : min >= inicio || min < fim;
}

// Notícias: lista de horários "HH:MM" (um por linha, pode ter texto depois, ex.: "10:30 Payroll").
export function lerNoticias(texto) {
  return (texto || '').split(/\n|,|;/).map((l) => {
    const m = /(\d{1,2}[:h]\d{2})\s*(.*)/.exec(l);
    const min = m ? lerHora(m[1]) : null;
    return min === null ? null : { minuto: min, nome: m[2].trim() };
  }).filter(Boolean);
}

// Devolve a notícia que está bloqueando agora (de `antes` min antes até `depois` min depois), ou null.
export function noticiaAtiva(min, noticias, antes = 15, depois = 30) {
  for (const n of noticias) {
    const desde = (((min - n.minuto) % 1440) + 1440) % 1440; // minutos desde a notícia (0..1439)
    const ate = 1440 - desde; // minutos até a notícia
    if (desde < depois || (desde !== 0 && ate <= antes)) return { ...n, volta: (n.minuto + depois) % 1440 };
  }
  return null;
}

// Decide se pode operar agora. Devolve { pode, motivo, zona, soSinteticos }.
// soSinteticos = notícia ativa: forex pausado, índices sintéticos (sem notícia) podem seguir.
export function podeOperar(min, f) {
  const zona = zonaDoMinuto(min);
  if (f.usarJanela && !dentroDaJanela(min, f.inicio, f.fim)) {
    return { pode: false, zona, motivo: `Fora do horário escolhido (${formatarHora(f.inicio)} às ${formatarHora(f.fim)}).` };
  }
  if (f.usarZonas && !f.zonas.includes(zona)) {
    const prox = proximaZonaPermitida(min, f.zonas);
    return { pode: false, zona, motivo: `Zona ${ZONAS[zona].nome} não está liberada.${prox ? ` Próxima zona liberada: ${ZONAS[prox.zona].nome} às ${formatarHora(prox.minuto)}.` : ''}` };
  }
  const n = f.usarNoticias ? noticiaAtiva(min, f.noticias, f.antes, f.depois) : null;
  if (n) return { pode: true, soSinteticos: true, zona, motivo: `Notícia ${formatarHora(n.minuto)}${n.nome ? ` (${n.nome})` : ''}: forex pausado até ${formatarHora(n.volta)}.` };
  return { pode: true, zona };
}

function proximaZonaPermitida(min, zonas) {
  for (let i = 1; i <= 1440; i++) {
    const z = zonaDoMinuto(min + i);
    if (zonas.includes(z) && zonaDoMinuto(min + i - 1) !== z) return { zona: z, minuto: (min + i) % 1440 };
  }
  return null;
}
