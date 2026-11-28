/**
 * rotas/usuarios.js | Usuários do escritório (e-mail + senha), só para o admin
 * (não é módulo: ninguém da equipe consegue se dar mais acesso).
 * Papel: admin (vê e muda tudo) ou equipe (vê os módulos que o admin marcou;
 * padrão: Relatórios e Clientes).
 * Usuário novo nasce equipe e sem senha: recebe um convite por e-mail (o
 * admin também recebe o link, para mandar pelo WhatsApp) e cria a própria
 * senha. Para quem já tem senha, o admin manda um link de nova senha.
 * Sempre sobra pelo menos um admin ativo.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, booleano, opcao, presente, idDaRota, erroCampo, exigirAlgo, senhaValida } from "../validar.js";
import { hashSenha } from "../cripto.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";
import { mandarLinkDeSenha } from "../tokens-senha.js";
import { validarModulos, textoDosModulos, modulosDoUsuario } from "../modulos.js";

/** convite_pendente: a pessoa ainda não criou a senha pelo convite (senha vazia). */
const CAMPOS = "id, nome, email, ativo, papel, modulos, senha_hash = '' AS convite_pendente";
const PAPEIS = ["admin", "equipe"];
/**
 * Sobra outro admin ativo além de `alvo` (uma coluna ou "?")? Rebaixar ou
 * desativar só passa com isso. A condição vai dentro dos próprios comandos
 * (e não numa consulta antes): dois admins que se rebaixam ao mesmo tempo
 * não deixam o sistema sem admin. `alvo` é sempre texto do código.
 */
const sobraOutroAdmin = (alvo) =>
  `EXISTS (SELECT 1 FROM usuarios_escritorio o WHERE o.papel = 'admin' AND o.ativo = 1 AND o.id <> ${alvo})`;

/**
 * Linha do banco → resposta, com ativo e convite_pendente como true ou false
 * e modulos como lista (o admin tem todos; a equipe, os gravados).
 */
const comoResposta = (linha) => ({
  ...comAtivo(linha),
  modulos: modulosDoUsuario(linha.papel, linha.modulos),
  convite_pendente: linha.convite_pendente === 1,
});

function emailValido(dados) {
  const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erroCampo("email", "e-mail inválido");
  return email;
}

