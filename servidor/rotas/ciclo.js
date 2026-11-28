/**
 * rotas/ciclo.js | Ciclo do relatório:
 *   em_andamento ──[tablet: enviar]──► enviado ──► recebido ──► orcado
 *   o escritório pode reabrir (volta a em_andamento) a partir de qualquer
 *   status enviado. Mudança feita pelo escritório deixa atualizado_por nulo
 *   (a coluna só aponta para técnicos).
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { opcao, idDaRota } from "../validar.js";
import { relatorioOu404, relatorioEditavel, evento } from "../relatorio-base.js";

const PROXIMO = { enviado: "recebido", recebido: "orcado" };

// Item respondido: estado com valor; medida com número OU observação;
// texto não vazio.
const ITENS_FALTANDO = `SELECT id, secao, rotulo FROM relatorio_itens
  WHERE relatorio_id = ? AND NOT (
    (formato = 'estado' AND valor_estado IS NOT NULL) OR
    (formato = 'medida' AND (valor_numero IS NOT NULL OR (observacao IS NOT NULL AND observacao <> ''))) OR
    (formato = 'texto'  AND valor_texto IS NOT NULL AND valor_texto <> '')
  )
  ORDER BY ordem, id`;

const naoEditavel = () => new ErroHttp(409, "Este relatório não está mais em andamento.", { codigo: "nao_editavel" });

export function registrar(add) {
  add("POST", "/api/relatorios/:id/enviar", ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const id = idDaRota(ctx.params.id);
    const r = await relatorioEditavel(env, id);

    const faltando = [];
    if (!r.numero_os) faltando.push({ tipo: "campo", campo: "numero_os", rotulo: "Nº da OS" });
    const { results } = await env.DB.prepare(ITENS_FALTANDO).bind(id).all();
    faltando.push(...results.map((i) => ({ tipo: "item", id: i.id, secao: i.secao, rotulo: i.rotulo })));
    if (faltando.length) throw new ErroHttp(422, "Ainda falta preencher alguns itens.", { codigo: "incompleto", faltando });

    const agora = agoraIso();
    const atualizado = await env.DB.prepare(
      `UPDATE relatorios SET status = 'enviado', enviado_por = ?, enviado_em = ?, visto_escritorio_em = NULL,
         atualizado_por = ?, atualizado_em = ?
       WHERE id = ? AND status = 'em_andamento'`
    ).bind(tecnico.id, agora, tecnico.id, agora, id).run();
    if (atualizado.meta.changes !== 1) throw naoEditavel();
    await evento(env, id, "tecnico", tecnico.id, "enviado").run();
    return json({ ok: true, status: "enviado" });
  });

  add("POST", "/api/relatorios/:id/status", ["mod:relatorios"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const novo = opcao(await lerJson(request), "status", ["recebido", "orcado"], { obrigatorio: true });
    const r = await relatorioOu404(env, id);
    if (PROXIMO[r.status] !== novo) {
      throw new ErroHttp(409, "Mudança de status não permitida.", { codigo: "transicao_invalida", status_atual: r.status });
    }
    const atualizado = await env.DB.prepare("UPDATE relatorios SET status = ?, atualizado_em = ?, atualizado_por = NULL WHERE id = ? AND status = ?")
      .bind(novo, agoraIso(), id, r.status)
      .run();
    if (atualizado.meta.changes !== 1) {
      throw new ErroHttp(409, "O relatório mudou enquanto você mexia. Recarregue.", { codigo: "transicao_invalida" });
    }
    await evento(env, id, "escritorio", sessao.refId, "status", novo).run();
    return json({ ok: true, status: novo });
  });

  add("POST", "/api/relatorios/:id/reabrir", ["mod:relatorios"], async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const r = await relatorioOu404(env, id);
    if (r.status === "em_andamento") {
      throw new ErroHttp(409, "O relatório já está em andamento.", { codigo: "transicao_invalida", status_atual: r.status });
    }
    const atualizado = await env.DB.prepare(
      `UPDATE relatorios SET status = 'em_andamento', enviado_por = NULL, enviado_em = NULL, visto_escritorio_em = NULL,
         atualizado_em = ?, atualizado_por = NULL
       WHERE id = ? AND status = ?`
    ).bind(agoraIso(), id, r.status).run();
    if (atualizado.meta.changes !== 1) {
      throw new ErroHttp(409, "O relatório mudou enquanto você mexia. Recarregue.", { codigo: "transicao_invalida" });
    }
    await evento(env, id, "escritorio", sessao.refId, "reaberto").run();
    return json({ ok: true, status: "em_andamento" });
  });
}
