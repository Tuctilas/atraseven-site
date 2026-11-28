/**
 * site-fotos.js | Fotos do site institucional no bucket do site (binding
 * SITE, chaves em photos/): envio pelo admin, entrega pública em
 * /fotos/<arquivo> e limpeza das fotos que nenhuma versão guardada usa.
 * O tipo vem dos primeiros bytes (servidor/imagem.js; nada de SVG, que
 * executa script), e é o servidor que escolhe o nome e o Content-Type.
 */
import { ErroHttp, json, etagConfere } from "./http.js";
import { erroCampo } from "./validar.js";
import { tipoPelosBytes } from "./imagem.js";
import { arquivosDoConteudo, nomeDeFotoValido } from "./site-conteudo.js";

const MAX_BYTES = 5 * 1024 * 1024;
const UM_DIA_MS = 24 * 60 * 60 * 1000;
const UM_ANO = "public, max-age=31536000, immutable";
const FOTO_GRANDE = "A foto passa de 5 MB. Reduza o tamanho e envie de novo.";
const FORMATO_NAO_ACEITO = "Formato não aceito. Envie JPG, PNG, WebP, GIF ou AVIF (fotos HEIC do iPhone precisam ser convertidas).";
const EXTENSAO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };

/** Parte legível do nome do arquivo: sem acento, minúsculas, só letras, números e hífen. */
export function nomeSaneado(nomeOriginal) {
  const semExtensao = String(nomeOriginal ?? "").replace(/\.[^.]*$/, "");
  const limpo = semExtensao
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return limpo || "foto";
}

/** POST /api/site/fotos: multipart com o campo "foto". Grava em photos/<data-hora>-<aleatório>-<nome>.<ext>. */
export async function receberFoto(request, env) {
  // Recusa antes de ler o corpo inteiro (o multipart inclui as bordas: folga de 64 KB).
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES + 64 * 1024) throw new ErroHttp(413, FOTO_GRANDE);
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new ErroHttp(400, "Envio de foto inválido.");
  }
  const arquivo = form.get("foto");
  if (!arquivo || typeof arquivo === "string") throw erroCampo("foto", "obrigatório");
  if (arquivo.size > MAX_BYTES) throw new ErroHttp(413, FOTO_GRANDE);
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = tipoPelosBytes(bytes);
  if (!tipo) throw new ErroHttp(415, FORMATO_NAO_ACEITO);
  const nome = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${nomeSaneado(arquivo.name)}.${EXTENSAO[tipo]}`;
  await env.SITE.put(`photos/${nome}`, bytes, { httpMetadata: { contentType: tipo, cacheControl: UM_ANO } });
  return json({ url: `/fotos/${nome}` }, 201);
}

const naoEncontrada = () =>
  new Response("Foto não encontrada.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });

/**
 * GET/HEAD /fotos/<arquivo>: público, fora da /api (sem o noindex e o
 * no-store da API), com cache de 1 ano (o nome nunca se repete). Só sai
 * imagem, mesmo que alguém grave outra coisa em photos/.
 */
export async function entregarFoto(request, env, arquivo) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Método não permitido.", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (!nomeDeFotoValido(arquivo)) return naoEncontrada();
  const objeto = await env.SITE.get(`photos/${arquivo}`);
  const tipo = objeto?.httpMetadata?.contentType;
  if (!objeto || !EXTENSAO[tipo]) return naoEncontrada();
  const cabecalhos = { "Content-Type": tipo, "Cache-Control": UM_ANO, ETag: objeto.httpEtag, "X-Content-Type-Options": "nosniff" };
  if (etagConfere(request, objeto.httpEtag)) return new Response(null, { status: 304, headers: cabecalhos });
  return new Response(request.method === "HEAD" ? null : objeto.body, { headers: cabecalhos });
}

/** Hora do envio: o prefixo de 13 dígitos do nome (o servidor grava <data-hora>-…); sem ele, a data do bucket. */
function enviadaEm(objeto) {
  const prefixo = objeto.key.slice("photos/".length).match(/^(\d{13})-/);
  return prefixo ? Number(prefixo[1]) : objeto.uploaded.getTime();
}

/**
 * Apaga de photos/ as fotos que nenhuma versão guardada usa e que foram
 * enviadas há mais de 24 h. Assim, restaurar nunca aponta para foto
 * apagada (a versão antiga continua guardada), e uma foto enviada agora,
 * ainda não publicada, não some. Sem nenhuma versão, não apaga nada.
 * Devolve as chaves apagadas.
 */
export async function limparFotosOrfas(env, agora = Date.now()) {
  const { results } = await env.DB.prepare("SELECT conteudo FROM site_versoes").all();
  if (results.length === 0) return [];
  const usadas = new Set(results.flatMap((v) => [...arquivosDoConteudo(JSON.parse(v.conteudo))]));
  const apagar = [];
  let cursor;
  do {
    const pagina = await env.SITE.list({ prefix: "photos/", cursor });
    for (const objeto of pagina.objects) {
      const nome = objeto.key.slice("photos/".length);
      if (!usadas.has(nome) && agora - enviadaEm(objeto) > UM_DIA_MS) apagar.push(objeto.key);
    }
    cursor = pagina.truncated ? pagina.cursor : undefined;
  } while (cursor);
  // O delete do R2 aceita até 1000 chaves por chamada.
  for (let i = 0; i < apagar.length; i += 1000) await env.SITE.delete(apagar.slice(i, i + 1000));
  return apagar;
}
