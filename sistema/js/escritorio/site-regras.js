/**
 * escritorio/site-regras.js | Regras da tela Site, sem DOM (testáveis):
 * nomes dos serviços, limites, pontos de enquadramento e os textos da
 * barra de publicação e do histórico.
 */
import { dataHora } from "../formato.js";

/** Os 6 serviços do site, na ordem dos cards (o id é o data-svc do index.html). */
export const SERVICOS = [
  ["1", "Manutenção de Redutores"],
  ["2", "Reparo de Acoplamentos"],
  ["3", "Serviço In Loco"],
  ["4", "Oficina Especializada"],
  ["5", "Diagnóstico Técnico"],
  ["6", "Atendimento Emergencial"],
];
const NOME_SERVICO = Object.fromEntries(SERVICOS);
/** Os mesmos limites do servidor (servidor/site-conteudo.js). */
export const MAX_APRESENTACAO = 10;
export const MAX_POR_SERVICO = 2;
/** Enquadramento: o ponto da foto que fica visível quando o site a corta (object-position). */
export const POSICOES = ["0% 0%", "50% 0%", "100% 0%", "0% 50%", "50% 50%", "100% 50%", "0% 100%", "50% 100%", "100% 100%"];

/** O que está na tela é diferente do que está publicado? */
export const temAlteracoes = (publicado, editado) => JSON.stringify(publicado) !== JSON.stringify(editado);

const ORIGEM = { importacao: "Importado do site antigo", edicao: "Publicado", restauracao: "Restaurado" };
const porQuem = (v) => (v.salvo_por_nome ? ` por ${v.salvo_por_nome}` : "");

/** "Publicado em 27/11/2026 22:30 por Ana": a versão no ar, na barra de publicação. */
export const textoNoAr = (v) => `${ORIGEM[v.origem] ?? v.origem} em ${dataHora(v.salvo_em)}${porQuem(v)}`;

/** "Serviço 4" (como a API resume) → 'Serviço "Oficina Especializada"'. */
export const nomeDaMudanca = (texto) =>
  texto.replace(/^Serviço (\d)$/, (inteiro, id) => (NOME_SERVICO[id] ? `Serviço "${NOME_SERVICO[id]}"` : inteiro));

/** Uma linha do histórico: 'Publicado por Ana: Contato, Serviço "Oficina Especializada"'. */
export function textoVersao(v) {
  const mudancas = v.mudancas?.length ? `: ${v.mudancas.map(nomeDaMudanca).join(", ")}` : "";
  return `${ORIGEM[v.origem] ?? v.origem}${porQuem(v)}${mudancas}`;
}

/** Pergunta antes de restaurar (spec 6.5). */
export function confirmacaoRestaurar(v, comAlteracoes) {
  const perda = comAlteracoes ? " As alterações que você ainda não publicou serão perdidas." : "";
  return `O site volta a ficar como estava em ${dataHora(v.salvo_em)}.${perda} Continuar?`;
}
