/**
 * rotas/caixa-lancamentos.js | Entradas e saídas do caixa (só o admin).
 * Lançamento a vencer muda à vontade. Pagar (baixa ou criar já pago) exige
 * o caixa de hoje aberto. Pago: só muda descrição, categoria, cliente,
 * forma, vencimento e observação; valor e tipo, e excluir, só depois de
 * estornar. Pago num dia de caixa já fechado fica travado até reabrir o dia.
 * O cliente vem do cadastro (só leitura). Tudo vai para caixa_eventos.
 * Cada regra é conferida antes e repetida no WHERE da própria escrita, com o
 * evento no mesmo batch: se outro pedido mudou o lançamento ou o dia no meio
 * (duplo clique, PC e celular), a escrita não acha a linha, nada é gravado e
 * a resposta é 409 com o motivo relido do banco.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { texto, opcao, booleano, presente, dataIso, numero, idDaRota, pagina, erroCampo } from "../validar.js";
import { stmtAtualizar } from "../db.js";
import { TIPOS, FORMAS, hojeBrasilia, periodoDoMes, situacaoVisivel, reais, lerCentavos } from "../caixa-regras.js";
import { exigirDiaDeHoje, gravarComEvento, ID_DO_INSERT } from "../caixa-db.js";

const ADMIN = ["admin"];
const POR_PAGINA = 50;
const SITUACOES = ["pago", "a_vencer", "vencido"];
const MAX_ID = 9_999_999_999;

const SELECT = `SELECT l.id, l.tipo, l.descricao, l.valor, l.categoria_id, c.nome AS categoria_nome,
  l.cliente_id, cl.nome AS cliente_nome, cl.cnpj AS cliente_cnpj, l.forma, l.vencimento, l.situacao, l.pago_em,
  l.dia_id, d.fechado_em AS dia_fechado_em, l.observacao, l.criado_em, l.atualizado_em
  FROM caixa_lancamentos l
  JOIN caixa_categorias c ON c.id = l.categoria_id
  LEFT JOIN clientes cl ON cl.id = l.cliente_id
  LEFT JOIN caixa_dias d ON d.id = l.dia_id`;

/** Linha do banco → resposta: situação que a tela mostra e "travado" (pago num dia já fechado). */
function paraResposta(linha, hoje) {
  const { dia_fechado_em: diaFechadoEm, ...resto } = linha;
  return { ...resto, situacao_visivel: situacaoVisivel(linha, hoje), travado: Boolean(diaFechadoEm) };
}

async function buscar(env, id) {
  const linha = await env.DB.prepare(`${SELECT} WHERE l.id = ?`).bind(id).first();
  if (!linha) throw new ErroHttp(404, "Lançamento não encontrado.");
  return paraResposta(linha, hojeBrasilia());
}

const conflito = (mensagem, codigo) => new ErroHttp(409, mensagem, { codigo });
const diaFechado = () => conflito("Este lançamento foi pago num dia de caixa já fechado. Reabra o dia para mexer nele.", "dia_fechado");
const jaPago = () => conflito("Lançamento já pago. Estorne antes de mudar o valor ou o tipo, ou de excluir.", "ja_pago");
const semDiaAberto = () => conflito("Abra o caixa de hoje antes de registrar um pagamento.", "sem_dia_aberto");
/** Lançamento pago num dia de caixa ainda aberto (a guarda das escritas em pagos). */
const PAGO_EM_DIA_ABERTO = "situacao = 'pago' AND dia_id IN (SELECT id FROM caixa_dias WHERE fechado_em IS NULL)";
const COLUNAS = "tipo, descricao, valor, categoria_id, cliente_id, forma, vencimento, situacao, pago_em, dia_id, observacao, criado_por, criado_em, atualizado_em";
const MARCAS = COLUNAS.split(", ").map(() => "?").join(", ");

/** Os campos do corpo. parcial (PATCH): só os que vieram, e o vencimento, se vier, não pode ser vazio. */
function lerCampos(dados, { parcial }) {
  const v = {};
  const ler = (campo, fazer) => {
    if (!parcial || presente(dados, campo)) v[campo] = fazer();
  };
  ler("tipo", () => opcao(dados, "tipo", TIPOS, { obrigatorio: true }));
  ler("descricao", () => texto(dados, "descricao", { obrigatorio: true, max: 120 }));
  ler("valor", () => lerCentavos(dados, "valor", { obrigatorio: true }));
  ler("categoria_id", () => numero(dados, "categoria_id", { obrigatorio: true, inteiro: true, min: 1, max: MAX_ID }));
  ler("cliente_id", () => numero(dados, "cliente_id", { inteiro: true, min: 1, max: MAX_ID }));
  ler("forma", () => opcao(dados, "forma", FORMAS));
  ler("vencimento", () => dataIso(dados, "vencimento", { obrigatorio: parcial }));
  ler("observacao", () => texto(dados, "observacao", { max: 500 }));
  return v;
}

