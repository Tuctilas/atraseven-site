/**
 * modulos.js | O que cada pessoa da equipe do escritório vê e usa. O admin
 * marca pela tela Usuários (coluna `modulos`, texto separado por vírgula) e
 * vê tudo. A sessão ganha o papel "mod:<chave>" de cada módulo (sessao.js),
 * lido a cada requisição: mudar vale na hora. Cada rota do escritório exige
 * o módulo dela; as listas comuns (nomes de clientes e equipamentos,
 * técnicos e tipos) ficam abertas para todo o escritório. Este módulo não
 * acessa o banco.
 */
import { erroCampo } from "./validar.js";

/** Na ordem do menu. Os mesmos de sistema/js/escritorio/regras.js. */
export const MODULOS = [
  { chave: "relatorios", rotulo: "Relatórios" },
  { chave: "clientes", rotulo: "Clientes" },
  { chave: "tecnicos", rotulo: "Técnicos" },
  { chave: "tipos", rotulo: "Tipos e checklists" },
  { chave: "tablets", rotulo: "Tablets" },
  { chave: "site", rotulo: "Site" },
];

const CHAVES = MODULOS.map((m) => m.chave);

/** Só as chaves conhecidas, sem repetir e na ordem de MODULOS. */
const naOrdem = (chaves) => CHAVES.filter((chave) => chaves.includes(chave));

/** Texto da coluna ("relatorios,clientes") → lista de chaves conhecidas, sem repetir e na ordem de MODULOS. */
export function modulosDaLinha(texto) {
  return naOrdem(String(texto ?? "").split(",").map((parte) => parte.trim()));
}

/** Lista de chaves → texto da coluna (o caminho inverso de modulosDaLinha). */
export function textoDosModulos(lista) {
  return naOrdem(lista).join(",");
}

/**
 * `modulos` do corpo do PATCH: só uma lista (que pode estar vazia) de chaves
 * conhecidas. Devolve a lista sem repetir e na ordem de MODULOS; qualquer
 * outra coisa é 400.
 */
export function validarModulos(valor) {
  if (!Array.isArray(valor) || !valor.every((chave) => CHAVES.includes(chave))) throw erroCampo("modulos", "módulo desconhecido");
  return naOrdem(valor);
}

/** Os módulos que valem para a pessoa: o admin tem todos; a equipe, os gravados na coluna. */
export function modulosDoUsuario(papel, texto) {
  return papel === "admin" ? [...CHAVES] : modulosDaLinha(texto);
}
