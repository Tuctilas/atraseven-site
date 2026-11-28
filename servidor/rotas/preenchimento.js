/**
 * rotas/preenchimento.js | O que o técnico preenche no relatório:
 * respostas do checklist, peças e horas. Cada campo é salvo sozinho
 * (vale a última gravação), o que permite vários técnicos no mesmo
 * relatório sem um apagar o trabalho do outro.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, numero, opcao, dataIso, presente, idDaRota, erroCampo, idLocal } from "../validar.js";
import { stmtAtualizar, jaGravado } from "../db.js";
import { relatorioEditavel, tocar, reenvioSemHistorico, CONSULTA_PECAS, CONSULTA_HORAS } from "../relatorio-base.js";

const ESTADOS = ["ok", "atencao", "substituir", "na"];
const SITUACOES = ["trocada", "necessaria"];
const CAMPO_DO_FORMATO = { estado: "valor_estado", medida: "valor_numero", texto: "valor_texto" };

function lerValor(dados, formato) {
  if (formato === "estado") return opcao(dados, "valor_estado", ESTADOS);
  if (formato === "medida") return numero(dados, "valor_numero");
  return texto(dados, "valor_texto", { max: 2000 });
}

function lerPeca(dados, parcial) {
  const v = {};
  if (!parcial || presente(dados, "descricao")) v.descricao = texto(dados, "descricao", { obrigatorio: true, max: 200 });
  if (!parcial || presente(dados, "quantidade")) v.quantidade = numero(dados, "quantidade", { obrigatorio: true, min: 0.01, max: 100000 });
  if (!parcial || presente(dados, "situacao")) v.situacao = opcao(dados, "situacao", SITUACOES, { obrigatorio: true });
  return v;
}

async function lerHora(env, dados, parcial) {
  const v = {};
  if (!parcial || presente(dados, "tecnico_id")) {
    v.tecnico_id = numero(dados, "tecnico_id", { obrigatorio: true, inteiro: true, min: 1 });
    const t = await env.DB.prepare("SELECT 1 FROM tecnicos WHERE id = ? AND ativo = 1").bind(v.tecnico_id).first();
    if (!t) throw erroCampo("tecnico_id", "técnico não encontrado ou inativo");
  }
  if (!parcial || presente(dados, "data")) v.data = dataIso(dados, "data", { obrigatorio: true });
  if (!parcial || presente(dados, "horas")) v.horas = numero(dados, "horas", { obrigatorio: true, min: 0.25, max: 24, passo: 0.25 });
  if (!parcial || presente(dados, "atividade")) v.atividade = texto(dados, "atividade", { max: 200 });
  return v;
}

/**
 * POST / PATCH / DELETE de uma lista do relatório (peças, horas).
 * carimbo(tecnico, agora, criando) devolve as colunas de auditoria.
 */
