/**
 * rotas/caixa-dias.js | Abertura e fechamento do caixa por dia (só o admin).
 * Ao abrir e ao fechar, o admin informa o dinheiro contado; o esperado é o
 * saldo do sistema naquele momento, e a diferença (contado − esperado) fica
 * na resposta. Só um dia fica aberto por vez. Reabrir vale só para o dia mais
 * recente e fica registrado em caixa_eventos. As regras ficam também no WHERE
 * da própria escrita: duplo clique ou PC e celular ao mesmo tempo não fecham
 * nem reabrem duas vezes, e o evento só é gravado quando algo mudou.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { idDaRota, pagina } from "../validar.js";
import { primeiroOu404 } from "../db.js";
import { hojeBrasilia, lerContado, reais, dataBr } from "../caixa-regras.js";
import { saldoAtual, diaAberto, gravarComEvento, ID_DO_INSERT, SQL_SALDO } from "../caixa-db.js";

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
const ultimoDia = (env) => env.DB.prepare("SELECT id FROM caixa_dias ORDER BY data DESC LIMIT 1").first();

/** Há um dia aberto: o 409 de abrir (hoje já aberto ou um dia anterior esquecido aberto), ou null. */
async function impedeAbrir(env, hoje) {
  const aberto = await diaAberto(env);
  if (!aberto) return null;
  return aberto.data === hoje
    ? conflito("O caixa de hoje já está aberto.", "dia_ja_aberto")
    : conflito(`O caixa de ${dataBr(aberto.data)} ficou aberto. Feche aquele dia antes de abrir o de hoje.`, "dia_anterior_aberto");
}

/** Por que este dia não pode ser reaberto agora (o 409), ou null se pode. */
async function impedeReabrir(env, dia) {
  if ((await ultimoDia(env)).id !== dia.id) return conflito("Só dá para reabrir o dia mais recente.", "nao_e_o_ultimo_dia");
  if (!dia.fechado_em) return conflito("Este dia já está aberto.", "dia_ja_aberto");
  const aberto = await diaAberto(env);
  if (aberto) return conflito(`O caixa de ${dataBr(aberto.data)} ficou aberto. Feche aquele dia antes de reabrir este.`, "dia_anterior_aberto");
  return null;
}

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
    const impede = await impedeAbrir(env, hoje);
    if (impede) throw impede;
    if (await diaDaData(env, hoje)) throw conflito("O caixa de hoje já foi fechado. Para mexer nele, reabra o dia.", "dia_ja_fechado");
    const esperado = await saldoAtual(env);
    let inserido;
    try {
      // O dia e o evento no mesmo batch: o UNIQUE da data desfaz os dois. O
      // NOT EXISTS barra abrir enquanto outro pedido reabriu um dia no meio.
      inserido = await gravarComEvento(
        env,
        env.DB.prepare(
          `INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em)
           SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM caixa_dias WHERE fechado_em IS NULL) RETURNING id`
        ).bind(hoje, esperado, contado, sessao.refId, agoraIso()),
        { alvo: "dia", alvoId: ID_DO_INSERT, acao: "aberto", detalhe: `contado ${reais(contado)} · esperado ${reais(esperado)}`, usuarioId: sessao.refId }
      );
    } catch (erro) {
      // Dois cliques ao mesmo tempo: o segundo bate no UNIQUE da data.
      if (/UNIQUE/.test(erro?.message)) throw conflito("O caixa de hoje já está aberto.", "dia_ja_aberto");
      throw erro;
    }
    if (inserido.results.length === 0) throw (await impedeAbrir(env, hoje)) ?? conflito("O caixa de hoje já está aberto.", "dia_ja_aberto");
    return json(await buscarDia(env, inserido.results[0].id), 201);
  });

  add("POST", "/api/caixa/dia/fechar", ADMIN, async ({ request, env, sessao }) => {
    const contado = lerContado(await lerJson(request));
    const aberto = await diaAberto(env);
    if (!aberto) throw conflito("Não há caixa aberto para fechar.", "sem_dia_aberto");
    const esperado = await saldoAtual(env);
    // O saldo é conferido de novo na gravação: um pagamento que entrou no meio
    // deixaria o esperado gravado errado.
    const fechou = await gravarComEvento(
      env,
      env.DB.prepare(
        `UPDATE caixa_dias SET fechamento_esperado = ?, fechamento_contado = ?, fechado_por = ?, fechado_em = ?
         WHERE id = ? AND fechado_em IS NULL AND (${SQL_SALDO}) = ?`
      ).bind(esperado, contado, sessao.refId, agoraIso(), aberto.id, esperado),
      { alvo: "dia", alvoId: aberto.id, acao: "fechado", detalhe: `contado ${reais(contado)} · esperado ${reais(esperado)}`, usuarioId: sessao.refId }
    );
    if (fechou.meta.changes === 0) {
      // Outro pedido fechou o dia, ou pagou/estornou algo, entre a leitura e a gravação.
      if ((await diaAberto(env))?.id !== aberto.id) throw conflito("Não há caixa aberto para fechar.", "sem_dia_aberto");
      throw conflito("O saldo mudou enquanto você fechava o caixa. Confira e feche de novo.", "saldo_mudou");
    }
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
    const impede = await impedeReabrir(env, dia);
    if (impede) throw impede;
    const reabriu = await gravarComEvento(
      env,
      env.DB.prepare(
        `UPDATE caixa_dias SET fechamento_esperado = NULL, fechamento_contado = NULL, fechado_por = NULL, fechado_em = NULL, reaberturas = reaberturas + 1
         WHERE id = ? AND fechado_em IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM caixa_dias WHERE fechado_em IS NULL)
           AND id = (SELECT id FROM caixa_dias ORDER BY data DESC LIMIT 1)`
      ).bind(id),
      { alvo: "dia", alvoId: id, acao: "reaberto", detalhe: `estava fechado com ${reais(dia.fechamento_contado)}`, usuarioId: sessao.refId }
    );
    // O estado mudou entre a leitura e a gravação: relê para dizer o porquê.
    if (reabriu.meta.changes === 0) throw (await impedeReabrir(env, await buscarDia(env, id))) ?? conflito("Este dia já está aberto.", "dia_ja_aberto");
    return json(await buscarDia(env, id));
  });
}