/** A categoria precisa existir e ser do tipo do lançamento; para passar a usá-la, precisa estar ativa. */
async function conferirCategoria(env, categoriaId, tipo, { nova }) {
  const c = await env.DB.prepare("SELECT tipo, ativo FROM caixa_categorias WHERE id = ?").bind(categoriaId).first();
  if (!c) throw erroCampo("categoria_id", "categoria não encontrada");
  if (c.tipo !== tipo) throw erroCampo("categoria_id", c.tipo === "entrada" ? "categoria de entrada" : "categoria de saída");
  if (nova && c.ativo !== 1) throw erroCampo("categoria_id", "categoria desativada");
}

/** O cliente vem do cadastro: só confere que existe (null tira o cliente). */
async function conferirCliente(env, clienteId) {
  if (clienteId === null || clienteId === undefined) return;
  if (!(await env.DB.prepare("SELECT id FROM clientes WHERE id = ?").bind(clienteId).first())) throw erroCampo("cliente_id", "cliente não encontrado");
}

/** ?categoria= e ?cliente= da lista: id positivo ou 400. */
function idDoFiltro(q, campo) {
  if (!q[campo]) return null;
  if (!/^[1-9]\d{0,9}$/.test(q[campo])) throw erroCampo(campo, "deve ser um id");
  return Number(q[campo]);
}

