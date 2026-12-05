/**
 * rotas/tipos.js | Tipos de redutor e seus itens de checklist (modelos).
 * Mudanças aqui só valem para relatórios criados DEPOIS: cada relatório
 * guarda a própria cópia do checklist.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, opcao, booleano, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const FORMATOS = ["estado", "medida", "texto"];
const CAMPOS_TIPO = "id, nome, ativo, criado_em";
const CAMPOS_ITEM = "id, secao, ordem, rotulo, formato, unidade, referencia, ativo";
const REGRAS_ITEM = {
  secao: { obrigatorio: true, max: 60 },
  rotulo: { obrigatorio: true, max: 120 },
  unidade: { max: 20 },
  referencia: { max: 60 },
};

const buscarTipo = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS_TIPO} FROM tipos_redutor WHERE id = ?`, [id], "Tipo de redutor não encontrado.");

async function tipoComItens(env, id) {
  const tipo = await buscarTipo(env, id);
  const { results } = await env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens_checklist WHERE tipo_id = ? ORDER BY ordem, id`)
    .bind(id)
    .all();
  return { ...comAtivo(tipo), itens: results.map(comAtivo) };
}

async function nomeLivre(env, nome, ignorarId = 0) {
  const outro = await env.DB.prepare("SELECT id FROM tipos_redutor WHERE nome = ? AND id <> ?").bind(nome, ignorarId).first();
  if (outro) throw new ErroHttp(409, "Já existe um tipo com este nome.", { codigo: "nome_em_uso" });
}

/** Medida exige unidade; os outros formatos não têm unidade. */
function ajustarUnidade(item) {
  if (item.formato === "medida" && !item.unidade) throw erroCampo("unidade", "obrigatória para itens de medida");
  if (item.formato !== "medida") item.unidade = null;
  return item;
}

export function registrar(add) {
  add("GET", "/api/tipos", ["escritorio", "tablet"], async ({ env, sessao }) => {
    const filtro = sessao.tipo === "tablet" ? "WHERE ativo = 1" : "";
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS_TIPO} FROM tipos_redutor ${filtro} ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("GET", "/api/tipos/:id", ["mod:tipos"], async ({ env, params }) => json(await tipoComItens(env, idDaRota(params.id))));

  add("POST", "/api/tipos", ["mod:tipos"], async ({ request, env }) => {
    const nome = texto(await lerJson(request), "nome", { obrigatorio: true, max: 80 });
    await nomeLivre(env, nome);
    const novo = await env.DB.prepare(`INSERT INTO tipos_redutor (nome, ativo, criado_em) VALUES (?, 1, ?) RETURNING ${CAMPOS_TIPO}`)
      .bind(nome, agoraIso())
      .first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/tipos/:id", ["mod:tipos"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscarTipo(env, id);
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 80 } }, { parcial: true });
    if (valores.nome) await nomeLivre(env, valores.nome, id);
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    await stmtAtualizar(env, "tipos_redutor", id, exigirAlgo(valores)).run();
    return json(comAtivo(await buscarTipo(env, id)));
  });

  // Só apaga tipo que nenhum equipamento nem relatório usa (eles apontam para
  // o tipo no banco); em uso, o caminho é desativar. A condição vai no WHERE
  // dos dois comandos do mesmo lote: um equipamento cadastrado no meio não
  // deixa o tipo apagado pela metade.
  add("DELETE", "/api/tipos/:id", ["mod:tipos"], async ({ env, params }) => {
    const id = idDaRota(params.id);
    await buscarTipo(env, id);
    const semUso = "NOT EXISTS (SELECT 1 FROM equipamentos WHERE tipo_id = ?) AND NOT EXISTS (SELECT 1 FROM relatorios WHERE tipo_id = ?)";
    const [, apagou] = await env.DB.batch([
      env.DB.prepare(`DELETE FROM itens_checklist WHERE tipo_id = ? AND ${semUso}`).bind(id, id, id),
      env.DB.prepare(`DELETE FROM tipos_redutor WHERE id = ? AND ${semUso}`).bind(id, id, id),
    ]);
    if (apagou.meta.changes === 0) {
      throw new ErroHttp(409, "Este tipo tem equipamentos ou relatórios e não pode ser apagado. Desative-o para não aparecer mais.", { codigo: "tipo_em_uso" });
    }
    return json({ ok: true });
  });

  add("POST", "/api/tipos/:id/itens", ["mod:tipos"], async ({ request, env, params }) => {
    const tipoId = idDaRota(params.id);
    await buscarTipo(env, tipoId);
    const dados = await lerJson(request);
    const item = ajustarUnidade({ ...textos(dados, REGRAS_ITEM), formato: opcao(dados, "formato", FORMATOS, { obrigatorio: true }) });
    const novo = await env.DB.prepare(
      `INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, referencia, ativo, criado_em)
       VALUES (?, ?, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM itens_checklist WHERE tipo_id = ?), ?, ?, ?, ?, 1, ?)
       RETURNING ${CAMPOS_ITEM}`
    ).bind(tipoId, item.secao, tipoId, item.rotulo, item.formato, item.unidade, item.referencia, agoraIso()).first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/itens/:id", ["mod:tipos"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    const atual = await primeiroOu404(env, `SELECT ${CAMPOS_ITEM} FROM itens_checklist WHERE id = ?`, [id], "Item não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, REGRAS_ITEM, { parcial: true });
    if (presente(dados, "formato")) valores.formato = opcao(dados, "formato", FORMATOS, { obrigatorio: true });
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    exigirAlgo(valores);
    if ("formato" in valores || "unidade" in valores) {
      valores.unidade = ajustarUnidade({ formato: atual.formato, unidade: atual.unidade, ...valores }).unidade;
    }
    await stmtAtualizar(env, "itens_checklist", id, valores).run();
    return json(comAtivo(await env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens_checklist WHERE id = ?`).bind(id).first()));
  });

  // Pode apagar sempre: cada relatório já tem a própria cópia do checklist.
  add("DELETE", "/api/itens/:id", ["mod:tipos"], async ({ env, params }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM itens_checklist WHERE id = ?", [id], "Item não encontrado.");
    await env.DB.prepare("DELETE FROM itens_checklist WHERE id = ?").bind(id).run();
    return json({ ok: true });
  });

  add("PUT", "/api/tipos/:id/ordem", ["mod:tipos"], async ({ request, env, params }) => {
    const tipoId = idDaRota(params.id);
    await buscarTipo(env, tipoId);
    const { ids } = await lerJson(request);
    const { results } = await env.DB.prepare("SELECT id FROM itens_checklist WHERE tipo_id = ?").bind(tipoId).all();
    const existentes = new Set(results.map((r) => r.id));
    const valido =
      Array.isArray(ids) &&
      ids.length === existentes.size &&
      new Set(ids).size === ids.length &&
      ids.every((id) => existentes.has(id));
    if (!valido) throw erroCampo("ids", "deve conter exatamente os itens do tipo");
    if (ids.length) {
      await env.DB.batch(
        ids.map((id, i) => env.DB.prepare("UPDATE itens_checklist SET ordem = ? WHERE id = ? AND tipo_id = ?").bind(i + 1, id, tipoId))
      );
    }
    return json(await tipoComItens(env, tipoId));
  });
}
