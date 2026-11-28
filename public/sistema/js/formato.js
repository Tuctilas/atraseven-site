/**
 * formato.js | Textos e números para a tela: "há 2 h", datas no horário de
 * Brasília e números com vírgula. Sem dependência do navegador (testável).
 */

// Brasília é UTC−3 o ano todo (sem horário de verão desde 2019), igual à API.
const BRASILIA_MS = -3 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

const doisDigitos = (n) => String(n).padStart(2, "0");
const emBrasilia = (iso) => new Date(Date.parse(iso) + BRASILIA_MS);

/** "27/11/2026" no dia de Brasília. */
export function dataCurta(iso) {
  const d = emBrasilia(iso);
  return `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** "27/11/2026 14:05" no horário de Brasília. */
export function dataHora(iso) {
  const d = emBrasilia(iso);
  return `${dataCurta(iso)} ${doisDigitos(d.getUTCHours())}:${doisDigitos(d.getUTCMinutes())}`;
}

/** "2026-11-27": o dia de hoje em Brasília (valor padrão do campo de data das horas). */
export function hojeBrasilia(agora = new Date()) {
  return new Date(agora.getTime() + BRASILIA_MS).toISOString().slice(0, 10);
}

/** "agora mesmo", "há 5 min", "há 2 h", "ontem", "há 3 dias" ou a data. */
export function haQuanto(iso, agora = new Date()) {
  if (!iso) return "";
  const passou = Math.max(0, agora.getTime() - Date.parse(iso));
  if (passou < MIN) return "agora mesmo";
  if (passou < HORA) return `há ${Math.floor(passou / MIN)} min`;
  if (passou < DIA) return `há ${Math.floor(passou / HORA)} h`;
  if (passou < 2 * DIA) return "ontem";
  if (passou < 7 * DIA) return `há ${Math.floor(passou / DIA)} dias`;
  return dataCurta(iso);
}

/**
 * Lê o que o técnico digitou num campo numérico ("1,5", "1.5", " 2 ").
 * Vazio → { ok: true, valor: null }; inválido → { ok: false }.
 */
export function lerNumero(texto) {
  const t = String(texto ?? "").trim().replace(",", ".");
  if (t === "") return { ok: true, valor: null };
  if (!/^-?\d+(\.\d+)?$/.test(t)) return { ok: false };
  return { ok: true, valor: Number(t) };
}

/** 1.5 → "1,5"; null → "". */
export const numeroBr = (n) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export const ROTULO_ESTADO = { ok: "OK", atencao: "Atenção", substituir: "Substituir", na: "N.A." };
export const ROTULO_ETAPA = { chegada: "Chegada", desmontagem: "Desmontagem", dano: "Dano", montagem: "Montagem", outro: "Outro" };
export const ROTULO_SITUACAO = { trocada: "Trocada", necessaria: "Necessária" };
export const ROTULO_STATUS = { em_andamento: "Em andamento", enviado: "Enviado", recebido: "Recebido", orcado: "Orçado" };

/** "SEW S67 · TAG TR-01 · Série SN-1", só com o que existir. */
export function nomeEquipamento(e) {
  const partes = [[e.fabricante, e.modelo].filter(Boolean).join(" ")];
  if (e.tag) partes.push(`TAG ${e.tag}`);
  if (e.numero_serie) partes.push(`Série ${e.numero_serie}`);
  return partes.filter(Boolean).join(" · ") || "Equipamento sem identificação";
}