const buscar = (env, id) => env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio WHERE id = ?`).bind(id).first();

/**
 * A pessoa que vai receber um link (convite ou senha nova): 404 se não
 * existe, e 409 se está desativada, porque o link não valeria para ela.
 */
async function alvoDoLink(env, params) {
  const usuario = await primeiroOu404(env, `SELECT ${CAMPOS} FROM usuarios_escritorio WHERE id = ?`, [idDaRota(params.id)], "Usuário não encontrado.");
  if (usuario.ativo !== 1) throw new ErroHttp(409, "Este usuário está desativado. Ative antes de mandar o link.", { codigo: "usuario_inativo" });
  return usuario;
}

export function registrar(add) {
  add("GET", "/api/usuarios", ["admin"], async ({ env }) => {
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio ORDER BY nome, id`).all();
    return json(results.map(comoResposta));
  });

  add("POST", "/api/usuarios", ["admin"], async ({ request, env, url }) => {
    const dados = await lerJson(request);
    // Antes de tudo: quem ainda manda a senha (uma tela antiga) fica sabendo na hora.
    if (presente(dados, "senha")) throw erroCampo("senha", "a pessoa cria a própria senha pelo convite");
    const nome = texto(dados, "nome", { obrigatorio: true, max: 120 });
    const email = emailValido(dados);
    const papel = opcao(dados, "papel", PAPEIS) ?? "equipe";
    const existe = await env.DB.prepare("SELECT 1 FROM usuarios_escritorio WHERE email = ?").bind(email).first();
    if (existe) throw new ErroHttp(409, "Já existe um usuário com este e-mail.", { codigo: "email_em_uso" });
    // Senha vazia: o login falha (no mesmo tempo de uma senha errada) até a
    // pessoa criar a senha pelo convite.
    const novo = await env.DB.prepare(
      `INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES (?, ?, '', '', 1, ?, ?) RETURNING ${CAMPOS}`
    ).bind(nome, email, papel, agoraIso()).first();
    // Se gravar o link falhar, a resposta é 500 e a pessoa fica cadastrada com
    // o convite pendente: o admin reenvia pela tela.
    const convite = await mandarLinkDeSenha(env, url.origin, novo, "convite");
    return json({ ...comoResposta(novo), convite }, 201);
  });

  // Convite de novo (o anterior deixa de valer), só para quem ainda não criou a senha.
  add("POST", "/api/usuarios/:id/convite", ["admin"], async ({ env, params, url }) => {
    const usuario = await alvoDoLink(env, params);
    if (usuario.convite_pendente !== 1) {
      throw new ErroHttp(409, "Este usuário já criou a senha. Para trocar, mande um link de nova senha.", { codigo: "ja_tem_senha" });
    }
    return json(await mandarLinkDeSenha(env, url.origin, usuario, "convite"));
  });

  // Link de nova senha (vale 1 hora), para quem já tem senha. A senha de hoje
  // continua valendo até o link ser usado.
  add("POST", "/api/usuarios/:id/link-senha", ["admin"], async ({ env, params, url }) => {
    const usuario = await alvoDoLink(env, params);
    if (usuario.convite_pendente === 1) {
      throw new ErroHttp(409, "Este usuário ainda não criou a senha. Reenvie o convite.", { codigo: "convite_pendente" });
    }
    return json(await mandarLinkDeSenha(env, url.origin, usuario, "redefinicao", { pelaAdmin: true }));
  });

  add("PATCH", "/api/usuarios/:id", ["admin"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const alvo = await primeiroOu404(env, "SELECT id, email, papel, ativo FROM usuarios_escritorio WHERE id = ?", [id], "Usuário não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 120 } }, { parcial: true });
    const proprio = id === sessao.refId;
    let derrubarOutrasSessoes = false;
    // Trocar a senha, desativar ou reativar: os links pendentes da pessoa
    // (convite e senha nova) deixam de valer. Assim, reativar não faz um
    // link antigo voltar a valer.
    let derrubarLinks = false;
    let tiraAdmin = false;

    if (presente(dados, "senha")) {
      const { hash, salt } = await hashSenha(senhaValida(dados, alvo.email));
      valores.senha_hash = hash;
      valores.senha_salt = salt;
      derrubarOutrasSessoes = true;
      derrubarLinks = true;
    }
    if (presente(dados, "ativo")) {
      const ativo = booleano(dados, "ativo");
      if (!ativo && proprio) throw new ErroHttp(409, "Você não pode desativar o próprio usuário.", { codigo: "proprio_usuario" });
      valores.ativo = ativo ? 1 : 0;
      // Só derruba os links se o valor muda: mandar o mesmo valor não é nada.
      if (valores.ativo !== alvo.ativo) derrubarLinks = true;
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
    if (presente(dados, "modulos")) {
      const modulos = validarModulos(dados.modulos);
      // Vale o papel que a pessoa terá depois deste pedido (o papel pode vir
      // junto): os módulos são só da equipe, porque o admin já vê tudo. Um
      // admin rebaixado volta aos módulos gravados.
      if ((valores.papel ?? alvo.papel) === "admin") throw new ErroHttp(409, "O admin já vê tudo.", { codigo: "admin_tem_tudo" });
      valores.modulos = textoDosModulos(modulos);
    }

    const lote = [
      stmtAtualizar(env, "usuarios_escritorio", id, exigirAlgo(valores), tiraAdmin ? sobraOutroAdmin("usuarios_escritorio.id") : ""),
    ];
    // Os comandos abaixo vão no mesmo lote do UPDATE (ou todos valem, ou
    // nenhum). Com a regra do último admin, levam a mesma condição: se ela
    // barrou o UPDATE, as sessões e os links ficam (os outros admins são os
    // mesmos em todos os comandos).
    const comAMesmaCondicao = (sql, ...valoresDoSql) =>
      tiraAdmin ? env.DB.prepare(`${sql} AND ${sobraOutroAdmin("?")}`).bind(...valoresDoSql, id) : env.DB.prepare(sql).bind(...valoresDoSql);
    if (derrubarOutrasSessoes) {
      // Mantém só a sessão de quem fez a alteração: trocar a senha sempre derruba as sessões antigas.
      lote.push(comAMesmaCondicao("DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ? AND id <> ?", id, sessao.id));
    }
    if (derrubarLinks) {
      lote.push(comAMesmaCondicao("UPDATE tokens_senha SET usado_em = ? WHERE usuario_id = ? AND usado_em IS NULL", agoraIso(), id));
    }
    const [atualizacao] = await env.DB.batch(lote);
    if (atualizacao.meta.changes === 0) {
      // Com condição, 0 linhas quer dizer que ela barrou: o alvo não foi alterado.
      throw new ErroHttp(409, "Precisa haver pelo menos um admin ativo.", { codigo: "ultimo_admin" });
    }
    return json(comoResposta(await buscar(env, id)));
  });
}
