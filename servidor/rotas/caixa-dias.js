/**
 * rotas/caixa-dias.js | Abertura e fechamento do caixa por dia (só o admin).
 * Ao abrir e ao fechar, o admin informa o dinheiro contado; o esperado é o
 * saldo do sistema naquele momento, e a diferença (contado − esperado) fica
 * na resposta. Só um dia fica aberto por vez. Reabrir vale só para o dia mais
 * recente e fica registrado em caixa_eventos.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { idDaRota, pagina } from "../validar.js";
import { primeiroOu404 } from "../db.js";
import { hojeBrasilia, lerContado, reais, dataBr } from "../caixa-regras.js";
import { saldoAtual, diaAberto, stmtEvento } from "../caixa-db.js";

const ADMIN = ["admin"];
const POR_PAGINA = 30;
const CAMPOS = `d.id, d.data, d.abertura_esperado, d.abertura_contado, d.aberto_em, ua.nome AS aberto_por_nome,
  d.fechamento_esperado, d.fechamento_contado, d.fechado_em, uf.nome AS fechado_por_nome, d.reaberturas`;
const DE = `FROM caixa_dias d
  JOIN usuarios_escritorio ua ON ua.id = d.aberto_por
  LEFT JOIN usuarios_escritorio uf ON uf.id = d.fechado_por`;

/** O dia com as diferenças (contado − esperado); a do fechamento é null enquanto o dia está aberto. */
const comDiferencas = (d) => ({
  ...d,
  abertura_diferenca: d.abertura_contado - d.abertura_esperado,
  fechamento_diferenca: d.fechado_em ? d.fechamento_contado - d.fechamento_esperado : null,
});

const buscarDia = async (env, id) =>
  comDiferencas(await primeiroOu404(env, `SELECT ${CAMPOS} ${DE} WHERE d.id = ?`, [id], "Dia não encontrado."));

const conflito = (mensagem, codigo) => new ErroHttp(409, mensagem, { codigo });
const diaDaData = (env, data) => env.DB.prepare("SELECT id FROM caixa_dias WHERE data = ?").bind(data).first();

export function registrar(add) {
  add("GET", "/api/caixa/dia", ADMIN, async ({ env }) => {
    const hoje = hojeBrasilia();
    const linha = (await diaAberto(env)) ?? (await diaDaData(env, hoje));
    return json({ hoje, saldo: await saldoAtual(env), dia: linha ? await buscarDia(env, linha.id) : null });
  });

  add("POST", "/api/caixa/dia/abrir", ADMIN, async ({ request, env, sessao }) => {
    const contado = lerContado(await lerJson(request));
    const hoje = hojeBrasilia();
    const aberto = await diaAberto(env);
    if (aberto) {
      throw aberto.data === hoje
        ? conflito("O caixa de hoje já está aberto.", "dia_ja_aberto")
        : conflito(`O caixa de ${dataBr(aberto.data)} ficou aberto. Feche aquele dia antes de abrir o de hoje.`, "dia_anterior_aberto");
    }
    if (await diaDaData(env, hoje)) throw conflito("O caixa de hoje já foi fechado. Para mexer nele, reabra o dia.", "dia_ja_fechado");
    const esperado = await saldoAtual(env);
    let novo;
    try {
      novo = await env.DB.prepare(
        "INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em) VALUES (?, ?, ?, ?, ?) RETURNING id"
      ).bind(hoje, esperado, contado, sessao.refId, agoraIso()).first();
    } catch (erro) {
      // Dois cliques ao mesmo tempo: o segundo bate no UNIQUE da data.
      if (/UNIQUE/.test(erro?.message)) throw conflito("O caixa de hoje já está aberto.", "dia_ja_aberto");
      throw erro;
    }
    await stmtEvento(env, { alvo: "dia", alvoId: novo.id, acao: "aberto", detalhe: `contado ${reais(contado)} · esperado ${reais(esperado)}`, usuarioId: sessao.refId }).run();
    return json(await buscarDia(env, novo.id), 201);
  });

  add("POST", "/api/caixa/dia/fechar", ADMIN, async ({ request, env, sessao }) => {
    const contado = lerContado(await lerJson(request));
    const aberto = await diaAberto(env);
    if (!aberto) throw conflito("Não há caixa aberto para fechar.", "sem_dia_aberto");
    const esperado = await saldoAtual(env);
    await env.DB.batch([
      env.DB.prepare("UPDATE caixa_dias SET fechamento_esperado = ?, fechamento_contado = ?, fechado_por = ?, fechado_em = ? WHERE id = ? AND fechado_em IS NULL")
        .bind(esperado, contado, sessao.refId, agoraIso(), aberto.id),
      stmtEvento(env, { alvo: "dia", alvoId: aberto.id, acao: "fechado", detalhe: `contado ${reais(contado)} · esperado ${reais(esperado)}`, usuarioId: sessao.refId }),
    ]);
    return json(await buscarDia(env, aberto.id));
  });

  add("GET", "/api/caixa/dias", ADMIN, async ({ env, url }) => {
    const p = pagina(url);
    const [lista, total] = await env.DB.batch([
      env.DB.prepare(`SELECT ${CAMPOS} ${DE} ORDER BY d.data DESC LIMIT ${POR_PAGINA} OFFSET ${(p - 1) * POR_PAGINA}`),
      env.DB.prepare("SELECT COUNT(*) AS total FROM caixa_dias"),
    ]);
    return json({ dias: lista.results.map(comDiferencas), total: total.results[0].total, pagina: p, por_pagina: POR_PAGINA });
  });

  add("POST", "/api/caixa/dias/:id/reabrir", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const dia = await buscarDia(env, id);
    const ultimo = await env.DB.prepare("SELECT id FROM caixa_dias ORDER BY data DESC LIMIT 1").first();
    if (ultimo.id !== id) throw conflito("Só dá para reabrir o dia mais recente.", "nao_e_o_ultimo_dia");
    if (!dia.fechado_em) throw conflito("Este dia já está aberto.", "dia_ja_aberto");
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE caixa_dias SET fechamento_esperado = NULL, fechamento_contado = NULL, fechado_por = NULL, fechado_em = NULL, reaberturas = reaberturas + 1 WHERE id = ?"
      ).bind(id),
      stmtEvento(env, { alvo: "dia", alvoId: id, acao: "reaberto", detalhe: `estava fechado com ${reais(dia.fechamento_contado)}`, usuarioId: sessao.refId }),
    ]);
    return json(await buscarDia(env, id));
  });
}