export function registrar(add) {
  add("GET", "/api/caixa/lancamentos", ADMIN, async ({ env, url }) => {
    const q = Object.fromEntries(url.searchParams);
    const hoje = hojeBrasilia();
    const mes = periodoDoMes(hoje.slice(0, 7));
    const de = dataIso(q, "de") ?? mes.de;
    const ate = dataIso(q, "ate") ?? mes.ate;
    const filtros = ["COALESCE(l.pago_em, l.vencimento) BETWEEN ? AND ?"];
    const valores = [de, ate];
    const tipo = opcao(q, "tipo", TIPOS);
    if (tipo) {
      filtros.push("l.tipo = ?");
      valores.push(tipo);
    }
    const situacao = opcao(q, "situacao", SITUACOES);
    if (situacao === "pago") filtros.push("l.situacao = 'pago'");
    if (situacao === "a_vencer") {
      filtros.push("l.situacao = 'a_vencer' AND l.vencimento >= ?");
      valores.push(hoje);
    }
    if (situacao === "vencido") {
      filtros.push("l.situacao = 'a_vencer' AND l.vencimento < ?");
      valores.push(hoje);
    }
    for (const [campo, coluna] of [["categoria", "l.categoria_id"], ["cliente", "l.cliente_id"]]) {
      const id = idDoFiltro(q, campo);
      if (id) {
        filtros.push(`${coluna} = ?`);
        valores.push(id);
      }
    }
    const where = `WHERE ${filtros.join(" AND ")}`;
    const p = pagina(url);
    const [lista, totais] = await env.DB.batch([
      env.DB.prepare(`${SELECT} ${where} ORDER BY COALESCE(l.pago_em, l.vencimento) DESC, l.id DESC LIMIT ${POR_PAGINA} OFFSET ${(p - 1) * POR_PAGINA}`)
        .bind(...valores),
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN l.tipo = 'entrada' THEN l.valor END), 0) AS entradas,
          COALESCE(SUM(CASE WHEN l.tipo = 'saida' THEN l.valor END), 0) AS saidas
        FROM caixa_lancamentos l ${where}`
      ).bind(...valores),
    ]);
    const t = totais.results[0];
    return json({
      lancamentos: lista.results.map((l) => paraResposta(l, hoje)),
      total: t.total,
      totais: { entradas: t.entradas, saidas: t.saidas },
      de,
      ate,
      pagina: p,
      por_pagina: POR_PAGINA,
    });
  });

  add("POST", "/api/caixa/lancamentos", ADMIN, async ({ request, env, sessao }) => {
    const dados = await lerJson(request);
    const v = lerCampos(dados, { parcial: false });
    const pago = presente(dados, "pago") ? booleano(dados, "pago") : false;
    const hoje = hojeBrasilia();
    v.vencimento ??= hoje;
    await conferirCategoria(env, v.categoria_id, v.tipo, { nova: true });
    await conferirCliente(env, v.cliente_id);
    const dia = pago ? await exigirDiaDeHoje(env, hoje) : null;
    const agora = agoraIso();
    const valores = [
      v.tipo, v.descricao, v.valor, v.categoria_id, v.cliente_id, v.forma, v.vencimento,
      pago ? "pago" : "a_vencer", pago ? hoje : null, dia?.id ?? null, v.observacao, sessao.refId, agora, agora,
    ];
    // Pago: só entra se o dia ainda estiver aberto na hora de gravar.
    const inserir = pago
      ? env.DB.prepare(`INSERT INTO caixa_lancamentos (${COLUNAS}) SELECT ${MARCAS} FROM caixa_dias WHERE id = ? AND fechado_em IS NULL RETURNING id`)
        .bind(...valores, dia.id)
      : env.DB.prepare(`INSERT INTO caixa_lancamentos (${COLUNAS}) VALUES (${MARCAS}) RETURNING id`).bind(...valores);
    const detalhe = `${v.tipo === "entrada" ? "Entrada" : "Saída"} de ${reais(v.valor)}${pago ? " (paga)" : ""}`;
    const criado = await gravarComEvento(env, inserir, { alvo: "lancamento", alvoId: ID_DO_INSERT, acao: "criado", detalhe, usuarioId: sessao.refId });
    if (criado.results.length === 0) throw semDiaAberto();
    return json(await buscar(env, criado.results[0].id), 201);
  });

  add("PATCH", "/api/caixa/lancamentos/:id", ADMIN, async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.travado) throw diaFechado();
    const v = lerCampos(await lerJson(request), { parcial: true });
    if (Object.keys(v).length === 0) throw new ErroHttp(400, "Nada para salvar.");
    const mudou = (campo) => campo in v && v[campo] !== atual[campo];
    if (atual.situacao === "pago" && (mudou("valor") || mudou("tipo"))) throw jaPago();
    if (mudou("tipo") || mudou("categoria_id")) {
      await conferirCategoria(env, v.categoria_id ?? atual.categoria_id, v.tipo ?? atual.tipo, { nova: mudou("categoria_id") });
    }
    if (mudou("cliente_id")) await conferirCliente(env, v.cliente_id);
    const detalhe = mudou("valor") ? `${reais(atual.valor)} → ${reais(v.valor)}` : null;
    v.atualizado_em = agoraIso();
    const condicao = atual.situacao === "pago" ? PAGO_EM_DIA_ABERTO : "situacao = 'a_vencer'";
    const editou = await gravarComEvento(env, stmtAtualizar(env, "caixa_lancamentos", id, v, condicao), {
      alvo: "lancamento", alvoId: id, acao: "editado", detalhe, usuarioId: sessao.refId,
    });
    if (editou.meta.changes === 0) {
      const agora = await buscar(env, id);
      if (agora.travado) throw diaFechado();
      if (agora.situacao === "pago") throw jaPago();
      throw conflito("Este lançamento foi estornado enquanto você editava. Confira e salve de novo.", "lancamento_mudou");
    }
    return json(await buscar(env, id));
  });

  add("DELETE", "/api/caixa/lancamentos/:id", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.travado) throw diaFechado();
    if (atual.situacao === "pago") throw jaPago();
    const excluiu = await gravarComEvento(env, env.DB.prepare("DELETE FROM caixa_lancamentos WHERE id = ? AND situacao = 'a_vencer'").bind(id), {
      alvo: "lancamento", alvoId: id, acao: "excluido", detalhe: `${atual.descricao} · ${reais(atual.valor)}`, usuarioId: sessao.refId,
    });
    // Outro pedido já excluiu: o buscar responde 404. Foi pago no meio: 409.
    if (excluiu.meta.changes === 0) throw (await buscar(env, id)).travado ? diaFechado() : jaPago();
    return json({ ok: true });
  });

  add("POST", "/api/caixa/lancamentos/:id/baixa", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.situacao === "pago") throw conflito("Este lançamento já está pago.", "ja_pago");
    const hoje = hojeBrasilia();
    const dia = await exigirDiaDeHoje(env, hoje);
    const pagou = await gravarComEvento(
      env,
      env.DB.prepare(
        `UPDATE caixa_lancamentos SET situacao = 'pago', pago_em = ?, dia_id = ?, atualizado_em = ?
         WHERE id = ? AND situacao = 'a_vencer' AND EXISTS (SELECT 1 FROM caixa_dias WHERE id = ? AND fechado_em IS NULL)`
      ).bind(hoje, dia.id, agoraIso(), id, dia.id),
      { alvo: "lancamento", alvoId: id, acao: "baixa", detalhe: reais(atual.valor), usuarioId: sessao.refId }
    );
    if (pagou.meta.changes === 0) {
      if ((await buscar(env, id)).situacao === "pago") throw conflito("Este lançamento já está pago.", "ja_pago");
      await exigirDiaDeHoje(env, hoje);
      throw semDiaAberto();
    }
    return json(await buscar(env, id));
  });

  add("POST", "/api/caixa/lancamentos/:id/estorno", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.situacao !== "pago") throw conflito("Este lançamento ainda não foi pago.", "nao_pago");
    if (atual.travado) throw diaFechado();
    const estornou = await gravarComEvento(
      env,
      env.DB.prepare(`UPDATE caixa_lancamentos SET situacao = 'a_vencer', pago_em = NULL, dia_id = NULL, atualizado_em = ? WHERE id = ? AND ${PAGO_EM_DIA_ABERTO}`)
        .bind(agoraIso(), id),
      { alvo: "lancamento", alvoId: id, acao: "estorno", detalhe: reais(atual.valor), usuarioId: sessao.refId }
    );
    if (estornou.meta.changes === 0) {
      if ((await buscar(env, id)).situacao !== "pago") throw conflito("Este lançamento ainda não foi pago.", "nao_pago");
      throw diaFechado();
    }
    return json(await buscar(env, id));
  });
}
