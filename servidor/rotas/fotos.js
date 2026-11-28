/**
 * rotas/fotos.js | Fotos dos relatórios no bucket R2 PRIVADO. O tipo é
 * conferido pelos primeiros bytes (nada de SVG, que executa script), a
 * chave é gerada pelo servidor e o download só sai pela API autenticada.
 */
import { json, ErroHttp, lerJson, agoraIso, etagConfere } from "../http.js";
import { texto, opcao, idDaRota, erroCampo, exigirAlgo, presente, idLocal } from "../validar.js";
import { stmtAtualizar, primeiroOu404, jaGravado } from "../db.js";
import { tipoPelosBytes } from "../imagem.js";
import { exigirPermissao } from "../permissoes-tablet.js";
import { relatorioEditavel, tocar, reenvioSemHistorico, CONSULTA_FOTOS, urlFoto } from "../relatorio-base.js";

const EXTENSAO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const ETAPAS = ["chegada", "desmontagem", "dano", "montagem", "outro"];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FOTOS = 60;
const FORMATO_NAO_ACEITO = "Formato não aceito. Envie JPEG, PNG ou WebP.";

async function fotoOu404(env, id) {
  return primeiroOu404(env, "SELECT id, relatorio_id, r2_chave, mime FROM fotos WHERE id = ?", [id], "Foto não encontrada.");
}

const fotoParaResposta = async (env, id) => {
  const f = await env.DB.prepare(`${CONSULTA_FOTOS} WHERE x.id = ?`).bind(id).first();
  return { ...f, url: urlFoto(f.id) };
};

