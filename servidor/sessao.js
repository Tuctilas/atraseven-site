/**
 * sessao.js | Sessões do escritório (8 h, ou 30 dias com "manter conectado") e dos tablets
 * (90 dias), todas deslizantes, contadas do último uso. O escritório também tem um
 * prazo máximo desde o login (24 h, ou 90 dias com "manter conectado"). O cookie leva
 * um token aleatório; o banco guarda só o SHA-256 dele.
 */
import { gerarToken, sha256Hex } from "./cripto.js";
import { agoraIso, daquiA } from "./http.js";
import { permissoesDaLinha } from "./permissoes-tablet.js";
import { modulosDoUsuario } from "./modulos.js";

/**
 * Com o prefixo __Host-, o navegador só aceita o cookie gravado pelo próprio
 * www (Secure, Path=/ e sem Domain): outro subdomínio de atraseven.com.br não
 * consegue pôr uma sessão dele no navegador de alguém.
 */
export const NOME_COOKIE = "__Host-atra_sessao";
/**
 * Nome usado até novembro de 2026. Continua aceito, e toda resposta que renova
 * a sessão já grava o nome novo e apaga este: os tablets e os computadores
 * migram no próximo uso, sem novo login. Pode sair do código quando não houver
 * mais sessões criadas antes da troca.
 */
export const NOME_COOKIE_ANTIGO = "atra_sessao";
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;

/**
 * Validade de cada sessão, renovada a cada uso: escritório 8 h, ou 30 dias
 * quando a pessoa marca "Manter conectado neste computador"; tablet 90 dias
 * (um tablet usado não percebe; um esquecido ou levado expira sozinho).
 */
export function duracaoMs(tipo, lembrar = false) {
  if (tipo === "tablet") return 90 * DIA_MS;
  return lembrar ? 30 * DIA_MS : 8 * HORA_MS;
}

/**
 * Prazo máximo da sessão do escritório, contado do login, mesmo em uso
 * contínuo: 90 dias com "manter conectado", 24 h sem. Um cookie copiado não
 * vale para sempre. O tablet não tem teto: só expira parado.
 */
export function tetoEscritorioMs(lembrar = false) {
  return lembrar ? 90 * DIA_MS : 24 * HORA_MS;
}

export function cookieSessao(token, tipo, lembrar = false) {
  const maxAge = Math.floor(duracaoMs(tipo, lembrar) / 1000);
  return `${NOME_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

const apagar = (nome) => `${nome}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
export const COOKIE_APAGAR = apagar(NOME_COOKIE);
export const COOKIE_ANTIGO_APAGAR = apagar(NOME_COOKIE_ANTIGO);

/**
 * Papéis de uma sessão, conferidos contra os papéis de cada rota: tablet →
 * ["tablet"]; equipe do escritório → ["escritorio", "mod:<chave>" de cada
 * módulo marcado]; admin → ["escritorio", "admin", "mod:<chave>" de todos os
 * módulos] (o admin passa em todas as rotas do escritório).
 * papelDoUsuario e modulosDaColuna: as colunas papel e modulos do usuário.
 */
export function papeisDe(tipo, papelDoUsuario, modulosDaColuna = "") {
  if (tipo === "tablet") return ["tablet"];
  const base = papelDoUsuario === "admin" ? ["escritorio", "admin"] : ["escritorio"];
  return [...base, ...modulosDoUsuario(papelDoUsuario, modulosDaColuna).map((chave) => `mod:${chave}`)];
}

/** Token do cookie da sessão: aceita os dois nomes e prefere o novo (__Host-). */
export function lerToken(request) {
  const valores = {};
  for (const parte of (request.headers.get("Cookie") || "").split(";")) {
    const [nome, ...resto] = parte.trim().split("=");
    if ((nome === NOME_COOKIE || nome === NOME_COOKIE_ANTIGO) && !(nome in valores)) valores[nome] = resto.join("=");
  }
  const valor = valores[NOME_COOKIE] ?? valores[NOME_COOKIE_ANTIGO];
  return valor !== undefined && /^[0-9a-f]{64}$/.test(valor) ? valor : null;
}

export async function criarSessao(env, tipo, refId, { lembrar = false } = {}) {
  const token = gerarToken();
  await env.DB.prepare("INSERT INTO sessoes (tipo, ref_id, token_hash, expira_em, criado_em, lembrar) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(tipo, refId, await sha256Hex(token), daquiA(duracaoMs(tipo, lembrar)), agoraIso(), lembrar ? 1 : 0)
    .run();
  return token;
}

/** Devolve a sessão válida (e renova a validade) ou null. */
export async function carregarSessao(env, request) {
  const token = lerToken(request);
  if (!token) return null;
  const agora = agoraIso();
  // O teto do escritório vai dentro do SELECT (não depende de conta feita depois):
  // sessão mais velha que o teto simplesmente não é achada. O tablet não tem teto.
  const limiteLembrar = new Date(Date.parse(agora) - tetoEscritorioMs(true)).toISOString();
  const limiteNormal = new Date(Date.parse(agora) - tetoEscritorioMs(false)).toISOString();
  const sessao = await env.DB.prepare(
    "SELECT id, tipo, ref_id, lembrar, criado_em FROM sessoes WHERE token_hash = ? AND expira_em > ? AND (tipo = 'tablet' OR criado_em > CASE WHEN lembrar = 1 THEN ? ELSE ? END)"
  )
    .bind(await sha256Hex(token), agora, limiteLembrar, limiteNormal)
    .first();
  if (!sessao) return null;

  const dono =
    sessao.tipo === "escritorio"
      ? await env.DB.prepare("SELECT nome, papel, modulos FROM usuarios_escritorio WHERE id = ? AND ativo = 1").bind(sessao.ref_id).first()
      : await env.DB.prepare("SELECT nome, pode_cadastrar_clientes, pode_cadastrar_equipamentos, pode_ver_historico FROM tablets WHERE id = ? AND revogado_em IS NULL").bind(sessao.ref_id).first();
  if (!dono) return null;

  const renovacoes = [
    env.DB.prepare("UPDATE sessoes SET expira_em = ? WHERE id = ?").bind(daquiA(duracaoMs(sessao.tipo, sessao.lembrar === 1)), sessao.id),
  ];
  if (sessao.tipo === "tablet") {
    renovacoes.push(env.DB.prepare("UPDATE tablets SET ultimo_uso_em = ? WHERE id = ?").bind(agora, sessao.ref_id));
  }
  await env.DB.batch(renovacoes);

  // O papel e os módulos do escritório (e as permissões do tablet) são lidos a
  // cada requisição: mudar vale na hora, sem novo login.
  const resultado = { id: sessao.id, tipo: sessao.tipo, refId: sessao.ref_id, nome: dono.nome, papeis: papeisDe(sessao.tipo, dono.papel, dono.modulos), lembrar: sessao.lembrar === 1, token };
  if (sessao.tipo === "tablet") resultado.permissoes = permissoesDaLinha(dono);
  else resultado.modulos = modulosDoUsuario(dono.papel, dono.modulos);
  return resultado;
}

export async function encerrarSessao(env, sessaoId) {
  await env.DB.prepare("DELETE FROM sessoes WHERE id = ?").bind(sessaoId).run();
}

/** "Sair de todos os computadores": todas as sessões de escritório da pessoa, inclusive a atual. */
export async function encerrarSessoesDoUsuario(env, usuarioId) {
  await env.DB.prepare("DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ?").bind(usuarioId).run();
}
