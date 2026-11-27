/**
 * rotas/sessao.js | Login e logout do escritório e consulta da sessão.
 */
import { json, lerJson, ErroHttp, ipDe } from "../http.js";
import { texto } from "../validar.js";
import { conferirSenha, derivar } from "../cripto.js";
import { criarSessao, cookieSessao, encerrarSessao, COOKIE_APAGAR } from "../sessao.js";
import { estaBloqueado, registrarTentativa, limparTentativas } from "../limites.js";

const QUINZE_MIN = 15 * 60 * 1000;
const MAX_FALHAS = 5;
// Com e-mail inexistente o PBKDF2 roda do mesmo jeito, com este salt
// descartável, para o tempo de resposta não revelar quais e-mails existem.
const SALT_DESCARTAVEL = "0".repeat(32);

export function registrar(add) {
  add("POST", "/api/escritorio/login", "publico", async ({ request, env }) => {
    const dados = await lerJson(request);
    const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
    const senha = typeof dados.senha === "string" ? dados.senha : "";
    const chaveIp = `login-ip:${ipDe(request)}`;
    const chaveEmail = `login-email:${email}`;

    if ((await estaBloqueado(env, chaveIp, MAX_FALHAS, QUINZE_MIN)) || (await estaBloqueado(env, chaveEmail, MAX_FALHAS, QUINZE_MIN))) {
      throw new ErroHttp(429, "Muitas tentativas. Aguarde 15 minutos e tente de novo.");
    }

    const usuario = await env.DB.prepare(
      "SELECT id, nome, senha_hash, senha_salt FROM usuarios_escritorio WHERE email = ? AND ativo = 1"
    ).bind(email).first();

    let ok = false;
    if (usuario) ok = await conferirSenha(senha, usuario.senha_hash, usuario.senha_salt);
    else await derivar(senha, SALT_DESCARTAVEL);

    if (!ok) {
      await registrarTentativa(env, chaveIp, QUINZE_MIN);
      await registrarTentativa(env, chaveEmail, QUINZE_MIN);
      throw new ErroHttp(401, "E-mail ou senha inválidos.");
    }

    await limparTentativas(env, chaveEmail);
    const token = await criarSessao(env, "escritorio", usuario.id);
    return json({ papel: "escritorio", nome: usuario.nome }, 200, { "Set-Cookie": cookieSessao(token, "escritorio") });
  });

  add("POST", "/api/escritorio/logout", ["escritorio"], async ({ env, sessao }) => {
    await encerrarSessao(env, sessao.id);
    return json({ ok: true }, 200, { "Set-Cookie": COOKIE_APAGAR });
  });

  add("GET", "/api/sessao", ["escritorio", "tablet"], async ({ sessao }) => json({ papel: sessao.tipo, nome: sessao.nome }));
}
