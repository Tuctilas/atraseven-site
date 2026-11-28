/**
 * rotas/usuarios.js | Usuários do escritório (e-mail + senha), só para o admin.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, booleano, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { hashSenha } from "../cripto.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const CAMPOS = "id, nome, email, ativo";

function senhaValida(dados) {
  const s = dados.senha;
  if (typeof s !== "string" || s.length < 10 || s.length > 200) throw erroCampo("senha", "mínimo de 10 caracteres");
  return s;
}

function emailValido(dados) {
  const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erroCampo("email", "e-mail inválido");
  return email;
}

const buscar = (env, id) => env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio WHERE id = ?`).bind(id).first();

export function registrar(add) {
  add("GET", "/api/usuarios", ["admin"], async ({ env }) => {
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/usuarios", ["admin"], async ({ request, env }) => {
    const dados = await lerJson(request);
    const nome = texto(dados, "nome", { obrigatorio: true, max: 120 });
    const email = emailValido(dados);
    const senha = senhaValida(dados);
    const existe = await env.DB.prepare("SELECT 1 FROM usuarios_escritorio WHERE email = ?").bind(email).first();
    if (existe) throw new ErroHttp(409, "Já existe um usuário com este e-mail.", { codigo: "email_em_uso" });
    const { hash, salt } = await hashSenha(senha);
    const novo = await env.DB.prepare(
      `INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, criado_em) VALUES (?, ?, ?, ?, 1, ?) RETURNING ${CAMPOS}`
    ).bind(nome, email, hash, salt, agoraIso()).first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/usuarios/:id", ["admin"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM usuarios_escritorio WHERE id = ?", [id], "Usuário não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 120 } }, { parcial: true });
    let derrubarOutrasSessoes = false;

    if (presente(dados, "senha")) {
      const { hash, salt } = await hashSenha(senhaValida(dados));
      valores.senha_hash = hash;
      valores.senha_salt = salt;
      derrubarOutrasSessoes = true;
    }
    if (presente(dados, "ativo")) {
      const ativo = booleano(dados, "ativo");
      if (!ativo && id === sessao.refId) throw new ErroHttp(409, "Você não pode desativar o próprio usuário.", { codigo: "proprio_usuario" });
      valores.ativo = ativo ? 1 : 0;
      if (!ativo) derrubarOutrasSessoes = true;
    }

    const lote = [stmtAtualizar(env, "usuarios_escritorio", id, exigirAlgo(valores))];
    if (derrubarOutrasSessoes) {
      // Mantém só a sessão de quem fez a alteração.
      lote.push(env.DB.prepare("DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ? AND id <> ?").bind(id, sessao.id));
    }
    await env.DB.batch(lote);
    return json(comAtivo(await buscar(env, id)));
  });
}
