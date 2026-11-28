/**
 * rotas/sessao.js | Login e logout do escritório, "Sair de todos os
 * computadores" e consulta da sessão.
 */
import { json, lerJson, ErroHttp, ipDe } from "../http.js";
import { texto } from "../validar.js";
import { conferirSenha, derivar } from "../cripto.js";
import { criarSessao, cookieSessao, encerrarSessao, encerrarSessoesDoUsuario, COOKIE_APAGAR, COOKIE_ANTIGO_APAGAR } from "../sessao.js";
import { registrarTentativa, desfazerTentativa, limparTentativas, limparVencidosSemFalhar } from "../limites.js";
import { modulosDoUsuario } from "../modulos.js";

const QUINZE_MIN = 15 * 60 * 1000;
const MAX_FALHAS = 5;
// Com e-mail inexistente (ou de quem ainda não criou a senha pelo convite) o
// PBKDF2 roda do mesmo jeito, com este salt descartável, para o tempo de
// resposta não revelar quais e-mails existem.
const SALT_DESCARTAVEL = "0".repeat(32);
const muitasTentativas = () => new ErroHttp(429, "Muitas tentativas. Aguarde 15 minutos e tente de novo.", { codigo: "muitas_tentativas" });

/**
 * Resposta de "Sair" e de "Sair de todos": apaga o cookie com o nome novo e com
 * o antigo, e o Clear-Site-Data faz o navegador esquecer as fotos de relatório
 * guardadas.
 */
function respostaDeSaida() {
  const resposta = json({ ok: true }, 200, { "Clear-Site-Data": '"cache"' });
  resposta.headers.append("Set-Cookie", COOKIE_APAGAR);
  resposta.headers.append("Set-Cookie", COOKIE_ANTIGO_APAGAR);
  return resposta;
}

export function registrar(add) {
  add("POST", "/api/escritorio/login", "publico", async ({ request, env }) => {
    const dados = await lerJson(request);
    const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
    const senha = typeof dados.senha === "string" ? dados.senha : "";
    const chaveIp = `login-ip:${ipDe(request)}`;
    const chaveEmail = `login-email:${email}`;

    // Conta a tentativa antes de verificar: chutes simultâneos não passam
    // pelo limite juntos. Acima do máximo, nem a senha é conferida. O IP vem
    // primeiro: IP bloqueado não grava o e-mail (uma inundação com e-mails
    // inventados não enche o banco).
    if ((await registrarTentativa(env, chaveIp, QUINZE_MIN, MAX_FALHAS)) > MAX_FALHAS) throw muitasTentativas();
    if ((await registrarTentativa(env, chaveEmail, QUINZE_MIN, MAX_FALHAS)) > MAX_FALHAS) throw muitasTentativas();

    const usuario = await env.DB.prepare(
      "SELECT id, nome, senha_hash, senha_salt, papel, modulos FROM usuarios_escritorio WHERE email = ? AND ativo = 1"
    ).bind(email).first();

    // Convite ainda não aceito (senha vazia) conta como senha errada.
    let ok = false;
    if (usuario?.senha_hash) ok = await conferirSenha(senha, usuario.senha_hash, usuario.senha_salt);
    else await derivar(senha, SALT_DESCARTAVEL);

    if (!ok) throw new ErroHttp(401, "E-mail ou senha inválidos.");

    // Login certo não gasta a cota compartilhada do IP do escritório.
    await limparTentativas(env, chaveEmail);
    await desfazerTentativa(env, chaveIp);
    // "Manter conectado neste computador": só um true de verdade liga.
    const lembrar = dados.manter === true;
    const token = await criarSessao(env, "escritorio", usuario.id, { lembrar });
    await limparVencidosSemFalhar(env);
    // A mesma resposta de GET /api/sessao: o menu já abre com os módulos certos.
    return json({ papel: "escritorio", nome: usuario.nome, admin: usuario.papel === "admin", modulos: modulosDoUsuario(usuario.papel, usuario.modulos) }, 200, {
      "Set-Cookie": cookieSessao(token, "escritorio", lembrar),
    });
  });

  add("POST", "/api/escritorio/logout", ["escritorio"], async ({ env, sessao }) => {
    await encerrarSessao(env, sessao.id);
    return respostaDeSaida();
  });

  // Para quem esqueceu a sessão aberta em outro computador (ou desconfia de um cookie copiado).
  add("POST", "/api/escritorio/sair-de-todos", ["escritorio"], async ({ env, sessao }) => {
    await encerrarSessoesDoUsuario(env, sessao.refId);
    return respostaDeSaida();
  });

  // papel diz qual app abrir (escritório ou tablet); admin e modulos, quais
  // seções do escritório aparecem (o admin tem todos os módulos).
  add("GET", "/api/sessao", ["escritorio", "tablet"], async ({ sessao }) =>
    json(
      sessao.tipo === "tablet"
        ? { papel: "tablet", nome: sessao.nome, permissoes: sessao.permissoes }
        : { papel: "escritorio", nome: sessao.nome, admin: sessao.papeis.includes("admin"), modulos: sessao.modulos }
    )
  );
}
