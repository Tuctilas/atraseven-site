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

/** Maior corpo JSON aceito. Nenhuma tela manda perto disso; foto vai por multipart, fora daqui. */
export const MAX_CORPO_JSON = 64 * 1024;
const grandeDemais = () => new ErroHttp(413, "Pedido grande demais.");

/**
 * Lê o corpo contando os bytes que chegam de verdade: o Content-Length pode
 * faltar (envio em partes) ou mentir. Passou do limite, para de ler e recusa.
 */
async function lerTextoLimitado(request, maximo) {
  if (Number(request.headers.get("Content-Length")) > maximo) throw grandeDemais();
  if (!request.body) return "";
  const leitor = request.body.getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await leitor.cancel().catch(() => {});
      throw grandeDemais();
    }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let posicao = 0;
  for (const parte of partes) {
    bytes.set(parte, posicao);
    posicao += parte.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function lerJson(request) {
  const texto = await lerTextoLimitado(request, MAX_CORPO_JSON);
  let dados = null;
  try {
    dados = JSON.parse(texto);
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

/**
 * O computador local (desenvolvimento e E2E): a trava de endereço da API
 * sempre deixa passar, e o link de senha pode ser http (o navegador trata
 * esses endereços como seguros, e o cookie da sessão funciona neles).
 */
export const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * IP de quem chamou, para os limites de tentativas. IPv6 conta pelo prefixo
 * /64 (os 4 primeiros blocos): quem tem um /64 troca de endereço à vontade.
 */
export function ipDe(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  return ip.includes(":") ? prefixo64(ip) : ip;
}

/** "2001:DB8::1" → "2001:db8:0:0::/64". IPv4 escrito como IPv6 (::ffff:1.2.3.4) volta a ser IPv4. */
function prefixo64(ip) {
  const minusculo = ip.toLowerCase();
  const mapeado = minusculo.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapeado) return mapeado[1];
  const [antes, depois] = minusculo.split("::");
  const blocos = antes ? antes.split(":") : [];
  if (depois !== undefined) {
    // "::" vale quantos blocos zerados faltarem para completar 8.
    const fim = depois ? depois.split(":") : [];
    blocos.push(...Array(Math.max(8 - blocos.length - fim.length, 0)).fill("0"), ...fim);
  }
  return `${blocos.slice(0, 4).map((b) => b.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** O If-None-Match da requisição traz esta etiqueta? (A Cloudflare pode enfraquecer o ETag com W/ ao comprimir.) */
export function etagConfere(request, etag) {
  const pedidas = (request.headers.get("If-None-Match") || "").split(",").map((e) => e.trim().replace(/^W\//, ""));
  return pedidas.includes(etag);
}
