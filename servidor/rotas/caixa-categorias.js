/**
 * rotas/caixa-categorias.js | Categorias de entrada e de saída do caixa (só
 * o admin). Nada é apagado: a categoria é desativada e some dos lançamentos
 * novos, mas continua nos antigos. O tipo não muda depois de criada.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { texto, opcao, booleano, presente, idDaRota, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";
import { TIPOS } from "../caixa-regras.js";

const ADMIN = ["admin"];
const CAMPOS = "id, nome, tipo, ativo, criado_em";
const NOME = { obrigatorio: true, max: 60 };

const buscar = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS} FROM caixa_categorias WHERE id = ?`, [id], "Categoria não encontrada.");

const nomeRepetido = () => new ErroHttp(409, "Já existe uma categoria com este nome.", { codigo: "categoria_repetida" });

/** Outra categoria do mesmo tipo com este nome (sem diferenciar maiúsculas) é 409. */
async function exigirNomeLivre(env, tipo, nome, menosId = 0) {
  const outra = await env.DB.prepare("SELECT id FROM caixa_categorias WHERE tipo = ? AND nome = ? COLLATE NOCASE AND id <> ?")
    .bind(tipo, nome, menosId)
    .first();
  if (outra) throw nomeRepetido();
}

/** Grava; o mesmo nome salvo ao mesmo tempo em outra aba bate no UNIQUE (tipo, nome) e também vira 409. */
async function gravarSemRepetir(gravar) {
  try {
    return await gravar();
  } catch (erro) {
    if (/UNIQUE/.test(erro?.message)) throw nomeRepetido();
    throw erro;
  }
}

export function registrar(add) {
  add("GET", "/api/caixa/categorias", ADMIN, async ({ env }) => {
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM caixa_categorias ORDER BY tipo, nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/caixa/categorias", ADMIN, async ({ request, env }) => {
    const dados = await lerJson(request);
    const nome = texto(dados, "nome", NOME);
    const tipo = opcao(dados, "tipo", TIPOS, { obrigatorio: true });
    await exigirNomeLivre(env, tipo, nome);
    const nova = await gravarSemRepetir(() =>
      env.DB.prepare(`INSERT INTO caixa_categorias (nome, tipo, ativo, criado_em) VALUES (?, ?, 1, ?) RETURNING ${CAMPOS}`)
        .bind(nome, tipo, agoraIso())
        .first()
    );
    return json(comAtivo(nova), 201);
  });

  add("PATCH", "/api/caixa/categorias/:id", ADMIN, async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    const dados = await lerJson(request);
    const valores = {};
    if (presente(dados, "nome")) {
      valores.nome = texto(dados, "nome", NOME);
      await exigirNomeLivre(env, atual.tipo, valores.nome, id);
    }
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    await gravarSemRepetir(() => stmtAtualizar(env, "caixa_categorias", id, exigirAlgo(valores)).run());
    return json(comAtivo(await buscar(env, id)));
  });
}
