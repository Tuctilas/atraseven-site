/**
 * rotas/equipamentos.js | Redutores de cada cliente e o histórico de
 * relatórios de cada equipamento.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { textos, numero, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { exigirPermissao } from "../permissoes-tablet.js";
import { stmtAtualizar, primeiroOu404 } from "../db.js";

const REGRAS = {
  fabricante: { max: 80 },
  modelo: { max: 80 },
  numero_serie: { max: 80 },
  tag: { max: 80 },
  observacoes: { max: 2000 },
};

const SELECT_EQUIPAMENTO = `SELECT e.id, e.cliente_id, e.tipo_id, e.fabricante, e.modelo, e.numero_serie, e.tag,
    e.observacoes, e.criado_em, e.atualizado_em, c.nome AS cliente_nome, t.nome AS tipo_nome
  FROM equipamentos e
  JOIN clientes c ON c.id = e.cliente_id
  JOIN tipos_redutor t ON t.id = e.tipo_id`;

const buscar = (env, id) =>
  primeiroOu404(env, `${SELECT_EQUIPAMENTO} WHERE e.id = ?`, [id], "Equipamento não encontrado.");

async function tipoAtivo(env, dados) {
  const tipoId = numero(dados, "tipo_id", { obrigatorio: true, inteiro: true, min: 1 });
  const tipo = await env.DB.prepare("SELECT id FROM tipos_redutor WHERE id = ? AND ativo = 1").bind(tipoId).first();
  if (!tipo) throw erroCampo("tipo_id", "tipo de redutor não encontrado ou inativo");
  return tipoId;
}

export function registrar(add) {
  add("GET", "/api/equipamentos", ["escritorio", "tablet"], async ({ env, url }) => {
    const bruto = url.searchParams.get("cliente_id");
    const clienteId = numero({ cliente_id: bruto === null ? null : Number(bruto) }, "cliente_id", { obrigatorio: true, inteiro: true, min: 1 });
    const { results } = await env.DB.prepare(`${SELECT_EQUIPAMENTO} WHERE e.cliente_id = ? ORDER BY e.tag, e.modelo, e.id`)
      .bind(clienteId)
      .all();
    return json(results);
  });

  add("GET", "/api/equipamentos/:id", ["escritorio", "tablet"], async ({ env, params }) => json(await buscar(env, idDaRota(params.id))));

  add("GET", "/api/equipamentos/:id/historico", ["mod:relatorios", "tablet"], async ({ env, params, sessao }) => {
    exigirPermissao(sessao, "ver_historico");
    const id = idDaRota(params.id);
    await buscar(env, id);
    const { results } = await env.DB.prepare(
      `SELECT id, numero_os, status, defeito_relatado, criado_em, enviado_em
       FROM relatorios WHERE equipamento_id = ? ORDER BY criado_em DESC, id DESC`
    ).bind(id).all();
    return json(results);
  });

  add("POST", "/api/equipamentos", ["mod:clientes", "tablet"], async ({ request, env, sessao }) => {
    exigirPermissao(sessao, "cadastrar_equipamentos");
    const dados = await lerJson(request);
    const clienteId = numero(dados, "cliente_id", { obrigatorio: true, inteiro: true, min: 1 });
    const cliente = await env.DB.prepare("SELECT id FROM clientes WHERE id = ?").bind(clienteId).first();
    if (!cliente) throw erroCampo("cliente_id", "cliente não encontrado");
    const tipoId = await tipoAtivo(env, dados);
    const v = textos(dados, REGRAS);
    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO equipamentos (cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, observacoes, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
    ).bind(clienteId, tipoId, v.fabricante, v.modelo, v.numero_serie, v.tag, v.observacoes, agora, agora).first();
    return json(await buscar(env, novo.id), 201);
  });

  add("PATCH", "/api/equipamentos/:id", ["mod:clientes"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscar(env, id);
    const dados = await lerJson(request);
    const valores = textos(dados, REGRAS, { parcial: true });
    if (presente(dados, "tipo_id")) valores.tipo_id = await tipoAtivo(env, dados);
    exigirAlgo(valores);
    valores.atualizado_em = agoraIso();
    await stmtAtualizar(env, "equipamentos", id, valores).run();
    return json(await buscar(env, id));
  });
}
