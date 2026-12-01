/**
 * caixa-regras.js | Contas do caixa sem banco: o dia de hoje em Brasília,
 * datas e meses, a situação que a tela mostra (vencido é calculado, não
 * gravado), o texto em reais e a leitura de valores em centavos. Dinheiro é
 * sempre centavo inteiro, nunca número quebrado.
 */
import { numero } from "./validar.js";

// Brasília é UTC−3 o ano todo (sem horário de verão desde 2019), igual à tela.
const BRASILIA_MS = -3 * 60 * 60 * 1000;

/** R$ 10 milhões, em centavos: o maior valor de um lançamento ou de uma contagem. */
export const MAX_CENTAVOS = 1_000_000_000;
export const TIPOS = ["entrada", "saida"];
export const FORMAS = ["dinheiro", "pix", "cartao", "boleto", "transferencia", "outro"];

/** "2026-11-29": o dia de hoje em Brasília. */
export const hojeBrasilia = (agora = new Date()) => new Date(agora.getTime() + BRASILIA_MS).toISOString().slice(0, 10);

const meiaNoiteUtc = (iso) => new Date(`${iso}T00:00:00Z`);

/** A data `dias` dias depois (ou antes, se negativo) de `iso`. */
export function somarDias(iso, dias) {
  const d = meiaNoiteUtc(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** "2026-02" → { de: "2026-02-01", ate: "2026-02-28" }. */
export function periodoDoMes(mes) {
  const [ano, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

/** Os `n` meses que terminam no mês de `iso`, do mais antigo para o mais novo. */
export function mesesAte(iso, n = 12) {
  const [ano, m] = iso.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(ano, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
}

/** O que a tela mostra: pago; a vencer (vence hoje ou depois); vencido (venceu antes de hoje). */
export const situacaoVisivel = (l, hoje) => (l.situacao === "pago" ? "pago" : l.vencimento < hoje ? "vencido" : "a_vencer");

/** 123456 → "R$ 1.234,56"; -1500 → "-R$ 15,00". O mesmo texto da tela (escritorio/caixa-regras.js). */
export function reais(centavos) {
  const v = Math.abs(centavos);
  const inteiro = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${centavos < 0 ? "-" : ""}R$ ${inteiro},${String(v % 100).padStart(2, "0")}`;
}

/** "2026-11-27" → "27/11/2026". */
export const dataBr = (iso) => iso.split("-").reverse().join("/");

/** Valor de lançamento: centavos inteiros de 1 até MAX_CENTAVOS (400 fora disso). */
export const lerCentavos = (dados, campo, { obrigatorio = false } = {}) =>
  numero(dados, campo, { obrigatorio, inteiro: true, min: 1, max: MAX_CENTAVOS });

/** Dinheiro contado na abertura ou no fechamento: centavos inteiros, zero vale. */
export const lerContado = (dados) => numero(dados, "contado", { obrigatorio: true, inteiro: true, min: 0, max: MAX_CENTAVOS });
