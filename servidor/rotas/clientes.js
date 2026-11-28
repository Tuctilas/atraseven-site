/**
 * rotas/clientes.js | Clientes da ATRA SEVEN. Todo o escritório vê a
 * lista (outras telas usam os nomes); quem tem o módulo Clientes cadastra e
 * edita; o tablet só cadastra, se o admin deixar (o galpão abre relatórios
 * de clientes novos).
 */
import { json, lerJson, agoraIso } from "../http.js";
import { textos, idDaRota, exigirAlgo, pagina } from "../validar.js";
import { exigirPermissao } from "../permissoes-tablet.js";
import { stmtAtualizar, primeiroOu404, padraoLike } from "../db.js";

const CAMPOS = "id, nome, cnpj, cidade, contato, criado_em, atualizado_em";
const REGRAS = {
  nome: { obrigatorio: true, max: 120 },
  cnpj: { max: 20 },
  cidade: { max: 80 },
  contato: { max: 200 },
};
const POR_PAGINA = 50;

const buscar = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS} FROM clientes WHERE id = ?`, [id], "Cliente não encontrado.");

export function registrar(add) {
  add("GET", "/api/clientes", ["escritorio", "tablet"], async ({ env, url }) => {
    const q = (url.searchParams.get("q") || "").trim();
    const where = q ? `WHERE nome LIKE ?1 ESCAPE '\\' OR cnpj LIKE ?1 ESCAPE '\\' OR cidade LIKE ?1 ESCAPE '\\'` : "";
    const filtro = q ? [padraoLike(q)] : [];
    const p = pagina(url);
    const [lista, total] = await env.DB.batch([
      env.DB.prepare(`SELECT ${CAMPOS} FROM clientes ${where} ORDER BY nome, id LIMIT ${POR_PAGINA} OFFSET ${(p - 1) * POR_PAGINA}`)
        .bind(...filtro),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM clientes ${where}`).bind(...filtro),
    ]);
    return json({ clientes: lista.results, total: total.results[0].total, pagina: p, por_pagina: POR_PAGINA });
  });

  add("GET", "/api/clientes/:id", ["escritorio", "tablet"], async ({ env, params }) => json(await buscar(env, idDaRota(params.id))));

  add("POST", "/api/clientes", ["mod:clientes", "tablet"], async ({ request, env, sessao }) => {
    exigirPermissao(sessao, "cadastrar_clientes");
    const v = textos(await lerJson(request), REGRAS);
    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO clientes (nome, cnpj, cidade, contato, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${CAMPOS}`
    ).bind(v.nome, v.cnpj, v.cidade, v.contato, agora, agora).first();
    return json(novo, 201);
  });

  add("PATCH", "/api/clientes/:id", ["mod:clientes"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscar(env, id);
    const valores = exigirAlgo(textos(await lerJson(request), REGRAS, { parcial: true }));
    valores.atualizado_em = agoraIso();
    await stmtAtualizar(env, "clientes", id, valores).run();
    return json(await buscar(env, id));
  });
}
