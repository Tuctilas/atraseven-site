/**
 * http.js | Utilitários HTTP da API do sistema: respostas JSON, erro com
 * status, leitura segura do corpo, relógio e IP do cliente.
 */

export class ErroHttp extends Error {
  /**
   * @param {number} status  código HTTP
   * @param {string} mensagem  texto para o usuário (português)
   * @param {object} extra  campos extras na resposta (campos, codigo, faltando...)
   */
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

export function json(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cabecalhos },
  });
}

export function respostaErro(erro) {
  if (erro instanceof ErroHttp) {
    return json({ erro: erro.message, ...erro.extra }, erro.status);
  }
  // Só o tipo e a mensagem técnica vão para o log — nunca dados de cliente.
  console.error("[api] erro interno:", erro?.name, erro?.message);
  return json({ erro: "Erro interno. Tente de novo." }, 500);
}

export async function lerJson(request) {
  let dados = null;
  try {
    dados = await request.json();
  } catch {
    dados = null;
  }
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new ErroHttp(400, "Corpo da requisição inválido.");
  }
  return dados;
}

export const agoraIso = () => new Date().toISOString();
export const daquiA = (ms) => new Date(Date.now() + ms).toISOString();
export const ipDe = (request) => request.headers.get("CF-Connecting-IP") || "local";

/** O If-None-Match da requisição traz esta etiqueta? (A Cloudflare pode enfraquecer o ETag com W/ ao comprimir.) */
export function etagConfere(request, etag) {
  const pedidas = (request.headers.get("If-None-Match") || "").split(",").map((e) => e.trim().replace(/^W\//, ""));
  return pedidas.includes(etag);
}