function registrarLista(add, { caminho, tabela, ler, consulta, carimbo }) {
  const base = `/api/relatorios/:id/${caminho}`;

  add("POST", base, ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const id = idDaRota(ctx.params.id);
    const dados = await lerJson(ctx.request);
    const chaveLocal = idLocal(dados);
    const devolver = async (subId, status) => json(await env.DB.prepare(`${consulta} WHERE x.id = ?`).bind(subId).first(), status);

    // Reenvio da fila: devolve o que já foi gravado, mesmo que o relatório
    // tenha sido enviado depois (sem "ver histórico", só { id, status }).
    const repetido = await jaGravado(env, tabela, chaveLocal, id);
    if (repetido) {
      const resumo = await reenvioSemHistorico(env, ctx.sessao, id, repetido);
      return resumo ? json(resumo) : devolver(repetido, 200);
    }

    await relatorioEditavel(env, id);
    const valores = {
      ...(await ler(env, dados, false)),
      ...carimbo(tecnico, agoraIso(), true),
      relatorio_id: id,
      id_local: chaveLocal,
    };
    const colunas = Object.keys(valores);
    const [inserido] = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO ${tabela} (${colunas.join(", ")}) VALUES (${colunas.map(() => "?").join(", ")})
         ON CONFLICT(id_local) DO NOTHING RETURNING id`
      ).bind(...colunas.map((col) => valores[col])),
      tocar(env, id, tecnico.id),
    ]);
    const novo = inserido.results[0];
    if (!novo) return devolver(await jaGravado(env, tabela, chaveLocal, id), 200);
    return devolver(novo.id, 201);
  });

  async function carregar(ctx) {
    const { tecnico } = ctx;
    const id = idDaRota(ctx.params.id);
    const subId = idDaRota(ctx.params.sub_id);
    await relatorioEditavel(ctx.env, id);
    const existe = await ctx.env.DB.prepare(`SELECT id FROM ${tabela} WHERE id = ? AND relatorio_id = ?`).bind(subId, id).first();
    if (!existe) throw new ErroHttp(404, "Não encontrado.");
    return { tecnico, id, subId };
  }

  add("PATCH", `${base}/:sub_id`, ["tablet"], async (ctx) => {
    const { env } = ctx;
    const { tecnico, id, subId } = await carregar(ctx);
    const valores = await ler(env, await lerJson(ctx.request), true);
    if (Object.keys(valores).length === 0) throw new ErroHttp(400, "Nada para salvar.");
    Object.assign(valores, carimbo(tecnico, agoraIso(), false));
    await env.DB.batch([stmtAtualizar(env, tabela, subId, valores), tocar(env, id, tecnico.id)]);
    return json(await env.DB.prepare(`${consulta} WHERE x.id = ?`).bind(subId).first());
  });

  add("DELETE", `${base}/:sub_id`, ["tablet"], async (ctx) => {
    const { env } = ctx;
    const { tecnico, id, subId } = await carregar(ctx);
    await env.DB.batch([env.DB.prepare(`DELETE FROM ${tabela} WHERE id = ?`).bind(subId), tocar(env, id, tecnico.id)]);
    return json({ ok: true });
  });
}

export function registrar(add) {
  add("PATCH", "/api/relatorios/:id/itens/:item_id", ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const id = idDaRota(ctx.params.id);
    const itemId = idDaRota(ctx.params.item_id);
    await relatorioEditavel(env, id);
    const item = await env.DB.prepare("SELECT id, formato FROM relatorio_itens WHERE id = ? AND relatorio_id = ?").bind(itemId, id).first();
    if (!item) throw new ErroHttp(404, "Item não encontrado.");

    const dados = await lerJson(ctx.request);
    for (const [formato, campo] of Object.entries(CAMPO_DO_FORMATO)) {
      if (formato !== item.formato && presente(dados, campo)) {
        throw erroCampo(campo, `não se aplica a itens do formato ${item.formato}`);
      }
    }
    const valores = {};
    const campoValor = CAMPO_DO_FORMATO[item.formato];
    if (presente(dados, campoValor)) valores[campoValor] = lerValor(dados, item.formato);
    if (presente(dados, "observacao")) valores.observacao = texto(dados, "observacao", { max: 2000 });
    if (Object.keys(valores).length === 0) throw new ErroHttp(400, "Nada para salvar.");

    valores.atualizado_por = tecnico.id;
    valores.atualizado_em = agoraIso();
    await env.DB.batch([stmtAtualizar(env, "relatorio_itens", itemId, valores), tocar(env, id, tecnico.id)]);
    return json({ ok: true, atualizado_em: valores.atualizado_em, atualizado_por_nome: tecnico.nome });
  });

  registrarLista(add, {
    caminho: "pecas",
    tabela: "pecas",
    ler: async (_env, dados, parcial) => lerPeca(dados, parcial),
    consulta: CONSULTA_PECAS,
    carimbo: (tecnico, agora, criando) => ({ atualizado_por: tecnico.id, atualizado_em: agora, ...(criando ? { criado_em: agora } : {}) }),
  });

  registrarLista(add, {
    caminho: "horas",
    tabela: "horas",
    ler: lerHora,
    consulta: CONSULTA_HORAS,
    carimbo: (_tecnico, agora, criando) => (criando ? { criado_em: agora } : {}),
  });
}
