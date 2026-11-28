/**
 * permissoes-tablet.js | O que cada tablet pode fazer. O admin liga e desliga
 * pela tela Tablets; o servidor lê a permissão a cada requisição (vale na
 * hora). Este módulo não acessa o banco.
 */
import { ErroHttp } from "./http.js";
import { erroCampo } from "./validar.js";

export const PERMISSOES_TABLET = [
  { chave: "cadastrar_clientes", coluna: "pode_cadastrar_clientes", negado: "Este tablet não pode cadastrar clientes. Peça ao escritório." },
  { chave: "cadastrar_equipamentos", coluna: "pode_cadastrar_equipamentos", negado: "Este tablet não pode cadastrar equipamentos. Peça ao escritório." },
  { chave: "ver_historico", coluna: "pode_ver_historico", negado: "Este tablet não pode ver relatórios já enviados. Peça ao escritório." },
];

/** As colunas pode_* do banco (1 = liberado) viram { chave: boolean }. */
export function permissoesDaLinha(linha) {
  return Object.fromEntries(PERMISSOES_TABLET.map((p) => [p.chave, linha[p.coluna] === 1]));
}

/** A sessão pode? O escritório sempre pode; o tablet, só o que o admin liberou. */
export function temPermissao(sessao, chave) {
  return sessao.tipo !== "tablet" || sessao.permissoes?.[chave] === true;
}

/** Só age em sessão de tablet; o escritório não depende destas permissões. */
export function exigirPermissao(sessao, chave) {
  if (temPermissao(sessao, chave)) return;
  const regra = PERMISSOES_TABLET.find((p) => p.chave === chave);
  throw new ErroHttp(403, regra.negado, { codigo: "sem_permissao" });
}

/** Corpo do PATCH → { coluna: 0 | 1 }. 400 para corpo vazio, chave desconhecida ou valor que não é booleano. */
export function alteracoesDePermissao(dados) {
  const chaves = Object.keys(dados);
  if (chaves.length === 0) throw new ErroHttp(400, "Nada para salvar.");
  const alteracoes = {};
  for (const chave of chaves) {
    const regra = PERMISSOES_TABLET.find((p) => p.chave === chave);
    if (!regra) throw erroCampo(chave, "permissão desconhecida");
    if (typeof dados[chave] !== "boolean") throw erroCampo(chave, "deve ser verdadeiro ou falso");
    alteracoes[regra.coluna] = dados[chave] ? 1 : 0;
  }
  return alteracoes;
}
