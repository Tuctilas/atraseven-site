/**
 * escritorio/regras.js | Regras de tela do escritório, sem DOM (testáveis):
 * próximo status, "não visto", totais, ordem do checklist, eventos.
 */
import { ROTULO_STATUS } from "../formato.js";

const PROXIMO = { enviado: "recebido", recebido: "orcado" };

/** O botão de status do relatório (só para a frente), ou null. */
export function acaoDeStatus(status) {
  const novo = PROXIMO[status];
  return novo ? { novo, rotulo: `Marcar como ${ROTULO_STATUS[novo].toLowerCase()}` } : null;
}

/** Enviado e ainda não aberto pelo escritório (destacado na lista e contado no menu). */
export const naoVisto = (r) => r.status === "enviado" && !r.visto_escritorio_em;

export const totalHoras = (horas) => horas.reduce((soma, h) => soma + h.horas, 0);

/** Quantos itens de "estado" em cada resposta. */
export function resumoEstados(itens) {
  const resumo = { ok: 0, atencao: 0, substituir: 0, na: 0 };
  for (const i of itens) if (i.formato === "estado" && i.valor_estado in resumo) resumo[i.valor_estado]++;
  return resumo;
}

/** Nova ordem com o item da posição `indice` trocado com o vizinho; null nas bordas. */
export function moverNaOrdem(ids, indice, delta) {
  const alvo = indice + delta;
  if (alvo < 0 || alvo >= ids.length) return null;
  const novos = [...ids];
  [novos[indice], novos[alvo]] = [novos[alvo], novos[indice]];
  return novos;
}

/** Seções distintas na ordem em que aparecem (sugestões ao criar item). */
export const secoesDe = (itens) => [...new Set(itens.map((i) => i.secao))];

const ACAO = {
  criado: () => "Criado",
  enviado: () => "Enviado ao escritório",
  status: (e) => `Marcado como ${ROTULO_STATUS[e.detalhe] ?? e.detalhe}`,
  reaberto: () => "Reaberto",
};

export const textoEvento = (e) => `${(ACAO[e.acao] ?? (() => e.acao))(e)} por ${e.ator_nome ?? "—"}`;

/** Seções do escritório que só o admin abre (as telas de detalhe contam junto). */
const SO_ADMIN = new Set(["tecnicos", "tipos", "tipo", "tablets", "usuarios", "site"]);

/** A tela desta rota pode ser aberta por esta sessão? (o servidor barra de qualquer jeito: isto é só o menu) */
export const podeAbrir = (nomeDaRota, admin) => admin === true || !SO_ADMIN.has(nomeDaRota);
