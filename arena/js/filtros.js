// Filtros da Arena: janela de horário, pausa em notícias e castigo para o robô que insiste.
// Horários em Brasília. Funções puras, testadas em teste.mjs.

// Minutos desde a meia-noite no horário de Brasília.
export function minutosBrasilia(data = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(data);
  const h = +p.find((x) => x.type === 'hour').value, m = +p.find((x) => x.type === 'minute').value;
  return h * 60 + m;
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

// Decide se pode operar agora. Devolve { pode, motivo, soSinteticos }.
// soSinteticos = notícia ativa: forex pausado, índices sintéticos (sem notícia) podem seguir.
export function podeOperar(min, f) {
  if (f.usarJanela && !dentroDaJanela(min, f.inicio, f.fim)) {
    return { pode: false, motivo: `Fora do horário escolhido (${formatarHora(f.inicio)} às ${formatarHora(f.fim)}).` };
  }
  const n = f.usarNoticias ? noticiaAtiva(min, f.noticias, f.antes, f.depois) : null;
  if (n) return { pode: true, soSinteticos: true, motivo: `Notícia ${formatarHora(n.minuto)}${n.nome ? ` (${n.nome})` : ''}: forex pausado até ${formatarHora(n.volta)}.` };
  return { pode: true };
}

// ---------- castigo para o robô que insiste na mesma direção perdendo ----------
// estado: { "jabuti:PUT": { perdas: 1, ate: 0 } }. Chave = robô + direção.
export const chaveCastigo = (robo, direcao) => `${robo}:${direcao}`;

// Atualiza o estado depois de uma operação fechada. Devolve o castigo aplicado agora, se houver.
export function registrarParaCastigo(estado, { robo, direction, result }, agora, { perdas = 2, minutos = 15 } = {}) {
  const k = chaveCastigo(robo, direction);
  const s = (estado[k] ??= { perdas: 0, ate: 0 });
  if (result === 'ganho') { s.perdas = 0; return null; }
  if (result !== 'perda') return null; // empate não conta
  s.perdas++;
  if (s.perdas < perdas) return null;
  s.perdas = 0;
  s.ate = agora + minutos * 60_000;
  return { chave: k, ate: s.ate };
}

// Lista as chaves "robô:direção" ainda de castigo em `agora`.
export const castigados = (estado, agora) => Object.entries(estado).filter(([, s]) => s.ate > agora).map(([k]) => k);
