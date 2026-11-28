/**
 * db.js | Pequenos utilitários sobre o D1.
 */
import { ErroHttp } from "./http.js";

/**
 * UPDATE <tabela> SET col = ?, ... WHERE id = ? [AND <condicao>]
 * ATENÇÃO: tabela, colunas e condição vêm SEMPRE do código (regras de
 * validação), nunca do corpo da requisição — só os valores são parâmetros.
 * Com condição, confira meta.changes: 0 quer dizer que ela barrou.
 */
export function stmtAtualizar(env, tabela, id, valores, condicao = "") {
  const colunas = Object.keys(valores);
  if (colunas.length === 0) throw new ErroHttp(400, "Nada para salvar.");
  const extra = condicao ? ` AND ${condicao}` : "";
  return env.DB.prepare(`UPDATE ${tabela} SET ${colunas.map((c) => `${c} = ?`).join(", ")} WHERE id = ?${extra}`)
    .bind(...colunas.map((c) => valores[c]), id);
}

export async function primeiroOu404(env, sql, params, mensagem = "Não encontrado.") {
  const linha = await env.DB.prepare(sql).bind(...params).first();
  if (!linha) throw new ErroHttp(404, mensagem);
  return linha;
}

/**
 * Reenvio da fila do tablet: se esta criação (id_local) já foi gravada,
 * devolve o id dela; senão, null. Com relatorioId, o registro precisa ser
 * do mesmo relatório (um id_local repetido em outro relatório é erro do app).
 */
export async function jaGravado(env, tabela, idLocal, relatorioId = null) {
  if (!idLocal) return null;
  const linha = await env.DB.prepare(`SELECT * FROM ${tabela} WHERE id_local = ?`).bind(idLocal).first();
  if (!linha) return null;
  if (relatorioId !== null && linha.relatorio_id !== relatorioId) {
    throw new ErroHttp(409, "Este identificador já foi usado em outro relatório.", { codigo: "id_local_em_uso" });
  }
  return linha.id;
}

/** Padrão para LIKE com os curingas do usuário escapados. Use com ESCAPE '\'. */
export const padraoLike = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const comAtivo = (linha) => ({ ...linha, ativo: linha.ativo === 1 });
