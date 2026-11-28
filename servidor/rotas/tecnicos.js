/**
 * rotas/tecnicos.js | Técnicos do galpão. Não têm senha: o técnico só
 * toca no próprio nome num tablet já autorizado.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { texto, textos, booleano, presente, idDaRota, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const CAMPOS = "id, nome, ativo";

export function registrar(add) {
  add("GET", "/api/tecnicos", ["escritorio", "tablet"], async ({ env, sessao }) => {
    const filtro = sessao.tipo === "tablet" ? "WHERE ativo = 1" : "";
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM tecnicos ${filtro} ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/tecnicos", ["mod:tecnicos"], async ({ request, env }) => {
    const nome = texto(await lerJson(request), "nome", { obrigatorio: true, max: 80 });
    const novo = await env.DB.prepare(`INSERT INTO tecnicos (nome, ativo, criado_em) VALUES (?, 1, ?) RETURNING ${CAMPOS}`)
      .bind(nome, agoraIso())
      .first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/tecnicos/:id", ["mod:tecnicos"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM tecnicos WHERE id = ?", [id], "Técnico não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 80 } }, { parcial: true });
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    await stmtAtualizar(env, "tecnicos", id, exigirAlgo(valores)).run();
    return json(comAtivo(await env.DB.prepare(`SELECT ${CAMPOS} FROM tecnicos WHERE id = ?`).bind(id).first()));
  });
}
