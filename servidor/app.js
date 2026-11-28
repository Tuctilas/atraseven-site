/**
 * app.js | Porta de entrada da API do sistema: checagem de Origin, rota,
 * sessão, papel e cabeçalhos de segurança. Chamado pela Pages Function
 * functions/api/[[rota]].js e direto pelos testes.
 */
import { criarRoteador } from "./roteador.js";
import { ErroHttp, respostaErro } from "./http.js";
import { carregarSessao, cookieSessao, COOKIE_ANTIGO_APAGAR } from "./sessao.js";
import { registradores } from "./rotas/index.js";
import { tecnicoAtual } from "./tecnico.js";

const roteador = criarRoteador();
for (const registrar of registradores) registrar(roteador.add);

const ESCRITA = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1"]);

/**
 * Cada deploy do Pages fica no ar para sempre em <hash>.atraseven-site.pages.dev.
 * Com HOSTS_DA_API (lista separada por vírgula, só na produção), a API só atende
 * nesses endereços: um deploy antigo, com uma regra que depois foi corrigida,
 * não lê nem grava nada no banco. Sem a variável (preview e testes), atende em
 * qualquer endereço. O computador local sempre passa.
 */
function enderecoPermitido(env, hostname) {
  const hosts = String(env.HOSTS_DA_API || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return hosts.length === 0 || HOSTS_LOCAIS.has(hostname) || hosts.includes(hostname);
}

/**
 * Para o que não deve atrasar a resposta (o e-mail do "Esqueci minha
 * senha"): roda depois de responder, pelo waitUntil do Pages. Sem ele
 * (chamada direta, sem contexto de execução), roda antes de responder. Um
 * erro na tarefa vai para o log, sem dados de ninguém, e não muda a resposta.
 */
function segundoPlano(execucao) {
  return async (tarefa) => {
    const promessa = Promise.resolve()
      .then(tarefa)
      .catch((erro) => console.error("[api] tarefa depois da resposta falhou:", erro?.name, erro?.message));
    if (typeof execucao?.waitUntil === "function") execucao.waitUntil(promessa);
    else await promessa;
  };
}

/** execucao: o contexto do Pages (ou dos testes), com waitUntil. */
export async function handle(request, env, execucao = null) {
  let resposta;
  try {
    resposta = await processar(request, env, execucao);
  } catch (erro) {
    resposta = respostaErro(erro);
  }
  const cabecalhos = new Headers(resposta.headers);
  if (!cabecalhos.has("Cache-Control")) cabecalhos.set("Cache-Control", "no-store");
  cabecalhos.set("X-Content-Type-Options", "nosniff");
  cabecalhos.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(resposta.body, { status: resposta.status, headers: cabecalhos });
}

async function processar(request, env, execucao) {
  const url = new URL(request.url);

  // Antes de tudo (e de qualquer acesso ao banco): endereço fora da lista é 404.
  if (!enderecoPermitido(env, url.hostname)) throw new ErroHttp(404, "Não encontrado.");

  // Front e API têm a mesma origem. Escrita vinda de outra origem é
  // recusada (CSRF), somada ao SameSite=Strict do cookie.
  if (ESCRITA.has(request.method) && request.headers.get("Origin") !== url.origin) {
    throw new ErroHttp(403, "Origem não permitida.");
  }

  const achado = roteador.achar(request.method, url.pathname);
  if (!achado.rota) {
    throw achado.metodoErrado ? new ErroHttp(405, "Método não permitido.") : new ErroHttp(404, "Não encontrado.");
  }

  const ctx = { request, env, url, params: achado.params, sessao: null, emSegundoPlano: segundoPlano(execucao) };
  if (achado.rota.papeis !== "publico") {
    ctx.sessao = await carregarSessao(env, request);
    if (!ctx.sessao) throw new ErroHttp(401, "Sessão expirada. Entre novamente.", { codigo: "sem_sessao" });
    if (!achado.rota.papeis.some((papel) => ctx.sessao.papeis.includes(papel))) throw new ErroHttp(403, "Sem permissão para esta ação.");
  }

  // Toda escrita de tablet diz qual técnico está usando (X-Tecnico). A
  // conferência fica só aqui: as rotas leem ctx.tecnico.
  ctx.tecnico = null;
  if (ctx.sessao?.tipo === "tablet" && ESCRITA.has(request.method)) ctx.tecnico = await tecnicoAtual(ctx);

  const resposta = await achado.rota.handler(ctx);

  // Sessão deslizante: o cookie é reemitido a cada resposta autenticada.
  if (!ctx.sessao || resposta.headers.has("Set-Cookie")) return resposta;
  const cabecalhos = new Headers(resposta.headers);
  // Com "manter conectado", o cookie renovado também vale 30 dias. Sai sempre
  // com o nome novo (__Host-), e o nome antigo é apagado.
  cabecalhos.append("Set-Cookie", cookieSessao(ctx.sessao.token, ctx.sessao.tipo, ctx.sessao.lembrar));
  cabecalhos.append("Set-Cookie", COOKIE_ANTIGO_APAGAR);
  return new Response(resposta.body, { status: resposta.status, headers: cabecalhos });
}
