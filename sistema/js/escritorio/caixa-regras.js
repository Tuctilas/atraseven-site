/**
 * escritorio/caixa-regras.js | Regras de tela do caixa e do dashboard, sem
 * DOM (testáveis): reais ↔ texto digitado, o que a faixa do dia mostra, as
 * ações de cada lançamento, a diferença da contagem e a escala dos gráficos.
 * Dinheiro é sempre centavo inteiro, como na API.
 */

export const ROTULO_TIPO = { entrada: "Entrada", saida: "Saída" };
export const ROTULO_FORMA = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", transferencia: "Transferência", outro: "Outro" };
export const ROTULO_SITUACAO = { pago: "Pago", a_vencer: "A vencer", vencido: "Vencido" };
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** 123456 → "R$ 1.234,56"; -1500 → "-R$ 15,00". O mesmo texto do servidor (servidor/caixa-regras.js). */
export function reais(centavos) {
  const v = Math.abs(centavos);
  const inteiro = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${centavos < 0 ? "-" : ""}R$ ${inteiro},${String(v % 100).padStart(2, "0")}`;
}

/**
 * O que foi digitado no campo de valor: "1.234,56", "1234,5", "R$ 15",
 * "1.5" (ponto decimal, sem vírgula) ou "1.500" (milhar). Vazio →
 * { ok: true, centavos: null }; inválido ou negativo → { ok: false }.
 */
export function lerReais(texto) {
  let t = String(texto ?? "").replace(/R\$|\s/g, "");
  if (t === "") return { ok: true, centavos: null };
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false };
  return { ok: true, centavos: Math.round(Number(t) * 100) };
}

/** Centavos → texto para pôr de volta no campo ao editar ("1234,56"). */
export const textoDoCampo = (c) => (c === null || c === undefined ? "" : `${Math.floor(c / 100)},${String(c % 100).padStart(2, "0")}`);

/** "2026-11-29" → "29/11/2026". */
export const dataBr = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/** Botões da linha. Pago num dia fechado (travado) não tem nenhum: é preciso reabrir o dia. */
export function acoesDoLancamento(l) {
  const pago = l.situacao === "pago";
  return { baixa: !pago, editar: !l.travado, estornar: pago && !l.travado, excluir: !pago };
}

/** A faixa do topo da tela Caixa, a partir de GET /api/caixa/dia ({ hoje, dia }). */
export function faixaDoDia({ hoje, dia }) {
  if (!dia) return { estado: "fechado", texto: "Caixa fechado", acao: "abrir" };
  if (!dia.fechado_em) {
    return dia.data === hoje
      ? { estado: "aberto", texto: "Caixa aberto", acao: "fechar" }
      : { estado: "anterior", texto: `O caixa de ${dataBr(dia.data)} ficou aberto. Feche aquele dia para abrir o de hoje.`, acao: "fechar" };
  }
  return { estado: "encerrado", texto: "O caixa de hoje já foi fechado.", acao: "reabrir" };
}

/** Contado − esperado em palavras. */
export function textoDiferenca(diferenca) {
  if (diferenca === 0) return "Sem diferença";
  return diferenca > 0 ? `Sobra de ${reais(diferenca)}` : `Falta de ${reais(-diferenca)}`;
}

/** O lançamento de "Ajuste de caixa" que acerta a diferença da abertura (null se não houver). */
export function ajusteDaDiferenca(diferenca) {
  if (diferenca === 0) return null;
  return diferenca > 0 ? { tipo: "entrada", valor: diferenca } : { tipo: "saida", valor: -diferenca };
}

/** "2026-11" → { de: "2026-11-01", ate: "2026-11-30" }. */
export function periodoDoMes(mes) {
  const [ano, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

/** "2026-11" → "nov/26". */
export function rotuloMes(mes) {
  const [ano, m] = mes.split("-");
  return `${MESES[Number(m) - 1]}/${ano.slice(2)}`;
}

/** Topo do eixo: o maior valor arredondado para cima em 1, 2 ou 5 × 10ⁿ. 0 → 0. */
export function tetoDoEixo(maximo) {
  if (maximo <= 0) return 0;
  let potencia = 1;
  while (potencia * 10 <= maximo) potencia *= 10;
  return [1, 2, 5, 10].map((f) => f * potencia).find((v) => v >= maximo);
}

/**
 * Converte um valor na coordenada y do SVG: `teto` fica em `topo`, `piso`
 * (zero ou negativo) em `topo + altura`. Sem faixa (tudo zero), tudo vai
 * para a base.
 */
export function escalaY({ teto, piso = 0, topo = 0, altura }) {
  const faixa = teto - piso;
  return (valor) => topo + (faixa > 0 ? ((teto - valor) / faixa) * altura : altura);
}
