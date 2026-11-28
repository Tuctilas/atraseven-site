/**
 * rotas/relatorios.js | Criar, listar, obter e editar a identificação dos
 * relatórios. Preenchimento, fotos e ciclo ficam em arquivos próprios.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { texto, textos, numero, opcao, dataIso, idDaRota, erroCampo, idLocal, pagina } from "../validar.js";
import { stmtAtualizar, padraoLike, jaGravado } from "../db.js";
import { relatorioEditavel, relatorioCompleto, tocar, evento } from "../relatorio-base.js";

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

function filtros(url) {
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
  return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", params };
}

export function registrar(add) {
  // Registrada ANTES de /api/relatorios/:id, senão ":id" capturaria "contagem".
  add("GET", "/api/relatorios/contagem", ["escritorio"], async ({ env }) => {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM relatorios WHERE status = 'enviado' AND visto_escritorio_em IS NULL").first();
    return json({ nao_vistos: r.n });
  });

  add("GET", "/api/relatorios", ["escritorio", "tablet"], async ({ env, url }) => {
    const { where, params } = filtros(url);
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
    if (repetido) return json(await relatorioCompleto(env, repetido));

    const equipamentoId = numero(dados, "equipamento_id", { obrigatorio: true, inteiro: true, min: 1 });
    const numeroOs = texto(dados, "numero_os", { obrigatorio: true, max: 30 });
    const defeito = texto(dados, "defeito_relatado", { max: 2000 });
    const equipamento = await env.DB.prepare("SELECT id, tipo_id FROM equipamentos WHERE id = ?").bind(equipamentoId).first();
    if (!equipamento) throw erroCampo("equipamento_id", "equipamento não encontrado");

    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO relatorios (id_local, numero_os, equipamento_id, tipo_id, defeito_relatado, status, criado_por, criado_em, atualizado_por, atualizado_em)
       VALUES (?, ?, ?, ?, ?, 'em_andamento', ?, ?, ?, ?) ON CONFLICT(id_local) DO NOTHING RETURNING id`
    ).bind(chaveLocal, numeroOs, equipamento.id, equipamento.tipo_id, defeito, tecnico.id, agora, tecnico.id, agora).first();
    // Dois reenvios simultâneos: o outro gravou primeiro.
    if (!novo) return json(await relatorioCompleto(env, await jaGravado(env, "relatorios", chaveLocal)));

    try {
      // Cópia do checklist: o relatório fica imune a mudanças futuras no modelo.
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO relatorio_itens (relatorio_id, secao, ordem, rotulo, formato, unidade, referencia)
           SELECT ?, secao, ordem, rotulo, formato, unidade, referencia FROM itens_checklist
           WHERE tipo_id = ? AND ativo = 1 ORDER BY ordem, id`
        ).bind(novo.id, equipamento.tipo_id),
        evento(env, novo.id, "tecnico", tecnico.id, "criado"),
      ]);
    } catch (erro) {
      await env.DB.prepare("DELETE FROM relatorios WHERE id = ?").bind(novo.id).run();
      throw erro;
    }
    return json(await relatorioCompleto(env, novo.id), 201);
  });

  add("GET", "/api/relatorios/:id", ["escritorio", "tablet"], async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const r = await relatorioCompleto(env, id);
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
