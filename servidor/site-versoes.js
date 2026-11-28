/**
 * site-versoes.js | Versões do conteúdo do site no D1 (tabela
 * site_versoes): ler a atual, importar o content.json antigo na primeira
 * leitura, gravar uma versão nova só se ninguém publicou antes (base),
 * podar as antigas e listar o histórico com o resumo de cada versão.
 */
import { ErroHttp, agoraIso } from "./http.js";
import { deConteudoAntigo, resumirMudancas, arquivosDoConteudo } from "./site-conteudo.js";

export const VERSOES_GUARDADAS = 30;
const SITE_ALTERADO = "O site foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.";

const CONSULTA = `SELECT v.id, v.conteudo, v.origem, v.salvo_em, u.nome AS salvo_por_nome
  FROM site_versoes v LEFT JOIN usuarios_escritorio u ON u.id = v.salvo_por`;

const daLinha = (linha) => (linha ? { ...linha, conteudo: JSON.parse(linha.conteudo) } : null);

const lerAtual = async (env) => daLinha(await env.DB.prepare(`${CONSULTA} ORDER BY v.id DESC LIMIT 1`).first());

/** O content.json antigo traz alguma foto (apresentação ou serviços)? */
const temFotos = (antigo) =>
  [antigo?.presentation, ...Object.values(antigo?.services ?? {})].some((lista) => Array.isArray(lista) && lista.length > 0);

/**
 * Primeira leitura: traz o content.json que o Render gravava no bucket.
 * Erro ao LER o bucket sobe (500) sem gravar nada: a próxima leitura tenta
 * de novo. Gravar o padrão aqui faria o site perder as fotos, porque a
 * tabela deixaria de estar vazia. Pelo mesmo motivo, se o arquivo tem fotos
 * e nenhuma bate com o endereço antigo (SITE_R2DEV_ANTIGO faltando ou
 * errado), nada é gravado (erro). Arquivo que não existe ou não é JSON vira
 * o contato padrão, sem fotos.
 * INSERT … WHERE NOT EXISTS: leituras simultâneas gravam uma vez só.
 */
async function importar(env) {
  const objeto = await env.SITE.get("content.json");
  let antigo = null;
  if (objeto) {
    // Ler fica fora do try: erro do bucket sobe (500) sem gravar nada.
    const texto = await objeto.text();
    try {
      antigo = JSON.parse(texto);
    } catch {
      console.error("[site] content.json antigo não é JSON válido: importando o contato padrão, sem fotos.");
    }
  }
  const conteudo = deConteudoAntigo(antigo, env.SITE_R2DEV_ANTIGO);
  // Fotos no arquivo e nenhuma reconhecida: a importação perderia todas, e a
  // primeira publicação apagaria do bucket as fotos sem uso. Melhor parar.
  if (temFotos(antigo) && arquivosDoConteudo(conteudo).size === 0) {
    throw new Error("Nenhuma foto do content.json bate com SITE_R2DEV_ANTIGO: a importação perderia as fotos do site.");
  }
  await env.DB.prepare(
    "INSERT INTO site_versoes (conteudo, origem, salvo_por, salvo_em) SELECT ?, 'importacao', NULL, ? WHERE NOT EXISTS (SELECT 1 FROM site_versoes)"
  ).bind(JSON.stringify(conteudo), agoraIso()).run();
}

/** A versão no ar: { id, conteudo, origem, salvo_em, salvo_por_nome }. Importa na primeira vez. */
export async function versaoAtual(env) {
  const atual = await lerAtual(env);
  if (atual) return atual;
  await importar(env);
  return lerAtual(env);
}

export async function versaoPorId(env, id) {
  const versao = daLinha(await env.DB.prepare(`${CONSULTA} WHERE v.id = ?`).bind(id).first());
  if (!versao) throw new ErroHttp(404, "Versão não encontrada.");
  return versao;
}

/**
 * Grava uma versão nova (edição ou restauração) se a atual ainda for a
 * `base` que a tela carregou; senão, 409 e nada muda. A condição vai no
 * próprio INSERT: dois admins publicando ao mesmo tempo não se
 * sobrescrevem. No mesmo lote, apaga as versões além das 30 mais recentes.
 * conteudo: já normalizado (normalizarConteudo).
 */
export async function gravarVersao(env, { base, conteudo, origem, usuarioId }) {
  const [inserida] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO site_versoes (conteudo, origem, salvo_por, salvo_em)
       SELECT ?, ?, ?, ? WHERE (SELECT MAX(id) FROM site_versoes) = ?
       RETURNING id`
    ).bind(JSON.stringify(conteudo), origem, usuarioId, agoraIso(), base),
    env.DB.prepare(`DELETE FROM site_versoes WHERE id NOT IN (SELECT id FROM site_versoes ORDER BY id DESC LIMIT ${VERSOES_GUARDADAS})`),
  ]);
  if (inserida.results.length === 0) throw new ErroHttp(409, SITE_ALTERADO, { codigo: "site_alterado" });
  // Pelo id gravado (e não "a mais nova"): outra publicação logo depois não troca a resposta.
  return versaoPorId(env, inserida.results[0].id);
}

/** Versões guardadas, da mais nova para a mais antiga, com o que cada uma mudou em relação à anterior. */
export async function listarVersoes(env) {
  const { results } = await env.DB.prepare(`${CONSULTA} ORDER BY v.id DESC`).all();
  const versoes = results.map(daLinha);
  return versoes.map((v, i) => ({
    id: v.id,
    origem: v.origem,
    salvo_em: v.salvo_em,
    salvo_por_nome: v.salvo_por_nome,
    mudancas: resumirMudancas(versoes[i + 1]?.conteudo ?? null, v.conteudo),
  }));
}
