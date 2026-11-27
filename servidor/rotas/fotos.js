/**
 * rotas/fotos.js | Fotos dos relatórios no bucket R2 PRIVADO. O tipo é
 * conferido pelos primeiros bytes (nada de SVG, que executa script), a
 * chave é gerada pelo servidor e o download só sai pela API autenticada.
 */
import { json, ErroHttp, lerJson, agoraIso } from "../http.js";
import { texto, opcao, idDaRota, erroCampo, exigirAlgo, presente } from "../validar.js";
import { stmtAtualizar, primeiroOu404 } from "../db.js";
import { tecnicoAtual } from "../tecnico.js";
import { relatorioEditavel, tocar, CONSULTA_FOTOS, urlFoto } from "../relatorio-base.js";

const EXTENSAO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const ETAPAS = ["chegada", "desmontagem", "dano", "montagem", "outro"];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FOTOS = 60;
const FORMATO_NAO_ACEITO = "Formato não aceito. Envie JPEG, PNG ou WebP.";

function tipoPelosBytes(b) {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (ini, fim) => String.fromCharCode(...b.slice(ini, fim));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

async function fotoOu404(env, id) {
  return primeiroOu404(env, "SELECT id, relatorio_id, r2_chave, mime FROM fotos WHERE id = ?", [id], "Foto não encontrada.");
}

const fotoParaResposta = async (env, id) => {
  const f = await env.DB.prepare(`${CONSULTA_FOTOS} WHERE x.id = ?`).bind(id).first();
  return { ...f, url: urlFoto(f.id) };
};

export function registrar(add) {
  add("POST", "/api/relatorios/:id/fotos", ["tablet"], async (ctx) => {
    const { env, request } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    await relatorioEditavel(env, id);

    let form;
    try {
      form = await request.formData();
    } catch {
      throw new ErroHttp(400, "Envio de foto inválido.");
    }
    const arquivo = form.get("arquivo");
    if (!arquivo || typeof arquivo === "string") throw erroCampo("arquivo", "obrigatório");
    const etapa = opcao({ etapa: form.get("etapa") }, "etapa", ETAPAS, { obrigatorio: true });
    const legenda = texto({ legenda: form.get("legenda") }, "legenda", { max: 200 });
    if (arquivo.size > MAX_BYTES) throw new ErroHttp(413, "A foto passa de 5 MB.");

    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const mime = tipoPelosBytes(bytes);
    if (!mime || mime !== arquivo.type) throw new ErroHttp(415, FORMATO_NAO_ACEITO);

    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM fotos WHERE relatorio_id = ?").bind(id).first();
    if (n >= MAX_FOTOS) throw new ErroHttp(409, "Limite de 60 fotos por relatório.");

    const chave = `relatorios/${id}/${crypto.randomUUID()}.${EXTENSAO[mime]}`;
    await env.FOTOS.put(chave, bytes, { httpMetadata: { contentType: mime } });
    let nova;
    try {
      nova = await env.DB.prepare(
        "INSERT INTO fotos (relatorio_id, r2_chave, mime, etapa, legenda, bytes, enviado_por, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id"
      ).bind(id, chave, mime, etapa, legenda, bytes.length, tecnico.id, agoraIso()).first();
      await tocar(env, id, tecnico.id).run();
    } catch (erro) {
      await env.FOTOS.delete(chave);
      throw erro;
    }
    return json(await fotoParaResposta(env, nova.id), 201);
  });

  add("GET", "/api/fotos/:id", ["escritorio", "tablet"], async ({ env, params }) => {
    const foto = await fotoOu404(env, idDaRota(params.id));
    const objeto = await env.FOTOS.get(foto.r2_chave);
    if (!objeto) throw new ErroHttp(404, "Foto não encontrada.");
    return new Response(objeto.body, {
      headers: {
        "Content-Type": foto.mime,
        "Content-Disposition": "inline",
        "Cache-Control": "private, max-age=86400",
      },
    });
  });

  add("PATCH", "/api/fotos/:id", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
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
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const foto = await fotoOu404(env, idDaRota(ctx.params.id));
    await relatorioEditavel(env, foto.relatorio_id);
    await env.DB.batch([env.DB.prepare("DELETE FROM fotos WHERE id = ?").bind(foto.id), tocar(env, foto.relatorio_id, tecnico.id)]);
    await env.FOTOS.delete(foto.r2_chave);
    return json({ ok: true });
  });
}
