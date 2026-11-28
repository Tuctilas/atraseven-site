/**
 * rotas/senha.js | "Esqueci minha senha" e o link de criar senha (convite ou
 * senha nova). Tudo público: quem chega aqui ainda não tem sessão. O token
 * vai sempre no corpo de um POST, nunca no endereço: não aparece em log.
 */
import { json, lerJson, ErroHttp, ipDe, agoraIso } from "../http.js";
import { texto, senhaValida } from "../validar.js";
import { hashSenha } from "../cripto.js";
import { criarSessao, cookieSessao } from "../sessao.js";
import { registrarTentativa, desfazerTentativa } from "../limites.js";
import { buscarTokenSenha, mandarLinkDeSenha } from "../tokens-senha.js";
import { modulosDoUsuario } from "../modulos.js";

const HORA_MS = 60 * 60 * 1000;
const MAX_ESQUECI_IP = 5;
const MAX_ESQUECI_EMAIL = 3;
const MAX_SENHA_IP = 10;

const linkInvalido = () => new ErroHttp(404, "Este link não vale mais. Peça um novo.", { codigo: "link_invalido" });

/**
 * O token ainda vale e o dono está ativo. Vai em cada comando da troca de
 * senha (bind: id do token, agora).
 */
const TOKEN_VALE = `EXISTS (SELECT 1 FROM tokens_senha t JOIN usuarios_escritorio u ON u.id = t.usuario_id
  WHERE t.id = ? AND t.usado_em IS NULL AND t.expira_em > ? AND u.ativo = 1)`;

/**
 * Troca a senha "tudo ou nada". O lote é uma transação, e o token só é
 * marcado como usado no último comando: todos os comandos veem o mesmo
 * estado do token. Se outro pedido usou o link antes deste lote (duas abas,
 * clique duplo), nenhum comando muda nada, e o primeiro volta com 0 linhas.
 */
function trocarSenha(env, link, hash, salt, agora) {
  const { id, usuario_id: usuarioId } = link;
  return env.DB.batch([
    env.DB.prepare(`UPDATE usuarios_escritorio SET senha_hash = ?, senha_salt = ? WHERE id = ? AND ${TOKEN_VALE}`)
      .bind(hash, salt, usuarioId, id, agora),
    // Todas as sessões da pessoa caem, inclusive as de 30 dias.
    env.DB.prepare(`DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ? AND ${TOKEN_VALE}`)
      .bind(usuarioId, id, agora),
    // Os outros links pendentes dela também deixam de valer: um convite
    // antigo não troca de novo a senha que ela acabou de criar.
    env.DB.prepare(`UPDATE tokens_senha SET usado_em = ? WHERE usuario_id = ? AND id <> ? AND usado_em IS NULL AND ${TOKEN_VALE}`)
      .bind(agora, usuarioId, id, id, agora),
    // Por último, o próprio link.
    env.DB.prepare(`UPDATE tokens_senha SET usado_em = ? WHERE id = ? AND ${TOKEN_VALE}`)
      .bind(agora, id, id, agora),
  ]);
}

/**
 * Quem ainda está com o convite pendente (sem senha) não tem "senha atual":
 * recebe um novo convite, de 72 h, em vez da redefinição.
 *
 * Sem a chave do Resend, nada é criado: o link não chegaria a ninguém e
 * ainda derrubaria o link de senha nova que o admin mandou.
 */
async function mandarSenhaNova(env, origem, email) {
  if (!env.RESEND_API_KEY) return;
  const usuario = await env.DB.prepare("SELECT id, nome, email, senha_hash = '' AS convite_pendente FROM usuarios_escritorio WHERE email = ? AND ativo = 1")
    .bind(email).first();
  if (usuario) await mandarLinkDeSenha(env, origem, usuario, usuario.convite_pendente ? "convite" : "redefinicao");
}

export function registrar(add) {
  // A resposta é sempre a mesma, exista o e-mail ou não.
  add("POST", "/api/escritorio/esqueci", "publico", async ({ request, env, url, emSegundoPlano }) => {
    // O IP conta antes de tudo: acima do limite, nem o e-mail é contado. Com
    // o máximo informado, chave já bloqueada não grava mais (uma inundação
    // não gasta gravações do banco).
    if ((await registrarTentativa(env, `esqueci-ip:${ipDe(request)}`, HORA_MS, MAX_ESQUECI_IP)) > MAX_ESQUECI_IP) {
      throw new ErroHttp(429, "Muitos pedidos. Tente de novo em 1 hora.", { codigo: "muitas_tentativas" });
    }
    const dados = await lerJson(request);
    const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
    // Acima do limite do e-mail, responde igual, sem fazer nada.
    if ((await registrarTentativa(env, `esqueci-email:${email}`, HORA_MS, MAX_ESQUECI_EMAIL)) <= MAX_ESQUECI_EMAIL) {
      // Procurar a pessoa, criar o link e enviar ficam para depois da
      // resposta: ela leva o mesmo tempo, exista o e-mail ou não.
      await emSegundoPlano(() => mandarSenhaNova(env, url.origin, email));
    }
    return json({ ok: true });
  });

  add("POST", "/api/escritorio/senha/consultar", "publico", async ({ request, env }) => {
    const link = await buscarTokenSenha(env, (await lerJson(request)).token);
    if (!link) throw linkInvalido();
    return json({ nome: link.nome, finalidade: link.finalidade });
  });

  // Define a senha e já entra: mesma resposta e mesmo cookie do login.
  add("POST", "/api/escritorio/senha", "publico", async ({ request, env }) => {
    const chaveIp = `senha-ip:${ipDe(request)}`;
    if ((await registrarTentativa(env, chaveIp, HORA_MS, MAX_SENHA_IP)) > MAX_SENHA_IP) {
      throw new ErroHttp(429, "Muitas tentativas. Tente de novo em 1 hora.", { codigo: "muitas_tentativas" });
    }
    const dados = await lerJson(request);
    // O link primeiro: com link que não vale, corrigir a senha não adianta.
    const link = await buscarTokenSenha(env, dados.token);
    if (!link) throw linkInvalido();
    const { hash, salt } = await hashSenha(senhaValida(dados, link.email));

    const [troca] = await trocarSenha(env, link, hash, salt, agoraIso());
    if (troca.meta.changes === 0) throw linkInvalido(); // usado ou vencido depois da consulta

    // Como no login: senha criada não gasta a cota do IP, que no escritório é
    // um só para todos (vários convites aceitos na mesma hora). Só os erros
    // contam, e o token já é impossível de adivinhar.
    await desfazerTentativa(env, chaveIp);

    // Como no login: "manter conectado" só com um true de verdade.
    const lembrar = dados.manter === true;
    const token = await criarSessao(env, "escritorio", link.usuario_id, { lembrar });
    return json({ papel: "escritorio", nome: link.nome, admin: link.papel === "admin", modulos: modulosDoUsuario(link.papel, link.modulos) }, 200, {
      "Set-Cookie": cookieSessao(token, "escritorio", lembrar),
    });
  });
}