export function registrar(add) {
  add("POST", "/api/relatorios/:id/fotos", ["tablet"], async (ctx) => {
    const { env, request, tecnico } = ctx;
    const id = idDaRota(ctx.params.id);
    // Recusa antes de ler o corpo inteiro (o Content-Length do multipart
    // inclui as bordas, por isso a folga de 64 KB).
    if (Number(request.headers.get("Content-Length")) > MAX_BYTES + 64 * 1024) throw new ErroHttp(413, "A foto passa de 5 MB.");

    let form;
    try {
      form = await request.formData();
    } catch {
      throw new ErroHttp(400, "Envio de foto inválido.");
    }
    const chaveLocal = idLocal({ id_local: form.get("id_local") });
    const repetida = await jaGravado(env, "fotos", chaveLocal, id);
    if (repetida) return json((await reenvioSemHistorico(env, ctx.sessao, id, repetida)) ?? (await fotoParaResposta(env, repetida)));

    await relatorioEditavel(env, id);
    const arquivo = form.get("arquivo");
    if (!arquivo || typeof arquivo === "string") throw erroCampo("arquivo", "obrigatório");
    const etapa = opcao({ etapa: form.get("etapa") }, "etapa", ETAPAS, { obrigatorio: true });
    const legenda = texto({ legenda: form.get("legenda") }, "legenda", { max: 200 });
    if (arquivo.size > MAX_BYTES) throw new ErroHttp(413, "A foto passa de 5 MB.");

    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const mime = tipoPelosBytes(bytes);
    // Os relatórios aceitam só JPEG, PNG e WebP, e o tipo declarado tem de bater com o conteúdo.
    if (!mime || !EXTENSAO[mime] || mime !== arquivo.type) throw new ErroHttp(415, FORMATO_NAO_ACEITO);

    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM fotos WHERE relatorio_id = ?").bind(id).first();
    if (n >= MAX_FOTOS) throw new ErroHttp(409, "Limite de 60 fotos por relatório.", { codigo: "limite_fotos" });

    const chave = `relatorios/${id}/${crypto.randomUUID()}.${EXTENSAO[mime]}`;
    await env.FOTOS.put(chave, bytes, { httpMetadata: { contentType: mime } });
    let nova;
    try {
      // Mesma transação: ou grava a foto e marca o relatório, ou nenhum dos dois.
      const [inserida] = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO fotos (relatorio_id, id_local, r2_chave, mime, etapa, legenda, bytes, enviado_por, criado_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id_local) DO NOTHING RETURNING id`
        ).bind(id, chaveLocal, chave, mime, etapa, legenda, bytes.length, tecnico.id, agoraIso()),
        tocar(env, id, tecnico.id),
      ]);
      nova = inserida.results[0];
    } catch (erro) {
      // Erro ambíguo (ex.: a resposta do banco se perdeu depois de gravar):
      // só apaga o objeto se a linha não ficou, senão a foto vira um 404.
      const ficou = await env.DB.prepare("SELECT 1 FROM fotos WHERE r2_chave = ?").bind(chave).first().catch(() => true);
      if (!ficou) await env.FOTOS.delete(chave);
      throw erro;
    }
    if (!nova) {
      // Dois reenvios simultâneos: o outro gravou primeiro; este objeto sobra.
      await env.FOTOS.delete(chave);
      return json(await fotoParaResposta(env, await jaGravado(env, "fotos", chaveLocal, id)));
    }
    return json(await fotoParaResposta(env, nova.id), 201);
  });

  add("GET", "/api/fotos/:id", ["mod:relatorios", "tablet"], async ({ request, env, params, sessao }) => {
    const foto = await primeiroOu404(
      env,
      "SELECT f.r2_chave, f.mime, r.status FROM fotos f JOIN relatorios r ON r.id = f.relatorio_id WHERE f.id = ?",
      [idDaRota(params.id)],
      "Foto não encontrada."
    );
    // Os ids das fotos são sequenciais: a permissão vale como no próprio relatório.
    if (foto.status !== "em_andamento") exigirPermissao(sessao, "ver_historico");
    const objeto = await env.FOTOS.get(foto.r2_chave);
    if (!objeto) throw new ErroHttp(404, "Foto não encontrada.");
    const cabecalhos = {
      ETag: objeto.httpEtag,
      // Escritório (PC, às vezes compartilhado): o navegador guarda a foto, mas
      // pergunta ao servidor a cada uso; depois de Sair, recebe 401. Tablet:
      // aparelho da empresa, às vezes sem rede, guarda por um dia.
      "Cache-Control": sessao.tipo === "tablet" ? "private, max-age=86400" : "private, no-cache",
    };
    if (etagConfere(request, objeto.httpEtag)) return new Response(null, { status: 304, headers: cabecalhos });
    return new Response(objeto.body, { headers: { ...cabecalhos, "Content-Type": foto.mime, "Content-Disposition": "inline" } });
  });

  add("PATCH", "/api/fotos/:id", ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const foto = await fotoOu404(env, idDaRota(ctx.params.id));
    await relatorioEditavel(env, foto.relatorio_id);
    const dados = await lerJson(ctx.request);
    const valores = {};
    if (presente(dados, "etapa")) valores.etapa = opcao(dados, "etapa", ETAPAS, { obrigatorio: true });
    if (presente(dados, "legenda")) valores.legenda = texto(dados, "legenda", { max: 200 });
    await env.DB.batch([stmtAtualizar(env, "fotos", foto.id, exigirAlgo(valores)), tocar(env, foto.relatorio_id, tecnico.id)]);
    return json(await fotoParaResposta(env, foto.id));
  });

  add("DELETE", "/api/fotos/:id", ["tablet"], async (ctx) => {
    const { env, tecnico } = ctx;
    const foto = await fotoOu404(env, idDaRota(ctx.params.id));
    await relatorioEditavel(env, foto.relatorio_id);
    await env.DB.batch([env.DB.prepare("DELETE FROM fotos WHERE id = ?").bind(foto.id), tocar(env, foto.relatorio_id, tecnico.id)]);
    await env.FOTOS.delete(foto.r2_chave);
    return json({ ok: true });
  });
}
