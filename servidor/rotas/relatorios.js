/**
 * rotas/relatorios.js | Criar, listar, obter e editar a identificação dos
 * relatórios. Preenchimento, fotos e ciclo ficam em arquivos próprios.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { texto, textos, numero, opcao, dataIso, idDaRota, erroCampo, idLocal, pagina } from "../validar.js";
import { stmtAtualizar, padraoLike, jaGravado } from "../db.js";
import { exigirPermissao } from "../permissoes-tablet.js";
import { relatorioEditavel, relatorioCompleto, tocar, reenvioSemHistorico } from "../relatorio-base.js";

const STATUS = ["em_andamento", "enviado", "recebido", "orcado"];
const POR_PAGINA = 50;

const FROM_LISTA = `FROM relatorios r
  JOIN equipamentos e ON e.id = r.equipamento_id
  JOIN clientes c ON c.id = e.cliente_id`;

const SELECT_LISTA = `SELECT r.id, r.numero_os, r.status, r.criado_em, r.atualizado_em, r.enviado_em, r.visto_escritorio_em,
    c.id AS cliente_id, c.nome AS cliente_nome,
    e.id AS equipamento_id, e.fabricante, e.modelo, e.numero_serie, e.tag,
    (SELECT nome FROM tecnicos WHERE id = r.criado_por) AS criado_por_nome,
    (SELECT nome FROM tecnicos WHERE id = r.atualizado_por) AS atualizado_por_nome,
    (SELECT nome FROM tecnicos WHERE id = r.enviado_por) AS enviado_por_nome`;

const COLUNAS_BUSCA = ["r.numero_os", "r.defeito_relatado", "r.observacoes", "c.nome", "e.fabricante", "e.modelo", "e.numero_serie", "e.tag"];

// Os filtros de data são dias de Brasília (UTC−3, sem horário de verão
// desde 2019). criado_em é UTC: 00:00 em Brasília = 03:00 UTC.
const inicioDoDiaBrasilia = (dia) => `${dia}T03:00:00.000Z`;
function diaSeguinte(dia) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const idDaQuery = (p, campo) => numero({ [campo]: Number(p[campo]) }, campo, { inteiro: true, min: 1 });

function filtros(url, sessao) {
  const p = Object.fromEntries(url.searchParams);
  const where = [];
  const params = [];
  if (p.status) {
    where.push("r.status = ?");
    params.push(opcao(p, "status", STATUS));
  }
  if (p.cliente_id) {
    where.push("c.id = ?");
    params.push(idDaQuery(p, "cliente_id"));
  }
  if (p.os && p.os.trim()) {
    where.push("r.numero_os = ?");
    params.push(p.os.trim());
  }
  if (p.tecnico_id) {
    const t = idDaQuery(p, "tecnico_id");
    where.push("(r.criado_por = ? OR r.enviado_por = ? OR EXISTS (SELECT 1 FROM relatorio_itens i WHERE i.relatorio_id = r.id AND i.atualizado_por = ?))");
    params.push(t, t, t);
  }
  if (p.de) {
    where.push("r.criado_em >= ?");
    params.push(inicioDoDiaBrasilia(dataIso(p, "de")));
  }
  if (p.ate) {
    where.push("r.criado_em < ?");
    params.push(inicioDoDiaBrasilia(diaSeguinte(dataIso(p, "ate"))));
  }
  if (p.q && p.q.trim()) {
    const padrao = padraoLike(p.q.trim());
    where.push(`(${COLUNAS_BUSCA.map((col) => `${col} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
    params.push(...COLUNAS_BUSCA.map(() => padrao));
  }
  // Tablet sem permissão de histórico só enxerga o que está em andamento.
  if (sessao.tipo === "tablet" && !sessao.permissoes.ver_historico) where.push("r.status = 'em_andamento'");
  return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", params };
}

export function registrar(add) {
  // Registrada ANTES de /api/relatorios/:id, senão ":id" capturaria "contagem".
  add("GET", "/api/relatorios/contagem", ["mod:relatorios"], async ({ env }) => {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM relatorios WHERE status = 'enviado' AND visto_escritorio_em IS NULL").first();
    return json({ nao_vistos: r.n });
  });

  add("GET", "/api/relatorios", ["mod:relatorios", "tablet"], async ({ env, url, sessao }) => {
    const { where, params } = filtros(url, sessao);
    const p = pagina(url);
    const [lista, total] = await env.DB.batch([
      env.DB.prepare(`${SELECT_LISTA} ${FROM_LISTA}${where} ORDER BY r.atualizado_em DESC, r.id DESC LIMIT ? OFFSET ?`)
        .bind(...params, POR_PAGINA, (p - 1) * POR_PAGINA),
      env.DB.prepare(`SELECT COUNT(*) AS total ${FROM_LISTA}${where}`).bind(...params),
    ]);
    return json({ relatorios: lista.results, total: total.results[0].total, pagina: p, por_pagina: POR_PAGINA });
  });

  add("POST", "/api/relatorios", ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const dados = await lerJson(ctx.request);
    const chaveLocal = idLocal(dados);
    const repetido = await jaGravado(env, "relatorios", chaveLocal);
    if (repetido) return json((await reenvioSemHistorico(env, ctx.sessao, repetido, repetido)) ?? (await relatorioCompleto(env, repetido)));

    const equipamentoId = numero(dados, "equipamento_id", { obrigatorio: true, inteiro: true, min: 1 });
    const numeroOs = texto(dados, "numero_os", { obrigatorio: true, max: 30 });
    const defeito = texto(dados, "defeito_relatado", { max: 2000 });
    const equipamento = await env.DB.prepare("SELECT id, tipo_id FROM equipamentos WHERE id = ?").bind(equipamentoId).first();
    if (!equipamento) throw erroCampo("equipamento_id", "equipamento não encontrado");

    // Relatório, cópia do checklist e evento numa transação só: nunca existe
    // relatório sem checklist (o /enviar passaria sem item nenhum). Os passos
    // 2 e 3 acham o relatório pelo id_local; sem id_local do tablet, o
    // servidor gera um. Num reenvio simultâneo, o INSERT não faz nada e os
    // NOT EXISTS impedem copiar o checklist ou registrar o evento duas vezes.
    const chave = chaveLocal ?? crypto.randomUUID();
    const agora = agoraIso();
    const [inserido] = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO relatorios (id_local, numero_os, equipamento_id, tipo_id, defeito_relatado, status, criado_por, criado_em, atualizado_por, atualizado_em)
         VALUES (?, ?, ?, ?, ?, 'em_andamento', ?, ?, ?, ?) ON CONFLICT(id_local) DO NOTHING RETURNING id`
      ).bind(chave, numeroOs, equipamento.id, equipamento.tipo_id, defeito, tecnico.id, agora, tecnico.id, agora),
      // Cópia do checklist: o relatório fica imune a mudanças futuras no modelo.
      env.DB.prepare(
        `INSERT INTO relatorio_itens (relatorio_id, secao, ordem, rotulo, formato, unidade, referencia)
         SELECT r.id, i.secao, i.ordem, i.rotulo, i.formato, i.unidade, i.referencia
         FROM relatorios r JOIN itens_checklist i ON i.tipo_id = r.tipo_id AND i.ativo = 1
         WHERE r.id_local = ? AND NOT EXISTS (SELECT 1 FROM relatorio_itens x WHERE x.relatorio_id = r.id)
         ORDER BY i.ordem, i.id`
      ).bind(chave),
      env.DB.prepare(
        `INSERT INTO eventos (relatorio_id, ator_tipo, ator_id, acao, detalhe, criado_em)
         SELECT r.id, 'tecnico', ?, 'criado', NULL, ? FROM relatorios r
         WHERE r.id_local = ? AND NOT EXISTS (SELECT 1 FROM eventos e WHERE e.relatorio_id = r.id AND e.acao = 'criado')`
      ).bind(tecnico.id, agora, chave),
    ]);
    const novo = inserido.results[0];
    // Dois reenvios simultâneos: o outro gravou primeiro.
    if (!novo) return json(await relatorioCompleto(env, await jaGravado(env, "relatorios", chave)));
    return json(await relatorioCompleto(env, novo.id), 201);
  });

  add("GET", "/api/relatorios/:id", ["mod:relatorios", "tablet"], async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const r = await relatorioCompleto(env, id);
    if (r.status !== "em_andamento") exigirPermissao(sessao, "ver_historico");
    if (sessao.tipo === "escritorio" && r.status !== "em_andamento" && !r.visto_escritorio_em) {
      r.visto_escritorio_em = agoraIso();
      await env.DB.prepare("UPDATE relatorios SET visto_escritorio_em = ? WHERE id = ? AND visto_escritorio_em IS NULL")
        .bind(r.visto_escritorio_em, id)
        .run();
    }
    return json(r);
  });

  add("PATCH", "/api/relatorios/:id", ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const id = idDaRota(ctx.params.id);
    await relatorioEditavel(env, id);
    const valores = textos(
      await lerJson(ctx.request),
      { numero_os: { obrigatorio: true, max: 30 }, defeito_relatado: { max: 2000 }, observacoes: { max: 4000 } },
      { parcial: true }
    );
    await env.DB.batch([stmtAtualizar(env, "relatorios", id, valores), tocar(env, id, tecnico.id)]);
    return json({ ok: true });
  });
}
