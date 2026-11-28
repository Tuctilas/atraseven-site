/**
 * rotas/usuarios.js | Usuários do escritório (e-mail + senha), só para o admin.
 * Papel: admin (vê e muda tudo) ou equipe (Relatórios e Clientes).
 * Usuário novo nasce equipe. Sempre sobra pelo menos um admin ativo.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, booleano, opcao, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { hashSenha } from "../cripto.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const CAMPOS = "id, nome, email, ativo, papel";
const PAPEIS = ["admin", "equipe"];
// Rebaixar ou desativar só passa se sobrar outro admin ativo. A condição vai
// no próprio UPDATE (e não numa consulta antes): dois admins que se
// rebaixam ao mesmo tempo não deixam o sistema sem admin.
/**
 * Sobra outro admin ativo além de `alvo` (uma coluna ou "?")? Rebaixar ou
 * desativar só passa com isso. A condição vai dentro dos próprios comandos
 * (e não numa consulta antes): dois admins que se rebaixam ao mesmo tempo
 * não deixam o sistema sem admin. `alvo` é sempre texto do código.
 */
const sobraOutroAdmin = (alvo) =>
  `EXISTS (SELECT 1 FROM usuarios_escritorio o WHERE o.papel = 'admin' AND o.ativo = 1 AND o.id <> ${alvo})`;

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
    // Sem papel no INSERT: nasce equipe (padrão da coluna).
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
    const proprio = id === sessao.refId;
    let derrubarOutrasSessoes = false;
    let tiraAdmin = false;

    if (presente(dados, "senha")) {
      const { hash, salt } = await hashSenha(senhaValida(dados));
      valores.senha_hash = hash;
      valores.senha_salt = salt;
      derrubarOutrasSessoes = true;
    }
    if (presente(dados, "ativo")) {
      const ativo = booleano(dados, "ativo");
      if (!ativo && proprio) throw new ErroHttp(409, "Você não pode desativar o próprio usuário.", { codigo: "proprio_usuario" });
      valores.ativo = ativo ? 1 : 0;
      if (!ativo) {
        derrubarOutrasSessoes = true;
        tiraAdmin = true;
      }
    }
    if (presente(dados, "papel")) {
      valores.papel = opcao(dados, "papel", PAPEIS, { obrigatorio: true });
      if (valores.papel === "equipe") {
        if (proprio) throw new ErroHttp(409, "Você não pode tirar o próprio acesso de admin.", { codigo: "proprio_usuario" });
        tiraAdmin = true;
      }
    }

    const lote = [
      stmtAtualizar(env, "usuarios_escritorio", id, exigirAlgo(valores), tiraAdmin ? sobraOutroAdmin("usuarios_escritorio.id") : ""),
    ];
    if (derrubarOutrasSessoes) {
      // Mantém só a sessão de quem fez a alteração. Os dois comandos vão no
      // mesmo lote (ou os dois valem, ou nenhum): trocar a senha sempre
      // derruba as sessões antigas. Com a regra do último admin, o DELETE
      // leva a mesma condição: se ela barrou o UPDATE, as sessões ficam (os
      // outros admins são os mesmos nos dois comandos).
      const apagar = "DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ? AND id <> ?";
      lote.push(
        tiraAdmin
          ? env.DB.prepare(`${apagar} AND ${sobraOutroAdmin("?")}`).bind(id, sessao.id, id)
          : env.DB.prepare(apagar).bind(id, sessao.id)
      );
    }
    const [atualizacao] = await env.DB.batch(lote);
    if (atualizacao.meta.changes === 0) {
      // Com condição, 0 linhas quer dizer que ela barrou: o alvo não foi alterado.
      throw new ErroHttp(409, "Precisa haver pelo menos um admin ativo.", { codigo: "ultimo_admin" });
    }
    return json(comAtivo(await buscar(env, id)));
  });
}
