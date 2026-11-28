/**
 * rotas/site.js | Conteúdo do site institucional: leitura pública (o site
 * busca ao abrir a página) e edição pelo admin, com histórico e restauração.
 */
import { json, lerJson, ErroHttp, etagConfere } from "../http.js";
import { idDaRota, erroCampo } from "../validar.js";
import { normalizarConteudo, paraSite, errosDoContato } from "../site-conteudo.js";
import { versaoAtual, versaoPorId, gravarVersao, listarVersoes } from "../site-versoes.js";

/** A versão que a tela carregou (id): é o que permite recusar quem publica por cima de outra pessoa. */
function baseDe(dados) {
  if (!Number.isInteger(dados.base) || dados.base < 1) throw erroCampo("base", "obrigatório");
  return dados.base;
}

export function registrar(add) {
  add("GET", "/api/site/conteudo", "publico", async ({ request, env }) => {
    const atual = await versaoAtual(env);
    // O site revalida a cada visita (no-cache); sem mudança, 304 sem corpo.
    const cabecalhos = { ETag: `"site-${atual.id}"`, "Cache-Control": "no-cache" };
    if (etagConfere(request, cabecalhos.ETag)) return new Response(null, { status: 304, headers: cabecalhos });
    return json(paraSite(atual.conteudo), 200, cabecalhos);
  });

  add("GET", "/api/site/admin", ["admin"], async ({ env }) => json(await versaoAtual(env)));

  add("PUT", "/api/site/admin", ["admin"], async ({ request, env, sessao }) => {
    const dados = await lerJson(request);
    const base = baseDe(dados);
    const { conteudo } = dados;
    if (!conteudo || typeof conteudo !== "object" || Array.isArray(conteudo)) throw erroCampo("conteudo", "obrigatório");
    const erros = errosDoContato(conteudo.contato);
    if (erros) throw new ErroHttp(400, "Dados inválidos.", { campos: erros });
    const nova = await gravarVersao(env, { base, conteudo: normalizarConteudo(conteudo), origem: "edicao", usuarioId: sessao.refId });
    return json(nova);
  });

  add("GET", "/api/site/versoes", ["admin"], async ({ env }) => json(await listarVersoes(env)));

  add("POST", "/api/site/versoes/:id/restaurar", ["admin"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const base = baseDe(await lerJson(request));
    const escolhida = await versaoPorId(env, id);
    const nova = await gravarVersao(env, { base, conteudo: normalizarConteudo(escolhida.conteudo), origem: "restauracao", usuarioId: sessao.refId });
    return json(nova);
  });
}
