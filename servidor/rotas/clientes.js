/**
 * rotas/clientes.js | Clientes da ATRA SEVEN. Escritório e tablet
 * cadastram e editam (o galpão abre relatórios de clientes novos).
 */
import { json, lerJson, agoraIso } from "../http.js";
import { textos, idDaRota, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, padraoLike } from "../db.js";

const CAMPOS = "id, nome, cnpj, cidade, contato, criado_em, atualizado_em";
const REGRAS = {
  nome: { obrigatorio: true, max: 120 },
  cnpj: { max: 20 },
  cidade: { max: 80 },
  contato: { max: 200 },
};
const LIMITE = 200;

const buscar = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS} FROM clientes WHERE id = ?`, [id], "Cliente não encontrado.");

export function registrar(add) {
  add("GET", "/api/clientes", ["escritorio", "tablet"], async ({ env, url }) => {
    const q = (url.searchParams.get("q") || "").trim();
    const stmt = q
      ? env.DB.prepare(
          `SELECT ${CAMPOS} FROM clientes
           WHERE nome LIKE ?1 ESCAPE '\\' OR cnpj LIKE ?1 ESCAPE '\\' OR cidade LIKE ?1 ESCAPE '\\'
           ORDER BY nome, id LIMIT ${LIMITE}`
        ).bind(padraoLike(q))
      : env.DB.prepare(`SELECT ${CAMPOS} FROM clientes ORDER BY nome, id LIMIT ${LIMITE}`);
    const { results } = await stmt.all();
    return json(results);
  });

  add("GET", "/api/clientes/:id", ["escritorio", "tablet"], async ({ env, params }) => json(await buscar(env, idDaRota(params.id))));

  add("POST", "/api/clientes", ["escritorio", "tablet"], async ({ request, env }) => {
    const v = textos(await lerJson(request), REGRAS);
    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO clientes (nome, cnpj, cidade, contato, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${CAMPOS}`
    ).bind(v.nome, v.cnpj, v.cidade, v.contato, agora, agora).first();
    return json(novo, 201);
  });

  add("PATCH", "/api/clientes/:id", ["escritorio", "tablet"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscar(env, id);
    const valores = exigirAlgo(textos(await lerJson(request), REGRAS, { parcial: true }));
    valores.atualizado_em = agoraIso();
    await stmtAtualizar(env, "clientes", id, valores).run();
    return json(await buscar(env, id));
  });
}
