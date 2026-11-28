/**
 * tokens-senha.js | Links de "criar senha": o convite (72 h) e o "Esqueci
 * minha senha" (1 h). O link leva o token só depois do # (não vai ao
 * servidor nem aos logs); o banco guarda só o SHA-256 dele, como nas
 * sessões. Cada token vale uma vez, só até vencer e só para usuário ativo.
 */
import { gerarToken, sha256Hex } from "./cripto.js";
import { agoraIso, daquiA, HOSTS_LOCAIS } from "./http.js";
import { enviarEmail } from "./email.js";

const HORA_MS = 60 * 60 * 1000;
const VALIDADE_MS = { convite: 72 * HORA_MS, redefinicao: HORA_MS };

/** Textos dos e-mails (texto simples, só com o nome e o link). */
const EMAILS = {
  convite: (nome, link) => ({
    assunto: "Seu acesso ao sistema da ATRA SEVEN",
    texto:
      `Olá, ${nome}.\n\nVocê foi convidado para o sistema de relatórios da ATRA SEVEN. ` +
      `Para criar sua senha, abra o link abaixo (vale por 72 horas):\n\n${link}\n\n` +
      "Se você não esperava este e-mail, pode ignorá-lo.",
  }),
  // Link de nova senha mandado pelo admin (tela Usuários).
  redefinicaoDoAdmin: (nome, link) => ({
    assunto: "Criar uma senha nova",
    texto:
      `Olá, ${nome}.

O administrador do sistema da ATRA SEVEN enviou um link para você criar uma senha nova. ` +
      `Abra o link abaixo (vale por 1 hora):

${link}

` +
      "Se você não esperava este e-mail, fale com o administrador.",
  }),
  // "Esqueci minha senha" pedido pela própria pessoa.
  redefinicao: (nome, link) => ({
    assunto: "Criar uma senha nova",
    texto:
      `Olá, ${nome}.\n\nRecebemos um pedido para criar uma senha nova no sistema da ATRA SEVEN. ` +
      `Abra o link abaixo (vale por 1 hora):\n\n${link}\n\n` +
      "Se não foi você, ignore este e-mail: sua senha atual continua valendo.",
  }),
};

/**
 * Cria o token e devolve o valor dele (no banco fica só o hash). No mesmo
 * lote, os tokens anteriores do usuário com a mesma finalidade são marcados
 * como usados: só o link mais novo vale.
 * @param {"convite" | "redefinicao"} finalidade
 */
export async function criarTokenSenha(env, usuarioId, finalidade) {
  const validade = VALIDADE_MS[finalidade];
  if (!validade) throw new Error(`Finalidade de token desconhecida: ${finalidade}`);
  const token = gerarToken();
  const agora = agoraIso();
  await env.DB.batch([
    env.DB.prepare("UPDATE tokens_senha SET usado_em = ? WHERE usuario_id = ? AND finalidade = ? AND usado_em IS NULL")
      .bind(agora, usuarioId, finalidade),
    env.DB.prepare("INSERT INTO tokens_senha (usuario_id, finalidade, token_hash, expira_em, criado_em) VALUES (?, ?, ?, ?, ?)")
      .bind(usuarioId, finalidade, await sha256Hex(token), daquiA(validade), agora),
  ]);
  return token;
}

/**
 * Endereço do link: a origem do pedido (ctx.url.origin). Na produção, a API
 * só atende no www (HOSTS_DA_API), então o link sai sempre com o www; no
 * preview e no computador local, aponta para o próprio ambiente, que tem o
 * banco onde o token foi gravado. Fora do computador local, a origem é
 * sempre https://<hostname>, sem porta e mesmo que o pedido tenha chegado
 * por http ou numa porta de teste.
 */
export function linkDeSenha(origem, token) {
  const endereco = new URL(origem);
  const base = HOSTS_LOCAIS.has(endereco.hostname) ? endereco.origin : `https://${endereco.hostname}`;
  return `${base}/sistema/#/senha/${token}`;
}

/**
 * O token ainda vale? Devolve { id, usuario_id, finalidade, nome, papel,
 * email, modulos }, ou null se tem formato errado, não existe, já foi usado,
 * venceu ou é de usuário desativado.
 */
export async function buscarTokenSenha(env, token) {
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return null;
  return env.DB.prepare(
    `SELECT t.id, t.usuario_id, t.finalidade, u.nome, u.papel, u.email, u.modulos
       FROM tokens_senha t JOIN usuarios_escritorio u ON u.id = t.usuario_id
      WHERE t.token_hash = ? AND t.usado_em IS NULL AND t.expira_em > ? AND u.ativo = 1`
  ).bind(await sha256Hex(token), agoraIso()).first();
}

/**
 * Cria o link (convite ou senha nova) e manda por e-mail. Devolve o link,
 * para o admin poder mandar pelo WhatsApp, e se o e-mail saiu. Uma falha no
 * e-mail não faz isto falhar.
 * @param {string} origem  a origem do pedido (ctx.url.origin)
 * @param {{ id: number, nome: string, email: string }} usuario
 * @param {"convite" | "redefinicao"} finalidade
 * @param {{ pelaAdmin?: boolean }} [opcoes]  pelaAdmin: o texto da senha nova diz que o admin mandou
 * @returns {Promise<{ link: string, email_enviado: boolean }>}
 */
export async function mandarLinkDeSenha(env, origem, usuario, finalidade, { pelaAdmin = false } = {}) {
  const link = linkDeSenha(origem, await criarTokenSenha(env, usuario.id, finalidade));
  const modelo = pelaAdmin && finalidade === "redefinicao" ? "redefinicaoDoAdmin" : finalidade;
  const { assunto, texto } = EMAILS[modelo](usuario.nome, link);
  const envio = await enviarEmail(env, { para: usuario.email, assunto, texto });
  return { link, email_enviado: envio.ok };
}
